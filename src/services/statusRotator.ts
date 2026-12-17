import fs from 'node:fs';
import path from 'node:path';
import { ActivityType, Client } from 'discord.js';

/** 10초마다 바뀌는 봇 상태 멘트. {servers}는 봇이 들어가 있는 서버 수로 바뀜. */
export const STATUS_MESSAGES: readonly string[] = [
    '🔊 한국어 음성 읽기',
    '🔊 채팅을 목소리로 읽어 드려요',
    '🗣️ 목소리는 대시보드에서 골라요',
    '🏆 /실시간-랭킹 확인하기',
    '⭐ 채팅하고 /레벨 올리기',
    '🛡️ 욕설 필터·자동 관리 중',
    '📢 예약 공지도 맡겨 주세요',
    '🗳️ /투표로 의견 모으기',
    '🎁 /추첨으로 경품 이벤트',
    '🖥️ /대시보드로 웹에서 설정하기',
    '🎧 내 음성채널도 대시보드에서 관리',
    '💜 올인원 봇 민쭌봇',
    '💜 {servers}개 서버와 함께하는 중',
];

export const STATUS_INTERVAL_MS = 10_000;

// 웹 대시보드(개발자 설정)에서 바꾼 멘트·간격은 data/status.json에 저장합니다. 없으면 위 기본값.
export interface StatusSettings { messages: string[]; intervalSec: number }
const file = () => path.resolve(process.env.STATUS_FILE || 'data/status.json');
let saved: StatusSettings | undefined;
function load(): StatusSettings | undefined {
    try {
        if (!fs.existsSync(file())) return undefined;
        const d = JSON.parse(fs.readFileSync(file(), 'utf8'));
        // 음악 기능은 없어졌으니 예전에 저장한 음악 멘트는 빼고 써요.
        const messages = Array.isArray(d?.messages) ? d.messages.map(String).filter((m: string) => !/음악|노래 틀기/.test(m)) : [];
        if (messages.length && typeof d.intervalSec === 'number') return { messages, intervalSec: d.intervalSec };
    } catch { console.error('[상태] 저장 파일을 읽지 못해 기본 멘트를 써요.'); }
    return undefined;
}
saved = load();

export function statusSettings(): StatusSettings & { isDefault: boolean } {
    return { messages: [...(saved?.messages ?? STATUS_MESSAGES)], intervalSec: saved?.intervalSec ?? STATUS_INTERVAL_MS / 1000, isDefault: !saved };
}

/** 멘트 목록과 간격을 바꿉니다. reset이면 기본값으로 돌립니다. 돌아가고 있는 로테이터는 바로 다시 시작해요. */
export function setStatusSettings(input: { messages?: unknown; intervalSec?: unknown; reset?: boolean }) {
    if (input.reset) {
        saved = undefined;
        try { fs.rmSync(file(), { force: true }); } catch { /* 무시 */ }
    } else {
        const messages = (Array.isArray(input.messages) ? input.messages : []).map(m => String(m).trim()).filter(Boolean);
        if (!messages.length) throw new Error('상태 멘트를 한 줄 이상 적어 주세요.');
        if (messages.length > 50) throw new Error('상태 멘트는 50개까지 정할 수 있어요.');
        if (messages.some(m => m.length > 128)) throw new Error('상태 멘트는 한 줄에 128자까지 쓸 수 있어요.');
        const sec = Number(input.intervalSec);
        if (!Number.isInteger(sec) || sec < 5 || sec > 3600) throw new Error('바뀌는 간격은 5~3600초 사이로 정해 주세요.');
        saved = { messages, intervalSec: sec };
        fs.mkdirSync(path.dirname(file()), { recursive: true });
        fs.writeFileSync(file() + '.tmp', JSON.stringify(saved, null, 2));
        fs.renameSync(file() + '.tmp', file());
    }
    if (activeClient) startStatusRotator(activeClient);
    return statusSettings();
}

export function formatStatus(text: string, client: Pick<Client, 'guilds'>): string {
    return text.replace('{servers}', String(client.guilds?.cache?.size ?? 0));
}

/** 직전 멘트와 겹치지 않게 무작위로 하나 고름. */
export function pickStatus(previous: number, random: () => number = Math.random, count = STATUS_MESSAGES.length): number {
    if (count <= 1) return 0;
    let next = Math.floor(random() * (count - 1));
    if (next >= previous && previous >= 0) next += 1;
    return next;
}

let timer: NodeJS.Timeout | undefined;
let activeClient: Client | undefined;

export function startStatusRotator(client: Client, intervalMs?: number) {
    if (timer) clearInterval(timer);
    activeClient = client;
    const list = saved?.messages ?? STATUS_MESSAGES;
    const every = intervalMs ?? (saved ? saved.intervalSec * 1000 : STATUS_INTERVAL_MS);
    let index = -1;
    const update = () => {
        index = pickStatus(index, Math.random, list.length);
        const state = formatStatus(list[index], client);
        try {
            client.user?.setPresence({ activities: [{ name: state, state, type: ActivityType.Custom }], status: 'online' });
        } catch (error) {
            console.error('[상태] 상태 멘트 변경 실패:', error);
        }
    };
    update();
    timer = setInterval(update, every);
    timer.unref?.();
    return () => { if (timer) clearInterval(timer); timer = undefined; activeClient = undefined; };
}
