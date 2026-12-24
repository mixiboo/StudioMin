"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleMessageReactionAdd = handleMessageReactionAdd;
const database_1 = require("../services/database");
const manageTemplates_1 = require("../services/manageTemplates");
async function handleMessageReactionAdd(reaction, user) {
    if (user.bot)
        return;
    if (reaction.partial) {
        try {
            await reaction.fetch();
        }
        catch (error) {
            console.error("반응 불러오기 실패:", error);
            return;
        }
    }
    if (!reaction.message.guildId)
        return;
    const emoji = reaction.emoji.id || reaction.emoji.name;
    if (!emoji)
        return;
    const reactionRole = await database_1.db.reactionRole.findUnique({
        where: {
            messageId_emoji: {
                messageId: reaction.message.id,
                emoji: emoji,
            },
        },
    });
    if (!reactionRole)
        return;
    try {
        const guild = reaction.message.guild;
        if (!guild)
            return;
        const member = await guild.members.fetch(user.id);
        const role = guild.roles.cache.get(reactionRole.roleId);
        if (role && !member.roles.cache.has(role.id)) {
            await member.roles.add(role);
        }
        if (role)
            await (0, manageTemplates_1.enforceSingle)(member, reaction.message, role.id);
    }
    catch (error) {
        console.error("반응 역할 추가 실패:", error);
    }
}
