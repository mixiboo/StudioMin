import { Readable } from 'node:stream';
import { AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus, createAudioPlayer, createAudioResource, entersState } from '@discordjs/voice';
import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember } from 'discord.js';
import { isStaff, needPermIn, textChannelOf } from '../../services/opsShared';
import { SOUNDS, soundPcm, type SoundFx } from '../../services/soundFx';
import { speechResource } from '../../services/audio';
import { synthesize } from '../../services/speech';
import { joinTts, SPEAK_PERMS, sessions, type TtsSession } from '../../services/tts';
import { withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, addOptions, answer, btn, card, featureStore, fieldViews, formSection, missingPerms, needStaff, row, settingsReply, type Command, type Feature, type Section } from '../kit';

// 효과음 버튼: 같은 음성방에 있는 봇이 짧은 소리를 들려줘요. TTS가 읽기 시작하면 효과음이 비켜 줘요(말이 끊기지 않게).

export const store = featureStore('soundboard', {
    enabled: F.toggle(true, '효과음 사용', { slash: '켜기' }),
    visit: F.toggle(false, '봇이 음성방에 없어도 잠깐 들어와서 들려주기', { slash: '잠깐입장', hint: '다 들려주면 바로 나가요' }),
    volume: F.int(60, 5, 100, '소리 크기', { unit: '%', slash: '크기' }),
    gap: F.int(5, 1, 600, '한 사람이 다시 누를 때까지', { unit: '초', slash: '간격' }),
    roleId: F.role('이 역할만 쓰기', { slash: '역할', hint: '비우면 모두 쓸 수 있어요' }),
}, () => ({}));
type Sound = { pcm: Buffer } | { speech: Buffer };
const last = new Map<string, number>(), playing = new Set<string>();
/** 봇 목소리로 읽는 소리는 처음 한 번만 만들고 기억해 둬요. */
const said = new Map<string, Buffer>();
async function soundOf(fx: SoundFx): Promise<Sound> {
    if (!fx.say) return { pcm: soundPcm(fx.id) };
    const had = said.get(fx.id); if (had) return { speech: had };
    let timer: NodeJS.Timeout | undefined; const { text, voice, speed, pitch } = fx.say;
    try {
        const speech = await Promise.race([speaker.say(text, voice, speed, pitch), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('늦음')), 10_000); })]);
        said.set(fx.id, speech); return { speech };
    } catch (e) { console.warn('[효과음] 목소리 만들기 실패:', (e as Error)?.message); throw new Error('지금은 이 소리를 만들지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); } finally { clearTimeout(timer); }
}
/** 소리를 실제로 내는 부분. 검사할 때 바꿔 끼울 수 있어요. */
export const speaker = {
    say: (text: string, voice: string, speed: number, pitch: number) => synthesize(text, voice, speed, pitch, false),
    async play(session: TtsSession, sound: Sound, volume: number) {
        if (session.connection.state.status !== VoiceConnectionStatus.Ready) await entersState(session.connection, VoiceConnectionStatus.Ready, 15_000);
        const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Stop } }); player.on('error', e => console.warn('[효과음] 재생 오류:', e.message));
        if (session.speaking) throw new Error('지금 글을 읽고 있어요. 다 읽은 뒤에 눌러 주세요.');
        const sub = session.connection.subscribe(player), res = 'speech' in sound ? speechResource(sound.speech) : createAudioResource(Readable.from([sound.pcm], { objectMode: false }), { inputType: StreamType.Raw, inlineVolume: true }); res.volume?.setVolume(volume / 100);
        try { player.play(res); await entersState(player, AudioPlayerStatus.Idle, 15_000); } finally { player.stop(true); sub?.unsubscribe(); if (!session.speaking && session.connection.state.status === VoiceConnectionStatus.Ready) session.connection.subscribe(session.player); }
    },
};
/** 눌러도 되는지 보고 소리를 내요. 소리가 끝날 때까지 기다리지는 않아요. */
export async function playSound(m: GuildMember, id: string, now = Date.now()): Promise<string> {
    const guild = m.guild, s = store.settings(guild.id), fx = SOUNDS.find(x => x.id === id); if (!fx) throw new Error('없는 효과음이에요.'); if (!s.enabled) throw new Error('이 서버는 효과음을 꺼 두었어요.');
    if (s.roleId && guild.roles.cache.has(s.roleId) && !m.roles.cache.has(s.roleId) && !isStaff(m, 'tts')) throw new Error('이 서버는 정해진 역할만 효과음을 쓸 수 있어요.');
    const where = m.voice.channelId; if (!where) throw new Error('음성방에 들어간 다음 눌러 주세요.');
    const key = `${guild.id}:${m.id}`, left = Math.ceil(((last.get(key) ?? 0) + s.gap * 1000 - now) / 1000); if (left > 0) throw new Error(`${left}초 뒤에 다시 누를 수 있어요.`);
    if (playing.has(guild.id)) throw new Error('다른 효과음이 나오고 있어요. 잠시 뒤에 눌러 주세요.');
    let session = sessions.get(guild.id); if (session && session.voiceChannelId !== where) throw new Error('봇이 다른 음성방에 있어요. 같은 방에서 눌러 주세요.');
    if (session?.speaking || session?.queue.length) throw new Error('지금 글을 읽고 있어요. 다 읽은 뒤에 눌러 주세요.');
    playing.add(guild.id); last.set(key, now); if (last.size > 2000) for (const [k, t] of last) if (now - t > 600_000) last.delete(k);
    let sound: Sound;
    try {
        sound = await soundOf(fx); session = sessions.get(guild.id); if (session && session.voiceChannelId !== where) throw new Error('봇이 다른 음성방에 있어요. 같은 방에서 눌러 주세요.');
        if (!session) {
            const ch = guild.channels.cache.get(where), me = guild.members.me; if (!s.visit) throw new Error('봇이 음성방에 없어요. TTS 입장을 먼저 눌러 주세요.');
            if (!me || !ch?.permissionsFor(me)?.has(SPEAK_PERMS)) throw new Error('봇이 그 음성방에 들어가거나 말할 권한이 없어요.'); session = await joinTts(guild, where, true);
        }
    } catch (e) { playing.delete(guild.id); last.delete(key); throw e; }
    const on = session; void speaker.play(on, sound, s.volume).catch(e => console.warn('[효과음] 들려주지 못함:', (e as Error)?.message)).finally(() => { playing.delete(guild.id); if (on.visiting && !on.speaking && !on.queue.length) on.leave(); });
    return `${fx.emoji} ${fx.name}`;
}
const rows = () => [0, 5, 10, 15].map(k => row(...SOUNDS.slice(k, k + 5).map(x => btn(`soundboard:play:${x.id}`, x.name, 'gray', { emoji: x.emoji }))));
const panel = (guildId: string) => ({ embeds: [card('info', '🎛️ 효과음 버튼', '음성방에 들어간 다음 버튼을 눌러 보세요. 봇이 같은 방에 있으면 바로 들려줘요.')], components: withDashboard(rows() as any[], 'voiceplay', guildId) });
const data = new SlashCommandBuilder().setName('효과음').setDescription('음성방에 쇠파이프나 승리 같은 짧은 효과음을 들려줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('재생').setDescription('효과음 하나를 들려줘요').addStringOption(o => o.setName('소리').setDescription('들려줄 소리').setRequired(true).addChoices(...SOUNDS.map(x => ({ name: `${x.emoji} ${x.name}`, value: x.id })))))
    .addSubcommand(s => s.setName('버튼').setDescription('나만 보이는 효과음 버튼을 열어요'))
    .addSubcommand(s => s.setName('패널').setDescription('모두가 누를 효과음 버튼을 채널에 올려요 (관리진)').addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('크기와 쓸 사람을 정해요 (관리진)'), store.fields));
async function post(guild: Guild, channelId: unknown, a: ReturnType<typeof actorOf>) { const ch = textChannelOf(guild, String(channelId ?? '')); if (!ch) throw new Error('버튼을 올릴 채널을 골라주세요.'); needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['tts']); await ch.send(panel(guild.id) as any); return ch; }
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), a = actorOf(i as any), guild = i.guild!; if (sub === '재생') return `${await playSound(i.member as GuildMember, i.options.getString('소리', true))} 소리를 들려줄게요.`; if (sub === '버튼') return panel(guild.id);
        needStaff(a, 'tts'); return sub === '설정' ? settingsReply(i, 'soundboard', store) : `<#${(await post(guild, i.options.getChannel('채널')?.id ?? i.channelId, a)).id}> 채널에 효과음 버튼을 올렸어요.`;
    }),
};
const PANEL = { channelId: F.channel('버튼을 올릴 채널', { must: true }) };
export const soundboard: Feature = {
    id: 'soundboard', store, commands: [command],
    interact: (i, [, id]) => answer(i, async () => {
        // 소리가 바뀌기 전에 올린 버튼이면 그 자리에서 새 버튼으로 바꿔요.
        if (!SOUNDS.some(x => x.id === id)) { const ok = await i.message?.edit?.(panel(i.guild.id)).then(() => true, () => false); return ok ? '효과음이 새로 바뀌어서 버튼을 바꿔 두었어요. 다시 골라 주세요.' : '효과음이 새로 바뀌었어요. `/효과음 버튼`으로 새 버튼을 열어 주세요.'; }
        return `${await playSound(i.member, id)} 소리를 들려줄게요.`;
    }),
    userActions: { play: async c => { const m = c.guild.members.cache.get(c.userId) ?? c.member; if (!m) throw new Error('서버에서 나를 찾지 못했어요.'); return { toast: `${await playSound(m, String(c.b.id ?? ''))} 소리를 들려줄게요.` }; } },
    actions: { panel: async c => { await post(c.guild, c.b.channelId, actorOf(c)); } },
    sections: c => {
        const s = store.settings(c.guild.id), staff = isStaff(c.member, 'tts');
        return [
            { kind: 'intro', on: s.enabled, text: '음성방에 쇠파이프, 쿠웅, 승리 같은 짧은 소리를 들려줘요. TTS가 말하는 동안에는 나오지 않아요.', commands: ['/효과음 재생', '/효과음 버튼'], warn: staff ? missingPerms(c.guild, 'Connect', 'Speak') : [] },
            { kind: 'list', title: '효과음', note: '음성방에 들어간 다음 눌러 보세요.', grid: true, empty: '', items: SOUNDS.map(x => ({ title: `${x.emoji} ${x.name}`, buttons: [{ label: '들려주기', action: 'soundboard.play', data: { id: x.id } }] })) },
            ...(staff ? [formSection('서버 설정', store.fields, s, c.guild, { action: 'soundboard.save' }), { kind: 'form', title: '채널에 버튼 올리기', note: '멤버들이 채널에서 바로 누를 수 있어요.', fields: fieldViews(PANEL, {}, c.guild), action: 'soundboard.panel', button: '올리기', ok: '버튼을 올렸어요', fresh: true }] : []),
        ] as Section[];
    },
};
