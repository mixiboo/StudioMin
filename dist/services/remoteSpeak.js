"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recentJobs = exports.SPEAK_MAX = void 0;
exports.speakPlaces = speakPlaces;
exports.remoteSpeak = remoteSpeak;
exports.stopJob = stopJob;
const discord_js_1 = require("discord.js");
const tts_1 = require("./tts");
const speech_1 = require("./speech");
const ttsReading_1 = require("./ttsReading");
const profanity_1 = require("./profanity");
const ttsDictionary_1 = require("./ttsDictionary");
exports.SPEAK_MAX = 300;
const jobs = [];
let seq = 0;
const recentJobs = () => jobs.map(x => ({ ...x.job }));
exports.recentJobs = recentJobs;
const humans = (channel) => channel.members.filter(m => !m.user.bot).size;
const isVoice = (channel) => channel?.type === discord_js_1.ChannelType.GuildVoice;
function blockOf(channel) {
    const me = channel.guild.members.me, perms = me && channel.permissionsFor(me);
    if (!perms?.has(tts_1.SPEAK_PERMS))
        return '봇에 채널 보기·연결·말하기 권한이 없어요';
    if (!humans(channel))
        return '지금 아무도 없어요';
    const here = tts_1.sessions.get(channel.guild.id)?.voiceChannelId === channel.id;
    if (!here && channel.userLimit && channel.members.size >= channel.userLimit && !perms.has(discord_js_1.PermissionFlagsBits.MoveMembers))
        return '자리가 꽉 찼어요';
    return null;
}
function speakPlaces(client) {
    return [...client.guilds.cache.values()].map(guild => {
        const session = tts_1.sessions.get(guild.id);
        const channels = [...guild.channels.cache.values()].filter(isVoice).sort((a, b) => a.rawPosition - b.rawPosition)
            .map(c => ({ id: c.id, name: c.name, people: humans(c), block: blockOf(c) }));
        return { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 64 }), people: channels.reduce((n, c) => n + c.people, 0), botChannelId: session?.voiceChannelId ?? null, visiting: !!session?.visiting, channels };
    }).sort((a, b) => b.people - a.people || a.name.localeCompare(b.name, 'ko'));
}
function spokenText(guild, user, raw, intro) {
    const { text, reading } = (0, ttsReading_1.prepareReading)(guild.id, raw);
    if (!text)
        throw new Error('말할 내용을 적어 주세요.');
    if ((0, ttsDictionary_1.isExcluded)(guild.id, user.id))
        throw new Error('이 서버에서 내가 읽기 제외로 되어 있어서 말할 수 없어요.');
    if ((0, profanity_1.findProfanity)(text, guild.id) || (0, profanity_1.findProfanity)(reading, guild.id))
        throw new Error('이 서버는 욕설 필터가 켜져 있어서 그 말은 할 수 없어요.');
    return (intro ? `${(0, speech_1.cleanText)(user.name).slice(0, 40) || '누군가'} 님의 말이에요. ` : '') + reading.slice(0, exports.SPEAK_MAX);
}
async function remoteSpeak(guild, channelId, user, raw, opt) {
    const channel = guild.channels.cache.get(channelId);
    if (!isVoice(channel))
        throw new Error('음성채널을 다시 골라 주세요.');
    const text = spokenText(guild, user, raw, !!opt.intro);
    const block = blockOf(channel);
    if (block)
        throw new Error(`${channel.name} 채널에서 말할 수 없어요. ${block}.`);
    let back;
    const old = tts_1.sessions.get(guild.id);
    if (old && old.voiceChannelId !== channelId) {
        const name = guild.channels.cache.get(old.voiceChannelId)?.name ?? '다른';
        if (!opt.move)
            throw new Error(`봇이 지금 ${name} 채널에 있어요. '잠깐 옮겨서 말하기'를 켜면 말하고 돌아와요.`);
        if (old.current || old.queue.length)
            throw new Error(`봇이 지금 ${name} 채널에서 읽고 있어요. 다 읽은 뒤에 다시 해 주세요.`);
        back = old.visiting ? old.returnTo : { channelId: old.voiceChannelId, textChannelId: old.textChannelId };
        old.destroy();
    }
    const here = tts_1.sessions.get(guild.id);
    if (here && opt.stay)
        here.visiting = false;
    let session = here;
    if (!session) {
        try {
            session = await (0, tts_1.joinTts)(guild, channelId, !opt.stay);
        }
        catch (error) {
            if (back)
                void (0, tts_1.goBack)(guild, back);
            throw error;
        }
        if (back)
            session.returnTo = back;
    }
    const job = { id: `${Date.now().toString(36)}-${++seq}`, guildId: guild.id, guildName: guild.name, channelId, channelName: channel.name, text, raw: raw.trim(), at: Date.now(), status: 'waiting' };
    const item = { text, channelId: '', userId: user.id, settings: opt.settings, onState: state => { job.status = state; } };
    try {
        if (guild.members.me?.voice?.serverMute)
            throw new Error('봇이 이 서버에서 마이크 음소거되어 있어서 소리가 안 나요. 디스코드에서 봇의 음소거를 풀어 주세요.');
        session.add(item);
    }
    catch (error) {
        if (session.visiting && !session.current && !session.queue.length)
            session.leave();
        throw error;
    }
    jobs.unshift({ job, item });
    jobs.length = Math.min(jobs.length, 10);
    console.log(`[원격 말하기] ${user.id} → ${guild.name} / ${channel.name}`);
    return { ...job };
}
function stopJob(id) {
    const found = jobs.find(x => x.job.id === id);
    if (!found)
        throw new Error('그 말을 찾지 못했어요. 목록을 새로 고쳐 주세요.');
    const { job, item } = found;
    if (job.status !== 'waiting' && job.status !== 'speaking')
        throw new Error('이미 끝난 말이에요.');
    job.status = 'stopped';
    tts_1.sessions.get(job.guildId)?.remove(x => x === item);
    return { ...job };
}
