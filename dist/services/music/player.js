"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MusicPlayer = exports.lastError = exports.players = exports.source = exports.MAX_QUEUE = exports.musicEvents = void 0;
exports.setMusicSource = setMusicSource;
exports.getPlayer = getPlayer;
exports.formatTime = formatTime;
const voice_1 = require("@discordjs/voice");
const node_events_1 = require("node:events");
const types_1 = require("./types");
const ytdlp_1 = require("./ytdlp");
exports.musicEvents = new node_events_1.EventEmitter();
exports.MAX_QUEUE = 200;
const DEFAULT_VOLUME = Math.max(0, Math.min(100, Number(process.env.MUSIC_DEFAULT_VOLUME) || 50));
exports.source = ytdlp_1.ytdlpSource;
function setMusicSource(next) { exports.source = next; }
exports.players = new Map();
class MusicPlayer {
    constructor(session) {
        this.session = session;
        this.player = (0, voice_1.createAudioPlayer)({ behaviors: { noSubscriber: voice_1.NoSubscriberBehavior.Pause } });
        this.queue = [];
        this.loop = '끄기';
        this.volume = DEFAULT_VOLUME;
        this.status = '대기';
        this.offset = 0;
        this.generation = 0;
        this.closed = false;
        this.retried = false;
        this.failed = false;
        session.music = this;
        exports.players.set(session.guild.id, this);
        this.player.on('error', error => this.onStreamError(error));
        this.player.on(voice_1.AudioPlayerStatus.Idle, () => this.onIdle());
    }
    get guildId() { return this.session.guild.id; }
    get active() { return !this.closed && (!!this.current || this.queue.length > 0 || this.status !== '대기'); }
    get paused() { return this.player.state.status === voice_1.AudioPlayerStatus.Paused; }
    get position() { return this.offset + Math.floor((this.resource?.playbackDuration || 0) / 1000); }
    changed() { exports.musicEvents.emit('changed', this.guildId); }
    notify(message) { exports.musicEvents.emit('notice', this.guildId, message); }
    add(tracks) {
        if (this.closed)
            throw new types_1.MusicError('음성 연결이 종료되었습니다. 다시 재생해주세요.');
        const room = exports.MAX_QUEUE - this.queue.length;
        if (room <= 0)
            throw new types_1.MusicError(`대기열이 가득 찼습니다(최대 ${exports.MAX_QUEUE}곡).`);
        const added = tracks.slice(0, room);
        this.queue.push(...added);
        this.changed();
        if (!this.current && this.status === '대기')
            void this.playNext();
        return added.length;
    }
    pickNext(finished) {
        if (finished && this.loop === '한곡')
            return finished;
        if (finished && this.loop === '전체')
            this.queue.push(finished);
        return this.queue.shift();
    }
    async playNext(finished) {
        const gen = ++this.generation;
        this.killStream();
        const next = this.pickNext(finished);
        if (!next) {
            this.current = undefined;
            this.status = '대기';
            this.changed();
            return;
        }
        this.status = '불러오는 중';
        this.current = next.url ? next : undefined;
        this.changed();
        try {
            if (!next.url) {
                const found = await exports.source.search(next.query || next.title, next.duration);
                next.url = found.url;
                if (!next.duration)
                    next.duration = found.duration;
            }
            if (gen !== this.generation || this.closed)
                return;
            this.current = next;
            this.retried = false;
            this.failed = false;
            await this.start(0, gen);
        }
        catch (error) {
            if (gen !== this.generation || this.closed)
                return;
            this.report(error, `"${next.title.slice(0, 80)}" 재생 실패`);
            this.current = undefined;
            setTimeout(() => { if (gen === this.generation && !this.closed)
                void this.playNext(); }, 1500).unref();
        }
    }
    async start(seek, gen) {
        const track = this.current;
        const stream = await exports.source.open(track, { seek, volume: this.volume });
        if (gen !== this.generation || this.closed) {
            stream.kill();
            return;
        }
        this.killStream();
        this.stream = stream;
        this.mode = stream.mode;
        this.offset = seek;
        stream.stream.on('error', () => { });
        this.resource = (0, voice_1.createAudioResource)(stream.stream, { inputType: voice_1.StreamType.OggOpus });
        if (!this.session.speaking)
            this.session.connection.subscribe(this.player);
        this.player.play(this.resource);
        this.status = '재생 중';
        this.changed();
    }
    report(error, prefix) {
        const message = error instanceof types_1.MusicError ? error.message : '알 수 없는 오류로 재생하지 못했습니다.';
        exports.lastError = { at: Date.now(), message, detail: error instanceof types_1.MusicError ? error.detail : String(error) };
        console.error(`음악 재생 오류: ${message}`, exports.lastError.detail || '');
        this.notify(`⚠️ ${prefix}: ${message}`);
    }
    onIdle() {
        if (this.closed || this.status !== '재생 중')
            return;
        const finished = this.failed ? undefined : this.current;
        this.status = '대기';
        void this.playNext(finished);
    }
    onStreamError(error) {
        if (this.closed || !this.current)
            return;
        if (!this.retried && this.position > 3) {
            this.retried = true;
            const gen = ++this.generation, at = this.position;
            this.status = '불러오는 중';
            this.changed();
            this.start(at, gen).catch(e => { if (gen === this.generation) {
                this.report(e, '재생이 끊겼습니다');
                this.status = '대기';
                void this.playNext();
            } });
            return;
        }
        this.failed = true;
        this.report(new types_1.MusicError('재생 중 음원 연결이 끊겼습니다.', String(error)), `"${this.current.title.slice(0, 80)}"`);
    }
    onSpeechEnd() {
        if (this.closed)
            return;
        if (this.current && this.status !== '대기')
            this.session.connection.subscribe(this.player);
    }
    pause() { const ok = this.player.pause(); if (ok)
        this.changed(); return ok; }
    resume() { const ok = this.player.unpause(); if (ok)
        this.changed(); return ok; }
    skip() {
        if (!this.current && this.status === '대기')
            return false;
        const finished = this.loop === '한곡' ? undefined : this.current;
        if (this.loop === '전체' && finished)
            this.queue.push(finished);
        this.status = '대기';
        this.player.stop(true);
        void this.playNext();
        return true;
    }
    stop() {
        this.generation++;
        this.queue.length = 0;
        this.current = undefined;
        this.status = '대기';
        this.player.stop(true);
        this.killStream();
        this.changed();
    }
    remove(index) {
        if (!Number.isInteger(index) || index < 1 || index > this.queue.length)
            throw new types_1.MusicError(`1~${this.queue.length}번 사이로 입력해주세요.`);
        const [removed] = this.queue.splice(index - 1, 1);
        this.changed();
        return removed;
    }
    clear() { const n = this.queue.length; this.queue.length = 0; this.changed(); return n; }
    shuffle() {
        for (let i = this.queue.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
        }
        this.changed();
        return this.queue.length;
    }
    setLoop(mode) { this.loop = mode; this.changed(); }
    cycleLoop() { this.setLoop(this.loop === '끄기' ? '전체' : this.loop === '전체' ? '한곡' : '끄기'); return this.loop; }
    setVolume(volume) {
        this.volume = Math.max(0, Math.min(100, Math.round(volume)));
        this.changed();
        clearTimeout(this.volumeTimer);
        if (!this.current || this.status !== '재생 중')
            return;
        this.volumeTimer = setTimeout(() => {
            if (!this.current || this.status !== '재생 중' || this.closed)
                return;
            const wasPaused = this.paused;
            const gen = ++this.generation, at = this.position;
            this.status = '불러오는 중';
            this.start(at, gen).then(() => { if (wasPaused)
                this.player.pause(); })
                .catch(e => { if (gen === this.generation) {
                this.report(e, '음량 변경 후 다시 재생 실패');
                this.status = '대기';
                void this.playNext();
            } });
        }, 800);
        this.volumeTimer.unref();
    }
    killStream() {
        const s = this.stream;
        this.stream = undefined;
        this.resource = undefined;
        if (s) {
            s.kill();
            s.stream.destroy();
        }
    }
    destroy() {
        if (this.closed)
            return;
        this.closed = true;
        this.generation++;
        clearTimeout(this.volumeTimer);
        this.queue.length = 0;
        this.current = undefined;
        this.status = '대기';
        this.player.stop(true);
        this.killStream();
        if (exports.players.get(this.guildId) === this)
            exports.players.delete(this.guildId);
        if (this.session.music === this)
            this.session.music = undefined;
        this.changed();
    }
}
exports.MusicPlayer = MusicPlayer;
function getPlayer(session) {
    const existing = exports.players.get(session.guild.id);
    if (existing && existing.session === session)
        return existing;
    existing?.destroy();
    return new MusicPlayer(session);
}
function formatTime(sec) {
    if (sec === undefined || !Number.isFinite(sec))
        return '--:--';
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s).padStart(2, '0');
}
