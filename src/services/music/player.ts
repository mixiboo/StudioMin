import { AudioPlayerStatus, NoSubscriberBehavior, StreamType, createAudioPlayer, createAudioResource, type AudioResource } from '@discordjs/voice';
import { EventEmitter } from 'node:events';
import type { TtsSession, SharedAudio } from '../tts';
import { MusicError, type MusicSource, type PlayableStream, type Track } from './types';
import { ytdlpSource } from './ytdlp';

export const musicEvents = new EventEmitter();
export type LoopMode = '끄기' | '한곡' | '전체';
export const MAX_QUEUE = 200;
const DEFAULT_VOLUME = Math.max(0, Math.min(100, Number(process.env.MUSIC_DEFAULT_VOLUME) || 50));

// 재생 엔진은 여기서 한 곳만 바꾸면 됩니다.
export let source: MusicSource = ytdlpSource;
export function setMusicSource(next: MusicSource) { source = next; }

export const players = new Map<string, MusicPlayer>();
export let lastError: { at: number; message: string; detail?: string } | undefined;

export class MusicPlayer implements SharedAudio {
    readonly player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    readonly queue: Track[] = [];
    current?: Track & { url: string };
    loop: LoopMode = '끄기';
    volume = DEFAULT_VOLUME;
    textChannelId?: string;
    status: '대기' | '불러오는 중' | '재생 중' = '대기';
    mode?: 'direct' | 'pipe';
    private stream?: PlayableStream;
    private resource?: AudioResource;
    private offset = 0;
    private generation = 0;
    private closed = false;
    private volumeTimer?: NodeJS.Timeout;
    private retried = false;
    private failed = false;

    constructor(readonly session: TtsSession) {
        session.music = this;
        players.set(session.guild.id, this);
        this.player.on('error', error => this.onStreamError(error));
        this.player.on(AudioPlayerStatus.Idle, () => this.onIdle());
    }

    get guildId() { return this.session.guild.id; }
    get active() { return !this.closed && (!!this.current || this.queue.length > 0 || this.status !== '대기'); }
    get paused() { return this.player.state.status === AudioPlayerStatus.Paused; }
    /** 현재 곡에서 재생된 시간(초) */
    get position() { return this.offset + Math.floor((this.resource?.playbackDuration || 0) / 1000); }

    private changed() { musicEvents.emit('changed', this.guildId); }
    private notify(message: string) { musicEvents.emit('notice', this.guildId, message); }

    add(tracks: Track[]): number {
        if (this.closed) throw new MusicError('음성 연결이 종료되었습니다. 다시 재생해주세요.');
        const room = MAX_QUEUE - this.queue.length;
        if (room <= 0) throw new MusicError(`대기열이 가득 찼습니다(최대 ${MAX_QUEUE}곡).`);
        const added = tracks.slice(0, room);
        this.queue.push(...added);
        this.changed();
        if (!this.current && this.status === '대기') void this.playNext();
        return added.length;
    }

    /** 곡이 끝났을 때 반복 설정에 따라 다음 곡을 고릅니다. */
    private pickNext(finished?: Track): Track | undefined {
        if (finished && this.loop === '한곡') return finished;
        if (finished && this.loop === '전체') this.queue.push(finished);
        return this.queue.shift();
    }

    private async playNext(finished?: Track): Promise<void> {
        const gen = ++this.generation;
        this.killStream();
        const next = this.pickNext(finished);
        if (!next) { this.current = undefined; this.status = '대기'; this.changed(); return; }
        this.status = '불러오는 중'; this.current = next.url ? next as Track & { url: string } : undefined; this.changed();
        try {
            if (!next.url) {
                const found = await source.search(next.query || next.title, next.duration);
                next.url = found.url;
                if (!next.duration) next.duration = found.duration;
            }
            if (gen !== this.generation || this.closed) return;
            this.current = next as Track & { url: string };
            this.retried = false; this.failed = false;
            await this.start(0, gen);
        } catch (error) {
            if (gen !== this.generation || this.closed) return;
            this.report(error, `"${next.title.slice(0, 80)}" 재생 실패`);
            // 실패한 곡은 반복에서도 빼고 다음 곡으로 넘어갑니다.
            this.current = undefined;
            setTimeout(() => { if (gen === this.generation && !this.closed) void this.playNext(); }, 1500).unref();
        }
    }

    private async start(seek: number, gen: number): Promise<void> {
        const track = this.current!;
        const stream = await source.open(track, { seek, volume: this.volume });
        if (gen !== this.generation || this.closed) { stream.kill(); return; }
        this.killStream();
        this.stream = stream; this.mode = stream.mode; this.offset = seek;
        stream.stream.on('error', () => {});
        this.resource = createAudioResource(stream.stream, { inputType: StreamType.OggOpus });
        // TTS가 읽는 중이면 연결을 가져오지 않습니다. 끝나면 onSpeechEnd에서 이어서 재생합니다.
        if (!this.session.speaking) this.session.connection.subscribe(this.player);
        this.player.play(this.resource);
        this.status = '재생 중';
        this.changed();
    }

    private report(error: unknown, prefix: string) {
        const message = error instanceof MusicError ? error.message : '알 수 없는 오류로 재생하지 못했습니다.';
        lastError = { at: Date.now(), message, detail: error instanceof MusicError ? error.detail : String(error) };
        console.error(`음악 재생 오류: ${message}`, lastError.detail || '');
        this.notify(`⚠️ ${prefix}: ${message}`);
    }

    private onIdle() {
        if (this.closed || this.status !== '재생 중') return;
        // 오류로 끝난 곡은 반복하지 않습니다.
        const finished = this.failed ? undefined : this.current;
        this.status = '대기';
        void this.playNext(finished);
    }

    private onStreamError(error: Error) {
        if (this.closed || !this.current) return;
        // 재생 도중 끊기면 같은 위치에서 한 번만 다시 엽니다.
        if (!this.retried && this.position > 3) {
            this.retried = true;
            const gen = ++this.generation, at = this.position;
            this.status = '불러오는 중'; this.changed();
            this.start(at, gen).catch(e => { if (gen === this.generation) { this.report(e, '재생이 끊겼습니다'); this.status = '대기'; void this.playNext(); } });
            return;
        }
        this.failed = true;
        this.report(new MusicError('재생 중 음원 연결이 끊겼습니다.', String(error)), `"${this.current.title.slice(0, 80)}"`);
    }

    onSpeechEnd(): void {
        if (this.closed) return;
        if (this.current && this.status !== '대기') this.session.connection.subscribe(this.player);
    }

    pause(): boolean { const ok = this.player.pause(); if (ok) this.changed(); return ok; }
    resume(): boolean { const ok = this.player.unpause(); if (ok) this.changed(); return ok; }

    skip(): boolean {
        if (!this.current && this.status === '대기') return false;
        // 한곡 반복 중에 건너뛰면 다음 곡으로 넘어갑니다.
        const finished = this.loop === '한곡' ? undefined : this.current;
        if (this.loop === '전체' && finished) this.queue.push(finished);
        this.status = '대기';
        this.player.stop(true);
        void this.playNext();
        return true;
    }

    stop(): void {
        this.generation++;
        this.queue.length = 0;
        this.current = undefined;
        this.status = '대기';
        this.player.stop(true);
        this.killStream();
        this.changed();
    }

    remove(index: number): Track {
        if (!Number.isInteger(index) || index < 1 || index > this.queue.length) throw new MusicError(`1~${this.queue.length}번 사이로 입력해주세요.`);
        const [removed] = this.queue.splice(index - 1, 1);
        this.changed();
        return removed;
    }

    clear(): number { const n = this.queue.length; this.queue.length = 0; this.changed(); return n; }

    shuffle(): number {
        for (let i = this.queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]]; }
        this.changed();
        return this.queue.length;
    }

    setLoop(mode: LoopMode) { this.loop = mode; this.changed(); }
    cycleLoop(): LoopMode { this.setLoop(this.loop === '끄기' ? '전체' : this.loop === '전체' ? '한곡' : '끄기'); return this.loop; }

    /** 음량은 FFmpeg에서 적용하므로 현재 위치에서 스트림을 다시 엽니다(잠깐 끊길 수 있음). */
    setVolume(volume: number): void {
        this.volume = Math.max(0, Math.min(100, Math.round(volume)));
        this.changed();
        clearTimeout(this.volumeTimer);
        if (!this.current || this.status !== '재생 중') return;
        this.volumeTimer = setTimeout(() => {
            if (!this.current || this.status !== '재생 중' || this.closed) return;
            const wasPaused = this.paused;
            const gen = ++this.generation, at = this.position;
            this.status = '불러오는 중';
            this.start(at, gen).then(() => { if (wasPaused) this.player.pause(); })
                .catch(e => { if (gen === this.generation) { this.report(e, '음량 변경 후 다시 재생 실패'); this.status = '대기'; void this.playNext(); } });
        }, 800);
        this.volumeTimer.unref();
    }

    private killStream() {
        const s = this.stream; this.stream = undefined; this.resource = undefined;
        if (s) { s.kill(); s.stream.destroy(); }
    }

    destroy(): void {
        if (this.closed) return;
        this.closed = true;
        this.generation++;
        clearTimeout(this.volumeTimer);
        this.queue.length = 0; this.current = undefined; this.status = '대기';
        this.player.stop(true);
        this.killStream();
        if (players.get(this.guildId) === this) players.delete(this.guildId);
        if (this.session.music === this) this.session.music = undefined;
        this.changed();
    }
}

export function getPlayer(session: TtsSession): MusicPlayer {
    const existing = players.get(session.guild.id);
    if (existing && existing.session === session) return existing;
    existing?.destroy();
    return new MusicPlayer(session);
}

export function formatTime(sec?: number): string {
    if (sec === undefined || !Number.isFinite(sec)) return '--:--';
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s).padStart(2, '0');
}
