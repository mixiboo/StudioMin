"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.repeatLabels = void 0;
exports.parseWhen = parseWhen;
exports.formatKst = formatKst;
exports.parseColor = parseColor;
exports.listAnnouncements = listAnnouncements;
exports.addAnnouncement = addAnnouncement;
exports.removeAnnouncement = removeAnnouncement;
exports.pauseAnnouncement = pauseAnnouncement;
exports.sendAnnouncementNow = sendAnnouncementNow;
exports.announcementPayload = announcementPayload;
exports.advance = advance;
exports.runDue = runDue;
exports.startAnnouncements = startAnnouncements;
const maintenance_1 = require("./maintenance");
const jsonStore_1 = require("../utils/jsonStore");
const bots_1 = require("../bots");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = require("node:crypto");
const discord_js_1 = require("discord.js");
const duration_1 = require("../utils/duration");
exports.repeatLabels = { once: '한 번', daily: '매일', weekly: '매주' };
const file = node_path_1.default.resolve(process.env.ANNOUNCEMENTS_FILE || 'data/announcements.json');
let data = { items: [] };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || !Array.isArray(loaded.items))
        throw new Error('예약 공지 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
const KST = 9 * 3600000;
const DAY = 86400000;
function parseWhen(text, now = Date.now()) {
    const t = text.trim().replace(/\s+/g, ' ');
    const k = new Date(now + KST);
    let m = t.match(/^(?:(오늘|내일|모레) ?)?(\d{1,2}):(\d{2})$/);
    if (m) {
        const add = { '오늘': 0, '내일': 1, '모레': 2 }[m[1]] ?? 0;
        let at = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + add, Number(m[2]), Number(m[3])) - KST;
        if (Number(m[2]) > 23 || Number(m[3]) > 59)
            return NaN;
        if (!m[1] && at <= now)
            at += DAY;
        return at;
    }
    m = t.match(/^(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2}) (\d{1,2}):(\d{2})$/);
    if (m) {
        const [y, mo, d, h, mi] = [m[1] ? Number(m[1]) : k.getUTCFullYear(), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59)
            return NaN;
        let at = Date.UTC(y, mo - 1, d, h, mi) - KST;
        if (new Date(at + KST).getUTCDate() !== d)
            return NaN;
        if (!m[1] && at <= now)
            at = Date.UTC(y + 1, mo - 1, d, h, mi) - KST;
        return at;
    }
    const rel = (0, duration_1.parseDuration)(t.replace(/(뒤|후)$/, ''));
    return Number.isFinite(rel) && !/^\d+$/.test(t) ? now + rel : NaN;
}
function formatKst(at) {
    const d = new Date(at + KST), p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
function parseColor(text) {
    if (!text)
        return 0x5865F2;
    const named = { 빨강: 0xED4245, 주황: 0xE67E22, 노랑: 0xFEE75C, 초록: 0x57F287, 파랑: 0x3498DB, 보라: 0x9B59B6, 분홍: 0xEB459E, 검정: 0x23272A, 하양: 0xFFFFFF };
    if (named[text.trim()] !== undefined)
        return named[text.trim()];
    const hex = text.trim().replace(/^#/, '');
    if (!/^[0-9a-f]{6}$/i.test(hex))
        throw new Error('색상은 #5865F2 같은 형식이나 빨강·주황·노랑·초록·파랑·보라·분홍으로 입력해주세요.');
    return parseInt(hex, 16);
}
function listAnnouncements(guildId) { return data.items.filter(a => a.guildId === guildId).sort((a, b) => a.nextAt - b.nextAt); }
function addAnnouncement(a) {
    if (listAnnouncements(a.guildId).length >= 25)
        throw new Error('예약 공지는 서버마다 25개까지 만들 수 있어요.');
    if (!Number.isFinite(a.nextAt) || a.nextAt < Date.now() + 30000)
        throw new Error('시각은 지금부터 30초 이후로 정해주세요.');
    if (a.nextAt > Date.now() + 366 * DAY)
        throw new Error('1년 안의 시각으로 정해주세요.');
    const item = { ...a, id: (0, node_crypto_1.randomBytes)(3).toString('hex') };
    data.items.push(item);
    try {
        save();
    }
    catch (e) {
        data.items.pop();
        throw e;
    }
    return item;
}
function removeAnnouncement(guildId, id) {
    const old = data.items, next = old.filter(a => !(a.guildId === guildId && a.id === id));
    if (next.length === old.length)
        throw new Error('그 ID의 예약 공지가 없어요. `/예약공지 목록`에서 확인해주세요.');
    data.items = next;
    try {
        save();
    }
    catch (e) {
        data.items = old;
        throw e;
    }
}
function pauseAnnouncement(guildId, id, paused, newAt, now = Date.now()) {
    const a = data.items.find(x => x.guildId === guildId && x.id === id);
    if (!a)
        throw new Error('그 ID의 예약 공지가 없어요.');
    const before = { ...a };
    a.paused = paused;
    if (!paused && a.nextAt <= now) {
        if (a.repeat !== 'once')
            a.nextAt = advance(a, now);
        else if (newAt && Number.isFinite(newAt) && newAt > now + 30000)
            a.nextAt = newAt;
        else {
            Object.assign(a, before);
            throw new Error('예약 시각이 이미 지났어요. 새 시각으로 다시 만들어 주세요.');
        }
    }
    try {
        save();
    }
    catch (e) {
        Object.assign(a, before);
        throw e;
    }
    return a;
}
async function sendAnnouncementNow(client, guildId, id) {
    const a = data.items.find(x => x.guildId === guildId && x.id === id);
    if (!a)
        throw new Error('그 ID의 예약 공지가 없어요.');
    const ch = await (0, bots_1.botForChannel)('manager', a.channelId, client).channels.fetch(a.channelId).catch(() => null);
    if (!ch?.isTextBased() || !('send' in ch))
        throw new Error('공지 채널을 찾지 못했어요.');
    await ch.send(announcementPayload(a)).catch(() => { throw new Error('공지를 올리지 못했어요. 채널 권한을 확인해주세요.'); });
}
function announcementPayload(a) {
    const e = new discord_js_1.EmbedBuilder().setColor(a.color).setDescription(a.content.replace(/\\n/g, '\n').slice(0, 4000)).setTimestamp();
    if (a.title)
        e.setTitle(a.title.slice(0, 256));
    return { content: a.mentionRoleId ? (a.mentionRoleId === a.guildId ? '@everyone' : `<@&${a.mentionRoleId}>`) : undefined, embeds: [e], allowedMentions: a.mentionRoleId ? (a.mentionRoleId === a.guildId ? { parse: ['everyone'] } : { roles: [a.mentionRoleId] }) : { parse: [] } };
}
function advance(a, now) {
    if (a.repeat === 'once')
        return undefined;
    const step = a.repeat === 'daily' ? DAY : 7 * DAY;
    let next = a.nextAt + step;
    if (next <= now)
        next += Math.ceil((now - next + 1) / step) * step;
    return next;
}
let running = false;
async function runDue(client, now = Date.now()) {
    if (running)
        return;
    running = true;
    try {
        const due = data.items.filter(a => a.nextAt <= now && !a.paused);
        if ((0, maintenance_1.isFeatureBlocked)('manager', 'announce', { now })) {
            const late = due.filter(a => !a.held && now - a.nextAt <= 3600000);
            for (const a of late)
                a.held = true;
            if (late.length)
                save();
            return;
        }
        for (const a of due) {
            if (a.held || now - a.nextAt <= 3600000) {
                const ch = await (0, bots_1.botForChannel)('manager', a.channelId, client).channels.fetch(a.channelId).catch(() => null);
                if (ch?.isTextBased() && 'send' in ch)
                    await ch.send(announcementPayload(a)).catch(() => console.error('예약 공지 전송 실패: 채널 권한을 확인해주세요.'));
            }
            delete a.held;
            const next = advance(a, now);
            if (next === undefined)
                data.items = data.items.filter(x => x !== a);
            else
                a.nextAt = next;
        }
        if (due.length)
            save();
    }
    finally {
        running = false;
    }
}
function startAnnouncements(client) {
    const t = setInterval(() => { void runDue(client).catch(() => console.error('예약 공지 처리 실패')); }, 20000);
    t.unref();
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const keep = data.items.filter(a => a.guildId !== id);
    if (keep.length === data.items.length)
        return false;
    data.items = keep;
    save();
    return true;
});
