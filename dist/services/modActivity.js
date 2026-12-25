"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MOD_KEYS = void 0;
exports.plainText = plainText;
exports.recordMod = recordMod;
exports.recentMod = recentMod;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const file = node_path_1.default.resolve(process.env.MOD_ACTIVITY_FILE || 'data/mod-activity.json');
const KEEP = 30;
exports.MOD_KEYS = {
    memberKick: '강퇴', memberBan: '차단', memberUnban: '차단 해제', memberTimeout: '타임아웃', memberWarn: '경고',
    automod: 'AutoMod', messageDeleteBulk: '대량 삭제', levelAdmin: '레벨 변경', roleCreate: '역할 생성', roleDelete: '역할 삭제',
    opsReport: '신고 처리', opsRaid: '레이드 방어', opsSecurity: '보안 지킴이', opsSanction: '제재 도구', opsForm: '지원서', opsNote: '메모',
    channelCreate: '채널 생성', channelDelete: '채널 삭제',
};
let data = {};
try {
    data = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
}
catch {
    data = {};
}
let timer = null;
function save() {
    if (timer)
        return;
    timer = setTimeout(() => { timer = null; try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
        node_fs_1.default.writeFileSync(file, JSON.stringify(data));
    }
    catch (e) {
        console.error('관리 기록 저장 실패', e);
    } }, 2000);
    timer.unref?.();
}
function plainText(guild, s) {
    return s
        .replace(/<@!?(\d+)>/g, (_, id) => '@' + (guild?.members.cache.get(id)?.displayName || '알 수 없는 멤버'))
        .replace(/<@&(\d+)>/g, (_, id) => '@' + (guild?.roles.cache.get(id)?.name || '역할'))
        .replace(/<#(\d+)>/g, (_, id) => '#' + (guild?.channels.cache.get(id)?.name || '채널'))
        .replace(/<t:(\d+)(?::\w)?>/g, (_, t) => new Date(Number(t) * 1000).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))
        .replace(/[*_`~|>]/g, '').replace(/\s+/g, ' ').trim();
}
function recordMod(guild, key, embed, now = Date.now()) {
    var _a;
    const label = exports.MOD_KEYS[key];
    if (!label)
        return;
    const d = embed.data;
    const parts = [d.title, d.description, ...(d.fields || []).slice(0, 3).map(f => `${f.name}: ${f.value}`)].filter(Boolean);
    const text = plainText(guild, parts.join(' · ')).slice(0, 160);
    const list = (data[_a = guild.id] || (data[_a] = []));
    list.unshift({ key, label, text, at: now });
    if (list.length > KEEP)
        list.length = KEEP;
    save();
}
function recentMod(guildId, limit = 10) { return (data[guildId] || []).slice(0, limit); }
(0, jsonStore_1.cleanOnLeave)(id => (0, jsonStore_1.dropKey)(data, id) && (save(), true));
