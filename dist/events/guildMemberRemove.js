"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberRemove = handleGuildMemberRemove;
const database_1 = require("../services/database");
const manageTemplates_1 = require("../services/manageTemplates");
async function handleGuildMemberRemove(member) {
    const guildId = member.guild.id;
    try {
        const guildConfig = await database_1.db.guild.findUnique({
            where: { id: guildId },
        });
        if (!guildConfig?.leaveChannelId)
            return;
        const channel = member.guild.channels.cache.get(guildConfig.leaveChannelId);
        if (!channel)
            return;
        const embed = (0, manageTemplates_1.memberEmbed)('leave', guildConfig, {
            mention: member.toString(), username: member.user?.username ?? '알 수 없는 멤버', avatar: member.user?.displayAvatarURL(),
            server: member.guild.name, memberCount: member.guild.memberCount,
        });
        await channel.send({ embeds: [embed] });
    }
    catch (error) {
        console.error('leave system 처리 오류:', error);
    }
}
