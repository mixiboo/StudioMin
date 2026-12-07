import type { Readable } from 'node:stream';

// 대기열에 들어가는 곡입니다. url이 없으면 재생 직전에 query로 유튜브에서 찾습니다.
export interface Track {
    title: string;
    url?: string;
    query?: string;
    /** 초 단위. 모르면 undefined */
    duration?: number;
    requestedBy: string;
    origin: 'youtube' | 'spotify';
}

export interface PlayableStream {
    stream: Readable;
    /** 실제로 사용한 재생 방식 */
    mode: 'direct' | 'pipe';
    kill(): void;
}

export interface StreamOptions {
    /** 시작 위치(초) */
    seek?: number;
    /** 0~100 */
    volume: number;
}

// 재생 엔진을 바꾸고 싶으면 이 인터페이스를 구현한 파일만 새로 만들면 됩니다.
export interface MusicSource {
    readonly name: string;
    /** 링크(영상/재생목록) 또는 검색어를 곡 목록으로 바꿉니다. */
    resolve(input: string, requestedBy: string): Promise<{ tracks: Track[]; playlistTitle?: string }>;
    /** 검색어로 유튜브 곡 하나를 찾습니다. duration을 주면 길이가 비슷한 결과를 고릅니다. */
    search(query: string, duration?: number): Promise<{ url: string; title: string; duration?: number }>;
    /** 재생 가능한 Ogg Opus 스트림을 엽니다. */
    open(track: Track & { url: string }, options: StreamOptions): Promise<PlayableStream>;
    /** 진단용 버전 정보 */
    version(): Promise<string>;
}

// 사용자에게 그대로 보여줄 수 있는 실패 이유입니다.
export class MusicError extends Error {
    constructor(message: string, readonly detail?: string) { super(message); }
}
