import { isFeatureBlocked } from './maintenance';
import { cleanOnLeave } from '../utils/jsonStore';
import { botForChannel } from '../bots';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { EmbedBuilder, type Client } from 'discord.js';
import { parseDuration } from '../utils/duration';

export type Repeat = 'once' | 'daily' | 'weekly';
export const repeatLabels: Record<Repeat, string> = { once: '한 번', daily: '매일', weekly: '매주' };
export interface Announcement { id: string; guildId: string; channelId: string; title: string; content: string; color: number; mentionRoleId?: string; nextAt: number; repeat: Repeat; creatorId: string; paused?: boolean; /** 점검 때문에 미뤄 둔 회차. 1시간이 넘어도 점검이 끝나면 올려요 */ held?: boolean }
type Data = { items: Announcement[] };
const file = path.resolve(process.env.ANNOUNCEMENTS_FILE || 'data/announcements.json');
let data: Data = { items: [] };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || !Array.isArray(loaded.items)) throw new Error('예약 공지 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }

// 한국 시간(UTC+9, 서머타임 없음) 기준으로 계산합니다.
const KST = 9 * 3_600_000;
const DAY = 86_400_000;
/** "18:00", "12-25 18:00", "2026-12-25 18:00", "내일 9:00", "30분"(지금부터) 을 시각(ms)으로 바꿉니다. */
export function parseWhen(text: string, now = Date.now()): number {
    const t = text.trim().replace(/\s+/g, ' ');
    const k = new Date(now + KST);
    let m = t.match(/^(?:(오늘|내일|모레) ?)?(\d{1,2}):(\d{2})$/);
    if (m) {
        const add = { '오늘': 0, '내일': 1, '모레': 2 }[m[1] as '오늘'] ?? 0;
        let at = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + add, Number(m[2]), Number(m[3])) - KST;
        if (Number(m[2]) > 23 || Number(m[3]) > 59) return NaN;
        if (!m[1] && at <= now) at += DAY;
        return at;
    }
    m = t.match(/^(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2}) (\d{1,2}):(\d{2})$/);
    if (m) {
        const [y, mo, d, h, mi] = [m[1] ? Number(m[1]) : k.getUTCFullYear(), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return NaN;
        let at = Date.UTC(y, mo - 1, d, h, mi) - KST;
        if (new Date(at + KST).getUTCDate() !== d) return NaN;
        if (!m[1] && at <= now) at = Date.UTC(y + 1, mo - 1, d, h, mi) - KST;
        return at;
    }
    const rel = parseDuration(t.replace(/(뒤|후)$/, ''));
    return Number.isFinite(rel) && !/^\d+$/.test(t) ? now + rel : NaN;
}
export function formatKst(at: number) {
    const d = new Date(at + KST), p = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
export function parseColor(text?: string | null): number {
    if (!text) return 0x5865F2;
    const named: Record<string, number> = { 빨강: 0xED4245, 주황: 0xE67E22, 노랑: 0xFEE75C, 초록: 0x57F287, 파랑: 0x3498DB, 보라: 0x9B59B6, 분홍: 0xEB459E, 검정: 0x23272A, 하양: 0xFFFFFF };
    if (named[text.trim()] !== undefined) return named[text.trim()];
    const hex = text.trim().replace(/^#/, '');
    if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error('색상은 #5865F2 같은 형식이나 빨강·주황·노랑·초록·파랑·보라·분홍으로 입력해주세요.');
    return parseInt(hex, 16);
}

export function listAnnouncements(guildId: string) { return data.items.filter(a => a.guildId === guildId).sort((a, b) => a.nextAt - b.nextAt); }
export function addAnnouncement(a: Omit<Announcement, 'id'>) {
    if (listAnnouncements(a.guildId).length >= 25) throw new Error('예약 공지는 서버마다 25개까지 만들 수 있어요.');
    if (!Number.isFinite(a.nextAt) || a.nextAt < Date.now() + 30_000) throw new Error('시각은 지금부터 30초 이후로 정해주세요.');
    if (a.nextAt > Date.now() + 366 * DAY) throw new Error('1년 안의 시각으로 정해주세요.');
    const item = { ...a, id: randomBytes(3).toString('hex') };
    data.items.push(item);
    try { save(); } catch (e) { data.items.pop(); throw e; }
    return item;
}
export function removeAnnouncement(guildId: string, id: string) {
    const old = data.items, next = old.filter(a => !(a.guildId === guildId && a.id === id));
    if (next.length === old.length) throw new Error('그 ID의 예약 공지가 없어요. `/예약공지 목록`에서 확인해주세요.');
    data.items = next;
    try { save(); } catch (e) { data.items = old; throw e; }
}
/** 예약 공지를 잠깐 멈추거나 다시 켜요. 다시 켤 때 시각이 지났으면 반복 공지는 다음 회차로 넘기고, 한 번짜리는 새 시각을 받아요. */
export function pauseAnnouncement(guildId: string, id: string, paused: boolean, newAt?: number, now = Date.now()) {
    const a = data.items.find(x => x.guildId === guildId && x.id === id);
    if (!a) throw new Error('그 ID의 예약 공지가 없어요.');
    const before = { ...a };
    a.paused = paused;
    if (!paused && a.nextAt <= now) {
        if (a.repeat !== 'once') a.nextAt = advance(a, now)!;
        else if (newAt && Number.isFinite(newAt) && newAt > now + 30_000) a.nextAt = newAt;
        else { Object.assign(a, before); throw new Error('예약 시각이 이미 지났어요. 새 시각으로 다시 만들어 주세요.'); }
    }
    try { save(); } catch (e) { Object.assign(a, before); throw e; }
    return a;
}
/** 예약은 그대로 두고 지금 한 번 올려요. */
export async function sendAnnouncementNow(client: Client, guildId: string, id: string) {
    const a = data.items.find(x => x.guildId === guildId && x.id === id);
    if (!a) throw new Error('그 ID의 예약 공지가 없어요.');
    const ch = await botForChannel('manager', a.channelId, client).channels.fetch(a.channelId).catch(() => null);
    if (!ch?.isTextBased() || !('send' in ch)) throw new Error('공지 채널을 찾지 못했어요.');
    await ch.send(announcementPayload(a)).catch(() => { throw new Error('공지를 올리지 못했어요. 채널 권한을 확인해주세요.'); });
}
export function announcementPayload(a: Announcement) {
    const e = new EmbedBuilder().setColor(a.color).setDescription(a.content.replace(/\\n/g, '\n').slice(0, 4000)).setTimestamp();
    if (a.title) e.setTitle(a.title.slice(0, 256));
    return { content: a.mentionRoleId ? (a.mentionRoleId === a.guildId ? '@everyone' : `<@&${a.mentionRoleId}>`) : undefined, embeds: [e], allowedMentions: a.mentionRoleId ? (a.mentionRoleId === a.guildId ? { parse: ['everyone' as const] } : { roles: [a.mentionRoleId] }) : { parse: [] as [] } };
}

/** 다음 반복 시각. 봇이 꺼져 있던 동안 지나간 회차는 건너뜁니다. */
export function advance(a: Announcement, now: number): number | undefined {
    if (a.repeat === 'once') return undefined;
    const step = a.repeat === 'daily' ? DAY : 7 * DAY;
    let next = a.nextAt + step;
    if (next <= now) next += Math.ceil((now - next + 1) / step) * step;
    return next;
}

let running = false;
/** 때가 된 공지를 올립니다. 1시간 넘게 늦은 회차는 올리지 않고 건너뜁니다. */
export async function runDue(client: Client, now = Date.now()) {
    if (running) return; running = true;
    try {
        const due = data.items.filter(a => a.nextAt <= now && !a.paused);
        if (isFeatureBlocked('manager', 'announce', { now })) {
            const late = due.filter(a => !a.held && now - a.nextAt <= 3_600_000);
            for (const a of late) a.held = true;
            if (late.length) save();
            return;
        }
        for (const a of due) {
            if (a.held || now - a.nextAt <= 3_600_000) {
                const ch = await botForChannel('manager', a.channelId, client).channels.fetch(a.channelId).catch(() => null);
                if (ch?.isTextBased() && 'send' in ch) await ch.send(announcementPayload(a)).catch(() => console.error('예약 공지 전송 실패: 채널 권한을 확인해주세요.'));
            }
            delete a.held;
            const next = advance(a, now);
            if (next === undefined) data.items = data.items.filter(x => x !== a); else a.nextAt = next;
        }
        if (due.length) save();
    } finally { running = false; }
}
export function startAnnouncements(client: Client) {
    const t = setInterval(() => { void runDue(client).catch(() => console.error('예약 공지 처리 실패')); }, 20_000); t.unref();
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const keep = data.items.filter(a => a.guildId !== id);
    if (keep.length === data.items.length) return false;
    data.items = keep; save(); return true;
});
