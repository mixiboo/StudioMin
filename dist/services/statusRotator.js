"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATUS_INTERVAL_MS = exports.STATUS_MESSAGES = void 0;
exports.statusSettings = statusSettings;
exports.setStatusSettings = setStatusSettings;
exports.formatStatus = formatStatus;
exports.pickStatus = pickStatus;
exports.startStatusRotator = startStatusRotator;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
exports.STATUS_MESSAGES = [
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
exports.STATUS_INTERVAL_MS = 10000;
const file = () => node_path_1.default.resolve(process.env.STATUS_FILE || 'data/status.json');
let saved;
function load() {
    try {
        if (!node_fs_1.default.existsSync(file()))
            return undefined;
        const d = JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8'));
        const messages = Array.isArray(d?.messages) ? d.messages.map(String).filter((m) => !/음악|노래 틀기/.test(m)) : [];
        if (messages.length && typeof d.intervalSec === 'number')
            return { messages, intervalSec: d.intervalSec };
    }
    catch {
        console.error('[상태] 저장 파일을 읽지 못해 기본 멘트를 써요.');
    }
    return undefined;
}
saved = load();
function statusSettings() {
    return { messages: [...(saved?.messages ?? exports.STATUS_MESSAGES)], intervalSec: saved?.intervalSec ?? exports.STATUS_INTERVAL_MS / 1000, isDefault: !saved };
}
function setStatusSettings(input) {
    if (input.reset) {
        saved = undefined;
        try {
            node_fs_1.default.rmSync(file(), { force: true });
        }
        catch { }
    }
    else {
        const messages = (Array.isArray(input.messages) ? input.messages : []).map(m => String(m).trim()).filter(Boolean);
        if (!messages.length)
            throw new Error('상태 멘트를 한 줄 이상 적어 주세요.');
        if (messages.length > 50)
            throw new Error('상태 멘트는 50개까지 정할 수 있어요.');
        if (messages.some(m => m.length > 128))
            throw new Error('상태 멘트는 한 줄에 128자까지 쓸 수 있어요.');
        const sec = Number(input.intervalSec);
        if (!Number.isInteger(sec) || sec < 5 || sec > 3600)
            throw new Error('바뀌는 간격은 5~3600초 사이로 정해 주세요.');
        saved = { messages, intervalSec: sec };
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file()), { recursive: true });
        node_fs_1.default.writeFileSync(file() + '.tmp', JSON.stringify(saved, null, 2));
        node_fs_1.default.renameSync(file() + '.tmp', file());
    }
    if (activeClient)
        startStatusRotator(activeClient);
    return statusSettings();
}
function formatStatus(text, client) {
    return text.replace('{servers}', String(client.guilds?.cache?.size ?? 0));
}
function pickStatus(previous, random = Math.random, count = exports.STATUS_MESSAGES.length) {
    if (count <= 1)
        return 0;
    let next = Math.floor(random() * (count - 1));
    if (next >= previous && previous >= 0)
        next += 1;
    return next;
}
let timer;
let activeClient;
function startStatusRotator(client, intervalMs) {
    if (timer)
        clearInterval(timer);
    activeClient = client;
    const list = saved?.messages ?? exports.STATUS_MESSAGES;
    const every = intervalMs ?? (saved ? saved.intervalSec * 1000 : exports.STATUS_INTERVAL_MS);
    let index = -1;
    const update = () => {
        index = pickStatus(index, Math.random, list.length);
        const state = formatStatus(list[index], client);
        try {
            client.user?.setPresence({ activities: [{ name: state, state, type: discord_js_1.ActivityType.Custom }], status: 'online' });
        }
        catch (error) {
            console.error('[상태] 상태 멘트 변경 실패:', error);
        }
    };
    update();
    timer = setInterval(update, every);
    timer.unref?.();
    return () => { if (timer)
        clearInterval(timer); timer = undefined; activeClient = undefined; };
}
