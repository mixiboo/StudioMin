"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberAdd = handleGuildMemberAdd;
const database_1 = require("../services/database");
const manageTemplates_1 = require("../services/manageTemplates");
async function handleGuildMemberAdd(member) {
    const guildId = member.guild.id;
    try {
        const guildConfig = await database_1.db.guild.findUnique({
            where: { id: guildId },
        });
        if (!guildConfig)
            return;
        if (guildConfig.welcomeChannelId) {
            const channel = member.guild.channels.cache.get(guildConfig.welcomeChannelId);
            if (channel) {
                const embed = (0, manageTemplates_1.memberEmbed)('welcome', guildConfig, {
                    mention: member.toString(), username: member.user.username, avatar: member.user.displayAvatarURL(),
                    server: member.guild.name, memberCount: member.guild.memberCount,
                });
                await channel.send({ embeds: [embed] });
            }
        }
        if (guildConfig.autoRoleId) {
            const role = member.guild.roles.cache.get(guildConfig.autoRoleId);
            if (role) {
                try {
                    await member.roles.add(role);
                }
                catch (error) {
                    console.error('자동 역할 지급 실패:', error);
                }
            }
        }
    }
    catch (error) {
        console.error('welcome system 처리 오류:', error);
    }
}
