"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
exports.statusMessage = statusMessage;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const maintenance_1 = require("../services/maintenance");
const credits_1 = require("../utils/credits");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('상태')
    .setDescription('두 봇이 잘 켜져 있는지, 점검 중인 기능이 있는지 봐요.')
    .setDMPermission(false);
const SLOW = 400;
function botLine(c) {
    if (!c.isReady())
        return '🔴 디스코드에 연결되어 있지 않아요. 저절로 다시 연결하고 있어요.';
    const ping = c.ws.ping, since = `<t:${Math.floor((c.readyTimestamp ?? Date.now()) / 1000)}:R>에 켜졌어요.`;
    return ping >= SLOW ? `🟡 켜져 있지만 응답이 느려요(${Math.round(ping)}ms). ${since}` : `🟢 잘 켜져 있어요. ${ping >= 0 ? `응답 속도는 ${Math.round(ping)}ms이고, ` : ''}${since}`;
}
function statusMessage(guildId, now = Date.now()) {
    const bots = [['member', (0, bots_1.memberClient)()], ['manager', (0, bots_1.managerClient)()]], on = bots.filter((x) => !!x[1]);
    const opts = { now, guildId, anyPart: true, ...(guildId ? {} : { anyGuild: true }) };
    let hasActive = false;
    const works = on.flatMap(([role]) => maintenance_1.MAINTENANCE_FEATURES[role].flatMap(f => {
        const m = (0, maintenance_1.maintenanceOf)(role, f.id, opts);
        if (m) {
            hasActive = true;
            const sub = m.parts?.length ? ` (${m.parts.map(p => (0, maintenance_1.partLabel)(f.id, p)).join(', ')})` : '';
            return [`${m.urgent ? '🔴' : '🟡'} ${bots_1.BOT_NAMES[role]} ${f.label}${sub}${m.endAt ? ` (<t:${Math.floor(m.endAt / 1000)}:R> 끝나요)` : ''}`];
        }
        const pre = (0, maintenance_1.upcomingMaintenanceOf)(role, f.id, opts);
        if (pre) {
            const sub = pre.parts.length ? ` (${pre.parts.map(p => (0, maintenance_1.partLabel)(f.id, p)).join(', ')})` : '';
            return [`⏰ ${bots_1.BOT_NAMES[role]} ${f.label}${sub} (<t:${Math.floor(pre.startAt / 1000)}:R> 시작해요)`];
        }
        return [];
    }));
    const bad = on.some(([, c]) => !c.isReady()), slow = on.some(([, c]) => c.isReady() && c.ws.ping >= SLOW);
    const e = new discord_js_1.EmbedBuilder().setColor(bad ? 0xED4245 : works.length || slow ? 0xFEE75C : 0x5fd3a0).setTitle('📡 봇 상태')
        .setDescription(bad ? '지금 연결이 끊긴 봇이 있어요.' : hasActive ? '지금 점검하는 기능이 있어요.' : works.length ? '곧 점검을 시작할 기능이 있어요.' : slow ? '켜져 있지만 조금 느려요.' : '모두 잘 돌아가고 있어요.')
        .addFields(...on.map(([role, c]) => ({ name: bots_1.BOT_NAMES[role], value: botLine(c) })), { name: '점검', value: works.join('\n').slice(0, 1024) || '점검하는 기능이 없어요.' })
        .setFooter({ text: '그래도 안 되는 것이 있으면 /문의로 알려 주세요.' });
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)([new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(credits_1.SUPPORT_URL).setLabel('지원 서버').setEmoji('💬'))], 'updates', guildId, '새 소식 보기') };
}
const execute = (i) => i.reply({ ...statusMessage(i.guildId ?? undefined), ephemeral: true });
exports.execute = execute;
