"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleGuildMemberRemove = handleGuildMemberRemove;
const manageTemplates_1 = require("../services/manageTemplates");
async function handleGuildMemberRemove(member) {
    await (0, manageTemplates_1.sendMemberMessage)('leave', member).catch(error => console.error('퇴장 메시지 보내기 실패:', error?.message));
}
