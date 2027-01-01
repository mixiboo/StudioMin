"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GAME_NAMES = exports.GAME_KINDS = exports.DEFAULT_SETTINGS = void 0;
exports.saveFun = saveFun;
exports.kstDate = kstDate;
exports.kstHour = kstHour;
exports.onFun = onFun;
exports.funSettings = funSettings;
exports.setFunSettings = setFunSettings;
exports.funUser = funUser;
exports.addPoints = addPoints;
exports.rewardPlay = rewardPlay;
exports.returnPoints = returnPoints;
exports.setPoints = setPoints;
exports.transferPoints = transferPoints;
exports.checkin = checkin;
exports.checkedInToday = checkedInToday;
exports.rewardGame = rewardGame;
exports.gameAllowed = gameAllowed;
exports.pointRank = pointRank;
exports.pointBoard = pointBoard;
exports.gameBoard = gameBoard;
exports.pointLog = pointLog;
exports.shopItems = shopItems;
exports.addShopItem = addShopItem;
exports.removeShopItem = removeShopItem;
exports.checkPurchase = checkPurchase;
exports.finishPurchase = finishPurchase;
exports.giveTitle = giveTitle;
exports.setTitle = setTitle;
exports.quizList = quizList;
exports.addQuiz = addQuiz;
exports.removeQuiz = removeQuiz;
exports.logQuiz = logQuiz;
exports.quizLog = quizLog;
exports.setBirthday = setBirthday;
exports.clearBirthday = clearBirthday;
exports.birthdaysOn = birthdaysOn;
exports.upcomingBirthdays = upcomingBirthdays;
exports.birthdayState = birthdayState;
exports.markBirthdayDone = markBirthdayDone;
exports.setBirthdayRole = setBirthdayRole;
exports.funGuildIds = funGuildIds;
exports.deleteUserFunData = deleteUserFunData;
exports.deleteGuildFunData = deleteGuildFunData;
const settingWatch_1 = require("../utils/settingWatch");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.DEFAULT_SETTINGS = {
    checkinPoints: 100, streakBonus: 10, streakBonusMax: 100, gameReward: 30, gameDailyLimit: 10, gameChannels: [],
    quizReward: 100, quizSeconds: 60,
    birthdayChannelId: null, birthdayRoleId: null, birthdayMessage: '🎂 오늘은 {멤버}님의 생일이에요! 다 같이 축하해 주세요!', birthdayPoints: 200, birthdayHour: 9,
};
exports.GAME_KINDS = ['rps', 'baseball', 'word', 'chosung', 'quiz'];
exports.GAME_NAMES = { rps: '가위바위보', baseball: '숫자야구', word: '끝말잇기', chosung: '초성 퀴즈', quiz: '서버 퀴즈' };
const file = node_path_1.default.resolve(process.env.FUN_FILE || 'data/fun.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('포인트 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function saveFun() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data)); node_fs_1.default.renameSync(file + '.tmp', file); }
function g(guildId) {
    var _a;
    const x = (_a = data.guilds)[guildId] ?? (_a[guildId] = { users: {}, shop: [], quizzes: [], quizLog: [], log: [] });
    x.users ?? (x.users = {});
    x.shop ?? (x.shop = []);
    x.quizzes ?? (x.quizzes = []);
    x.quizLog ?? (x.quizLog = []);
    x.log ?? (x.log = []);
    return x;
}
function newId(guildId, prefix) { const x = g(guildId); x.nextId = (x.nextId || 0) + 1; return prefix + x.nextId; }
function kstDate(now = Date.now()) { return new Date(now + 9 * 3600000).toISOString().slice(0, 10); }
function kstHour(now = Date.now()) { return new Date(now + 9 * 3600000).getUTCHours(); }
const prevDay = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
const listeners = [];
function onFun(fn) { listeners.push(fn); }
function emit(event, guildId, userId) { for (const fn of listeners)
    try {
        fn(event, guildId, userId);
    }
    catch (e) {
        console.error('참여 기능 알림 처리 실패:', e?.message ?? e);
    } }
function funSettings(guildId) { return { ...exports.DEFAULT_SETTINGS, ...data.guilds[guildId]?.settings }; }
const clampInt = (v, lo, hi, what) => {
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
        throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해 주세요.`);
    return n;
};
function setFunSettings(guildId, patch) {
    const cur = funSettings(guildId), next = { ...cur };
    const nums = [
        ['checkinPoints', 0, 100000, '출석 포인트'], ['streakBonus', 0, 100000, '연속 출석 보너스'], ['streakBonusMax', 0, 1000000, '연속 보너스 최대치'],
        ['gameReward', 0, 100000, '게임 보상'], ['gameDailyLimit', 0, 1000, '하루 게임 보상 횟수'], ['quizReward', 0, 1000000, '퀴즈 보상'],
        ['quizSeconds', 10, 600, '퀴즈 제한 시간(초)'], ['birthdayPoints', 0, 1000000, '생일 선물 포인트'], ['birthdayHour', 0, 23, '생일 알림 시각'],
    ];
    for (const [k, lo, hi, what] of nums)
        if (patch[k] !== undefined)
            next[k] = clampInt(patch[k], lo, hi, what);
    if (patch.gameChannels !== undefined) {
        if (!Array.isArray(patch.gameChannels) || patch.gameChannels.length > 25)
            throw new Error('게임 채널은 25개까지 고를 수 있어요.');
        next.gameChannels = [...new Set(patch.gameChannels.map(String).filter(x => /^\d{5,25}$/.test(x)))];
    }
    for (const k of ['birthdayChannelId', 'birthdayRoleId'])
        if (patch[k] !== undefined) {
            const v = patch[k];
            if (v !== null && !/^\d{5,25}$/.test(String(v)))
                throw new Error('채널이나 역할을 다시 골라 주세요.');
            next[k] = v ? String(v) : null;
        }
    if (patch.birthdayMessage !== undefined) {
        const m = String(patch.birthdayMessage).trim();
        if (!m || m.length > 500)
            throw new Error('생일 메시지는 1~500자로 써 주세요.');
        next.birthdayMessage = m;
    }
    g(guildId).settings = next;
    saveFun();
    (0, settingWatch_1.settingChanged)('fun', guildId, cur, next);
    return next;
}
function funUser(guildId, userId) {
    const u = data.guilds[guildId]?.users[userId];
    const base = { points: 0, earned: 0, streak: 0, bestStreak: 0, checkins: 0, titles: [], wins: {} };
    return { ...base, ...u, titles: [...(u?.titles || [])], wins: { ...(u?.wins || {}) } };
}
function mut(guildId, userId) {
    const users = g(guildId).users;
    const u = users[userId] ?? (users[userId] = { points: 0, earned: 0, streak: 0, bestStreak: 0, checkins: 0, titles: [], wins: {} });
    u.titles ?? (u.titles = []);
    u.wins ?? (u.wins = {});
    return u;
}
function log(guildId, userId, delta, reason) {
    const l = g(guildId).log;
    l.unshift({ at: Date.now(), userId, delta, reason });
    if (l.length > 100)
        l.length = 100;
}
function addPoints(guildId, userId, delta, reason) {
    if (!Number.isInteger(delta) || Math.abs(delta) > 100000000)
        throw new Error('포인트는 정수로 입력해 주세요.');
    const u = mut(guildId, userId), before = u.points;
    u.points = Math.max(0, u.points + delta);
    if (delta > 0)
        u.earned = (u.earned || 0) + delta;
    log(guildId, userId, u.points - before, reason);
    saveFun();
    return u.points;
}
function rewardPlay(guildId, userId, amount, reason, now = Date.now()) {
    const limit = funSettings(guildId).gameDailyLimit, u = mut(guildId, userId), today = kstDate(now);
    if (amount <= 0)
        return 0;
    if (u.rewardDay !== today) {
        u.rewardDay = today;
        u.rewardsToday = 0;
    }
    if (limit && (u.rewardsToday || 0) >= limit)
        return 0;
    u.rewardsToday = (u.rewardsToday || 0) + 1;
    addPoints(guildId, userId, amount, reason);
    return amount;
}
function returnPoints(guildId, userId, amount, reason) {
    if (!Number.isInteger(amount) || amount < 0 || amount > 100000000)
        throw new Error('포인트는 정수로 입력해 주세요.');
    const u = mut(guildId, userId);
    u.points += amount;
    log(guildId, userId, amount, reason);
    saveFun();
    return u.points;
}
function setPoints(guildId, userId, value, reason) {
    if (!Number.isInteger(value) || value < 0 || value > 100000000)
        throw new Error('포인트는 0~100,000,000 사이의 정수로 입력해 주세요.');
    const u = mut(guildId, userId), before = u.points;
    u.points = value;
    log(guildId, userId, value - before, reason);
    saveFun();
    return value;
}
function transferPoints(guildId, from, to, amount) {
    if (from === to)
        throw new Error('나에게는 보낼 수 없어요.');
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000000)
        throw new Error('보낼 포인트는 1 이상의 정수로 입력해 주세요.');
    const a = mut(guildId, from);
    if (a.points < amount)
        throw new Error(`포인트가 모자라요. 지금 ${a.points.toLocaleString()}포인트가 있어요.`);
    const b = mut(guildId, to);
    a.points -= amount;
    b.points += amount;
    log(guildId, from, -amount, '선물 보냄');
    log(guildId, to, amount, '선물 받음');
    saveFun();
    return { from: a.points, to: b.points };
}
function checkin(guildId, userId, now = Date.now()) {
    const s = funSettings(guildId), today = kstDate(now), u = mut(guildId, userId);
    if (u.lastCheckin === today)
        return { already: true, gained: 0, bonus: 0, streak: u.streak, points: u.points, checkins: u.checkins };
    u.streak = u.lastCheckin === prevDay(today) ? u.streak + 1 : 1;
    u.bestStreak = Math.max(u.bestStreak || 0, u.streak);
    u.lastCheckin = today;
    u.checkins = (u.checkins || 0) + 1;
    const bonus = Math.min(s.streakBonus * (u.streak - 1), s.streakBonusMax), gained = s.checkinPoints + bonus;
    u.points += gained;
    u.earned = (u.earned || 0) + gained;
    log(guildId, userId, gained, `출석 (${u.streak}일 연속)`);
    saveFun();
    const points = u.points;
    emit('checkin', guildId, userId);
    return { already: false, gained, bonus, streak: u.streak, points, checkins: u.checkins };
}
function checkedInToday(guildId, userId, now = Date.now()) { return data.guilds[guildId]?.users[userId]?.lastCheckin === kstDate(now); }
function rewardGame(guildId, userId, kind, amount, now = Date.now()) {
    const s = funSettings(guildId), u = mut(guildId, userId), today = kstDate(now);
    u.wins[kind] = (u.wins[kind] || 0) + 1;
    const reward = amount ?? s.gameReward;
    if (kind !== 'quiz') {
        if (u.rewardDay !== today) {
            u.rewardDay = today;
            u.rewardsToday = 0;
        }
        if (s.gameDailyLimit && (u.rewardsToday || 0) >= s.gameDailyLimit) {
            saveFun();
            emit('win', guildId, userId);
            return 0;
        }
        u.rewardsToday = (u.rewardsToday || 0) + 1;
    }
    if (reward > 0) {
        u.points += reward;
        u.earned = (u.earned || 0) + reward;
        log(guildId, userId, reward, `${exports.GAME_NAMES[kind]} 승리`);
    }
    saveFun();
    emit('win', guildId, userId);
    return reward;
}
function gameAllowed(guildId, channelId) { const c = funSettings(guildId).gameChannels; return !c.length || c.includes(channelId); }
function pointRank(guildId, userId) {
    const list = Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.points > 0).sort((a, b) => b[1].points - a[1].points);
    const i = list.findIndex(([id]) => id === userId);
    return { rank: i < 0 ? null : i + 1, total: list.length };
}
function pointBoard(guildId, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.points > 0).sort((a, b) => b[1].points - a[1].points).slice(0, limit)
        .map(([id, u]) => ({ id, points: u.points, streak: u.streak, title: u.title || null }));
}
function gameBoard(guildId, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).map(([id, u]) => ({ id, wins: Object.values(u.wins || {}).reduce((a, b) => a + (b || 0), 0), byGame: u.wins || {} }))
        .filter(x => x.wins > 0).sort((a, b) => b.wins - a.wins).slice(0, limit);
}
function pointLog(guildId, limit = 30) { return (data.guilds[guildId]?.log || []).slice(0, limit); }
function shopItems(guildId) { return [...(data.guilds[guildId]?.shop || [])]; }
function addShopItem(guildId, item) {
    const shop = g(guildId).shop;
    if (shop.length >= 25)
        throw new Error('상점 물건은 25개까지 올릴 수 있어요.');
    const name = String(item.name || '').trim();
    if (!name || name.length > 50)
        throw new Error('물건 이름은 1~50자로 써 주세요.');
    const price = clampInt(item.price, 0, 100000000, '가격');
    const roleId = item.roleId ? String(item.roleId) : null;
    if (roleId && !/^\d{5,25}$/.test(roleId))
        throw new Error('역할을 다시 골라 주세요.');
    if (roleId && shop.some(x => x.roleId === roleId))
        throw new Error('그 역할은 이미 상점에 있어요.');
    const title = roleId ? undefined : (String(item.title || '').trim() || name);
    if (title && title.length > 30)
        throw new Error('칭호는 30자까지 쓸 수 있어요.');
    const stock = item.stock === null || item.stock === undefined || item.stock === '' ? null : clampInt(item.stock, 1, 100000, '재고');
    const desc = item.desc ? String(item.desc).trim().slice(0, 100) : undefined;
    const it = { id: newId(guildId, 's'), name, kind: roleId ? 'role' : 'title', ...(roleId ? { roleId } : { title }), price, ...(desc ? { desc } : {}), stock, sold: 0 };
    shop.push(it);
    saveFun();
    return it;
}
function removeShopItem(guildId, id) {
    const shop = g(guildId).shop, i = shop.findIndex(x => x.id === id);
    if (i < 0)
        throw new Error('그 물건을 찾지 못했어요.');
    const [it] = shop.splice(i, 1);
    saveFun();
    return it;
}
function checkPurchase(guildId, userId, itemId, hasRole) {
    const it = data.guilds[guildId]?.shop.find(x => x.id === itemId);
    if (!it)
        throw new Error('그 물건을 찾지 못했어요. 상점을 다시 열어 주세요.');
    const u = funUser(guildId, userId);
    if (it.stock !== null && it.sold >= it.stock)
        throw new Error('다 팔렸어요.');
    if (it.kind === 'title' && u.titles.includes(it.title))
        throw new Error('이미 가지고 있는 칭호예요. /상점 칭호에서 바꿔 달 수 있어요.');
    if (it.kind === 'role' && hasRole?.(it.roleId))
        throw new Error('이미 그 역할을 가지고 있어요.');
    if (u.points < it.price)
        throw new Error(`포인트가 모자라요. ${it.price.toLocaleString()}포인트가 필요하고 지금 ${u.points.toLocaleString()}포인트가 있어요.`);
    return it;
}
function finishPurchase(guildId, userId, itemId) {
    const it = g(guildId).shop.find(x => x.id === itemId), u = mut(guildId, userId);
    u.points -= it.price;
    it.sold++;
    if (it.kind === 'title') {
        u.titles.push(it.title);
        u.title = it.title;
    }
    log(guildId, userId, -it.price, `상점: ${it.name}`);
    saveFun();
    return { item: it, points: u.points };
}
function giveTitle(guildId, userId, title) {
    const u = mut(guildId, userId);
    if (u.titles.includes(title))
        return false;
    u.titles.push(title);
    saveFun();
    return true;
}
function setTitle(guildId, userId, title) {
    const u = mut(guildId, userId);
    if (title && !u.titles.includes(title))
        throw new Error('가지고 있는 칭호만 달 수 있어요.');
    u.title = title || null;
    saveFun();
    return u.title;
}
function quizList(guildId) { return [...(data.guilds[guildId]?.quizzes || [])]; }
function addQuiz(guildId, q) {
    const list = g(guildId).quizzes;
    if (list.length >= 200)
        throw new Error('퀴즈 문제는 200개까지 등록할 수 있어요.');
    const question = String(q.question || '').trim();
    if (!question || question.length > 300)
        throw new Error('문제는 1~300자로 써 주세요.');
    const answers = [...new Set((Array.isArray(q.answers) ? q.answers : String(q.answers || '').split(',')).map(a => String(a).trim()).filter(Boolean))];
    if (!answers.length || answers.length > 10 || answers.some(a => a.length > 50))
        throw new Error('정답은 쉼표로 나눠서 1~10개, 하나에 50자까지 써 주세요.');
    const reward = q.reward === null || q.reward === undefined || q.reward === '' ? null : clampInt(q.reward, 0, 1000000, '보상');
    const hint = q.hint ? String(q.hint).trim().slice(0, 100) : undefined;
    const it = { id: newId(guildId, 'q'), question, answers, reward, ...(hint ? { hint } : {}) };
    list.push(it);
    saveFun();
    return it;
}
function removeQuiz(guildId, id) {
    const list = g(guildId).quizzes, i = list.findIndex(x => x.id === id);
    if (i < 0)
        throw new Error('그 문제를 찾지 못했어요.');
    const [it] = list.splice(i, 1);
    saveFun();
    return it;
}
function logQuiz(guildId, entry) { const l = g(guildId).quizLog; l.unshift(entry); if (l.length > 20)
    l.length = 20; saveFun(); if (entry.winnerId)
    emit('quiz', guildId, entry.winnerId); }
function quizLog(guildId) { return [...(data.guilds[guildId]?.quizLog || [])]; }
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function setBirthday(guildId, userId, month, day) {
    clampInt(month, 1, 12, '월');
    if (!Number.isInteger(day) || day < 1 || day > DAYS[month - 1])
        throw new Error(`${month}월은 1~${DAYS[month - 1]}일 중에서 골라 주세요.`);
    const u = mut(guildId, userId);
    u.birthday = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    saveFun();
    return u.birthday;
}
function clearBirthday(guildId, userId) { const u = mut(guildId, userId); const had = !!u.birthday; delete u.birthday; saveFun(); return had; }
function birthdaysOn(guildId, date) {
    const md = date.slice(5), y = Number(date.slice(0, 4)), leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.birthday === md || (!leap && md === '02-28' && u.birthday === '02-29')).map(([id]) => id);
}
function upcomingBirthdays(guildId, days = 60, now = Date.now()) {
    const today = Date.parse(kstDate(now) + 'T00:00:00Z'), y = new Date(today).getUTCFullYear(), out = [];
    for (const [id, u] of Object.entries(data.guilds[guildId]?.users || {})) {
        if (!u.birthday)
            continue;
        const [m, d] = u.birthday.split('-').map(Number);
        let t = Date.UTC(y, m - 1, d);
        if (t < today)
            t = Date.UTC(y + 1, m - 1, d);
        const inDays = Math.round((t - today) / 86400000);
        if (inDays <= days)
            out.push({ id, birthday: u.birthday, inDays });
    }
    return out.sort((a, b) => a.inDays - b.inDays);
}
function birthdayState(guildId) { const x = g(guildId); return { done: x.bdayDone || null, roles: { ...(x.bdayRole || {}) } }; }
function markBirthdayDone(guildId, date) { g(guildId).bdayDone = date; saveFun(); }
function setBirthdayRole(guildId, userId, date) {
    const x = g(guildId);
    x.bdayRole ?? (x.bdayRole = {});
    if (date)
        x.bdayRole[userId] = date;
    else
        delete x.bdayRole[userId];
    saveFun();
}
function funGuildIds() { return Object.keys(data.guilds); }
function deleteUserFunData(guildId, userId) {
    const gd = data.guilds[guildId];
    if (!gd)
        return false;
    let changed = false;
    if (userId in gd.users) {
        delete gd.users[userId];
        changed = true;
    }
    if (gd.bdayRole && userId in gd.bdayRole) {
        delete gd.bdayRole[userId];
        changed = true;
    }
    const beforeLog = gd.log.length;
    gd.log = gd.log.filter(l => l.userId !== userId);
    if (gd.log.length !== beforeLog)
        changed = true;
    if (changed)
        saveFun();
    return changed;
}
function deleteGuildFunData(guildId) {
    if (!(guildId in data.guilds))
        return false;
    delete data.guilds[guildId];
    saveFun();
    return true;
}
