"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.daysTogether = exports.partnerOf = exports.MAX_FRIENDS = exports.BOND_EMOJI = exports.BOND_NAMES = void 0;
exports.bondsOf = bondsOf;
exports.bondBetween = bondBetween;
exports.requestsFor = requestsFor;
exports.requestBond = requestBond;
exports.acceptBond = acceptBond;
exports.declineBond = declineBond;
exports.breakBond = breakBond;
exports.setBondDate = setBondDate;
exports.anniversaryOn = anniversaryOn;
exports.nextAnniversary = nextAnniversary;
exports.bondView = bondView;
exports.dueAnniversaries = dueAnniversaries;
exports.markNoticed = markNoticed;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
exports.BOND_NAMES = { couple: '커플', friend: '친구' };
exports.BOND_EMOJI = { couple: '💕', friend: '🤝' };
exports.MAX_FRIENDS = 10;
const REQUEST_LIFE = 3 * playData_1.DAY_MS, MAX_PENDING = 5;
const has = (b, u) => b.a === u || b.b === u;
const partnerOf = (b, u) => (b.a === u ? b.b : b.a);
exports.partnerOf = partnerOf;
function bondsOf(guildId, userId) { return ((0, playData_1.peekGuild)(guildId)?.bonds || []).filter(b => has(b, userId)); }
function bondBetween(guildId, a, b) { return bondsOf(guildId, a).find(x => has(x, b)); }
function clean(guildId, now) {
    const g = (0, playData_1.playGuild)(guildId);
    g.requests = g.requests.filter(r => now - r.at < REQUEST_LIFE);
    for (const [k, at] of Object.entries(g.declined || {}))
        if (now - at >= playData_1.DAY_MS)
            delete g.declined[k];
    return g;
}
function requestsFor(guildId, userId, now = Date.now()) {
    const r = ((0, playData_1.peekGuild)(guildId)?.requests || []).filter(x => now - x.at < REQUEST_LIFE);
    return { received: r.filter(x => x.to === userId), sent: r.filter(x => x.from === userId) };
}
function check(guildId, type, from, to) {
    const cur = bondBetween(guildId, from, to);
    if (cur && (cur.type === type || cur.type === 'couple'))
        throw new Error(`이미 ${exports.BOND_NAMES[cur.type]} 사이예요.`);
    for (const [u, me] of [[from, true], [to, false]]) {
        const list = bondsOf(guildId, u);
        if (type === 'couple' && list.some(b => b.type === 'couple'))
            throw new Error(me ? '이미 커플인 사람이 있어요. 커플은 한 사람과만 맺을 수 있어요.' : '그 멤버는 이미 커플이에요.');
        if (type === 'friend' && list.filter(b => b.type === 'friend').length >= exports.MAX_FRIENDS)
            throw new Error(me ? `친구는 ${exports.MAX_FRIENDS}명까지 맺을 수 있어요.` : '그 멤버는 친구가 꽉 찼어요.');
    }
}
function requestBond(guildId, type, from, to, now = Date.now()) {
    if (type !== 'couple' && type !== 'friend')
        throw new Error('커플이나 친구 중에서 골라 주세요.');
    if (from === to)
        throw new Error('나와는 맺을 수 없어요.');
    const g = clean(guildId, now);
    check(guildId, type, from, to);
    if (g.requests.some(r => r.from === from && r.to === to))
        throw new Error('이미 신청을 보냈어요. 답을 기다려 주세요.');
    if (g.requests.some(r => r.from === to && r.to === from))
        throw new Error('그 멤버가 먼저 보낸 신청이 있어요. 받은 신청에서 답해 주세요.');
    if (g.declined?.[`${from}:${to}`])
        throw new Error('거절된 지 하루가 지나지 않았어요. 조금 뒤에 다시 신청해 주세요.');
    if (g.requests.filter(r => r.from === from).length >= MAX_PENDING)
        throw new Error(`답을 기다리는 신청은 ${MAX_PENDING}개까지 보낼 수 있어요.`);
    const r = { id: 'r' + g.nextId++, type, from, to, at: now };
    g.requests.push(r);
    (0, playData_1.savePlay)();
    return r;
}
function take(guildId, id, now) { const g = clean(guildId, now), r = g.requests.find(x => x.id === id); if (!r)
    throw new Error('신청이 없어졌거나 3일이 지났어요.'); return { g, r }; }
function acceptBond(guildId, id, userId, now = Date.now()) {
    const { g, r } = take(guildId, id, now);
    if (r.to !== userId)
        throw new Error('신청을 받은 사람만 답할 수 있어요.');
    check(guildId, r.type, r.from, r.to);
    const old = bondBetween(guildId, r.from, r.to);
    if (old)
        g.bonds = g.bonds.filter(b => b !== old);
    const bond = { id: 'b' + g.nextId++, type: r.type, a: r.from, b: r.to, since: (0, fun_1.kstDate)(now), at: now, ea: (0, fun_1.funUser)(guildId, r.from).earned, eb: (0, fun_1.funUser)(guildId, r.to).earned };
    g.bonds.push(bond);
    g.requests = g.requests.filter(x => x !== r && !(r.type === 'couple' && x.type === 'couple' && [x.from, x.to].some(u => u === r.from || u === r.to)));
    (0, playData_1.savePlay)();
    return bond;
}
function declineBond(guildId, id, userId, now = Date.now()) {
    const { g, r } = take(guildId, id, now);
    if (![r.to, r.from].includes(userId))
        throw new Error('신청한 두 사람만 답할 수 있어요.');
    g.requests = g.requests.filter(x => x !== r);
    if (r.to === userId)
        (g.declined ?? (g.declined = {}))[`${r.from}:${r.to}`] = now;
    (0, playData_1.savePlay)();
    return r;
}
function mine(guildId, id, userId) { const b = (0, playData_1.playGuild)(guildId).bonds.find(x => x.id === id && has(x, userId)); if (!b)
    throw new Error('맺은 사이를 찾지 못했어요.'); return b; }
function breakBond(guildId, id, userId) { const b = mine(guildId, id, userId), g = (0, playData_1.playGuild)(guildId); g.bonds = g.bonds.filter(x => x !== b); (0, playData_1.savePlay)(); return b; }
function setBondDate(guildId, id, userId, date, now = Date.now()) {
    const b = mine(guildId, id, userId), d = String(date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z')) || new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d)
        throw new Error('날짜는 2026-03-14처럼 써 주세요.');
    if (d > (0, fun_1.kstDate)(now) || d < '1970-01-01')
        throw new Error('오늘이나 지난 날짜로 정해 주세요.');
    b.since = d;
    (0, playData_1.savePlay)();
    return b;
}
const daysTogether = (since, today) => (0, playData_1.dayNum)(today) - (0, playData_1.dayNum)(since) + 1;
exports.daysTogether = daysTogether;
function anniversaryOn(since, date) {
    if (date <= since)
        return null;
    const years = Number(date.slice(0, 4)) - Number(since.slice(0, 4)), leap = new Date(Date.UTC(Number(date.slice(0, 4)), 1, 29)).getUTCMonth() === 1;
    if (years > 0 && (date.slice(5) === since.slice(5) || (since.slice(5) === '02-29' && !leap && date.slice(5) === '02-28')))
        return `${years}주년`;
    const n = (0, exports.daysTogether)(since, date);
    return (n <= 1000 ? n % 100 === 0 : n % 500 === 0) ? `${n}일` : null;
}
function nextAnniversary(since, today) {
    for (let i = 0; i <= 366; i++) {
        const d = (0, playData_1.addDays)(today, i), name = anniversaryOn(since, d);
        if (name)
            return { name, date: d, inDays: i };
    }
    return null;
}
function bondView(guildId, b, userId, now = Date.now()) {
    const today = (0, fun_1.kstDate)(now);
    const together = Math.max(0, (0, fun_1.funUser)(guildId, b.a).earned - b.ea) + Math.max(0, (0, fun_1.funUser)(guildId, b.b).earned - b.eb);
    return { id: b.id, type: b.type, partner: (0, exports.partnerOf)(b, userId), since: b.since, days: (0, exports.daysTogether)(b.since, today), points: together, next: nextAnniversary(b.since, today) };
}
function dueAnniversaries(guildId, now = Date.now()) {
    const today = (0, fun_1.kstDate)(now);
    return ((0, playData_1.peekGuild)(guildId)?.bonds || []).filter(b => b.noticed !== today).map(b => ({ bond: b, name: anniversaryOn(b.since, today) })).filter((x) => !!x.name);
}
function markNoticed(guildId, id, now = Date.now()) { const b = (0, playData_1.playGuild)(guildId).bonds.find(x => x.id === id); if (b) {
    b.noticed = (0, fun_1.kstDate)(now);
    (0, playData_1.savePlay)();
} }
