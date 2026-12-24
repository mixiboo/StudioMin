"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberAdd = handleGuildMemberAdd;
const joinRoles_1 = require("../services/joinRoles");
const manageTemplates_1 = require("../services/manageTemplates");
async function handleGuildMemberAdd(member) {
    await (0, manageTemplates_1.sendMemberMessage)('welcome', member).catch(error => console.error('환영 메시지 보내기 실패:', error?.message));
    await (0, manageTemplates_1.sendWelcomeDm)(member).catch(error => console.error('환영 DM 보내기 실패:', error?.message));
    await (0, joinRoles_1.handleJoinRoles)(member).catch(error => console.error('들어올 때 줄 역할 지급 실패:', error?.message));
}
