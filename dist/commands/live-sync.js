"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const builders_1 = require("@discordjs/builders");
const discord_js_1 = require("discord.js");
const liveSync_1 = require("../services/liveSync");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new builders_1.SlashCommandBuilder()
    .setName('변경알림')
    .setDescription('채널, 역할, 서버 정보가 바뀌면 바로 불러왔다고 알려 줄 채널을 정해요')
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널').setDescription('알림을 올릴 채널을 정하고 켜요')
    .addChannelOption(o => o.setName('채널').setDescription('관리진만 보는 채널을 추천해요').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true))
    .addBooleanOption(o => o.setName('봇이바꾼것도').setDescription('꾸미기나 음성방처럼 봇이 바꾼 것도 알려요 (기본: 아니요)')))
    .addSubcommand(s => s.setName('끄기').setDescription('디스코드 알림을 그만 올려요. 대시보드는 계속 바로 바뀌어요'))
    .addSubcommand(s => s.setName('확인').setDescription('지금 설정과 최근에 바뀐 것을 봐요'));
async function execute(i) {
    if (!i.inCachedGuild())
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand(), components = (0, dashboardLink_1.dashboardRows)([['livesync', '대시보드에서 바꾸기', '🌐']], i.guildId);
    if (sub === '채널') {
        const channelId = i.options.getChannel('채널', true).id, botToo = i.options.getBoolean('봇이바꾼것도');
        try {
            (0, liveSync_1.setLiveNotice)(i.guild, { enabled: true, channelId, ...(botToo === null ? {} : { skipBot: !botToo }) });
        }
        catch (e) {
            return i.reply({ content: `❌ ${(0, botPerms_1.whyFailed)(e)}`, ephemeral: true });
        }
        const same = (0, liveSync_1.overlapKinds)(i.guild).map(k => liveSync_1.LIVE_KINDS[k]);
        return i.reply({ content: `✅ 이제 서버가 바뀌면 <#${channelId}>에 모아서 알려 드려요.${same.length ? `\n⚠️ 서버 로그도 이 채널에 ${same.join(', ')} 변경을 남기고 있어서 두 번 올라와요. 채널을 다르게 정하는 걸 추천해요.` : ''}`, components, ephemeral: true });
    }
    if (sub === '끄기') {
        (0, liveSync_1.setLiveNotice)(i.guild, { enabled: false });
        return i.reply({ content: '✅ 디스코드 알림을 껐어요. 대시보드는 계속 바로 바뀌어요.', ephemeral: true });
    }
    const s = (0, liveSync_1.liveNotice)(i.guildId), recent = (0, liveSync_1.recentChanges)(i.guildId).slice(0, 8);
    const e = new discord_js_1.EmbedBuilder().setTitle('🔄 실시간 변경 알림').setColor(liveSync_1.LIVE_COLOR).addFields({ name: '디스코드 알림', value: s.enabled ? '🟢 켜짐' : '⚪ 꺼짐', inline: true }, { name: '채널', value: s.channelId ? `<#${s.channelId}>` : '없음', inline: true }, { name: '알리는 것', value: s.kinds.map(k => liveSync_1.LIVE_KINDS[k]).join(', ') || '없음', inline: true }, { name: '최근에 바뀐 것', value: recent.map(c => `<t:${Math.floor(c.at / 1000)}:R> ${(0, liveSync_1.changeText)(c, true)}`).join('\n').slice(0, 1024) || '아직 없어요.' });
    return i.reply({ embeds: [e], components, ephemeral: true, allowedMentions: { parse: [] } });
}
