"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.guarded = guarded;
exports.needManager = needManager;
exports.needAdmin = needAdmin;
exports.human = human;
const discord_js_1 = require("discord.js");
async function guarded(i, fn) {
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 쓸 수 있어요.');
        await fn(i);
    }
    catch (e) {
        const known = e instanceof Error && !('code' in e) && /[가-힣]/.test(e.message), content = known ? e.message : '처리하지 못했어요. 잠시 뒤에 다시 해 주세요.';
        if (!known)
            console.error(`/${i.commandName} 처리 실패:`, e?.message ?? e);
        if (i.deferred)
            await i.editReply({ content });
        else if (i.replied)
            await i.followUp({ content, ephemeral: true });
        else
            await i.reply({ content, ephemeral: true });
    }
}
function needManager(i) { if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
    throw new Error('이 기능은 서버 관리 권한이 있는 사람만 쓸 수 있어요.'); }
function needAdmin(i) { if (i.guild.ownerId !== i.user.id && !i.memberPermissions.has(discord_js_1.PermissionFlagsBits.Administrator))
    throw new Error('글쓴이는 어드민(서버 주인·관리자 권한)만 확인할 수 있어요.'); }
function human(i, option = '멤버', required = true) {
    const u = i.options.getUser(option, required) ?? i.user;
    if (u.bot)
        throw new Error('봇 말고 멤버를 골라 주세요.');
    if (u.id !== i.user.id && !i.options.getMember(option))
        throw new Error('이 서버에 있는 멤버를 골라 주세요.');
    return u;
}
