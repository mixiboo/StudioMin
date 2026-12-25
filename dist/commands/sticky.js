"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const sticky_1 = require("../services/sticky");
const announcements_1 = require("../services/announcements");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('고정메시지')
    .setDescription('채팅이 올라가도 안내 글이 늘 채널 맨 아래에 붙어 있게 합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageMessages)
    .addSubcommand(s => s.setName('설정').setDescription('채널에 고정 메시지를 만들거나 바꿉니다.')
    .addChannelOption(o => o.setName('채널').setDescription('고정할 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption(o => o.setName('내용').setDescription('안내 내용. 줄바꿈은 \\n 으로 씁니다.').setRequired(true).setMaxLength(2000))
    .addStringOption(o => o.setName('제목').setDescription('제목(선택)').setMaxLength(200))
    .addStringOption(o => o.setName('색상').setDescription('#5865F2 또는 빨강·주황·노랑·초록·파랑·보라·분홍').setMaxLength(10)))
    .addSubcommand(s => s.setName('삭제').setDescription('고정 메시지를 내립니다.')
    .addChannelOption(o => o.setName('채널').setDescription('채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName('켜고끄기').setDescription('고정 메시지를 잠깐 멈추거나 다시 켭니다.')
    .addChannelOption(o => o.setName('채널').setDescription('채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName('목록').setDescription('고정 메시지 목록을 봅니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        if (sub === '목록') {
            const list = (0, sticky_1.listStickies)(i.guild.id);
            return i.editReply({ content: list.length ? list.map(s => `<#${s.channelId}> · ${s.enabled ? '켜짐' : '⏸ 멈춤'} · ${(0, discord_js_1.escapeMarkdown)((s.title || s.content).slice(0, 50))}`).join('\n') : '고정 메시지가 없어요.', components: (0, dashboardLink_1.dashboardRows)([['sticky', '대시보드에서 관리', '🌐']], i.guild.id) });
        }
        const ch = await i.guild.channels.fetch(i.options.getChannel('채널', true).id);
        if (sub === '삭제') {
            const old = (0, sticky_1.removeSticky)(i.guild.id, ch.id);
            await (0, sticky_1.deleteStickyMessage)(i.client, old);
            return i.editReply(`✅ <#${ch.id}>의 고정 메시지를 내렸어요.`);
        }
        if (sub === '켜고끄기') {
            const cur = (0, sticky_1.listStickies)(i.guild.id).find(s => s.channelId === ch.id);
            if (!cur)
                throw new Error('그 채널에는 고정 메시지가 없어요.');
            const s = (0, sticky_1.toggleSticky)(i.guild.id, ch.id, !cur.enabled);
            if (s.enabled)
                await (0, sticky_1.repost)(i.client, ch.id);
            else
                await (0, sticky_1.deleteStickyMessage)(i.client, s);
            return i.editReply(s.enabled ? `▶️ <#${ch.id}> 고정 메시지를 다시 켰어요.` : `⏸ <#${ch.id}> 고정 메시지를 멈췄어요.`);
        }
        const me = await i.guild.members.fetchMe();
        if (!ch.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.ReadMessageHistory]))
            throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드·기록 보기 권한이 필요해요.');
        (0, sticky_1.setSticky)({ guildId: i.guild.id, channelId: ch.id, title: i.options.getString('제목') || '', content: i.options.getString('내용', true), color: (0, announcements_1.parseColor)(i.options.getString('색상')), creatorId: i.user.id });
        await (0, sticky_1.repost)(i.client, ch.id);
        return i.editReply({ content: `📌 <#${ch.id}>에 고정 메시지를 붙였어요. 새 글이 올라오면 몇 초 뒤 맨 아래로 다시 옮겨요.`, components: (0, dashboardLink_1.dashboardRows)([['sticky', '대시보드에서 관리', '🌐']], i.guild.id) });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '고정 메시지 처리에 실패했습니다.'));
    }
}
