"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.josa = exports.addDays = exports.dayNum = exports.DAY_MS = exports.MISSION_MAX = exports.PLAY_DEFAULTS = exports.MISSION_KINDS = void 0;
exports.savePlay = savePlay;
exports.savePlaySoon = savePlaySoon;
exports.flushPlay = flushPlay;
exports.playGuild = playGuild;
exports.peekGuild = peekGuild;
exports.playGuildIds = playGuildIds;
exports.playUser = playUser;
exports.peekUser = peekUser;
exports.playSettings = playSettings;
exports.setPlaySettings = setPlaySettings;
exports.weekStart = weekStart;
exports.deleteUserPlayData = deleteUserPlayData;
exports.deleteGuildPlayData = deleteGuildPlayData;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const fun_1 = require("./fun");
exports.MISSION_KINDS = ['voice', 'chat', 'checkin', 'win', 'feed', 'petplay', 'help'];
exports.PLAY_DEFAULTS = {
    noticeChannelId: null, foodBasic: 30, foodSnack: 80, foodFeast: 200,
    missionMode: 'auto', missionReward: 150, missionBonus: 300, customMissions: [],
    bondChannelId: null, bondHour: 9, bondDm: false, confessChannelId: null, confessFilter: true, confessReplies: true,
};
const file = node_path_1.default.resolve(process.env.PLAY_FILE || 'data/play.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('함께 놀기 파일(data/play.json) 형식이 잘못되었습니다.');
    data = loaded;
}
let dirty = false;
function savePlay() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data)); node_fs_1.default.renameSync(file + '.tmp', file); dirty = false; }
function savePlaySoon() { dirty = true; }
function flushPlay() { if (dirty)
    savePlay(); }
function playGuild(guildId) {
    var _a;
    return (_a = data.guilds)[guildId] ?? (_a[guildId] = { users: {}, bonds: [], requests: [], confessions: [], confessBlocked: [], nextId: 1, nextConfess: 1 });
}
function peekGuild(guildId) { return data.guilds[guildId]; }
function playGuildIds() { return Object.keys(data.guilds); }
function playUser(guildId, userId) { var _a; const u = (_a = playGuild(guildId).users)[userId] ?? (_a[userId] = { badges: {} }); u.badges ?? (u.badges = {}); return u; }
function peekUser(guildId, userId) { return data.guilds[guildId]?.users[userId] ?? { badges: {} }; }
function playSettings(guildId) { return { ...exports.PLAY_DEFAULTS, ...data.guilds[guildId]?.settings }; }
const int = (v, lo, hi, what) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
        throw new Error(`${what}: ${lo.toLocaleString()}~${hi.toLocaleString()} 사이의 정수로 입력해 주세요.`);
    return n;
};
exports.MISSION_MAX = { voice: 6000, chat: 5000, checkin: 7, win: 200, feed: 50, petplay: 42, help: 50 };
function setPlaySettings(guildId, patch) {
    const next = { ...playSettings(guildId) };
    const nums = [
        ['foodBasic', 100000, '사료 값'], ['foodSnack', 100000, '간식 값'], ['foodFeast', 100000, '특식 값'],
        ['missionReward', 100000, '미션 보상'], ['missionBonus', 100000, '모두 완료 보너스'], ['bondHour', 23, '기념일 알림 시각'],
    ];
    for (const [k, hi, what] of nums)
        if (patch[k] !== undefined)
            next[k] = int(patch[k], 0, hi, what);
    for (const k of ['noticeChannelId', 'bondChannelId', 'confessChannelId'])
        if (patch[k] !== undefined) {
            const v = patch[k];
            if (v && !/^\d{5,25}$/.test(String(v)))
                throw new Error('채널을 다시 골라 주세요.');
            next[k] = v ? String(v) : null;
        }
    for (const k of ['confessFilter', 'confessReplies', 'bondDm'])
        if (patch[k] !== undefined)
            next[k] = patch[k] === true;
    if (patch.missionMode !== undefined) {
        if (patch.missionMode !== 'auto' && patch.missionMode !== 'custom')
            throw new Error('미션 방식을 다시 골라 주세요.');
        next.missionMode = patch.missionMode;
    }
    if (patch.customMissions !== undefined) {
        const list = patch.customMissions;
        if (!Array.isArray(list) || list.length > exports.MISSION_KINDS.length)
            throw new Error('미션을 다시 골라 주세요.');
        next.customMissions = list.map(m => {
            const kind = m?.kind;
            if (!exports.MISSION_KINDS.includes(kind))
                throw new Error('미션 종류를 다시 골라 주세요.');
            return { kind, target: int(m.target, 1, exports.MISSION_MAX[kind], '미션 목표'), reward: int(m.reward, 0, 100000, '미션 보상') };
        });
        if (new Set(next.customMissions.map(m => m.kind)).size !== list.length)
            throw new Error('같은 종류의 미션은 하나만 넣을 수 있어요.');
    }
    if (next.missionMode === 'custom' && !next.customMissions.length)
        throw new Error('직접 정하기를 쓰려면 미션을 하나 이상 골라 주세요.');
    playGuild(guildId).settings = next;
    savePlay();
    return next;
}
exports.DAY_MS = 86400000;
const dayNum = (date) => Math.round(Date.parse(date + 'T00:00:00Z') / exports.DAY_MS);
exports.dayNum = dayNum;
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * exports.DAY_MS).toISOString().slice(0, 10);
exports.addDays = addDays;
function weekStart(now = Date.now()) { const d = (0, fun_1.kstDate)(now), wd = new Date(d + 'T00:00:00Z').getUTCDay(); return (0, exports.addDays)(d, -((wd + 6) % 7)); }
var josa_1 = require("../utils/josa");
Object.defineProperty(exports, "josa", { enumerable: true, get: function () { return josa_1.josa; } });
function deleteUserPlayData(guildId, userId) {
    const gd = data.guilds[guildId];
    if (!gd)
        return false;
    let changed = false;
    if (userId in gd.users) {
        delete gd.users[userId];
        changed = true;
    }
    const beforeBonds = gd.bonds.length;
    gd.bonds = gd.bonds.filter(b => b.a !== userId && b.b !== userId);
    if (gd.bonds.length !== beforeBonds)
        changed = true;
    const beforeConf = gd.confessions.length;
    gd.confessions = gd.confessions.filter(c => c.uid !== userId);
    if (gd.confessions.length !== beforeConf)
        changed = true;
    for (const c of gd.confessions) {
        const mine = c.replies.filter(r => r.uid === userId);
        if (!mine.length)
            continue;
        const x = (0, jsonStore_1.nobody)();
        for (const r of mine)
            r.uid = x;
        changed = true;
    }
    if (changed)
        savePlay();
    return changed;
}
function deleteGuildPlayData(guildId) {
    if (!(guildId in data.guilds))
        return false;
    delete data.guilds[guildId];
    savePlay();
    return true;
}
