"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberAdd = handleGuildMemberAdd;
const database_1 = require("../services/database");
const manageTemplates_1 = require("../services/manageTemplates");
async function handleGuildMemberAdd(member) {
    await (0, manageTemplates_1.sendMemberMessage)('welcome', member).catch(error => console.error('환영 메시지 보내기 실패:', error?.message));
    await (0, manageTemplates_1.sendWelcomeDm)(member).catch(error => console.error('환영 DM 보내기 실패:', error?.message));
    try {
        const guildConfig = await database_1.db.guild.findUnique({ where: { id: member.guild.id } });
        const role = guildConfig?.autoRoleId ? member.guild.roles.cache.get(guildConfig.autoRoleId) : undefined;
        if (role)
            await member.roles.add(role);
    }
    catch (error) {
        console.error('자동 역할 지급 실패:', error);
    }
}
