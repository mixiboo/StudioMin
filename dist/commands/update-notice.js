"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const builders_1 = require("@discordjs/builders");
const discord_js_1 = require("discord.js");
const changelog_1 = require("../services/changelog");
const updateNotice_1 = require("../services/updateNotice");
const ENTRY_CHOICES = changelog_1.CHANGELOG.slice(0, 25).map(e => ({ name: `${e.date} ${e.title}`.slice(0, 100), value: e.id }));
exports.data = new builders_1.SlashCommandBuilder()
    .setName('업데이트공지')
    .setDescription('민쭌봇이 업데이트될 때마다 새 기능 공지를 올릴 채널을 정해요')
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널').setDescription('업데이트 공지를 올릴 채널을 정하고 켜요')
    .addChannelOption(o => o.setName('채널').setDescription('공지 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true))
    .addRoleOption(o => o.setName('멘션역할').setDescription('공지할 때 함께 부를 역할 (선택)')))
    .addSubcommand(s => s.setName('끄기').setDescription('업데이트 공지를 그만 올려요'))
    .addSubcommand(s => s.setName('올리기').setDescription('소식을 지금 바로 공지 채널에 올려요')
    .addStringOption(o => o.setName('소식').setDescription('비우면 가장 최근 소식이에요').addChoices(...ENTRY_CHOICES)))
    .addSubcommand(s => s.setName('확인').setDescription('지금 업데이트 공지 설정을 봐요'));
async function execute(i) {
    if (!i.guildId || !i.guild)
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand();
    if (sub === '채널') {
        const ch = i.options.getChannel('채널', true), role = i.options.getRole('멘션역할');
        if (role && role.id === i.guildId)
            return i.reply({ content: '@everyone은 멘션 역할로 고를 수 없어요.', ephemeral: true });
        const me = i.guild.members.me ?? await i.guild.members.fetchMe();
        const real = i.guild.channels.cache.get(ch.id);
        if (!real || !real.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
            return i.reply({ content: `봇에 <#${ch.id}>의 보기·메시지 보내기·임베드 권한이 필요해요.`, ephemeral: true });
        (0, updateNotice_1.setUpdateNotice)(i.guildId, { channelId: ch.id, roleId: role?.id ?? null, enabled: true });
        return i.reply({ content: `✅ 이제 민쭌봇이 업데이트되면 <#${ch.id}>에 새 기능 공지를 임베드로 올려요.${role ? ` <@&${role.id}> 역할도 함께 불러요.` : ''}\n지금 소식을 바로 올려 보려면 \`/업데이트공지 올리기\`를 써 주세요.`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    if (sub === '끄기') {
        (0, updateNotice_1.setUpdateNotice)(i.guildId, { enabled: false });
        return i.reply({ content: '✅ 업데이트 공지를 껐어요. 다시 켜면 그다음 업데이트부터 올려요.', ephemeral: true });
    }
    if (sub === '올리기') {
        await i.deferReply({ ephemeral: true });
        try {
            const e = await (0, updateNotice_1.postUpdateNow)(i.client, i.guild, i.options.getString('소식') || undefined);
            return i.editReply(`✅ "${e.title}" 소식을 <#${(0, updateNotice_1.updateNotice)(i.guildId).channelId}>에 올렸어요.`);
        }
        catch (err) {
            return i.editReply(`❌ ${(0, botPerms_1.whyFailed)(err)}`);
        }
    }
    const s = (0, updateNotice_1.updateNotice)(i.guildId);
    const e = new discord_js_1.EmbedBuilder().setTitle('🛠 업데이트 공지 설정').setColor(updateNotice_1.NOTICE_COLOR)
        .addFields({ name: '상태', value: s.enabled && s.channelId ? '🟢 켜짐' : '⚪ 꺼짐', inline: true }, { name: '채널', value: s.channelId ? `<#${s.channelId}>` : '없음', inline: true }, { name: '멘션 역할', value: s.roleId ? `<@&${s.roleId}>` : '없음', inline: true }, { name: '아직 안 올린 소식', value: `${s.enabled ? (0, updateNotice_1.pendingEntries)(i.guildId).length : 0}개 (봇이 다시 켜질 때 올라가요)` })
        .setFooter({ text: '대시보드 > 업데이트 공지에서도 바꿀 수 있어요.' });
    return i.reply({ embeds: [e], ephemeral: true, allowedMentions: { parse: [] } });
}
