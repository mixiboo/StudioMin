"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createClub = createClub;
exports.joinClub = joinClub;
exports.answerRequest = answerRequest;
exports.leaveClub = leaveClub;
exports.kickMember = kickMember;
exports.passLeader = passLeader;
exports.setClubOpen = setClubOpen;
exports.donate = donate;
exports.clubView = clubView;
exports.clubBoard = clubBoard;
const fun_1 = require("./fun");
const playPets_1 = require("./playPets");
const profanity_1 = require("./profanity");
const petCatalog_1 = require("./petCatalog");
const petBattle_1 = require("./petBattle");
const petData_1 = require("./petData");
function needClub(guildId, userId) { const c = (0, petBattle_1.clubOf)(guildId, userId); if (!c)
    throw new Error('아직 길드에 들어가지 않았어요.'); return c; }
function needLeader(guildId, userId) { const c = needClub(guildId, userId); if (c.leader !== userId)
    throw new Error('길드장만 할 수 있어요.'); return c; }
const byId = (guildId, id) => { const c = (0, petData_1.peekPets)(guildId).clubs.find(x => x.id === id); if (!c)
    throw new Error('그 길드를 찾지 못했어요.'); return c; };
function join(guildId, c, userId) {
    if (c.members.length >= petCatalog_1.GUILD_MAX)
        throw new Error(`길드가 가득 찼어요(최대 ${petCatalog_1.GUILD_MAX}명).`);
    c.members.push(userId);
    for (const x of (0, petData_1.petGuild)(guildId).clubs)
        x.requests = x.requests.filter(u => u !== userId);
    (0, petData_1.savePets)();
}
function createClub(guildId, userId, rawName, emoji, now = Date.now()) {
    const name = String(rawName ?? '').replace(/\s+/g, ' ').trim();
    if (!name || [...name].length > 12)
        throw new Error('길드 이름은 1~12자로 지어 주세요.');
    if ((0, profanity_1.findProfanity)(name, guildId, true))
        throw new Error('길드 이름에 욕설은 쓸 수 없어요.');
    if (!(0, playPets_1.petOf)(guildId, userId))
        throw new Error('펫이 있어야 길드를 만들 수 있어요.');
    if ((0, petBattle_1.clubOf)(guildId, userId))
        throw new Error('이미 길드에 들어가 있어요. 먼저 나와 주세요.');
    const g = (0, petData_1.petGuild)(guildId);
    if (g.clubs.some(c => c.name.toLowerCase() === name.toLowerCase()))
        throw new Error('같은 이름의 길드가 이미 있어요.');
    if (g.clubs.length >= 50)
        throw new Error('이 서버에는 길드를 더 만들 수 없어요(최대 50개).');
    const have = (0, fun_1.funUser)(guildId, userId).points;
    if (have < petCatalog_1.GUILD_COST)
        throw new Error(`포인트가 모자라요. 길드를 만들려면 ${petCatalog_1.GUILD_COST.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    (0, fun_1.addPoints)(guildId, userId, -petCatalog_1.GUILD_COST, `펫 길드 만들기: ${name}`);
    const id = 'c' + g.nextId++, c = { id, name, emoji: petCatalog_1.GUILD_EMOJIS.includes(String(emoji)) ? String(emoji) : petCatalog_1.GUILD_EMOJIS[g.nextId % petCatalog_1.GUILD_EMOJIS.length], leader: userId, members: [], open: true, requests: [], exp: 0, contrib: {}, at: now };
    g.clubs.push(c);
    join(guildId, c, userId);
    return c;
}
function joinClub(guildId, userId, id) {
    const c = byId(guildId, id);
    if (!(0, playPets_1.petOf)(guildId, userId))
        throw new Error('펫이 있어야 길드에 들어갈 수 있어요.');
    if ((0, petBattle_1.clubOf)(guildId, userId))
        throw new Error('이미 길드에 들어가 있어요. 먼저 나와 주세요.');
    if (c.open) {
        join(guildId, c, userId);
        return { club: c, joined: true };
    }
    if (c.requests.includes(userId))
        throw new Error('이미 신청했어요. 길드장이 받아 주면 들어가요.');
    if (c.requests.length >= 25)
        throw new Error('신청이 많이 밀려 있어요. 나중에 다시 신청해 주세요.');
    c.requests.push(userId);
    (0, petData_1.savePets)();
    return { club: c, joined: false };
}
function answerRequest(guildId, leader, userId, yes) {
    const c = needLeader(guildId, leader);
    if (!c.requests.includes(userId))
        throw new Error('그 신청을 찾지 못했어요.');
    if (yes) {
        if ((0, petBattle_1.clubOf)(guildId, userId)) {
            c.requests = c.requests.filter(u => u !== userId);
            (0, petData_1.savePets)();
            throw new Error('그 멤버는 이미 다른 길드에 들어갔어요.');
        }
        join(guildId, c, userId);
    }
    else {
        c.requests = c.requests.filter(u => u !== userId);
        (0, petData_1.savePets)();
    }
    return c;
}
function leaveClub(guildId, userId) {
    const c = needClub(guildId, userId), g = (0, petData_1.petGuild)(guildId);
    c.members = c.members.filter(u => u !== userId);
    delete c.contrib[userId];
    if (!c.members.length)
        g.clubs = g.clubs.filter(x => x !== c);
    else if (c.leader === userId)
        c.leader = [...c.members].sort((a, b) => (c.contrib[b] || 0) - (c.contrib[a] || 0))[0];
    (0, petData_1.savePets)();
    return { name: c.name, gone: !c.members.length, leader: c.leader };
}
function kickMember(guildId, leader, userId) {
    const c = needLeader(guildId, leader);
    if (userId === leader)
        throw new Error('길드장은 내보낼 수 없어요. 나가기를 써 주세요.');
    if (!c.members.includes(userId))
        throw new Error('길드원만 고를 수 있어요.');
    c.members = c.members.filter(u => u !== userId);
    delete c.contrib[userId];
    (0, petData_1.savePets)();
    return c;
}
function passLeader(guildId, leader, userId) {
    const c = needLeader(guildId, leader);
    if (!c.members.includes(userId) || userId === leader)
        throw new Error('다른 길드원을 골라 주세요.');
    c.leader = userId;
    (0, petData_1.savePets)();
    return c;
}
function setClubOpen(guildId, leader, open) { const c = needLeader(guildId, leader); c.open = open; (0, petData_1.savePets)(); return c; }
function donate(guildId, userId, amount) {
    const c = needClub(guildId, userId), have = (0, fun_1.funUser)(guildId, userId).points;
    if (!Number.isInteger(amount) || amount < 10 || amount > 100000 || amount % 10)
        throw new Error('기부는 10포인트 단위로 100,000포인트까지 할 수 있어요.');
    if (have < amount)
        throw new Error(`포인트가 모자라요. 지금 ${have.toLocaleString()}포인트가 있어요.`);
    const before = (0, petCatalog_1.guildLevel)(c.exp).level, exp = amount / 10;
    (0, fun_1.addPoints)(guildId, userId, -amount, `펫 길드 기부: ${c.name}`);
    c.exp += exp;
    c.contrib[userId] = (c.contrib[userId] || 0) + exp;
    (0, petData_1.savePets)();
    const after = (0, petCatalog_1.guildLevel)(c.exp).level;
    return { club: c, exp, level: after, up: after > before };
}
function clubView(c) { return { id: c.id, name: c.name, emoji: c.emoji, leader: c.leader, open: c.open, count: c.members.length, max: petCatalog_1.GUILD_MAX, exp: c.exp, ...(0, petCatalog_1.guildLevel)(c.exp) }; }
function clubBoard(guildId, limit = 10) { return [...(0, petData_1.peekPets)(guildId).clubs].sort((a, b) => b.exp - a.exp || a.at - b.at).slice(0, limit).map(clubView); }
