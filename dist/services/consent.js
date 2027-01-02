"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mayRecord = exports.active = exports.agreed = exports.CONSENT_VERSION = void 0;
exports.consentOf = consentOf;
exports.agree = agree;
exports.withdraw = withdraw;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const blocklist_1 = require("./blocklist");
exports.CONSENT_VERSION = 1;
const file = () => node_path_1.default.resolve(process.env.CONSENT_FILE || 'data/consent.json');
let users;
function load() {
    if (users)
        return users;
    const f = file();
    if (node_fs_1.default.existsSync(f)) {
        try {
            return users = (JSON.parse(node_fs_1.default.readFileSync(f, 'utf8')).users ?? {});
        }
        catch (e) {
            console.error('[동의] 저장 파일을 읽지 못해 다시 동의를 받아요:', e?.message);
            try {
                node_fs_1.default.renameSync(f, `${f}.broken-${Date.now()}`);
            }
            catch { }
        }
    }
    return users = {};
}
function save(next) {
    const f = file();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
    node_fs_1.default.writeFileSync(`${f}.tmp`, JSON.stringify({ users: next }), { mode: 0o600 });
    node_fs_1.default.renameSync(`${f}.tmp`, f);
    users = next;
}
function consentOf(userId) {
    const all = load();
    return Object.prototype.hasOwnProperty.call(all, userId) ? all[userId] : null;
}
const agreed = (userId) => consentOf(userId)?.v === exports.CONSENT_VERSION;
exports.agreed = agreed;
function agree(userId, from, now = Date.now()) {
    if (!(0, exports.agreed)(userId))
        save({ ...load(), [userId]: { v: exports.CONSENT_VERSION, at: now, from } });
}
function withdraw(userId) {
    if (!consentOf(userId))
        return false;
    const { [userId]: _gone, ...rest } = load();
    save(rest);
    return true;
}
const active = (userId) => (0, exports.agreed)(userId) && !(0, blocklist_1.userBlock)(userId);
exports.active = active;
const mayRecord = (user, webhook = false) => !user || webhook || !!user.bot || (0, exports.active)(user.id);
exports.mayRecord = mayRecord;
