import { ApplicationCommandType, ContextMenuCommandBuilder, PermissionFlagsBits, type ContextMenuCommandInteraction } from 'discord.js';
import { openReportModal } from '../services/reports';
import { historyMessage } from './ops/notes';

// 우클릭(앱) 메뉴. 슬래시 명령어와 따로 두고, 관리봇이 켜져 있으면 관리봇이, 아니면 민쭌봇이 등록해요.
// feature는 점검 모드에서 막을 기능(src/services/maintenance.ts), command는 같은 권한을 따르는 슬래시 명령어예요.
export const contextCommands: { feature: string; command?: string; data: ContextMenuCommandBuilder; execute: (i: ContextMenuCommandInteraction) => Promise<unknown> }[] = [
    { feature: 'safety', data: new ContextMenuCommandBuilder().setName('메시지 신고').setType(ApplicationCommandType.Message).setDMPermission(false), execute: openReportModal },
    { feature: 'safety', data: new ContextMenuCommandBuilder().setName('멤버 신고').setType(ApplicationCommandType.User).setDMPermission(false), execute: openReportModal },
    {
        feature: 'moderation', command: '메모', data: new ContextMenuCommandBuilder().setName('관리자 메모').setType(ApplicationCommandType.User).setDMPermission(false).setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
        execute: async i => {
            if (!i.inCachedGuild()) return i.reply({ content: '서버에서만 사용할 수 있어요.', ephemeral: true });
            if (!i.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) return i.reply({ content: '관리자 메모를 볼 권한이 없어요.', ephemeral: true });
            return i.reply({ ...historyMessage(i.guild, i.targetId), ephemeral: true });
        },
    },
];
