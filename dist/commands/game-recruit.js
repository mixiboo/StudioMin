"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const gameRecruit_1 = require("../services/gameRecruit");
const gameIcons_1 = require("../services/gameIcons");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('게임모집')
    .setDescription('역할을 태그해서 같이 게임할 사람을 부릅니다.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('지금 바로 게임 모집 알림을 보냅니다.')
    .addStringOption(o => o.setName('게임').setDescription('게임 (목록에 없으면 기타를 고르고 직접입력에 적기)').setRequired(true)
    .addChoices(...gameIcons_1.GAME_PRESETS.map(p => ({ name: p.label, value: p.value })), { name: '기타 (직접 입력)', value: gameIcons_1.OTHER_GAME }))
    .addRoleOption(o => o.setName('대상').setDescription('알림을 받을 역할').setRequired(true))
    .addIntegerOption(o => o.setName('인원').setDescription('필요한 인원 (선택, 비우면 제한 없음)').setMinValue(1).setMaxValue(99))
    .addStringOption(o => o.setName('직접입력').setDescription('기타를 골랐을 때 게임 이름').setMaxLength(80)))
    .addSubcommand(s => s.setName('패널').setDescription('누르면 게임 모집을 시작하는 버튼 패널을 올립니다. 서버 관리 권한 필요')
    .addRoleOption(o => o.setName('대상').setDescription('버튼을 누르면 태그할 역할').setRequired(true))
    .addChannelOption(o => o.setName('채널').setDescription('패널을 올릴 채널 (비우면 이 채널)').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('설명').setDescription('패널에 보일 안내 문구 (선택)').setMaxLength(300)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있어요.');
        const role = i.options.getRole('대상', true);
        if (sub === '시작') {
            const game = (0, gameRecruit_1.resolveGame)(i.options.getString('게임', true), i.options.getString('직접입력'));
            const needed = (0, gameRecruit_1.parseNeeded)(i.options.getInteger('인원'));
            await i.deferReply({ ephemeral: true });
            await (0, gameRecruit_1.sendRecruit)(i, role.id, game, needed);
            return i.editReply('🎮 게임 모집 알림을 보냈어요.');
        }
        if (!i.memberPermissions?.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('게임 모집 패널은 서버 관리 권한이 있는 사람만 만들 수 있어요.');
        await (0, gameRecruit_1.assertCanPing)(i.guild, role.id);
        const picked = i.options.getChannel('채널');
        const channel = picked ? await i.guild.channels.fetch(picked.id) : i.channel;
        if (!channel || !('send' in channel))
            throw new Error('패널을 올릴 채팅 채널을 찾지 못했어요.');
        const me = await i.guild.members.fetchMe();
        if ('permissionsFor' in channel && !channel.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
            throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
        await channel.send((0, gameRecruit_1.panelMessage)(role.id, i.options.getString('설명'), i.guild.id));
        return i.reply({ content: `✅ <#${channel.id}>에 게임 모집 패널을 올렸어요. 버튼을 누르면 <@&${role.id}> 역할을 태그해요.`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    catch (error) {
        const content = (0, botPerms_1.whyFailed)(error, '게임 모집에 실패했어요.');
        if (i.deferred || i.replied)
            return i.editReply(content).catch(() => { });
        return i.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });
    }
}
