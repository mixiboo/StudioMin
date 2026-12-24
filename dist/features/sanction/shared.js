"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.actorName = exports.NEED = exports.KIND_NAME = void 0;
exports.findTarget = findTarget;
exports.logSanction = logSanction;
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const opsShared_1 = require("../../services/opsShared");
const shared_1 = require("../safety/shared");
exports.KIND_NAME = { warn: '경고', timeout: '타임아웃', kick: '추방', ban: '차단', tempban: '기간 차단' };
exports.NEED = { warn: [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']], timeout: [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']], kick: [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방', ['kickban']], ban: [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단', ['kickban']], tempban: [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단', ['kickban']] };
async function findTarget(guild, id, actor) {
    const s = String(id ?? '').replace(/[<@!>\s]/g, '');
    if (!/^\d{5,25}$/.test(s) && !guild.members.cache.has(s))
        throw new Error('멤버를 골라주세요.');
    if (s === actor.id)
        throw new Error('나 자신은 제재할 수 없어요.');
    if (s === guild.ownerId)
        throw new Error('서버 주인은 제재할 수 없어요.');
    if ((0, shared_1.ownBots)(guild).has(s))
        throw new Error('민쭌봇과 만준봇은 제재할 수 없어요.');
    const member = await guild.members.fetch(s).catch(() => null);
    const user = member?.user ?? await guild.client.users.fetch(s).catch(() => { throw new Error('그런 사용자가 없어요. ID를 확인해 주세요.'); });
    if (member)
        (0, opsShared_1.checkAbove)(actor, member);
    return { user, member };
}
const actorName = (a) => a.member?.user.username ?? a.id;
exports.actorName = actorName;
function logSanction(guild, title, action, who, by, text) {
    void database_1.db.moderationLog.create({ data: { guildId: guild.id, moderatorId: by, targetId: who.id, action, reason: text.slice(0, 200) } }).catch(() => { });
    void (0, opsShared_1.logOps)(guild, 'opsSanction', title, [{ name: '대상', value: `<@${who.id}> (${who.name})`, inline: true }, { name: '처리자', value: by === guild.client.user?.id ? '자동' : `<@${by}>`, inline: true }, { name: '내용', value: text }]);
}
