import { AudioPlayerStatus, VoiceConnectionStatus, NoSubscriberBehavior, createAudioPlayer, entersState, joinVoiceChannel, type VoiceConnection } from '@discordjs/voice';
import { ChannelType, type Guild, type Message, type VoiceState } from 'discord.js';
import { cleanText, synthesize, type VoiceName } from './speech';
import { speechResource } from './audio';
import { EventEmitter } from 'node:events';
import { personal, panelConfig, presetById, recordMessage, type Personal } from './ttsSettings';
import { findProfanity, ProfanityError } from './profanity';
import { applyDictionary, isExcluded } from './ttsDictionary';
export const ttsEvents = new EventEmitter();
function changed(guildId:string){ttsEvents.emit('changed',guildId);}

type Item = { text: string; channelId: string; userId: string; settings: Personal };
/** 같은 음성 연결을 함께 쓰는 음악 재생기입니다. TTS가 읽는 동안에는 음악이 잠깐 멈춥니다. */
export interface SharedAudio { readonly active: boolean; onSpeechEnd(): void; destroy(): void }
export class TtsSession {
    readonly player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Stop } });
    readonly queue: Item[] = [];
    voice: VoiceName = '선히';
    textChannelId?: string;
    current?: Item;
    phase: '대기'|'음성 생성 중'|'재생 중' = '대기';
    warning?: string;
    /** TTS가 연결을 쓰고 있는 동안 true */
    speaking = false;
    music?: SharedAudio;
    private working = false;
    private revision = 0;
    private closed = false;
    private idleTimer: NodeJS.Timeout;

    constructor(readonly guild: Guild, readonly connection: VoiceConnection, readonly voiceChannelId: string) {
        connection.subscribe(this.player);
        this.player.on('error', () => { /* 재생 대기 Promise가 오류를 처리합니다. */ });
        connection.on(VoiceConnectionStatus.Disconnected, () => this.destroy());
        connection.on('error', () => this.destroy());
        this.idleTimer = setTimeout(() => this.idleCheck(), 10 * 60_000);
        this.idleTimer.unref();
    }

    private idleCheck(): void {
        // 음악이 재생 중이거나 대기열이 남아 있으면 자동 퇴장하지 않습니다.
        if (this.music?.active) { this.idleTimer.refresh(); return; }
        this.destroy();
    }

    enqueue(text: string, channelId: string, userId: string): void {
        text = cleanText(text);
        if (!text) throw new Error('읽을 수 있는 글자가 없습니다.');
        if (findProfanity(text, this.guild.id)) throw new ProfanityError();
        if (isExcluded(this.guild.id, userId)) throw new Error('관리자가 이 서버에서 내 글 읽기를 꺼 두었어요.');
        text = applyDictionary(this.guild.id, text).slice(0, 300);
        if (this.closed) throw new Error('음성 연결이 종료되었습니다. 다시 입장해주세요.');
        if (this.queue.length >= 20) throw new Error('대기열이 가득 찼습니다. 잠시 후 시도해주세요.');
        this.idleTimer.refresh();
        const settings=personal(this.guild.id,userId);
        if(!settings.enabled)throw new Error('내 읽기가 꺼져 있습니다. 개인 설정에서 켜주세요.');
        recordMessage(this.guild.id,userId,text);
        this.queue.push({ text, channelId, userId, settings });
        this.warning=undefined;
        changed(this.guild.id);
        void this.pump();
    }

    stop(clear = true): void {
        this.revision++;
        if (clear) this.queue.length = 0;
        this.player.stop(true);
        this.current=undefined;this.phase='대기';changed(this.guild.id);
    }

    destroy(): void {
        if (this.closed) return;
        this.closed = true;
        this.stop();
        clearTimeout(this.idleTimer);
        this.music?.destroy();
        this.music = undefined;
        if (sessions.get(this.guild.id) === this) sessions.delete(this.guild.id);
        if (this.connection.state.status !== VoiceConnectionStatus.Destroyed) this.connection.destroy();
        changed(this.guild.id);
    }

    private async pump(): Promise<void> {
        if (this.working || this.closed) return;
        this.working = true;
        try {
            while (this.queue.length && !this.closed) {
                const item = this.queue.shift()!;
                const revision = this.revision;
                this.current=item;this.phase='음성 생성 중';changed(this.guild.id);
                try {
                    const audio = await synthesize(item.text, item.settings.preset, item.settings.speed, item.settings.pitch);
                    if (revision !== this.revision || this.closed) continue;
                    // 24kHz 모노 Opus를 48kHz 스테레오로 디코딩·재인코딩합니다.
                    // 음악 재생기에서 연결을 넘겨받으면 음악은 자동으로 일시정지됩니다.
                    if (!this.speaking) { this.speaking = true; this.connection.subscribe(this.player); }
                    this.player.play(speechResource(audio,presetById(item.settings.preset).robot,item.settings.volume));
                    this.phase='재생 중';changed(this.guild.id);
                    await entersState(this.player, AudioPlayerStatus.Playing, 10000);
                    await entersState(this.player, AudioPlayerStatus.Idle, 11*60_000);
                } catch {
                    if (revision !== this.revision || this.closed) continue;
                    this.player.stop(true);
                    if(panelConfig(this.guild.id)?.channelId===item.channelId){this.warning='음성 생성·재생 실패: 잠시 후 다시 시도해주세요.';changed(this.guild.id);continue;}
                    const channel = this.guild.channels.cache.get(item.channelId);
                    if (channel?.isTextBased() && 'send' in channel) {
                        await channel.send({ content: '⚠️ 음성을 생성하거나 재생하지 못했습니다. 무료 음성 서비스 연결 또는 봇의 발언 권한을 확인해주세요.', allowedMentions: { parse: [] } }).catch(() => {});
                    }
                } finally {this.current=undefined;this.phase='대기';changed(this.guild.id);}
            }
        } finally {
            this.working = false;
            if (this.speaking) { this.speaking = false; if (!this.closed) this.music?.onSpeechEnd(); }
        }
    }
}

export const sessions = new Map<string, TtsSession>();
const joining = new Set<string>();

export async function joinTts(guild: Guild, channelId: string): Promise<TtsSession> {
    if (joining.has(guild.id)) throw new Error('이미 음성 채널에 연결하고 있습니다. 잠시 후 시도해주세요.');
    const old = sessions.get(guild.id);
    if (old) {
        if (old.voiceChannelId !== channelId) throw new Error('이미 다른 음성 채널에서 사용 중입니다. 먼저 퇴장해주세요.');
        return old;
    }
    joining.add(guild.id);
    let connection: VoiceConnection | undefined;
    try {
        connection = joinVoiceChannel({ guildId: guild.id, channelId, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
        await entersState(connection, VoiceConnectionStatus.Ready, 20000);
        const session = new TtsSession(guild, connection, channelId);
        const cfg=panelConfig(guild.id);if(cfg?.automatic)session.textChannelId=cfg.channelId;
        sessions.set(guild.id, session);
        changed(guild.id);
        return session;
    } catch {
        if (connection && connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
        throw new Error('음성 채널에 연결하지 못했습니다. 연결·말하기 권한과 호스팅의 UDP 지원을 확인해주세요.');
    } finally { joining.delete(guild.id); }
}

export async function readAutomatic(message: Message): Promise<void> {
    if (!message.guild || message.author.bot || message.webhookId) return;
    const session = sessions.get(message.guild.id);
    if (!session || session.textChannelId !== message.channelId) return;
    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member?.voice.channelId !== session.voiceChannelId) return;
    const prefs=personal(message.guild.id,message.author.id);
    try {
        session.enqueue(prefs.announce?`${message.member?.displayName||message.author.username} 님, ${message.content}`:message.content, message.channelId, message.author.id);
        if(panelConfig(message.guild.id)?.clearChat){
            try {await message.delete();}catch{session.warning='채팅을 삭제하지 못했습니다. 봇의 메시지 관리 권한을 확인해주세요.';changed(message.guild.id);}
        }
    }
    catch (error) {
        // 욕설은 보낸 사람에게 잠깐 안내하고, 나머지(빈 메시지·대기열 초과)는 조용히 무시합니다.
        if (error instanceof ProfanityError) await noticeProfanity(message, error.message);
    }
}

const lastNotice = new Map<string, number>();
async function noticeProfanity(message: Message, text: string): Promise<void> {
    const key = `${message.guildId}:${message.author.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 10_000) return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000) for (const [k, at] of lastNotice) if (at < now - 10_000) lastNotice.delete(k);
    const notice = await message.reply({ content: text, allowedMentions: { repliedUser: true, parse: [] } }).catch(() => null);
    if (notice) { const t = setTimeout(() => { void notice.delete().catch(() => {}); }, 6000); t.unref(); }
}

export function checkVoiceMembers(_old: VoiceState, state: VoiceState): void {
    const session = sessions.get(state.guild.id);
    if (!session) return;
    if (state.id === state.client.user?.id && state.channelId !== session.voiceChannelId) { session.destroy(); return; }
    const channel = state.guild.channels.cache.get(session.voiceChannelId);
    if (!channel || channel.type !== ChannelType.GuildVoice || !channel.members.some(m => !m.user.bot)) session.destroy();
}
