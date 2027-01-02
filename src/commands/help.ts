import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { BOT_NAMES, managerClient, type BotRole } from '../bots';
import { commandCatalog, overCommands } from '../services/commandCatalog';
import { MAINTENANCE_FEATURES, featureForCommand } from '../services/maintenance';
import { REPO_URL, SUPPORT_URL, developerTag, sourceLine } from '../utils/credits';
import { withDashboard } from '../utils/dashboardLink';

// /도움말: 이 봇이 할 수 있는 일과 명령어, 만든 사람, 오픈소스 출처를 보여 줘요. 두 봇 모두 있고, 각자 맡은 명령어만 나와요.

export const data = new SlashCommandBuilder()
    .setName('도움말')
    .setDescription('이 봇의 명령어와 만든 사람을 알려 드려요.')
    .setDMPermission(false);

const ABOUT: Record<BotRole, string> = {
    member: '채팅을 목소리로 읽어 주고, 레벨과 포인트, 펫, 게임으로 서버에서 같이 노는 봇이에요.',
    manager: '환영 인사, 서버 로그, 문의 티켓, 자동 관리로 서버 운영을 돕는 봇이에요.',
};

/** 기능 묶음마다 [이름, 명령어들]. split이 false면(만준봇이 없으면) 민쭌봇이 모두 맡아요. */
export function helpGroups(role: BotRole, split: boolean): [string, string[]][] {
    const out = new Map<string, string[]>(), over = split ? null : overCommands();
    for (const c of commandCatalog()) {
        if (split ? c.bot !== 'both' && c.bot !== role : role !== 'member' || over!.has(c.name)) continue;
        const f = featureForCommand(c.name, role), label = (f && MAINTENANCE_FEATURES[f.role].find(x => x.id === f.feature)?.label) || '기본 명령어';
        out.set(label, [...(out.get(label) ?? []), c.name]);
    }
    return [...out];
}

export async function helpMessage(role: BotRole, split: boolean, developer: string, guildId?: string) {
    const e = new EmbedBuilder().setColor(role === 'manager' ? 0x7FB4E8 : 0xB9A3E3).setTitle(`💡 ${BOT_NAMES[role]} 도움말`)
        .setDescription(`${ABOUT[role]}\n쓰는 방법이 궁금하면 \`/가이드\`를 봐 주세요.\n궁금한 점이나 불편한 점은 \`/문의\`나 저에게 보내는 DM으로 개발자에게 물어볼 수 있어요.\n봇이 잘 켜져 있는지는 \`/상태\`에서 봐요.`)
        .addFields(helpGroups(role, split).slice(0, 23).map(([name, list]) => ({ name, value: list.map(n => `\`/${n}\``).join(' ').slice(0, 1024) })))
        .addFields({ name: '만든 사람', value: `\`${developer}\`` }, { name: '오픈소스', value: sourceLine() });
    const links = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(SUPPORT_URL).setLabel('지원 서버').setEmoji('💬'),
        new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(REPO_URL).setLabel('소스 코드').setEmoji('📂'));
    return { embeds: [e], components: withDashboard([links], 'guide', guildId, '대시보드 가이드') };
}

export async function execute(i: ChatInputCommandInteraction) {
    const mgr = managerClient(), role: BotRole = mgr && i.client === mgr ? 'manager' : 'member';
    return i.reply({ ...await helpMessage(role, !!mgr, await developerTag(i.client), i.guildId ?? undefined), ephemeral: true });
}
