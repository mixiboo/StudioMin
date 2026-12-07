"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessions = exports.TtsSession = exports.ttsEvents = void 0;
exports.joinTts = joinTts;
exports.readAutomatic = readAutomatic;
exports.checkVoiceMembers = checkVoiceMembers;
const voice_1 = require("@discordjs/voice");
const discord_js_1 = require("discord.js");
const speech_1 = require("./speech");
const audio_1 = require("./audio");
const node_events_1 = require("node:events");
const ttsSettings_1 = require("./ttsSettings");
const profanity_1 = require("./profanity");
const ttsDictionary_1 = require("./ttsDictionary");
exports.ttsEvents = new node_events_1.EventEmitter();
function changed(guildId) { exports.ttsEvents.emit('changed', guildId); }
class TtsSession {
    constructor(guild, connection, voiceChannelId) {
        this.guild = guild;
        this.connection = connection;
        this.voiceChannelId = voiceChannelId;
        this.player = (0, voice_1.createAudioPlayer)({ behaviors: { noSubscriber: voice_1.NoSubscriberBehavior.Stop } });
        this.queue = [];
        this.voice = '선히';
        this.phase = '대기';
        this.speaking = false;
        this.working = false;
        this.revision = 0;
        this.closed = false;
        connection.subscribe(this.player);
        this.player.on('error', () => { });
        connection.on(voice_1.VoiceConnectionStatus.Disconnected, () => this.destroy());
        connection.on('error', () => this.destroy());
        this.idleTimer = setTimeout(() => this.idleCheck(), 10 * 60000);
        this.idleTimer.unref();
    }
    idleCheck() {
        if (this.music?.active) {
            this.idleTimer.refresh();
            return;
        }
        this.destroy();
    }
    enqueue(text, channelId, userId) {
        text = (0, speech_1.cleanText)(text);
        if (!text)
            throw new Error('읽을 수 있는 글자가 없습니다.');
        if ((0, profanity_1.findProfanity)(text, this.guild.id))
            throw new profanity_1.ProfanityError();
        if ((0, ttsDictionary_1.isExcluded)(this.guild.id, userId))
            throw new Error('관리자가 이 서버에서 내 글 읽기를 꺼 두었어요.');
        text = (0, ttsDictionary_1.applyDictionary)(this.guild.id, text).slice(0, 300);
        if (this.closed)
            throw new Error('음성 연결이 종료되었습니다. 다시 입장해주세요.');
        if (this.queue.length >= 20)
            throw new Error('대기열이 가득 찼습니다. 잠시 후 시도해주세요.');
        this.idleTimer.refresh();
        const settings = (0, ttsSettings_1.personal)(this.guild.id, userId);
        if (!settings.enabled)
            throw new Error('내 읽기가 꺼져 있습니다. 개인 설정에서 켜주세요.');
        (0, ttsSettings_1.recordMessage)(this.guild.id, userId, text);
        this.queue.push({ text, channelId, userId, settings });
        this.warning = undefined;
        changed(this.guild.id);
        void this.pump();
    }
    stop(clear = true) {
        this.revision++;
        if (clear)
            this.queue.length = 0;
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
        clearTimeout(this.idleTimer);
        this.music?.destroy();
        this.music = undefined;
        if (exports.sessions.get(this.guild.id) === this)
            exports.sessions.delete(this.guild.id);
        if (this.connection.state.status !== voice_1.VoiceConnectionStatus.Destroyed)
            this.connection.destroy();
        changed(this.guild.id);
    }
    async pump() {
        if (this.working || this.closed)
            return;
        this.working = true;
        try {
            while (this.queue.length && !this.closed) {
                const item = this.queue.shift();
                const revision = this.revision;
                this.current = item;
                this.phase = '음성 생성 중';
                changed(this.guild.id);
                try {
                    const audio = await (0, speech_1.synthesize)(item.text, item.settings.preset, item.settings.speed, item.settings.pitch);
                    if (revision !== this.revision || this.closed)
                        continue;
                    if (!this.speaking) {
                        this.speaking = true;
                        this.connection.subscribe(this.player);
                    }
                    this.player.play((0, audio_1.speechResource)(audio, (0, ttsSettings_1.presetById)(item.settings.preset).robot, item.settings.volume));
                    this.phase = '재생 중';
                    changed(this.guild.id);
                    await (0, voice_1.entersState)(this.player, voice_1.AudioPlayerStatus.Playing, 10000);
                    await (0, voice_1.entersState)(this.player, voice_1.AudioPlayerStatus.Idle, 11 * 60000);
                }
                catch {
                    if (revision !== this.revision || this.closed)
                        continue;
                    this.player.stop(true);
                    if ((0, ttsSettings_1.panelConfig)(this.guild.id)?.channelId === item.channelId) {
                        this.warning = '음성 생성·재생 실패: 잠시 후 다시 시도해주세요.';
                        changed(this.guild.id);
                        continue;
                    }
                    const channel = this.guild.channels.cache.get(item.channelId);
                    if (channel?.isTextBased() && 'send' in channel) {
                        await channel.send({ content: '⚠️ 음성을 생성하거나 재생하지 못했습니다. 무료 음성 서비스 연결 또는 봇의 발언 권한을 확인해주세요.', allowedMentions: { parse: [] } }).catch(() => { });
                    }
                }
                finally {
                    this.current = undefined;
                    this.phase = '대기';
                    changed(this.guild.id);
                }
            }
        }
        finally {
            this.working = false;
            if (this.speaking) {
                this.speaking = false;
                if (!this.closed)
                    this.music?.onSpeechEnd();
            }
        }
    }
}
exports.TtsSession = TtsSession;
exports.sessions = new Map();
const joining = new Set();
async function joinTts(guild, channelId) {
    if (joining.has(guild.id))
        throw new Error('이미 음성 채널에 연결하고 있습니다. 잠시 후 시도해주세요.');
    const old = exports.sessions.get(guild.id);
    if (old) {
        if (old.voiceChannelId !== channelId)
            throw new Error('이미 다른 음성 채널에서 사용 중입니다. 먼저 퇴장해주세요.');
        return old;
    }
    joining.add(guild.id);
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
    catch {
        if (connection && connection.state.status !== voice_1.VoiceConnectionStatus.Destroyed)
            connection.destroy();
        throw new Error('음성 채널에 연결하지 못했습니다. 연결·말하기 권한과 호스팅의 UDP 지원을 확인해주세요.');
    }
    finally {
        joining.delete(guild.id);
    }
}
async function readAutomatic(message) {
    if (!message.guild || message.author.bot || message.webhookId)
        return;
    const session = exports.sessions.get(message.guild.id);
    if (!session || session.textChannelId !== message.channelId)
        return;
    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member?.voice.channelId !== session.voiceChannelId)
        return;
    const prefs = (0, ttsSettings_1.personal)(message.guild.id, message.author.id);
    try {
        session.enqueue(prefs.announce ? `${message.member?.displayName || message.author.username} 님, ${message.content}` : message.content, message.channelId, message.author.id);
        if ((0, ttsSettings_1.panelConfig)(message.guild.id)?.clearChat) {
            try {
                await message.delete();
            }
            catch {
                session.warning = '채팅을 삭제하지 못했습니다. 봇의 메시지 관리 권한을 확인해주세요.';
                changed(message.guild.id);
            }
        }
    }
    catch (error) {
        if (error instanceof profanity_1.ProfanityError)
            await noticeProfanity(message, error.message);
    }
}
const lastNotice = new Map();
async function noticeProfanity(message, text) {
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
        session.destroy();
}
