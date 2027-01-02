"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.helpGroups = helpGroups;
exports.helpMessage = helpMessage;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const commandCatalog_1 = require("../services/commandCatalog");
const maintenance_1 = require("../services/maintenance");
const credits_1 = require("../utils/credits");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('도움말')
    .setDescription('이 봇의 명령어와 만든 사람을 알려 드려요.')
    .setDMPermission(false);
const ABOUT = {
    member: '채팅을 목소리로 읽어 주고, 레벨과 포인트, 펫, 게임으로 서버에서 같이 노는 봇이에요.',
    manager: '환영 인사, 서버 로그, 문의 티켓, 자동 관리로 서버 운영을 돕는 봇이에요.',
};
function helpGroups(role, split) {
    const out = new Map(), over = split ? null : (0, commandCatalog_1.overCommands)();
    for (const c of (0, commandCatalog_1.commandCatalog)()) {
        if (split ? c.bot !== 'both' && c.bot !== role : role !== 'member' || over.has(c.name))
            continue;
        const f = (0, maintenance_1.featureForCommand)(c.name, role), label = (f && maintenance_1.MAINTENANCE_FEATURES[f.role].find(x => x.id === f.feature)?.label) || '기본 명령어';
        out.set(label, [...(out.get(label) ?? []), c.name]);
    }
    return [...out];
}
async function helpMessage(role, split, developer, guildId) {
    const e = new discord_js_1.EmbedBuilder().setColor(role === 'manager' ? 0x7FB4E8 : 0xB9A3E3).setTitle(`💡 ${bots_1.BOT_NAMES[role]} 도움말`)
        .setDescription(`${ABOUT[role]}\n쓰는 방법이 궁금하면 \`/가이드\`를 봐 주세요.\n궁금한 점이나 불편한 점은 \`/문의\`나 저에게 보내는 DM으로 개발자에게 물어볼 수 있어요.\n봇이 잘 켜져 있는지는 \`/상태\`에서 봐요.`)
        .addFields(helpGroups(role, split).slice(0, 23).map(([name, list]) => ({ name, value: list.map(n => `\`/${n}\``).join(' ').slice(0, 1024) })))
        .addFields({ name: '만든 사람', value: `\`${developer}\`` }, { name: '오픈소스', value: (0, credits_1.sourceLine)() });
    const links = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(credits_1.SUPPORT_URL).setLabel('지원 서버').setEmoji('💬'), new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(credits_1.REPO_URL).setLabel('소스 코드').setEmoji('📂'));
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)([links], 'guide', guildId, '대시보드 가이드') };
}
async function execute(i) {
    const mgr = (0, bots_1.managerClient)(), role = mgr && i.client === mgr ? 'manager' : 'member';
    return i.reply({ ...await helpMessage(role, !!mgr, await (0, credits_1.developerTag)(i.client), i.guildId ?? undefined), ephemeral: true });
}
