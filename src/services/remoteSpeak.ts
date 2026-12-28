import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildBasedChannel, type VoiceChannel } from 'discord.js';
import { goBack, joinTts, sessions, SPEAK_PERMS, type Item, type SpeakResult, type VoiceSpot } from './tts';
import { cleanText } from './speech';
import { prepareReading } from './ttsReading';
import { findProfanity } from './profanity';
import { isExcluded } from './ttsDictionary';
import type { Personal } from './ttsSettings';

// 원격 TTS 말하기(개발자 설정): 음성채널에 들어가 있지 않아도 봇이 대신 들어가서 말해 줘요.
// 개발자 전용이라 새 소식(changelog)에는 올리지 않아요.
// 봇이 그 서버 음성채널에 없었으면 말한 뒤 나가고, 이미 있던 채널이면 대기열 뒤에 붙여 말하고 그대로 남아요.

export const SPEAK_MAX = 300;

export interface SpeakJob {
    id: string; guildId: string; guildName: string; channelId: string; channelName: string;
    /** 봇이 읽는 문장 / 내가 쓴 글 */
    text: string; raw: string; at: number; status: 'waiting' | 'speaking' | SpeakResult;
}
/** 최근에 말한 것 10개. 메모리에만 두어서 봇을 다시 켜면 비워져요. */
const jobs: { job: SpeakJob; item: Item }[] = [];
let seq = 0;
export const recentJobs = (): SpeakJob[] => jobs.map(x => ({ ...x.job }));

const humans = (channel: VoiceChannel) => channel.members.filter(m => !m.user.bot).size;
const isVoice = (channel?: GuildBasedChannel): channel is VoiceChannel => channel?.type === ChannelType.GuildVoice;

/** 지금 이 채널에서 말할 수 없는 까닭. 말할 수 있으면 null */
function blockOf(channel: VoiceChannel): string | null {
    const me = channel.guild.members.me, perms = me && channel.permissionsFor(me);
    if (!perms?.has(SPEAK_PERMS)) return '봇에 채널 보기·연결·말하기 권한이 없어요';
    if (!humans(channel)) return '지금 아무도 없어요';
    const here = sessions.get(channel.guild.id)?.voiceChannelId === channel.id;
    if (!here && channel.userLimit && channel.members.size >= channel.userLimit && !perms.has(PermissionFlagsBits.MoveMembers)) return '자리가 꽉 찼어요';
    return null;
}

/** 봇이 있는 모든 서버와 음성채널. 사람이 많은 서버가 먼저예요. 누가 있는지는 빼고 인원만 알려 줘요. */
export function speakPlaces(client: Client) {
    return [...client.guilds.cache.values()].map(guild => {
        const session = sessions.get(guild.id);
        const channels = [...guild.channels.cache.values()].filter(isVoice).sort((a, b) => a.rawPosition - b.rawPosition)
            .map(c => ({ id: c.id, name: c.name, people: humans(c), block: blockOf(c) }));
        return { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 64 }), people: channels.reduce((n, c) => n + c.people, 0), botChannelId: session?.voiceChannelId ?? null, visiting: !!session?.visiting, channels };
    }).sort((a, b) => b.people - a.people || a.name.localeCompare(b.name, 'ko'));
}

/** 그 서버의 읽기 제외·욕설 필터·발음 사전을 똑같이 따라서 읽을 문장을 만들어요. */
function spokenText(guild: Guild, user: { id: string; name: string }, raw: string, intro: boolean): string {
    const { text, reading } = prepareReading(guild.id, raw);
    if (!text) throw new Error('말할 내용을 적어 주세요.');
    if (isExcluded(guild.id, user.id)) throw new Error('이 서버에서 내가 읽기 제외로 되어 있어서 말할 수 없어요.');
    if (findProfanity(text, guild.id) || findProfanity(reading, guild.id)) throw new Error('이 서버는 욕설 필터가 켜져 있어서 그 말은 할 수 없어요.');
    return (intro ? `${cleanText(user.name).slice(0, 40) || '누군가'} 님의 말이에요. ` : '') + reading.slice(0, SPEAK_MAX);
}

export interface SpeakOptions {
    settings: Personal;
    /** 말하기 전에 '○○ 님의 말이에요.'를 붙여요 */
    intro?: boolean;
    /** 새로 들어갔을 때 말한 뒤에도 남아 있어요 */
    stay?: boolean;
    /** 봇이 다른 음성채널에 있으면 잠깐 옮겨서 말하고 돌아가요 */
    move?: boolean;
}

export async function remoteSpeak(guild: Guild, channelId: string, user: { id: string; name: string }, raw: string, opt: SpeakOptions): Promise<SpeakJob> {
    const channel = guild.channels.cache.get(channelId);
    if (!isVoice(channel)) throw new Error('음성채널을 다시 골라 주세요.');
    const text = spokenText(guild, user, raw, !!opt.intro);
    const block = blockOf(channel);
    if (block) throw new Error(`${channel.name} 채널에서 말할 수 없어요. ${block}.`);

    let back: VoiceSpot | undefined;
    const old = sessions.get(guild.id);
    if (old && old.voiceChannelId !== channelId) {
        const name = guild.channels.cache.get(old.voiceChannelId)?.name ?? '다른';
        if (!opt.move) throw new Error(`봇이 지금 ${name} 채널에 있어요. '잠깐 옮겨서 말하기'를 켜면 말하고 돌아와요.`);
        if (old.current || old.queue.length) throw new Error(`봇이 지금 ${name} 채널에서 읽고 있어요. 다 읽은 뒤에 다시 해 주세요.`);
        back = old.visiting ? old.returnTo : { channelId: old.voiceChannelId, textChannelId: old.textChannelId };
        old.destroy();
    }
    const here = sessions.get(guild.id);
    if (here && opt.stay) here.visiting = false;
    let session = here;
    if (!session) {
        try { session = await joinTts(guild, channelId, !opt.stay); }
        catch (error) { if (back) void goBack(guild, back); throw error; }
        if (back) session.returnTo = back;
    }

    const job: SpeakJob = { id: `${Date.now().toString(36)}-${++seq}`, guildId: guild.id, guildName: guild.name, channelId, channelName: channel.name, text, raw: raw.trim(), at: Date.now(), status: 'waiting' };
    const item: Item = { text, channelId: '', userId: user.id, settings: opt.settings, onState: state => { job.status = state; } };
    try {
        if (guild.members.me?.voice?.serverMute) throw new Error('봇이 이 서버에서 마이크 음소거되어 있어서 소리가 안 나요. 디스코드에서 봇의 음소거를 풀어 주세요.');
        session.add(item);
    } catch (error) {
        if (session.visiting && !session.current && !session.queue.length) session.leave();
        throw error;
    }
    jobs.unshift({ job, item });
    jobs.length = Math.min(jobs.length, 10);
    console.log(`[원격 말하기] ${user.id} → ${guild.name} / ${channel.name}`);
    return { ...job };
}

/** 아직 안 끝난 말을 멈춰요. 같은 서버의 다른 사람 글은 그대로 읽어요. */
export function stopJob(id: string): SpeakJob {
    const found = jobs.find(x => x.job.id === id);
    if (!found) throw new Error('그 말을 찾지 못했어요. 목록을 새로 고쳐 주세요.');
    const { job, item } = found;
    if (job.status !== 'waiting' && job.status !== 'speaking') throw new Error('이미 끝난 말이에요.');
    job.status = 'stopped';
    sessions.get(job.guildId)?.remove(x => x === item);
    return { ...job };
}
