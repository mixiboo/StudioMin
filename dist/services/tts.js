"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SPEAK_PERMS = exports.sessions = exports.TtsSession = exports.ttsEvents = void 0;
exports.checkTtsRateLimit = checkTtsRateLimit;
exports.resetTtsRateLimits = resetTtsRateLimits;
exports.joinTts = joinTts;
exports.goBack = goBack;
exports.testVoiceText = testVoiceText;
exports.speechFor = speechFor;
exports.ttsListens = ttsListens;
exports.readAutomatic = readAutomatic;
exports.announceVoiceEvents = announceVoiceEvents;
exports.checkVoiceMembers = checkVoiceMembers;
const featureUsage_1 = require("./featureUsage");
const voteUnlock_1 = require("./voteUnlock");
const voice_1 = require("@discordjs/voice");
const serverLog_1 = require("./serverLog");
const discord_js_1 = require("discord.js");
const speech_1 = require("./speech");
const audio_1 = require("./audio");
const node_events_1 = require("node:events");
const ttsSettings_1 = require("./ttsSettings");
const profanity_1 = require("./profanity");
const ttsDictionary_1 = require("./ttsDictionary");
const ttsReading_1 = require("./ttsReading");
const ttsOptions_1 = require("./ttsOptions");
const linkTitle_1 = require("./linkTitle");
const autoDelete_1 = require("./autoDelete");
exports.ttsEvents = new node_events_1.EventEmitter();
function changed(guildId) { exports.ttsEvents.emit('changed', guildId); }
const TTS_USER_WINDOW = 30000, TTS_USER_MAX = 10;
const TTS_GUILD_WINDOW = 60000, TTS_GUILD_MAX = 40;
const userHits = new Map();
const guildHits = new Map();
function checkTtsRateLimit(guildId, userId, now = Date.now()) {
    const uKey = `${guildId}:${userId}`;
    const uList = (userHits.get(uKey) ?? []).filter(t => now - t < TTS_USER_WINDOW);
    if (uList.length >= TTS_USER_MAX)
        throw new Error('TTS를 너무 빠르게 요청했어요. 잠시 뒤 다시 말해 주세요.');
    const gList = (guildHits.get(guildId) ?? []).filter(t => now - t < TTS_GUILD_WINDOW);
    if (gList.length >= TTS_GUILD_MAX)
        throw new Error('이 서버의 TTS 요청이 잠시 많아졌어요. 조금 뒤 다시 말해 주세요.');
    uList.push(now);
    gList.push(now);
    if (userHits.size > 5000)
        userHits.clear();
    if (guildHits.size > 2000)
        guildHits.clear();
    userHits.set(uKey, uList);
    guildHits.set(guildId, gList);
}
function resetTtsRateLimits() { userHits.clear(); guildHits.clear(); }
const AHEAD = 2;
class TtsSession {
    constructor(guild, connection, voiceChannelId) {
        this.guild = guild;
        this.connection = connection;
        this.voiceChannelId = voiceChannelId;
        this.player = (0, voice_1.createAudioPlayer)({ behaviors: { noSubscriber: voice_1.NoSubscriberBehavior.Pause } });
        this.queue = [];
        this.voice = '선히';
        this.phase = '대기';
        this.speaking = false;
        this.visiting = false;
        this.working = false;
        this.making = new Map();
        this.revision = 0;
        this.closed = false;
        connection.subscribe(this.player);
        this.player.on('error', () => { });
        connection.on(voice_1.VoiceConnectionStatus.Disconnected, () => { void this.recover(); });
        connection.on('error', error => { console.warn(`[TTS] ${guild.id} 음성 연결 오류:`, errorText(error)); });
    }
    async recover() {
        try {
            await Promise.race([
                (0, voice_1.entersState)(this.connection, voice_1.VoiceConnectionStatus.Signalling, 5000),
                (0, voice_1.entersState)(this.connection, voice_1.VoiceConnectionStatus.Connecting, 5000),
            ]);
        }
        catch {
            if (!this.closed)
                console.warn(`[TTS] ${this.guild.id} 음성 연결이 끊겨 다시 붙지 않아 퇴장합니다.`);
            this.destroy();
        }
    }
    async playOnce(audio, sound, volume) {
        if (this.connection.state.status !== voice_1.VoiceConnectionStatus.Ready)
            await (0, voice_1.entersState)(this.connection, voice_1.VoiceConnectionStatus.Ready, 15000);
        if (!this.speaking) {
            this.speaking = true;
            this.connection.subscribe(this.player);
        }
        this.player.play((0, audio_1.speechResource)(audio, sound, volume));
        this.phase = '재생 중';
        changed(this.guild.id);
        await (0, voice_1.entersState)(this.player, voice_1.AudioPlayerStatus.Playing, 15000);
        await (0, voice_1.entersState)(this.player, voice_1.AudioPlayerStatus.Idle, 11 * 60000);
    }
    enqueue(text, channelId, userId) {
        const said = (0, ttsReading_1.prepareReading)(this.guild.id, text);
        text = said.text;
        if (!text)
            throw new Error('읽을 수 있는 글자가 없습니다.');
        if ((0, ttsDictionary_1.isExcluded)(this.guild.id, userId))
            throw new Error('관리자가 이 서버에서 내 글 읽기를 꺼 두었어요.');
        if (userId !== this.guild.client?.user?.id)
            checkTtsRateLimit(this.guild.id, userId);
        const settings = (0, ttsSettings_1.pickVoice)((0, ttsSettings_1.personal)(this.guild.id, userId), Math.random, (0, voteUnlock_1.perkOpen)('voice', this.guild.id, userId));
        const spoken = (0, ttsSettings_1.addEnding)(said.reading.slice(0, settings.readMax), settings.ending);
        const swear = !!(0, profanity_1.findProfanity)(text, this.guild.id) || !!(0, profanity_1.findProfanity)(said.reading, this.guild.id) || (!!settings.ending && !!(0, profanity_1.findProfanity)(spoken, this.guild.id));
        if (swear && !(0, ttsOptions_1.ttsOptions)(this.guild.id).profanityNotice)
            throw new profanity_1.ProfanityError();
        text = swear ? profanity_1.PROFANITY_SPOKEN : spoken;
        this.assertOpen();
        if (!settings.enabled)
            throw new Error('내 읽기가 꺼져 있습니다. 개인 설정에서 켜주세요.');
        (0, ttsSettings_1.recordMessage)(this.guild.id, userId, text);
        if (userId !== this.guild.client?.user?.id)
            this.visiting = false;
        this.add({ text, channelId, userId, settings });
    }
    assertOpen() {
        if (this.closed)
            throw new Error('음성 연결이 종료되었습니다. 다시 입장해주세요.');
        if (this.queue.length >= 20)
            throw new Error('대기열이 가득 찼습니다. 잠시 후 시도해주세요.');
    }
    add(item) {
        this.assertOpen();
        this.queue.push(item);
        this.warning = undefined;
        changed(this.guild.id);
        if (this.working)
            this.prepareNext();
        void this.pump();
    }
    make(item, urgent) {
        const { preset, speed, pitch } = item.settings;
        const ticket = { urgent, cancelled: false };
        const making = { ticket, failed: false, audio: (0, speech_1.synthesize)(item.text, preset, speed, pitch, (0, voteUnlock_1.perkOpen)('voice', this.guild.id, item.userId), ticket) };
        making.audio.catch(() => { making.failed = true; });
        this.making.set(item, making);
        return making;
    }
    prepareNext() {
        for (const item of this.queue.slice(0, AHEAD))
            if (!this.making.has(item))
                this.make(item, false);
    }
    audioFor(item) {
        const ready = this.making.get(item);
        if (!ready || ready.failed)
            return this.make(item, true).audio;
        ready.ticket.urgent = true;
        return ready.audio;
    }
    drop(item) {
        const making = this.making.get(item);
        if (making)
            making.ticket.cancelled = true;
        this.making.delete(item);
        item.onState?.('stopped');
    }
    remove(match) {
        for (let n = this.queue.length - 1; n >= 0; n--)
            if (match(this.queue[n]))
                this.drop(this.queue.splice(n, 1)[0]);
        if (this.current && match(this.current))
            this.stop(false);
        else {
            if (this.working)
                this.prepareNext();
            changed(this.guild.id);
        }
    }
    stop(clear = true) {
        this.revision++;
        if (clear)
            for (const item of this.queue.splice(0))
                this.drop(item);
        const now = this.current && this.making.get(this.current);
        if (now)
            now.ticket.cancelled = true;
        this.player.stop(true);
        this.current = undefined;
        this.phase = '대기';
        changed(this.guild.id);
    }
    destroy() {
        if (this.closed)
            return;
        this.closed = true;
        this.stop();
        if (exports.sessions.get(this.guild.id) === this)
            exports.sessions.delete(this.guild.id);
        if (this.connection.state.status !== voice_1.VoiceConnectionStatus.Destroyed)
            this.connection.destroy();
        changed(this.guild.id);
    }
    leave() {
        const back = this.visiting ? this.returnTo : undefined;
        this.destroy();
        if (back)
            void goBack(this.guild, back);
    }
    async pump() {
        if (this.working || this.closed)
            return;
        this.working = true;
        try {
            while (!this.closed) {
                if (!this.queue.length) {
                    if (this.visiting)
                        await new Promise(resolve => setTimeout(resolve, VISIT_TAIL_MS));
                    if (this.queue.length && !this.closed)
                        continue;
                    if (this.visiting && !this.closed)
                        this.leave();
                    break;
                }
                const item = this.queue.shift();
                const revision = this.revision;
                let result = 'stopped';
                this.current = item;
                this.phase = '음성 생성 중';
                item.onState?.('speaking');
                changed(this.guild.id);
                let stage = '음성 생성';
                try {
                    const making = this.audioFor(item);
                    this.prepareNext();
                    const audio = await making;
                    if (revision !== this.revision || this.closed)
                        continue;
                    stage = '재생';
                    const sound = (0, ttsSettings_1.soundOf)(item.settings);
                    try {
                        await this.playOnce(audio, sound, item.settings.volume);
                    }
                    catch (error) {
                        if (revision !== this.revision || this.closed)
                            continue;
                        console.warn(`[TTS] ${this.guild.id} 재생 실패, 다시 시도합니다:`, errorText(error));
                        this.player.stop(true);
                        await this.playOnce(audio, sound, item.settings.volume);
                    }
                    if (revision === this.revision && !this.closed)
                        result = 'done';
                }
                catch (error) {
                    if (revision !== this.revision || this.closed)
                        continue;
                    result = 'failed';
                    console.warn(`[TTS] ${this.guild.id} ${stage} 실패 (연결 상태: ${this.connection.state.status}):`, errorText(error));
                    this.player.stop(true);
                    if ((0, ttsSettings_1.panelConfig)(this.guild.id)?.channelId === item.channelId) {
                        this.warning = `${stage}에 실패했어요. 잠시 후 다시 시도해주세요.`;
                        changed(this.guild.id);
                        continue;
                    }
                    const channel = this.guild.channels.cache.get(item.channelId);
                    if (channel?.isTextBased() && 'send' in channel) {
                        await channel.send({ content: '⚠️ 음성을 생성하거나 재생하지 못했습니다. 무료 음성 서비스 연결 또는 봇의 발언 권한을 확인해주세요.', allowedMentions: { parse: [] } }).catch(() => { });
                    }
                }
                finally {
                    this.making.delete(item);
                    this.current = undefined;
                    this.phase = '대기';
                    item.onState?.(result);
                    changed(this.guild.id);
                }
            }
        }
        finally {
            this.working = false;
            this.speaking = false;
        }
    }
}
exports.TtsSession = TtsSession;
exports.sessions = new Map();
const joining = new Map();
const VISIT_TAIL_MS = 700;
exports.SPEAK_PERMS = [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.Connect, discord_js_1.PermissionFlagsBits.Speak];
function errorText(error) { return error instanceof Error ? error.message : String(error); }
async function joinTts(guild, channelId, visiting = false) {
    const pending = joining.get(guild.id);
    if (pending) {
        if (pending.channelId === channelId) {
            if (!visiting)
                pending.visiting = false;
            return pending.task;
        }
        throw new Error('이미 음성 채널에 연결하고 있습니다. 잠시 후 시도해주세요.');
    }
    const old = exports.sessions.get(guild.id);
    if (old) {
        if (old.voiceChannelId !== channelId)
            throw new Error('이미 다른 음성 채널에서 사용 중입니다. 먼저 퇴장해주세요.');
        if (!visiting)
            old.visiting = false;
        return old;
    }
    const entry = { channelId, visiting, task: connect(guild, channelId).then(session => { session.visiting = entry.visiting; return session; }) };
    joining.set(guild.id, entry);
    try {
        return await entry.task;
    }
    finally {
        joining.delete(guild.id);
    }
}
async function goBack(guild, spot) {
    const channel = guild.channels.cache.get(spot.channelId);
    if (!channel || channel.type !== discord_js_1.ChannelType.GuildVoice || !channel.members.some(m => !m.user.bot))
        return;
    try {
        (await joinTts(guild, spot.channelId)).textChannelId = spot.textChannelId;
    }
    catch (error) {
        console.warn(`[TTS] ${guild.id} 원래 음성 채널로 돌아가지 못했습니다:`, errorText(error));
    }
}
async function connect(guild, channelId) {
    let connection;
    try {
        connection = (0, voice_1.joinVoiceChannel)({ guildId: guild.id, channelId, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
        await (0, voice_1.entersState)(connection, voice_1.VoiceConnectionStatus.Ready, 20000);
        const session = new TtsSession(guild, connection, channelId);
        const cfg = (0, ttsSettings_1.panelConfig)(guild.id);
        if (cfg?.automatic)
            session.textChannelId = cfg.channelId;
        exports.sessions.set(guild.id, session);
        changed(guild.id);
        return session;
    }
    catch (error) {
        console.warn(`[TTS] ${guild.id} 음성 채널 입장 실패:`, errorText(error));
        if (connection && connection.state.status !== voice_1.VoiceConnectionStatus.Destroyed)
            connection.destroy();
        throw new Error('음성 채널에 연결하지 못했습니다. 연결·말하기 권한과 호스팅의 UDP 지원을 확인해주세요.');
    }
}
async function autoJoin(message) {
    const cfg = (0, ttsSettings_1.panelConfig)(message.guild.id);
    if (!cfg?.automatic || cfg.channelId !== message.channelId)
        return;
    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    const channel = member?.voice.channel;
    if (!channel || channel.type !== discord_js_1.ChannelType.GuildVoice)
        return;
    const me = await message.guild.members.fetchMe().catch(() => null);
    if (!me || !channel.permissionsFor(me).has(exports.SPEAK_PERMS)) {
        await notice(message, `<#${channel.id}>에 들어갈 권한이 없어요. 봇에 채널 보기·연결·말하기 권한을 주세요.`);
        return;
    }
    try {
        return await joinTts(message.guild, channel.id);
    }
    catch (error) {
        await notice(message, errorText(error));
        return;
    }
}
function testVoiceText(name) {
    return `안녕하세요 민쭌봇입니다. 볼륨이 적당한가요? 적당하지 않다면 지금 조절해보세요. ${name.trim() || '누군가'}님이 테스트 음성을 재생했습니다.`;
}
function nameOf(user, member, opts) {
    if (opts.useDiscordName)
        return user.globalName || user.username;
    return member?.displayName || user.globalName || user.username;
}
async function bodyText(content, opts) {
    let text = opts.spoilers ? content : content.replace(/\|\|[\s\S]*?\|\|/g, ' ');
    if (opts.linkTitles) {
        const links = [...new Set(text.match(/https?:\/\/\S+/gi) || [])].slice(0, 2);
        for (const link of links) {
            const title = await (0, linkTitle_1.pageTitle)(link.replace(/[)>\]]+$/, ''));
            text = text.split(link).join(title ? ` ${title.replace(/https?:\/\/\S+/gi, '')} 링크 ` : ' 링크 ');
        }
    }
    return text;
}
function attachmentNotice(message) {
    const files = [...(message.attachments?.values() ?? [])];
    const parts = [];
    const count = (n, unit) => n > 1 ? ` ${n}${unit}` : '';
    const images = files.filter(f => f.contentType?.startsWith('image/')).length;
    const videos = files.filter(f => f.contentType?.startsWith('video/')).length;
    const audios = files.filter(f => f.contentType?.startsWith('audio/')).length;
    const others = files.length - images - videos - audios;
    if (images)
        parts.push(`사진${count(images, '장')}`);
    if (videos)
        parts.push(`동영상${count(videos, '개')}`);
    if (audios)
        parts.push(`음성 파일${count(audios, '개')}`);
    if (others)
        parts.push(`파일${count(others, '개')}`);
    if (message.stickers?.size)
        parts.push('스티커');
    return parts.length ? `${parts.join(', ')}을 보냈어요.` : '';
}
async function speechFor(message, session, opts = (0, ttsOptions_1.ttsOptions)(message.guild.id)) {
    const member = message.member ?? message.guild.members.cache?.get(message.author.id);
    const other = !!message.webhookId || message.author.bot;
    const speaker = message.webhookId ? message.author.username : nameOf(message.author, member, opts);
    const prefs = (0, ttsSettings_1.personal)(message.guild.id, message.author.id);
    let lead = '', content = message.content || '';
    const forwarded = message.reference?.type === discord_js_1.MessageReferenceType.Forward;
    if (forwarded) {
        content = message.messageSnapshots?.values().next().value?.content || content;
        if (opts.forwards)
            lead = `${speaker}님이 메시지를 전달했어요.`;
    }
    else if (message.type === discord_js_1.MessageType.Reply && opts.replies) {
        const target = message.mentions?.repliedUser;
        if (target)
            lead = `${speaker}님이 ${nameOf(target, message.guild.members.cache?.get(target.id), opts)}님에게 답장을 보냈어요.`;
    }
    if (!lead && (prefs.announce || (other && opts.botName) || (opts.speakerName && session.lastSpeaker !== message.author.id)))
        lead = `${speaker} 님,`;
    let body = (await bodyText(content, opts)).trim();
    if (opts.slang)
        body = (0, ttsReading_1.symbolsFor)(message.guild.id, body);
    const files = opts.attachments ? attachmentNotice(message) : '';
    if (!(0, speech_1.cleanText)(body) && !files)
        return '';
    return [lead, body, files].filter(Boolean).join(' ');
}
function ttsListens(message) {
    if (!message.guild || !message.content)
        return false;
    const s = exports.sessions.get(message.guild.id), cfg = (0, ttsSettings_1.panelConfig)(message.guild.id), vc = message.member?.voice?.channelId;
    if (!s)
        return !!cfg?.automatic && cfg.channelId === message.channelId && !!vc;
    return s.textChannelId === message.channelId && ((0, ttsOptions_1.ttsOptions)(message.guild.id).outsideVoice || vc === s.voiceChannelId);
}
async function readAutomatic(message) {
    if (!message.guild || message.author.id === message.client?.user?.id)
        return;
    const opts = (0, ttsOptions_1.ttsOptions)(message.guild.id);
    const other = !!message.webhookId || message.author.bot;
    if (message.webhookId ? !opts.readWebhooks : message.author.bot && !opts.readBots)
        return;
    const session = exports.sessions.get(message.guild.id) ?? (other ? undefined : await autoJoin(message));
    if (!session || session.textChannelId !== message.channelId)
        return;
    if (!other && !opts.outsideVoice) {
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (member?.voice.channelId !== session.voiceChannelId)
            return;
    }
    try {
        const text = await speechFor(message, session, opts);
        if (!text)
            return;
        session.enqueue(text, message.channelId, message.author.id);
        if (!other)
            (0, featureUsage_1.countUse)(message.guild.id, 'tts', message.author.id);
        session.lastSpeaker = message.author.id;
        const cfg = (0, ttsSettings_1.panelConfig)(message.guild.id);
        if (!other && cfg?.clearChat) {
            if (cfg.clearDelay && cfg.clearDelay > 0) {
                try {
                    (0, autoDelete_1.scheduleTtsDeletion)(message, cfg.clearDelay);
                }
                catch {
                    session.warning = '채팅 삭제 예약에 실패했어요.';
                    changed(message.guild.id);
                }
            }
            else {
                try {
                    (0, serverLog_1.quietDelete)(message.id);
                    await message.delete();
                }
                catch {
                    session.warning = '채팅을 삭제하지 못했습니다. 봇의 메시지 관리 권한을 확인해주세요.';
                    changed(message.guild.id);
                }
            }
        }
    }
    catch (error) {
        if (error instanceof profanity_1.ProfanityError && !other)
            await notice(message, error.message);
    }
}
function announceVoiceEvents(old, state) {
    const session = exports.sessions.get(state.guild.id);
    const me = state.client.user?.id;
    if (!session || !me || state.id === me)
        return;
    const member = state.member ?? old.member;
    if (!member)
        return;
    const opts = (0, ttsOptions_1.ttsOptions)(state.guild.id), vc = session.voiceChannelId, bot = member.user.bot;
    const name = nameOf(member.user, member, opts);
    let text = '';
    if (old.channelId !== vc && state.channelId === vc) {
        if (bot ? opts.notifyBotJoin : opts.notifyJoin)
            text = `${name}님이 들어왔어요.`;
    }
    else if (old.channelId === vc && state.channelId !== vc) {
        if (bot ? opts.notifyBotLeave : opts.notifyLeave)
            text = `${name}님이 나갔어요.`;
    }
    else if (state.channelId === vc && !bot) {
        if (opts.notifyScreen && !!old.streaming !== !!state.streaming)
            text = `${name}님이 화면 공유를 ${state.streaming ? '시작했어요' : '끝냈어요'}.`;
        else if (opts.notifyCamera && !!old.selfVideo !== !!state.selfVideo)
            text = `${name}님이 카메라를 ${state.selfVideo ? '켰어요' : '껐어요'}.`;
    }
    if (!text)
        return;
    try {
        session.enqueue(text, (0, ttsSettings_1.panelConfig)(state.guild.id)?.channelId || session.textChannelId || '', me);
    }
    catch { }
}
const lastNotice = new Map();
async function notice(message, text) {
    const key = `${message.guildId}:${message.author.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 10000)
        return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000)
        for (const [k, at] of lastNotice)
            if (at < now - 10000)
                lastNotice.delete(k);
    const notice = await message.reply({ content: text, allowedMentions: { repliedUser: true, parse: [] } }).catch(() => null);
    if (notice) {
        const t = setTimeout(() => { void notice.delete().catch(() => { }); }, 6000);
        t.unref();
    }
}
function checkVoiceMembers(_old, state) {
    const session = exports.sessions.get(state.guild.id);
    if (!session)
        return;
    if (state.id === state.client.user?.id && state.channelId !== session.voiceChannelId) {
        session.destroy();
        return;
    }
    const channel = state.guild.channels.cache.get(session.voiceChannelId);
    if (!channel || channel.type !== discord_js_1.ChannelType.GuildVoice || !channel.members.some(m => !m.user.bot))
        session.leave();
}
