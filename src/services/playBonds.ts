import { funUser, kstDate } from './fun';
import { addDays, dayNum, peekGuild, playGuild, savePlay, DAY_MS, type Bond, type BondRequest, type BondType } from './playData';

// 커플·친구 맺기: 신청하고 상대가 받아야 맺어져요. 맺은 날부터 며칠째인지, 그동안 같이 모은 포인트를 보여 줘요.

export const BOND_NAMES: Record<BondType, string> = { couple: '커플', friend: '친구' };
export const BOND_EMOJI: Record<BondType, string> = { couple: '💕', friend: '🤝' };
export const MAX_FRIENDS = 10;
const REQUEST_LIFE = 3 * DAY_MS, MAX_PENDING = 5;

const has = (b: { a: string; b: string }, u: string) => b.a === u || b.b === u;
export const partnerOf = (b: Bond, u: string) => (b.a === u ? b.b : b.a);
export function bondsOf(guildId: string, userId: string) { return (peekGuild(guildId)?.bonds || []).filter(b => has(b, userId)); }
export function bondBetween(guildId: string, a: string, b: string) { return bondsOf(guildId, a).find(x => has(x, b)); }
function clean(guildId: string, now: number) {
    const g = playGuild(guildId); g.requests = g.requests.filter(r => now - r.at < REQUEST_LIFE);
    for (const [k, at] of Object.entries(g.declined || {})) if (now - at >= DAY_MS) delete g.declined![k];
    return g;
}
export function requestsFor(guildId: string, userId: string, now = Date.now()) {
    const r = (peekGuild(guildId)?.requests || []).filter(x => now - x.at < REQUEST_LIFE);
    return { received: r.filter(x => x.to === userId), sent: r.filter(x => x.from === userId) };
}
function check(guildId: string, type: BondType, from: string, to: string) {
    const cur = bondBetween(guildId, from, to);
    if (cur && (cur.type === type || cur.type === 'couple')) throw new Error(`이미 ${BOND_NAMES[cur.type]} 사이예요.`);
    for (const [u, me] of [[from, true], [to, false]] as const) {
        const list = bondsOf(guildId, u);
        if (type === 'couple' && list.some(b => b.type === 'couple')) throw new Error(me ? '이미 커플인 사람이 있어요. 커플은 한 사람과만 맺을 수 있어요.' : '그 멤버는 이미 커플이에요.');
        if (type === 'friend' && list.filter(b => b.type === 'friend').length >= MAX_FRIENDS) throw new Error(me ? `친구는 ${MAX_FRIENDS}명까지 맺을 수 있어요.` : '그 멤버는 친구가 꽉 찼어요.');
    }
}
export function requestBond(guildId: string, type: BondType, from: string, to: string, now = Date.now()): BondRequest {
    if (type !== 'couple' && type !== 'friend') throw new Error('커플이나 친구 중에서 골라 주세요.');
    if (from === to) throw new Error('나와는 맺을 수 없어요.');
    const g = clean(guildId, now); check(guildId, type, from, to);
    if (g.requests.some(r => r.from === from && r.to === to)) throw new Error('이미 신청을 보냈어요. 답을 기다려 주세요.');
    if (g.requests.some(r => r.from === to && r.to === from)) throw new Error('그 멤버가 먼저 보낸 신청이 있어요. 받은 신청에서 답해 주세요.');
    if (g.declined?.[`${from}:${to}`]) throw new Error('거절된 지 하루가 지나지 않았어요. 조금 뒤에 다시 신청해 주세요.');
    if (g.requests.filter(r => r.from === from).length >= MAX_PENDING) throw new Error(`답을 기다리는 신청은 ${MAX_PENDING}개까지 보낼 수 있어요.`);
    const r: BondRequest = { id: 'r' + g.nextId++, type, from, to, at: now };
    g.requests.push(r); savePlay();
    return r;
}
function take(guildId: string, id: string, now: number) { const g = clean(guildId, now), r = g.requests.find(x => x.id === id); if (!r) throw new Error('신청이 없어졌거나 3일이 지났어요.'); return { g, r }; }
export function acceptBond(guildId: string, id: string, userId: string, now = Date.now()): Bond {
    const { g, r } = take(guildId, id, now);
    if (r.to !== userId) throw new Error('신청을 받은 사람만 답할 수 있어요.');
    check(guildId, r.type, r.from, r.to);
    const old = bondBetween(guildId, r.from, r.to);
    if (old) g.bonds = g.bonds.filter(b => b !== old); // 친구에서 커플이 되면 바꿔요.
    const bond: Bond = { id: 'b' + g.nextId++, type: r.type, a: r.from, b: r.to, since: kstDate(now), at: now, ea: funUser(guildId, r.from).earned, eb: funUser(guildId, r.to).earned };
    g.bonds.push(bond);
    // 커플이 되면 두 사람이 주고받던 다른 커플 신청은 지워요.
    g.requests = g.requests.filter(x => x !== r && !(r.type === 'couple' && x.type === 'couple' && [x.from, x.to].some(u => u === r.from || u === r.to)));
    savePlay();
    return bond;
}
/** 받은 신청 거절, 또는 내가 보낸 신청 취소 */
export function declineBond(guildId: string, id: string, userId: string, now = Date.now()) {
    const { g, r } = take(guildId, id, now);
    if (!([r.to, r.from] as string[]).includes(userId)) throw new Error('신청한 두 사람만 답할 수 있어요.');
    g.requests = g.requests.filter(x => x !== r);
    if (r.to === userId) (g.declined ??= {})[`${r.from}:${r.to}`] = now;
    savePlay();
    return r;
}
function mine(guildId: string, id: string, userId: string) { const b = playGuild(guildId).bonds.find(x => x.id === id && has(x, userId)); if (!b) throw new Error('맺은 사이를 찾지 못했어요.'); return b; }
export function breakBond(guildId: string, id: string, userId: string) { const b = mine(guildId, id, userId), g = playGuild(guildId); g.bonds = g.bonds.filter(x => x !== b); savePlay(); return b; }
export function setBondDate(guildId: string, id: string, userId: string, date: string, now = Date.now()) {
    const b = mine(guildId, id, userId), d = String(date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z')) || new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d) throw new Error('날짜는 2026-03-14처럼 써 주세요.');
    if (d > kstDate(now) || d < '1970-01-01') throw new Error('오늘이나 지난 날짜로 정해 주세요.');
    b.since = d; savePlay();
    return b;
}
/** 시작한 날이 1일이에요. */
export const daysTogether = (since: string, today: string) => dayNum(today) - dayNum(since) + 1;
/** 그날이 기념일이면 이름(100일, 1주년)을 돌려줘요. 1000일까지는 100일마다, 그 뒤는 500일마다예요. */
export function anniversaryOn(since: string, date: string): string | null {
    if (date <= since) return null;
    const years = Number(date.slice(0, 4)) - Number(since.slice(0, 4)), leap = new Date(Date.UTC(Number(date.slice(0, 4)), 1, 29)).getUTCMonth() === 1;
    if (years > 0 && (date.slice(5) === since.slice(5) || (since.slice(5) === '02-29' && !leap && date.slice(5) === '02-28'))) return `${years}주년`;
    const n = daysTogether(since, date);
    return (n <= 1000 ? n % 100 === 0 : n % 500 === 0) ? `${n}일` : null;
}
export function nextAnniversary(since: string, today: string) {
    for (let i = 0; i <= 366; i++) { const d = addDays(today, i), name = anniversaryOn(since, d); if (name) return { name, date: d, inDays: i }; }
    return null;
}
export function bondView(guildId: string, b: Bond, userId: string, now = Date.now()) {
    const today = kstDate(now);
    const together = Math.max(0, funUser(guildId, b.a).earned - b.ea) + Math.max(0, funUser(guildId, b.b).earned - b.eb);
    return { id: b.id, type: b.type, partner: partnerOf(b, userId), since: b.since, days: daysTogether(b.since, today), points: together, next: nextAnniversary(b.since, today) };
}
/** 오늘 기념일이고 아직 알리지 않은 사이 */
export function dueAnniversaries(guildId: string, now = Date.now()) {
    const today = kstDate(now);
    return (peekGuild(guildId)?.bonds || []).filter(b => b.noticed !== today).map(b => ({ bond: b, name: anniversaryOn(b.since, today) })).filter((x): x is { bond: Bond; name: string } => !!x.name);
}
export function markNoticed(guildId: string, id: string, now = Date.now()) { const b = playGuild(guildId).bonds.find(x => x.id === id); if (b) { b.noticed = kstDate(now); savePlay(); } }
