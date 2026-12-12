"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberRemove = handleGuildMemberRemove;
const database_1 = require("../services/database");
const embed_1 = require("../utils/embed");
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
        const message = (guildConfig.leaveMessage || '{user} has left the server.')
            .replace(/{user}/g, member.toString())
            .replace(/{username}/g, member.user.username)
            .replace(/{server}/g, member.guild.name)
            .replace(/{memberCount}/g, member.guild.memberCount.toString());
        const embed = (0, embed_1.createEmbed)('error')
            .setTitle('👋 멤버 퇴장')
            .setDescription(message)
            .setThumbnail(member.user.displayAvatarURL());
        await channel.send({ embeds: [embed] });
    }
    catch (error) {
        console.error('leave system 처리 오류:', error);
    }
}
