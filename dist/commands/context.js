"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contextCommands = void 0;
const discord_js_1 = require("discord.js");
const reports_1 = require("../services/reports");
const notes_1 = require("./ops/notes");
exports.contextCommands = [
    { feature: 'safety', data: new discord_js_1.ContextMenuCommandBuilder().setName('메시지 신고').setType(discord_js_1.ApplicationCommandType.Message).setDMPermission(false), execute: reports_1.openReportModal },
    { feature: 'safety', data: new discord_js_1.ContextMenuCommandBuilder().setName('멤버 신고').setType(discord_js_1.ApplicationCommandType.User).setDMPermission(false), execute: reports_1.openReportModal },
    {
        feature: 'moderation', command: '메모', data: new discord_js_1.ContextMenuCommandBuilder().setName('관리자 메모').setType(discord_js_1.ApplicationCommandType.User).setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers),
        execute: async (i) => {
            if (!i.inCachedGuild())
                return i.reply({ content: '서버에서만 사용할 수 있어요.', ephemeral: true });
            if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ModerateMembers))
                return i.reply({ content: '관리자 메모를 볼 권한이 없어요.', ephemeral: true });
            return i.reply({ ...(0, notes_1.historyMessage)(i.guild, i.targetId), ephemeral: true });
        },
    },
];
