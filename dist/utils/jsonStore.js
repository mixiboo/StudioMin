"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.shortId = exports.nobody = exports.userDataCleaners = void 0;
exports.removeFromAllGuildStores = removeFromAllGuildStores;
exports.cleanOnLeave = cleanOnLeave;
exports.onUserDelete = onUserDelete;
exports.dropKey = dropKey;
exports.guildStore = guildStore;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const allGuildStores = [];
function removeFromAllGuildStores(guildId) {
    let removed = 0;
    for (const s of allGuildStores) {
        try {
            if (s.remove(guildId))
                removed++;
        }
        catch (e) {
            console.error('[데이터 정리] 저장소 하나를 지우지 못했어요:', e);
        }
    }
    return removed;
}
function cleanOnLeave(remove) { allGuildStores.push({ remove }); }
const userCleaners = [];
function onUserDelete(label, run) { userCleaners.push({ label, run }); }
const userDataCleaners = () => userCleaners;
exports.userDataCleaners = userDataCleaners;
const nobody = () => `x${Math.random().toString(36).slice(2, 12)}`;
exports.nobody = nobody;
function dropKey(record, key) { return Object.prototype.hasOwnProperty.call(record, key) && delete record[key]; }
function guildStore(envKey, fallback, empty) {
    const file = node_path_1.default.resolve(process.env[envKey] || fallback);
    let data = {};
    if (node_fs_1.default.existsSync(file)) {
        const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object')
            throw new Error(`${node_path_1.default.basename(file)} 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.`);
        data = loaded.guilds;
    }
    let dirty = false;
    const flush = () => {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
        node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify({ guilds: data }));
        node_fs_1.default.renameSync(file + '.tmp', file);
        dirty = false;
    };
    const store = {
        get: (guildId) => data[guildId] ?? empty(),
        ids: () => Object.keys(data),
        update(guildId, fn) {
            const old = data[guildId], next = structuredClone(old ?? empty());
            const result = fn(next);
            data[guildId] = next;
            try {
                flush();
            }
            catch (e) {
                if (old === undefined)
                    delete data[guildId];
                else
                    data[guildId] = old;
                throw e;
            }
            return result;
        },
        touch(guildId, fn) { fn(data[guildId] ?? (data[guildId] = empty())); dirty = true; },
        flushIfDirty() { if (dirty)
            flush(); },
        remove(guildId) {
            if (!(guildId in data))
                return false;
            delete data[guildId];
            flush();
            return true;
        },
    };
    allGuildStores.push(store);
    return store;
}
let seq = 0;
const shortId = () => Date.now().toString(36) + (seq = (seq + 1) % 1296).toString(36).padStart(2, '0') + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
exports.shortId = shortId;
