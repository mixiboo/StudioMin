import { addPoints, funUser } from './fun';
import { petOf } from './playPets';
import { findProfanity } from './profanity';
import { GUILD_COST, GUILD_EMOJIS, GUILD_MAX, guildLevel } from './petCatalog';
import { clubOf } from './petBattle';
import { peekPets, petGuild, savePets, type PetClub } from './petData';

// 펫 길드: 같은 서버 멤버끼리 모여서 길드 레벨을 올리면 길드원 펫이 모두 강해져요.

function needClub(guildId: string, userId: string) { const c = clubOf(guildId, userId); if (!c) throw new Error('아직 길드에 들어가지 않았어요.'); return c; }
function needLeader(guildId: string, userId: string) { const c = needClub(guildId, userId); if (c.leader !== userId) throw new Error('길드장만 할 수 있어요.'); return c; }
const byId = (guildId: string, id: string) => { const c = peekPets(guildId).clubs.find(x => x.id === id); if (!c) throw new Error('그 길드를 찾지 못했어요.'); return c; };
function join(guildId: string, c: PetClub, userId: string) {
    if (c.members.length >= GUILD_MAX) throw new Error(`길드가 가득 찼어요(최대 ${GUILD_MAX}명).`);
    c.members.push(userId);
    for (const x of petGuild(guildId).clubs) x.requests = x.requests.filter(u => u !== userId);
    savePets();
}
export function createClub(guildId: string, userId: string, rawName: unknown, emoji?: unknown, now = Date.now()) {
    const name = String(rawName ?? '').replace(/\s+/g, ' ').trim();
    if (!name || [...name].length > 12) throw new Error('길드 이름은 1~12자로 지어 주세요.');
    if (findProfanity(name, guildId, true)) throw new Error('길드 이름에 욕설은 쓸 수 없어요.');
    if (!petOf(guildId, userId)) throw new Error('펫이 있어야 길드를 만들 수 있어요.');
    if (clubOf(guildId, userId)) throw new Error('이미 길드에 들어가 있어요. 먼저 나와 주세요.');
    const g = petGuild(guildId);
    if (g.clubs.some(c => c.name.toLowerCase() === name.toLowerCase())) throw new Error('같은 이름의 길드가 이미 있어요.');
    if (g.clubs.length >= 50) throw new Error('이 서버에는 길드를 더 만들 수 없어요(최대 50개).');
    const have = funUser(guildId, userId).points; if (have < GUILD_COST) throw new Error(`포인트가 모자라요. 길드를 만들려면 ${GUILD_COST.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    addPoints(guildId, userId, -GUILD_COST, `펫 길드 만들기: ${name}`);
    const id = 'c' + g.nextId++, c: PetClub = { id, name, emoji: GUILD_EMOJIS.includes(String(emoji)) ? String(emoji) : GUILD_EMOJIS[g.nextId % GUILD_EMOJIS.length], leader: userId, members: [], open: true, requests: [], exp: 0, contrib: {}, at: now };
    g.clubs.push(c); join(guildId, c, userId);
    return c;
}
/** 바로 들어가거나, 승인이 필요한 길드면 신청을 보내요. */
export function joinClub(guildId: string, userId: string, id: string) {
    const c = byId(guildId, id);
    if (!petOf(guildId, userId)) throw new Error('펫이 있어야 길드에 들어갈 수 있어요.');
    if (clubOf(guildId, userId)) throw new Error('이미 길드에 들어가 있어요. 먼저 나와 주세요.');
    if (c.open) { join(guildId, c, userId); return { club: c, joined: true }; }
    if (c.requests.includes(userId)) throw new Error('이미 신청했어요. 길드장이 받아 주면 들어가요.');
    if (c.requests.length >= 25) throw new Error('신청이 많이 밀려 있어요. 나중에 다시 신청해 주세요.');
    c.requests.push(userId); savePets();
    return { club: c, joined: false };
}
export function answerRequest(guildId: string, leader: string, userId: string, yes: boolean) {
    const c = needLeader(guildId, leader); if (!c.requests.includes(userId)) throw new Error('그 신청을 찾지 못했어요.');
    if (yes) { if (clubOf(guildId, userId)) { c.requests = c.requests.filter(u => u !== userId); savePets(); throw new Error('그 멤버는 이미 다른 길드에 들어갔어요.'); } join(guildId, c, userId); }
    else { c.requests = c.requests.filter(u => u !== userId); savePets(); }
    return c;
}
/** 길드장이 나가면 가장 많이 기여한 사람이 길드장이 되고, 아무도 없으면 길드가 사라져요. */
export function leaveClub(guildId: string, userId: string) {
    const c = needClub(guildId, userId), g = petGuild(guildId);
    c.members = c.members.filter(u => u !== userId); delete c.contrib[userId];
    if (!c.members.length) g.clubs = g.clubs.filter(x => x !== c);
    else if (c.leader === userId) c.leader = [...c.members].sort((a, b) => (c.contrib[b] || 0) - (c.contrib[a] || 0))[0];
    savePets();
    return { name: c.name, gone: !c.members.length, leader: c.leader };
}
export function kickMember(guildId: string, leader: string, userId: string) {
    const c = needLeader(guildId, leader); if (userId === leader) throw new Error('길드장은 내보낼 수 없어요. 나가기를 써 주세요.');
    if (!c.members.includes(userId)) throw new Error('길드원만 고를 수 있어요.');
    c.members = c.members.filter(u => u !== userId); delete c.contrib[userId]; savePets(); return c;
}
export function passLeader(guildId: string, leader: string, userId: string) {
    const c = needLeader(guildId, leader); if (!c.members.includes(userId) || userId === leader) throw new Error('다른 길드원을 골라 주세요.');
    c.leader = userId; savePets(); return c;
}
export function setClubOpen(guildId: string, leader: string, open: boolean) { const c = needLeader(guildId, leader); c.open = open; savePets(); return c; }
/** 포인트를 기부하면 10포인트마다 길드 경험치가 1 올라요. */
export function donate(guildId: string, userId: string, amount: number) {
    const c = needClub(guildId, userId), have = funUser(guildId, userId).points;
    if (!Number.isInteger(amount) || amount < 10 || amount > 100_000 || amount % 10) throw new Error('기부는 10포인트 단위로 100,000포인트까지 할 수 있어요.');
    if (have < amount) throw new Error(`포인트가 모자라요. 지금 ${have.toLocaleString()}포인트가 있어요.`);
    const before = guildLevel(c.exp).level, exp = amount / 10;
    addPoints(guildId, userId, -amount, `펫 길드 기부: ${c.name}`);
    c.exp += exp; c.contrib[userId] = (c.contrib[userId] || 0) + exp; savePets();
    const after = guildLevel(c.exp).level;
    return { club: c, exp, level: after, up: after > before };
}
export function clubView(c: PetClub) { return { id: c.id, name: c.name, emoji: c.emoji, leader: c.leader, open: c.open, count: c.members.length, max: GUILD_MAX, exp: c.exp, ...guildLevel(c.exp) }; }
export function clubBoard(guildId: string, limit = 10) { return [...peekPets(guildId).clubs].sort((a, b) => b.exp - a.exp || a.at - b.at).slice(0, limit).map(clubView); }
