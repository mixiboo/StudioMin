"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MANAGER_STATUS_MESSAGES = exports.SERVER_STATUS_EVERY = exports.SERVER_STATUS = exports.STATUS_INTERVAL_MS = exports.STATUS_MESSAGES = void 0;
exports.statusSettings = statusSettings;
exports.setStatusSettings = setStatusSettings;
exports.formatStatus = formatStatus;
exports.pickStatus = pickStatus;
exports.startStatusRotator = startStatusRotator;
exports.startManagerStatus = startManagerStatus;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const M = bots_1.BOT_NAMES.member, Z = bots_1.BOT_NAMES.manager;
exports.STATUS_MESSAGES = [
    '🔊 한국어 음성 읽기',
    '🔊 채팅을 목소리로 읽어 드려요',
    '🗣️ 목소리는 대시보드에서 골라요',
    '🏆 /실시간-랭킹 확인하기',
    '⭐ 채팅하고 /레벨 올리기',
    '🐾 /펫 메뉴로 나만의 펫 키우기',
    '🥚 알을 데려오면 첫날은 경험치 2배',
    '🐲 펫과 함께 레이드 보스 잡기',
    '🐶 채팅만 해도 펫이 쑥쑥 자라요',
    '🛡️ 욕설은 걸러서 읽어요',
    `💕 ${Z}이랑 커플이에요`,
    `💌 관리는 내 짝꿍 ${Z}이 해요`,
    '🗳️ /투표로 의견 모으기',
    '🎁 /추첨으로 경품 이벤트',
    '🖥️ /대시보드로 웹에서 설정하기',
    '🎧 내 음성채널도 대시보드에서 관리',
    `💜 ${Z}의 짝꿍 ${M}`,
];
exports.STATUS_INTERVAL_MS = 10000;
exports.SERVER_STATUS = { member: '💜 {servers}개의 서버에서 일하는 중', manager: '🛠️ {servers}개의 서버에서 일하는 중' };
exports.SERVER_STATUS_EVERY = 4;
const file = () => node_path_1.default.resolve(process.env.STATUS_FILE || 'data/status.json');
let saved;
function load() {
    try {
        if (!node_fs_1.default.existsSync(file()))
            return undefined;
        const d = JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8'));
        const messages = Array.isArray(d?.messages) ? d.messages.map(String).filter((m) => !/음악|노래 틀기/.test(m)) : [];
        if (messages.length && typeof d.intervalSec === 'number')
            return { messages, intervalSec: d.intervalSec, showServers: d.showServers !== false };
    }
    catch {
        console.error('[상태] 저장 파일을 읽지 못해 기본 멘트를 써요.');
    }
    return undefined;
}
saved = load();
function statusSettings() {
    return { messages: [...(saved?.messages ?? exports.STATUS_MESSAGES)], intervalSec: saved?.intervalSec ?? exports.STATUS_INTERVAL_MS / 1000, showServers: saved?.showServers ?? true, isDefault: !saved };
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
        saved = { messages, intervalSec: sec, showServers: typeof input.showServers === 'boolean' ? input.showServers : saved?.showServers ?? true };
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
function serverTurn(turn, client) {
    return turn % exports.SERVER_STATUS_EVERY === 0 && (saved?.showServers ?? true) && (client.guilds?.cache?.size ?? 0) > 0;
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
    let index = -1, turn = 0;
    const update = () => {
        const servers = serverTurn(turn++, client);
        if (!servers)
            index = pickStatus(index, Math.random, list.length);
        const state = formatStatus(servers ? exports.SERVER_STATUS.member : list[index], client);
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
exports.MANAGER_STATUS_MESSAGES = [
    '🛡️ 서버를 지키는 중 · /대시보드',
    `💕 ${M}이랑 커플이에요`,
    `💌 우리 ${M} 괴롭히면 안 돼요`,
    `💜 ${M}은 놀고, 저는 지켜요`,
    '📜 서버 로그 꼼꼼히 기록 중',
    '🎫 문의는 /티켓으로 저한테',
    '👋 새 친구 환영 준비 완료',
    '✨ /꾸미기로 서버 예쁘게',
];
function startManagerStatus(client, intervalMs = 30000) {
    let index = -1, turn = 0;
    const update = () => {
        const servers = serverTurn(turn++, client);
        if (!servers)
            index = pickStatus(index, Math.random, exports.MANAGER_STATUS_MESSAGES.length);
        const state = formatStatus(servers ? exports.SERVER_STATUS.manager : exports.MANAGER_STATUS_MESSAGES[index], client);
        try {
            client.user?.setPresence({ activities: [{ name: state, state, type: discord_js_1.ActivityType.Custom }], status: 'online' });
        }
        catch {
            console.error('[상태] 관리봇 상태 멘트 변경 실패');
        }
    };
    update();
    const t = setInterval(update, intervalMs);
    t.unref?.();
    return () => clearInterval(t);
}
