"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.blockedText = exports.blockedList = exports.guildBlock = exports.userBlock = void 0;
exports.resetBlocklist = resetBlocklist;
exports.block = block;
exports.unblock = unblock;
exports.blockGate = blockGate;
exports.leaveIfBlocked = leaveIfBlocked;
exports.leaveBlocked = leaveBlocked;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const credits_1 = require("../utils/credits");
const file = () => node_path_1.default.resolve(process.env.BLOCKLIST_FILE || 'data/blocklist.json');
let data;
function load() {
    if (data)
        return data;
    const f = file();
    if (node_fs_1.default.existsSync(f)) {
        try {
            const d = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
            return data = { users: d.users ?? {}, guilds: d.guilds ?? {} };
        }
        catch (e) {
            console.error('[이용 제한] 저장 파일을 읽지 못했어요. 옆에 남겨 두고 새로 시작해요:', e?.message);
            try {
                node_fs_1.default.renameSync(f, `${f}.broken-${Date.now()}`);
            }
            catch { }
        }
    }
    return data = { users: {}, guilds: {} };
}
function save(next) {
    const f = file();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
    node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(next), { mode: 0o600 });
    node_fs_1.default.renameSync(f + '.tmp', f);
    data = next;
}
function resetBlocklist() { data = undefined; }
const has = (kind, id) => Object.prototype.hasOwnProperty.call(load()[kind], id);
const userBlock = (id) => has('users', id) ? load().users[id] : null;
exports.userBlock = userBlock;
const guildBlock = (id) => has('guilds', id) ? load().guilds[id] : null;
exports.guildBlock = guildBlock;
const blockedList = () => { const d = load(), rows = (k) => Object.entries(d[k]).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.at - a.at); return { users: rows('users'), guilds: rows('guilds') }; };
exports.blockedList = blockedList;
const ids = (env) => (env || '').split(/[\s,]+/).filter(Boolean);
function block(kind, id, reason, name, now = Date.now()) {
    const key = String(id ?? '').trim(), why = typeof reason === 'string' ? reason.trim() : '';
    if (!/^\d{5,25}$/.test(key))
        throw new Error('ID를 확인해 주세요. 숫자로만 되어 있어요.');
    if (!why || why.length > 200)
        throw new Error('사유를 1~200자로 적어 주세요. 막힌 사람에게도 보여요.');
    if (kind === 'users' && [...ids(process.env.DASHBOARD_DEVELOPER_IDS), ...ids(process.env.DASHBOARD_ADMIN_IDS)].includes(key))
        throw new Error('개발자 계정은 막을 수 없어요.');
    if (kind === 'guilds' && ids(process.env.DASHBOARD_DEV_GUILD_IDS).includes(key))
        throw new Error('개발자 테스트 서버는 막을 수 없어요.');
    const d = load();
    save({ ...d, [kind]: { ...d[kind], [key]: { reason: why, at: now, name: name.slice(0, 100) } } });
    return key;
}
function unblock(kind, id) {
    const key = String(id ?? '');
    if (!has(kind, key))
        throw new Error('이미 풀려 있어요.');
    const d = load(), { [key]: _gone, ...rest } = d[kind];
    save({ ...d, [kind]: rest });
}
const blockedText = (b) => `🚫 이 계정은 봇을 쓸 수 없게 되어 있어요.\n사유: ${b.reason}\n잘못된 것 같으면 \`/문의\`나 지원 서버로 알려 주세요.\n${credits_1.SUPPORT_URL}`;
exports.blockedText = blockedText;
const COMMANDS = ['도움말', '약관', '내정보삭제', '이의제기', '문의', '상태'];
const BUTTONS = ['dm:', 'consent:', 'delete-my-data:', 'verify:', 'rulequiz:', 'weekly:stop:', 'create-ticket-menu', 'close-ticket-button'];
async function blockGate(i) {
    const b = (0, exports.userBlock)(i.user.id);
    if (!b)
        return false;
    if (i.isAutocomplete()) {
        await i.respond([]);
        return true;
    }
    if ('commandName' in i && COMMANDS.includes(i.commandName))
        return false;
    if ('customId' in i && BUTTONS.some(p => i.customId.startsWith(p)))
        return false;
    if (i.isRepliable())
        await i.reply({ content: (0, exports.blockedText)(b), ephemeral: true, allowedMentions: { parse: [] } });
    return true;
}
async function leaveIfBlocked(guild) {
    if (!(0, exports.guildBlock)(guild.id))
        return false;
    await guild.leave();
    console.log(`[이용 제한] 막아 둔 서버(${guild.id})에서 나왔어요.`);
    return true;
}
async function leaveBlocked(bot) {
    for (const g of [...bot.guilds.cache.values()])
        await leaveIfBlocked(g).catch(e => console.error('[이용 제한] 서버에서 나오지 못했어요:', e?.message));
}
