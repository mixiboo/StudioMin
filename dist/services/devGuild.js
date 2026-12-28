"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEV_GUILD_ONLY = exports.isDeveloperHere = void 0;
exports.devGuildAllowed = devGuildAllowed;
const maintenance_1 = require("./maintenance");
const ids = (v) => (v || '').split(/[\s,]+/).filter(s => /^\d{5,25}$/.test(s));
function devGuildAllowed(guildId, env = process.env) {
    const allowed = ids(env.DASHBOARD_DEV_GUILD_IDS);
    return !allowed.length || allowed.includes(guildId);
}
const isDeveloperHere = (userId, guildId) => (0, maintenance_1.isDeveloperId)(userId) && devGuildAllowed(guildId);
exports.isDeveloperHere = isDeveloperHere;
exports.DEV_GUILD_ONLY = '개발자용 멤버 관리와 펫 조절은 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 쓸 수 있어요.';
