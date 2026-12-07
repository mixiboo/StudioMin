import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import { MusicError, type MusicSource, type PlayableStream, type StreamOptions, type Track } from './types';

// yt-dlp(추출) + FFmpeg(Opus 인코딩)로 재생합니다.
// 유튜브가 막히면 대부분 `yt-dlp -U` 업데이트로 해결되며, 코드 수정은 필요 없습니다.
const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const COOKIES = process.env.YTDLP_COOKIES;
const MODE = (process.env.MUSIC_STREAM_MODE || 'auto') as 'auto' | 'direct' | 'pipe';
const PLAYLIST_LIMIT = Math.max(1, Math.min(200, Number(process.env.MUSIC_PLAYLIST_LIMIT) || 100));

function baseArgs(): string[] {
    // deno가 있으면 yt-dlp가 deno를 먼저 쓰고, 없으면 봇이 쓰는 Node.js로 유튜브 JS 검사를 풉니다.
    const args = ['--no-warnings', '--ignore-config', '--no-progress', '--js-runtimes', `node:${process.execPath}`];
    if (COOKIES && fs.existsSync(COOKIES)) args.push('--cookies', COOKIES);
    return args;
}

/** yt-dlp 오류 메시지를 사용자용 한국어 설명으로 바꿉니다. */
export function explainYtdlpError(stderr: string): string {
    const s = stderr.toLowerCase();
    if (s.includes('enoent')) return '서버에 yt-dlp가 설치되어 있지 않습니다. 관리자가 yt-dlp를 설치해야 합니다.';
    if (s.includes('sign in to confirm') || s.includes('not a bot')) return '유튜브가 서버를 봇으로 의심해 막았습니다. yt-dlp 업데이트나 쿠키 파일(YTDLP_COOKIES) 설정이 필요합니다.';
    if (s.includes('private video')) return '비공개 영상이라 재생할 수 없습니다.';
    if (s.includes('confirm your age') || s.includes('age-restricted') || s.includes('inappropriate for some users')) return '연령 제한 영상이라 재생할 수 없습니다.';
    if (s.includes('members-only') || s.includes('join this channel')) return '채널 멤버십 전용 영상이라 재생할 수 없습니다.';
    if (s.includes('not available in your country') || s.includes('blocked it in your country')) return '서버 지역에서 볼 수 없는 영상입니다.';
    if (s.includes('live event will begin') || s.includes('premieres in')) return '아직 시작하지 않은 라이브/최초 공개 영상입니다.';
    if (s.includes('video unavailable') || s.includes('has been removed') || s.includes('does not exist')) return '삭제되었거나 볼 수 없는 영상입니다.';
    if (s.includes('http error 429') || s.includes('too many requests')) return '유튜브가 요청이 너무 많다고 막았습니다. 잠시 후 다시 시도해주세요.';
    if (s.includes('http error 403')) return '유튜브가 재생 요청을 거부했습니다(403). yt-dlp 업데이트가 필요할 수 있습니다.';
    if (s.includes('requested format is not available') || s.includes('javascript runtime') || s.includes('challenge') || s.includes('signature')) return '유튜브 변경으로 음원 주소를 얻지 못했습니다. yt-dlp 업데이트가 필요합니다.';
    if (s.includes('unsupported url')) return '지원하지 않는 링크입니다. 유튜브·스포티파이 링크나 검색어를 넣어주세요.';
    if (s.includes('timed out') || s.includes('시간 초과')) return '유튜브 응답이 너무 늦습니다. 잠시 후 다시 시도해주세요.';
    return '유튜브에서 곡 정보를 가져오지 못했습니다.';
}

// 추출은 한 번에 하나씩만 실행해 1GB 서버의 메모리 사용을 줄입니다.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
    const next = chain.then(work, work);
    chain = next.catch(() => {});
    return next;
}

function run(args: string[], timeoutMs = 45_000): Promise<string> {
    return serial(() => new Promise<string>((resolve, reject) => {
        let out = '', err = '';
        let child: ChildProcess;
        try { child = spawn(YTDLP, [...baseArgs(), ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); }
        catch (e) { reject(new MusicError(explainYtdlpError(String(e)), String(e))); return; }
        const timer = setTimeout(() => { child.kill('SIGKILL'); err += ' 시간 초과'; }, timeoutMs);
        child.stdout!.setEncoding('utf8').on('data', d => { out += d; if (out.length > 4_000_000) child.kill('SIGKILL'); });
        child.stderr!.setEncoding('utf8').on('data', d => { err = (err + d).slice(-4000); });
        child.on('error', e => { clearTimeout(timer); reject(new MusicError(explainYtdlpError(String(e)), String(e))); });
        child.on('close', code => {
            clearTimeout(timer);
            if (code === 0 && out.trim()) resolve(out);
            else reject(new MusicError(explainYtdlpError(err || `exit ${code}`), err.trim().slice(-500)));
        });
    }));
}

function parseLines(out: string): any[] {
    return out.split('\n').map(l => l.trim()).filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
}

export function isPlaylistUrl(input: string): boolean {
    try {
        const u = new URL(input);
        return /(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.has('list') && (u.pathname === '/playlist' || !u.searchParams.has('v'));
    } catch { return false; }
}

export function isUrl(input: string): boolean { return /^https?:\/\//i.test(input.trim()); }

const FIELDS = '%(.{id,title,duration,webpage_url,url,ie_key,live_status})j';

interface Resolved { url: string; headers: Record<string, string>; at: number }
const directCache = new Map<string, Resolved>();

async function directUrl(pageUrl: string): Promise<Resolved> {
    const cached = directCache.get(pageUrl);
    if (cached && Date.now() - cached.at < 60 * 60_000) return cached;
    const out = await run(['--no-playlist', '-f', 'bestaudio[acodec=opus]/bestaudio/best', '-O', '%(.{url,http_headers})j', pageUrl]);
    const [info] = parseLines(out);
    if (!info?.url) throw new MusicError('음원 주소를 찾지 못했습니다. yt-dlp 업데이트가 필요할 수 있습니다.');
    const resolved = { url: String(info.url), headers: (info.http_headers || {}) as Record<string, string>, at: Date.now() };
    directCache.set(pageUrl, resolved);
    if (directCache.size > 20) directCache.delete(directCache.keys().next().value!);
    return resolved;
}

function ffmpegArgs(input: string, options: StreamOptions, headers?: Record<string, string>): string[] {
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
    if (input !== 'pipe:0') {
        args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
        if (headers && Object.keys(headers).length) args.push('-headers', Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n');
        if (options.seek && options.seek > 0) args.push('-ss', String(Math.floor(options.seek)));
    }
    args.push('-i', input, '-vn', '-af', `volume=${(Math.max(0, Math.min(100, options.volume)) / 100).toFixed(2)}`,
        '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '2', '-f', 'ogg', 'pipe:1');
    return args;
}

/** 첫 오디오 데이터가 나올 때까지 기다립니다. 바로 실패하면 이유와 함께 거부합니다. */
function waitFirstData(proc: ChildProcess, stderrRef: { text: string }, timeoutMs: number): Promise<PassThrough> {
    return new Promise((resolve, reject) => {
        const out = new PassThrough({ highWaterMark: 1 << 16 });
        let done = false;
        const timer = setTimeout(() => finish(new MusicError('음원 스트림 응답이 너무 늦습니다.')), timeoutMs);
        function finish(error?: Error) {
            if (done) return; done = true; clearTimeout(timer);
            if (error) { proc.kill('SIGKILL'); reject(error); } else resolve(out);
        }
        proc.stdout!.once('data', chunk => { out.write(chunk); proc.stdout!.pipe(out); finish(); });
        proc.once('error', e => finish(new MusicError(String(e).includes('ENOENT') ? '서버에 FFmpeg가 설치되어 있지 않습니다.' : 'FFmpeg를 실행하지 못했습니다.', String(e))));
        proc.once('close', code => finish(new MusicError(explainYtdlpError(stderrRef.text || `ffmpeg exit ${code}`), stderrRef.text.slice(-500))));
    });
}

async function openDirect(pageUrl: string, options: StreamOptions): Promise<PlayableStream> {
    const info = await directUrl(pageUrl);
    const ffmpeg = spawn(FFMPEG, ffmpegArgs(info.url, options, info.headers), { stdio: ['ignore', 'pipe', 'pipe'] });
    const ref = { text: '' };
    ffmpeg.stderr!.setEncoding('utf8').on('data', d => { ref.text = (ref.text + d).slice(-2000); });
    try {
        const stream = await waitFirstData(ffmpeg, ref, 20_000);
        return { stream, mode: 'direct', kill: () => ffmpeg.kill('SIGKILL') };
    } catch (e) { directCache.delete(pageUrl); throw e; }
}

async function openPipe(pageUrl: string, options: StreamOptions): Promise<PlayableStream> {
    // yt-dlp가 직접 내려받아 FFmpeg로 넘깁니다. 메모리를 조금 더 쓰지만 유튜브 제한에 더 강합니다.
    const args = [...baseArgs(), '--no-playlist', '-f', 'bestaudio[acodec=opus]/bestaudio/best', '-o', '-', '--quiet'];
    if (options.seek && options.seek > 0) args.push('--download-sections', `*${Math.floor(options.seek)}-inf`);
    const dl = spawn(YTDLP, [...args, pageUrl], { stdio: ['ignore', 'pipe', 'pipe'] });
    const ffmpeg = spawn(FFMPEG, ffmpegArgs('pipe:0', options), { stdio: ['pipe', 'pipe', 'pipe'] });
    const ref = { text: '' };
    dl.stderr!.setEncoding('utf8').on('data', d => { ref.text = (ref.text + d).slice(-2000); });
    ffmpeg.stderr!.setEncoding('utf8').on('data', d => { ref.text = (ref.text + d).slice(-2000); });
    dl.on('error', e => { ref.text += String(e); ffmpeg.kill('SIGKILL'); });
    dl.stdout!.pipe(ffmpeg.stdin!);
    ffmpeg.stdin!.on('error', () => {});
    const kill = () => { dl.kill('SIGKILL'); ffmpeg.kill('SIGKILL'); };
    try {
        const stream = await waitFirstData(ffmpeg, ref, 45_000);
        return { stream, mode: 'pipe', kill };
    } catch (e) { kill(); throw e; }
}

export const ytdlpSource: MusicSource = {
    name: 'yt-dlp',
    async resolve(input, requestedBy) {
        input = input.trim();
        if (isUrl(input) && isPlaylistUrl(input)) {
            const out = await run(['--flat-playlist', '--playlist-end', String(PLAYLIST_LIMIT), '-O', '%(playlist_title)j', '-O', FIELDS, input], 90_000);
            const rows = parseLines(out);
            const playlistTitle = typeof rows[0] === 'string' ? rows[0] : undefined;
            const tracks = rows.filter(r => r && typeof r === 'object' && r.id).map(r => ({
                title: String(r.title || '제목 없음'),
                url: `https://www.youtube.com/watch?v=${r.id}`,
                duration: Number(r.duration) || undefined,
                requestedBy, origin: 'youtube' as const,
            })).filter(t => !/^\[(private|deleted) video\]$/i.test(t.title));
            if (!tracks.length) throw new MusicError('재생목록에서 재생할 수 있는 곡을 찾지 못했습니다.');
            return { tracks, playlistTitle };
        }
        if (isUrl(input)) {
            const out = await run(['--no-playlist', '--flat-playlist', '-O', FIELDS, input]);
            const [r] = parseLines(out);
            if (!r) throw new MusicError('영상 정보를 읽지 못했습니다.');
            if (r.live_status === 'is_live') throw new MusicError('라이브 방송은 재생하지 않습니다.');
            return { tracks: [{ title: String(r.title || input), url: String(r.webpage_url || input), duration: Number(r.duration) || undefined, requestedBy, origin: 'youtube' }] };
        }
        const found = await this.search(input);
        return { tracks: [{ title: found.title, url: found.url, duration: found.duration, requestedBy, origin: 'youtube' }] };
    },
    async search(query, duration) {
        const count = duration ? 5 : 1;
        const out = await run(['--flat-playlist', '-O', FIELDS, `ytsearch${count}:${query}`]);
        const rows = parseLines(out).filter(r => r?.id && r.live_status !== 'is_live');
        if (!rows.length) throw new MusicError(`"${query.slice(0, 60)}" 검색 결과가 없습니다.`);
        let best = rows[0];
        if (duration) {
            // 스포티파이 곡과 길이가 15초 이내로 비슷한 첫 결과를 고릅니다.
            const close = rows.find(r => Number(r.duration) && Math.abs(Number(r.duration) - duration) <= 15);
            if (close) best = close;
        }
        return { url: `https://www.youtube.com/watch?v=${best.id}`, title: String(best.title || query), duration: Number(best.duration) || undefined };
    },
    async open(track, options) {
        if (MODE === 'pipe') return openPipe(track.url, options);
        try { return await openDirect(track.url, options); }
        catch (e) {
            if (MODE === 'direct') throw e;
            // 주소 직접 재생이 막히면 yt-dlp 내려받기 방식으로 한 번 더 시도합니다.
            try { return await openPipe(track.url, options); } catch { throw e; }
        }
    },
    async version() {
        try { return (await run(['--version'], 15_000)).trim(); } catch (e) { return e instanceof Error ? e.message : '확인 실패'; }
    },
};

/** YTDLP_AUTO_UPDATE=0이 아니면 하루에 한 번 yt-dlp를 최신으로 올립니다(쓰기 가능한 단독 실행 파일일 때만 동작). */
export function startYtdlpAutoUpdate(): void {
    if (process.env.YTDLP_AUTO_UPDATE === '0') return;
    const update = () => {
        try {
            const child = spawn(YTDLP, ['-U', '--no-warnings'], { stdio: 'ignore' });
            child.on('error', () => {});
            child.on('close', code => { if (code === 0) directCache.clear(); });
        } catch { /* 설치되지 않았으면 조용히 넘어갑니다. */ }
    };
    setTimeout(update, 60_000).unref();
    setInterval(update, 24 * 60 * 60_000).unref();
}
