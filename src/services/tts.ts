import { countUse } from './featureUsage';
import { perkOpen } from './voteUnlock';
import { AudioPlayerStatus, VoiceConnectionStatus, NoSubscriberBehavior, createAudioPlayer, entersState, joinVoiceChannel, type VoiceConnection } from '@discordjs/voice';
import { quietDelete } from './serverLog';
import { ChannelType, MessageReferenceType, MessageType, PermissionFlagsBits, type Guild, type GuildMember, type Message, type User, type VoiceState } from 'discord.js';
import { cleanText, synthesize, type SpeechTicket, type VoiceName } from './speech';
import { speechResource } from './audio';
import type { Sound } from './voiceEffects';
import { EventEmitter } from 'node:events';
import { addEnding, personal, panelConfig, pickVoice, recordMessage, soundOf, type Personal } from './ttsSettings';
import { findProfanity, ProfanityError, PROFANITY_SPOKEN } from './profanity';
import { isExcluded } from './ttsDictionary';
import { prepareReading, symbolsFor } from './ttsReading';
import { ttsOptions, type TtsOptions } from './ttsOptions';
import { pageTitle } from './linkTitle';
import { scheduleTtsDeletion } from './autoDelete';
export const ttsEvents = new EventEmitter();
function changed(guildId:string){ttsEvents.emit('changed',guildId);}

// 공개 서버 도배 방지: 유저당 30초 10회, 서버당 60초 40회 제한
const TTS_USER_WINDOW = 30_000, TTS_USER_MAX = 10;
const TTS_GUILD_WINDOW = 60_000, TTS_GUILD_MAX = 40;
const userHits = new Map<string, number[]>();
const guildHits = new Map<string, number[]>();
export function checkTtsRateLimit(guildId: string, userId: string, now = Date.now()): void {
    const uKey = `${guildId}:${userId}`;
    const uList = (userHits.get(uKey) ?? []).filter(t => now - t < TTS_USER_WINDOW);
    if (uList.length >= TTS_USER_MAX) throw new Error('TTS를 너무 빠르게 요청했어요. 잠시 뒤 다시 말해 주세요.');
    const gList = (guildHits.get(guildId) ?? []).filter(t => now - t < TTS_GUILD_WINDOW);
    if (gList.length >= TTS_GUILD_MAX) throw new Error('이 서버의 TTS 요청이 잠시 많아졌어요. 조금 뒤 다시 말해 주세요.');
    uList.push(now); gList.push(now);
    if (userHits.size > 5000) userHits.clear();
    if (guildHits.size > 2000) guildHits.clear();
    userHits.set(uKey, uList);
    guildHits.set(guildId, gList);
}
export function resetTtsRateLimits(): void { userHits.clear(); guildHits.clear(); }

/** 읽는 동안 미리 만들어 둘 글 수 */
const AHEAD = 2;
type Making = { ticket: SpeechTicket; audio: Promise<Buffer>; failed: boolean };

export type SpeakResult = 'done' | 'failed' | 'stopped';
export type Item = { text: string; channelId: string; userId: string; settings: Personal;
    /** 원격 말하기처럼 진행 상황을 알아야 할 때만 써요. */
    onState?: (state: 'speaking' | SpeakResult) => void };
/** 원격 말하기로 옮겨 왔을 때 돌아갈 곳 */
export type VoiceSpot = { channelId: string; textChannelId?: string };
export class TtsSession {
    // 음성 연결이 잠깐 재연결되는 동안 재생을 끊지 않고 멈춰 두었다가 이어서 재생합니다.
    readonly player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    readonly queue: Item[] = [];
    voice: VoiceName = '선히';
    textChannelId?: string;
    current?: Item;
    phase: '대기'|'음성 생성 중'|'재생 중' = '대기';
    warning?: string;
    /** TTS가 연결을 쓰고 있는 동안 true */
    speaking = false;
    /** 마지막으로 읽은 글쓴이 (이름 읽기용) */
    lastSpeaker?: string;
    /** 원격 말하기 때문에 잠깐 들어온 연결이에요. 다 말하면 나가고, 그사이 누가 TTS를 쓰면 false가 되어 계속 머물러요. */
    visiting = false;
    /** 잠깐 옮겨 온 것이면 말한 뒤 돌아갈 채널 */
    returnTo?: VoiceSpot;
    private working = false;
    /** 만들고 있거나 미리 만들어 둔 음성 */
    private readonly making = new Map<Item, Making>();
    private revision = 0;
    private closed = false;

    constructor(readonly guild: Guild, readonly connection: VoiceConnection, readonly voiceChannelId: string) {
        connection.subscribe(this.player);
        this.player.on('error', () => { /* 재생 대기 Promise가 오류를 처리합니다. */ });
        connection.on(VoiceConnectionStatus.Disconnected, () => { void this.recover(); });
        connection.on('error', error => { console.warn(`[TTS] ${guild.id} 음성 연결 오류:`, errorText(error)); });
    }

    /** 끊김 직후 5초 안에 디스코드가 다시 연결해 주면 그대로 유지하고, 아니면 퇴장합니다. */
    private async recover(): Promise<void> {
        try {
            await Promise.race([
                entersState(this.connection, VoiceConnectionStatus.Signalling, 5000),
                entersState(this.connection, VoiceConnectionStatus.Connecting, 5000),
            ]);
        } catch {
            if (!this.closed) console.warn(`[TTS] ${this.guild.id} 음성 연결이 끊겨 다시 붙지 않아 퇴장합니다.`);
            this.destroy();
        }
    }

    /** 연결이 준비될 때까지 기다린 뒤 한 번 재생하고 끝날 때까지 기다립니다. */
    private async playOnce(audio: Buffer, sound: Sound, volume: number): Promise<void> {
        if (this.connection.state.status !== VoiceConnectionStatus.Ready) await entersState(this.connection, VoiceConnectionStatus.Ready, 15000);
        // 24kHz 모노 Opus를 48kHz 스테레오로 디코딩·재인코딩합니다.
        if (!this.speaking) { this.speaking = true; this.connection.subscribe(this.player); }
        this.player.play(speechResource(audio, sound, volume));
        this.phase='재생 중';changed(this.guild.id);
        await entersState(this.player, AudioPlayerStatus.Playing, 15000);
        await entersState(this.player, AudioPlayerStatus.Idle, 11*60_000);
    }


    enqueue(text: string, channelId: string, userId: string): void {
        const said = prepareReading(this.guild.id, text);
        text = said.text;
        if (!text) throw new Error('읽을 수 있는 글자가 없습니다.');
        if (isExcluded(this.guild.id, userId)) throw new Error('관리자가 이 서버에서 내 글 읽기를 꺼 두었어요.');
        if (userId !== this.guild.client?.user?.id) checkTtsRateLimit(this.guild.id, userId);
        // 욕설 필터(욕설 읽기 금지)가 켜져 있으면 글은 읽지 않고 안내만 소리 내어 말해요.
        // 서버 설정에서 안내 말하기를 끄면 예전처럼 조용히 건너뛰어요.
        const settings=pickVoice(personal(this.guild.id,userId),Math.random,perkOpen('voice',this.guild.id,userId));
        const spoken = addEnding(said.reading.slice(0, settings.readMax), settings.ending);
        // 말끝을 붙여서 욕이 되는 경우도 걸러요.
        const swear = !!findProfanity(text, this.guild.id) || !!findProfanity(said.reading, this.guild.id) || (!!settings.ending && !!findProfanity(spoken, this.guild.id));
        if (swear && !ttsOptions(this.guild.id).profanityNotice) throw new ProfanityError();
        text = swear ? PROFANITY_SPOKEN : spoken;
        this.assertOpen();
        if(!settings.enabled)throw new Error('내 읽기가 꺼져 있습니다. 개인 설정에서 켜주세요.');
        recordMessage(this.guild.id,userId,text);
        if (userId !== this.guild.client?.user?.id) this.visiting = false; // 입장 알림처럼 봇이 스스로 하는 말은 빼요
        this.add({ text, channelId, userId, settings });
    }

    private assertOpen(): void {
        if (this.closed) throw new Error('음성 연결이 종료되었습니다. 다시 입장해주세요.');
        if (this.queue.length >= 20) throw new Error('대기열이 가득 찼습니다. 잠시 후 시도해주세요.');
    }

    /** 이미 확인을 마친 문장을 대기열 맨 뒤에 넣어요. */
    add(item: Item): void {
        this.assertOpen();
        this.queue.push(item);
        this.warning=undefined;
        changed(this.guild.id);
        if (this.working) this.prepareNext();
        void this.pump();
    }

    private make(item: Item, urgent: boolean): Making {
        const { preset, speed, pitch } = item.settings;
        const ticket = { urgent, cancelled: false };
        const making: Making = { ticket, failed: false, audio: synthesize(item.text, preset, speed, pitch, perkOpen('voice', this.guild.id, item.userId), ticket) };
        making.audio.catch(() => { making.failed = true; }); // 미리 만들기가 실패하면 차례가 왔을 때 다시 만들어요
        this.making.set(item, making);
        return making;
    }

    /** 다음에 읽을 글 몇 개를 미리 만들어서 글 사이가 비지 않게 해요. */
    private prepareNext(): void {
        for (const item of this.queue.slice(0, AHEAD)) if (!this.making.has(item)) this.make(item, false);
    }

    /** 지금 읽을 글의 음성. 미리 만들던 것이면 맨 앞으로 당겨요. */
    private audioFor(item: Item): Promise<Buffer> {
        const ready = this.making.get(item);
        if (!ready || ready.failed) return this.make(item, true).audio;
        ready.ticket.urgent = true;
        return ready.audio;
    }

    /** 읽지 않을 글이에요. 아직 만들기 전이면 만들지 않아요. */
    private drop(item: Item): void {
        const making = this.making.get(item);
        if (making) making.ticket.cancelled = true;
        this.making.delete(item);
        item.onState?.('stopped');
    }

    /** 조건에 맞는 문장을 대기열에서 빼고, 지금 읽는 중이면 멈춰요. */
    remove(match: (item: Item) => boolean): void {
        for (let n = this.queue.length - 1; n >= 0; n--) if (match(this.queue[n])) this.drop(this.queue.splice(n, 1)[0]);
        if (this.current && match(this.current)) this.stop(false);
        else { if (this.working) this.prepareNext(); changed(this.guild.id); }
    }

    stop(clear = true): void {
        this.revision++;
        if (clear) for (const item of this.queue.splice(0)) this.drop(item);
        const now = this.current && this.making.get(this.current);
        if (now) now.ticket.cancelled = true;
        this.player.stop(true);
        this.current=undefined;this.phase='대기';changed(this.guild.id);
    }

    destroy(): void {
        if (this.closed) return;
        this.closed = true;
        this.stop();
        if (sessions.get(this.guild.id) === this) sessions.delete(this.guild.id);
        if (this.connection.state.status !== VoiceConnectionStatus.Destroyed) this.connection.destroy();
        changed(this.guild.id);
    }

    /** 볼일이 끝났거나 방이 비어서 나가요. 원격 말하기로 잠깐 옮겨 온 것이면 원래 채널로 돌아가요. */
    leave(): void {
        const back = this.visiting ? this.returnTo : undefined;
        this.destroy();
        if (back) void goBack(this.guild, back);
    }

    private async pump(): Promise<void> {
        if (this.working || this.closed) return;
        this.working = true;
        try {
            while (!this.closed) {
                if (!this.queue.length) {
                    // 잠깐 들어온 연결은 말끝이 잘리지 않게 조금 기다렸다가 나가요.
                    if (this.visiting) await new Promise(resolve => setTimeout(resolve, VISIT_TAIL_MS));
                    if (this.queue.length && !this.closed) continue;
                    if (this.visiting && !this.closed) this.leave();
                    break;
                }
                const item = this.queue.shift()!;
                const revision = this.revision;
                let result: SpeakResult = 'stopped';
                this.current=item;this.phase='음성 생성 중';item.onState?.('speaking');changed(this.guild.id);
                let stage = '음성 생성';
                try {
                    const making = this.audioFor(item);
                    this.prepareNext();
                    const audio = await making;
                    if (revision !== this.revision || this.closed) continue;
                    stage = '재생';
                    const sound = soundOf(item.settings);
                    try { await this.playOnce(audio, sound, item.settings.volume); }
                    catch (error) {
                        if (revision !== this.revision || this.closed) continue;
                        // 재생이 시작되지 않았으면 같은 음성으로 한 번 더 시도합니다.
                        console.warn(`[TTS] ${this.guild.id} 재생 실패, 다시 시도합니다:`, errorText(error));
                        this.player.stop(true);
                        await this.playOnce(audio, sound, item.settings.volume);
                    }
                    if (revision === this.revision && !this.closed) result = 'done';
                } catch (error) {
                    if (revision !== this.revision || this.closed) continue;
                    result = 'failed';
                    console.warn(`[TTS] ${this.guild.id} ${stage} 실패 (연결 상태: ${this.connection.state.status}):`, errorText(error));
                    this.player.stop(true);
                    if(panelConfig(this.guild.id)?.channelId===item.channelId){this.warning=`${stage}에 실패했어요. 잠시 후 다시 시도해주세요.`;changed(this.guild.id);continue;}
                    const channel = this.guild.channels.cache.get(item.channelId);
                    if (channel?.isTextBased() && 'send' in channel) {
                        await channel.send({ content: '⚠️ 음성을 생성하거나 재생하지 못했습니다. 무료 음성 서비스 연결 또는 봇의 발언 권한을 확인해주세요.', allowedMentions: { parse: [] } }).catch(() => {});
                    }
                } finally {this.making.delete(item);this.current=undefined;this.phase='대기';item.onState?.(result);changed(this.guild.id);}
            }
        } finally {
            this.working = false;
            this.speaking = false;
        }
    }
}

export const sessions = new Map<string, TtsSession>();
const joining = new Map<string, { channelId: string; visiting: boolean; task: Promise<TtsSession> }>();
const VISIT_TAIL_MS = 700;
export const SPEAK_PERMS = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak];

function errorText(error: unknown): string { return error instanceof Error ? error.message : String(error); }

/** visiting: 원격 말하기처럼 할 말만 하고 나갈 입장이면 true */
export async function joinTts(guild: Guild, channelId: string, visiting = false): Promise<TtsSession> {
    const pending = joining.get(guild.id);
    if (pending) {
        // 동시에 들어온 요청은 같은 입장 작업을 함께 기다립니다.
        if (pending.channelId === channelId) { if (!visiting) pending.visiting = false; return pending.task; }
        throw new Error('이미 음성 채널에 연결하고 있습니다. 잠시 후 시도해주세요.');
    }
    const old = sessions.get(guild.id);
    if (old) {
        if (old.voiceChannelId !== channelId) throw new Error('이미 다른 음성 채널에서 사용 중입니다. 먼저 퇴장해주세요.');
        if (!visiting) old.visiting = false;
        return old;
    }
    const entry = { channelId, visiting, task: connect(guild, channelId).then(session => { session.visiting = entry.visiting; return session; }) };
    joining.set(guild.id, entry);
    try { return await entry.task; } finally { joining.delete(guild.id); }
}

/** 원격 말하기 전에 있던 채널로 돌아가요. 그사이 방이 비었거나 다른 곳에서 부르면 돌아가지 않아요. */
export async function goBack(guild: Guild, spot: VoiceSpot): Promise<void> {
    const channel = guild.channels.cache.get(spot.channelId);
    if (!channel || channel.type !== ChannelType.GuildVoice || !channel.members.some(m => !m.user.bot)) return;
    try { (await joinTts(guild, spot.channelId)).textChannelId = spot.textChannelId; }
    catch (error) { console.warn(`[TTS] ${guild.id} 원래 음성 채널로 돌아가지 못했습니다:`, errorText(error)); }
}

async function connect(guild: Guild, channelId: string): Promise<TtsSession> {
    let connection: VoiceConnection | undefined;
    try {
        connection = joinVoiceChannel({ guildId: guild.id, channelId, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
        await entersState(connection, VoiceConnectionStatus.Ready, 20000);
        const session = new TtsSession(guild, connection, channelId);
        const cfg=panelConfig(guild.id);if(cfg?.automatic)session.textChannelId=cfg.channelId;
        sessions.set(guild.id, session);
        changed(guild.id);
        return session;
    } catch (error) {
        console.warn(`[TTS] ${guild.id} 음성 채널 입장 실패:`, errorText(error));
        if (connection && connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
        throw new Error('음성 채널에 연결하지 못했습니다. 연결·말하기 권한과 호스팅의 UDP 지원을 확인해주세요.');
    }
}

/** TTS 전용 채널에 글을 쓰면, 봇이 아직 음성 채널에 없을 때 작성자가 있는 음성 채널로 자동 입장합니다. */
async function autoJoin(message: Message & { guild: Guild }): Promise<TtsSession | undefined> {
    const cfg = panelConfig(message.guild.id);
    if (!cfg?.automatic || cfg.channelId !== message.channelId) return;
    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    const channel = member?.voice.channel;
    if (!channel || channel.type !== ChannelType.GuildVoice) return;
    const me = await message.guild.members.fetchMe().catch(() => null);
    if (!me || !channel.permissionsFor(me).has(SPEAK_PERMS)) {
        await notice(message, `<#${channel.id}>에 들어갈 권한이 없어요. 봇에 채널 보기·연결·말하기 권한을 주세요.`);
        return;
    }
    try { return await joinTts(message.guild, channel.id); }
    catch (error) { await notice(message, errorText(error)); return; }
}

/** 미리듣기(테스트 음성) 문구. name은 누른 사람의 서버 닉네임. */
export function testVoiceText(name: string): string {
    return `안녕하세요 민쭌봇입니다. 볼륨이 적당한가요? 적당하지 않다면 지금 조절해보세요. ${name.trim() || '누군가'}님이 테스트 음성을 재생했습니다.`;
}

function nameOf(user: User, member: GuildMember | null | undefined, opts: TtsOptions): string {
    if (opts.useDiscordName) return user.globalName || user.username;
    return member?.displayName || user.globalName || user.username;
}

/** 링크를 페이지 제목으로 바꾸고(설정 시), 가린 글을 처리합니다. */
async function bodyText(content: string, opts: TtsOptions): Promise<string> {
    let text = opts.spoilers ? content : content.replace(/\|\|[\s\S]*?\|\|/g, ' ');
    if (opts.linkTitles) {
        const links = [...new Set(text.match(/https?:\/\/\S+/gi) || [])].slice(0, 2);
        for (const link of links) {
            const title = await pageTitle(link.replace(/[)>\]]+$/, ''));
            text = text.split(link).join(title ? ` ${title.replace(/https?:\/\/\S+/gi, '')} 링크 ` : ' 링크 ');
        }
    }
    return text;
}

function attachmentNotice(message: Message): string {
    const files = [...(message.attachments?.values() ?? [])];
    const parts: string[] = [];
    const count = (n: number, unit: string) => n > 1 ? ` ${n}${unit}` : '';
    const images = files.filter(f => f.contentType?.startsWith('image/')).length;
    const videos = files.filter(f => f.contentType?.startsWith('video/')).length;
    const audios = files.filter(f => f.contentType?.startsWith('audio/')).length;
    const others = files.length - images - videos - audios;
    if (images) parts.push(`사진${count(images, '장')}`);
    if (videos) parts.push(`동영상${count(videos, '개')}`);
    if (audios) parts.push(`음성 파일${count(audios, '개')}`);
    if (others) parts.push(`파일${count(others, '개')}`);
    if (message.stickers?.size) parts.push('스티커');
    return parts.length ? `${parts.join(', ')}을 보냈어요.` : '';
}

/** 메시지를 읽을 문장으로 만듭니다. 읽을 것이 없으면 빈 문자열을 돌려줍니다. */
export async function speechFor(message: Message & { guild: Guild }, session: { lastSpeaker?: string }, opts = ttsOptions(message.guild.id)): Promise<string> {
    const member = message.member ?? message.guild.members.cache?.get(message.author.id);
    const other = !!message.webhookId || message.author.bot;
    const speaker = message.webhookId ? message.author.username : nameOf(message.author, member, opts);
    const prefs = personal(message.guild.id, message.author.id);
    let lead = '', content = message.content || '';

    const forwarded = message.reference?.type === MessageReferenceType.Forward;
    if (forwarded) {
        content = message.messageSnapshots?.values().next().value?.content || content;
        if (opts.forwards) lead = `${speaker}님이 메시지를 전달했어요.`;
    } else if (message.type === MessageType.Reply && opts.replies) {
        const target = message.mentions?.repliedUser;
        if (target) lead = `${speaker}님이 ${nameOf(target, message.guild.members.cache?.get(target.id), opts)}님에게 답장을 보냈어요.`;
    }
    if (!lead && (prefs.announce || (other && opts.botName) || (opts.speakerName && session.lastSpeaker !== message.author.id))) lead = `${speaker} 님,`;

    let body = (await bodyText(content, opts)).trim();
    if (opts.slang) body = symbolsFor(message.guild.id, body); // 앞에 이름이 붙으면 기호만 있는 글인지 알 수 없어서 여기서 바꿔요
    const files = opts.attachments ? attachmentNotice(message) : '';
    if (!cleanText(body) && !files) return '';
    return [lead, body, files].filter(Boolean).join(' ');
}

/** 이 글이 TTS로 읽을 자리에 있나요? 약관에 동의하지 않은 사람에게 안내할지 정할 때 써요. */
export function ttsListens(message: Message): boolean {
    if (!message.guild || !message.content) return false;
    const s = sessions.get(message.guild.id), cfg = panelConfig(message.guild.id), vc = message.member?.voice?.channelId;
    if (!s) return !!cfg?.automatic && cfg.channelId === message.channelId && !!vc;
    return s.textChannelId === message.channelId && (ttsOptions(message.guild.id).outsideVoice || vc === s.voiceChannelId);
}

export async function readAutomatic(message: Message): Promise<void> {
    if (!message.guild || message.author.id === message.client?.user?.id) return;
    const opts = ttsOptions(message.guild.id);
    const other = !!message.webhookId || message.author.bot;
    if (message.webhookId ? !opts.readWebhooks : message.author.bot && !opts.readBots) return;
    const session = sessions.get(message.guild.id) ?? (other ? undefined : await autoJoin(message as Message & { guild: Guild }));
    if (!session || session.textChannelId !== message.channelId) return;
    if (!other && !opts.outsideVoice) {
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (member?.voice.channelId !== session.voiceChannelId) return;
    }
    try {
        const text = await speechFor(message as Message & { guild: Guild }, session, opts);
        if (!text) return;
        session.enqueue(text, message.channelId, message.author.id);
        if (!other) countUse(message.guild.id, 'tts', message.author.id);
        session.lastSpeaker = message.author.id;
        const cfg=panelConfig(message.guild.id);
        if(!other&&cfg?.clearChat){
            if(cfg.clearDelay&&cfg.clearDelay>0){
                try{scheduleTtsDeletion(message,cfg.clearDelay);}catch{session.warning='채팅 삭제 예약에 실패했어요.';changed(message.guild.id);}
            }else{
                try {quietDelete(message.id);await message.delete();}catch{session.warning='채팅을 삭제하지 못했습니다. 봇의 메시지 관리 권한을 확인해주세요.';changed(message.guild.id);}
            }
        }
    }
    catch (error) {
        // 욕설은 보낸 사람에게 잠깐 안내하고, 나머지(빈 메시지·대기열 초과)는 조용히 무시합니다.
        if (error instanceof ProfanityError && !other) await notice(message, error.message);
    }
}

/** 봇이 있는 음성 채널에서 생긴 일(들어옴·나감·화면 공유·카메라)을 읽어 줍니다. */
export function announceVoiceEvents(old: VoiceState, state: VoiceState): void {
    const session = sessions.get(state.guild.id);
    const me = state.client.user?.id;
    if (!session || !me || state.id === me) return;
    const member = state.member ?? old.member;
    if (!member) return;
    const opts = ttsOptions(state.guild.id), vc = session.voiceChannelId, bot = member.user.bot;
    const name = nameOf(member.user, member, opts);
    let text = '';
    if (old.channelId !== vc && state.channelId === vc) { if (bot ? opts.notifyBotJoin : opts.notifyJoin) text = `${name}님이 들어왔어요.`; }
    else if (old.channelId === vc && state.channelId !== vc) { if (bot ? opts.notifyBotLeave : opts.notifyLeave) text = `${name}님이 나갔어요.`; }
    else if (state.channelId === vc && !bot) {
        if (opts.notifyScreen && !!old.streaming !== !!state.streaming) text = `${name}님이 화면 공유를 ${state.streaming ? '시작했어요' : '끝냈어요'}.`;
        else if (opts.notifyCamera && !!old.selfVideo !== !!state.selfVideo) text = `${name}님이 카메라를 ${state.selfVideo ? '켰어요' : '껐어요'}.`;
    }
    if (!text) return;
    try { session.enqueue(text, panelConfig(state.guild.id)?.channelId || session.textChannelId || '', me); } catch { /* 대기열이 가득 찼으면 알림은 건너뜁니다. */ }
}

const lastNotice = new Map<string, number>();
async function notice(message: Message, text: string): Promise<void> {
    const key = `${message.guildId}:${message.author.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 10_000) return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000) for (const [k, at] of lastNotice) if (at < now - 10_000) lastNotice.delete(k);
    const notice = await message.reply({ content: text, allowedMentions: { repliedUser: true, parse: [] } }).catch(() => null);
    if (notice) { const t = setTimeout(() => { void notice.delete().catch(() => {}); }, 6000); t.unref(); }
}

/** 시간 제한 없이 머물다가, 봇 말고 사람이 음성 채널에서 모두 나가면 퇴장합니다. */
export function checkVoiceMembers(_old: VoiceState, state: VoiceState): void {
    const session = sessions.get(state.guild.id);
    if (!session) return;
    if (state.id === state.client.user?.id && state.channelId !== session.voiceChannelId) { session.destroy(); return; }
    const channel = state.guild.channels.cache.get(session.voiceChannelId);
    if (!channel || channel.type !== ChannelType.GuildVoice || !channel.members.some(m => !m.user.bot)) session.leave();
}
