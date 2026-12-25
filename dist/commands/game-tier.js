"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const gameIcons_1 = require("../services/gameIcons");
const gameRecruit_1 = require("../services/gameRecruit");
const gameTiers_1 = require("../services/gameTiers");
const gameChoices = () => [...gameIcons_1.GAME_PRESETS.map(p => ({ name: p.label, value: p.value })), { name: '기타 (직접 입력)', value: gameIcons_1.OTHER_GAME }];
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('티어')
    .setDescription('게임 티어 랭크 패널을 만들고, 멤버의 티어 정보를 관리합니다. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('패널').setDescription('티어 등록·수정·게임 전환 버튼이 있는 랭크 패널을 올립니다.')
    .addChannelOption(o => o.setName('채널').setDescription('패널을 올릴 채널 (비우면 이 채널)').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement)))
    .addSubcommand(s => s.setName('수정').setDescription('멤버의 티어 정보를 바꾸거나 대신 등록합니다. 비운 칸은 그대로 둬요.')
    .addUserOption(o => o.setName('대상').setDescription('바꿀 멤버').setRequired(true))
    .addStringOption(o => o.setName('게임').setDescription('게임 (목록에 없으면 기타를 고르고 직접입력에 적기)').setRequired(true).addChoices(...gameChoices()))
    .addStringOption(o => o.setName('직접입력').setDescription('기타를 골랐을 때 게임 이름').setMaxLength(80))
    .addStringOption(o => o.setName('게임이름').setDescription('게임 닉네임 ("-"를 적으면 디스코드 이름으로)').setMaxLength(32))
    .addStringOption(o => o.setName('최고티어').setDescription('최고 티어').setMaxLength(30))
    .addStringOption(o => o.setName('현재티어').setDescription('현재 티어').setMaxLength(30))
    .addStringOption(o => o.setName('서버').setDescription('서버').addChoices(...gameTiers_1.SERVERS.map(s => ({ name: s.label, value: s.value })), { name: '선택 안 함 (지우기)', value: 'none' })))
    .addSubcommand(s => s.setName('삭제').setDescription('멤버의 티어 등록을 지웁니다.')
    .addUserOption(o => o.setName('대상').setDescription('지울 멤버').setRequired(true))
    .addStringOption(o => o.setName('게임').setDescription('게임').setRequired(true).addChoices(...gameChoices()))
    .addStringOption(o => o.setName('직접입력').setDescription('기타를 골랐을 때 게임 이름').setMaxLength(80)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있어요.');
        if (!i.memberPermissions?.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        if (sub === '패널') {
            const picked = i.options.getChannel('채널');
            const channel = picked ? await i.guild.channels.fetch(picked.id) : i.channel;
            if (!channel || !('send' in channel))
                throw new Error('패널을 올릴 채팅 채널을 찾지 못했어요.');
            const me = await i.guild.members.fetchMe();
            if ('permissionsFor' in channel && !channel.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
                throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
            const key = (0, gameTiers_1.panelGameKey)(i.guild.id);
            const msg = await channel.send((0, gameTiers_1.panelMessage)(i.guild.id, key, i.guild));
            (0, gameTiers_1.rememberPanel)(msg.id, { guildId: i.guild.id, channelId: channel.id, game: key });
            return i.reply({ content: `✅ <#${channel.id}>에 게임 티어 패널을 올렸어요.`, ephemeral: true });
        }
        const user = i.options.getUser('대상', true);
        const game = (0, gameRecruit_1.resolveGame)(i.options.getString('게임', true), i.options.getString('직접입력'));
        if (sub === '삭제') {
            const ok = (0, gameTiers_1.removeTier)(i.guild.id, user.id, (0, gameTiers_1.gameKey)(game));
            if (!ok)
                throw new Error(`${user} 님은 **${(0, discord_js_1.escapeMarkdown)(game)}** 티어를 등록하지 않았어요.`);
            await i.reply({ content: `🗑️ ${user} 님의 **${(0, discord_js_1.escapeMarkdown)(game)}** 티어 등록을 지웠어요.`, ephemeral: true, allowedMentions: { parse: [] } });
            await (0, gameTiers_1.refreshPanels)(i.client, i.guild.id);
            return;
        }
        const member = await i.guild.members.fetch(user.id).catch(() => null);
        const prev = (0, gameTiers_1.getTier)(i.guild.id, user.id, (0, gameTiers_1.gameKey)(game));
        const nickOpt = i.options.getString('게임이름');
        const nick = nickOpt === '-' ? '' : nickOpt ?? (prev && !prev.nickIsDefault ? prev.nick : '');
        const { entry, created } = (0, gameTiers_1.setTier)(i.guild.id, user.id, {
            game, nick, defaultNick: member?.displayName ?? user.globalName ?? user.username,
            best: i.options.getString('최고티어'), current: i.options.getString('현재티어'), server: i.options.getString('서버'),
        });
        await i.reply({ content: `${created ? '✅ 대신 등록했어요' : '✏️ 수정했어요'} (${user})\n**${(0, discord_js_1.escapeMarkdown)(entry.game)}** · ${(0, gameTiers_1.entryLine)(entry, user.id)}`, ephemeral: true, allowedMentions: { parse: [] } });
        await (0, gameTiers_1.refreshPanels)(i.client, i.guild.id);
    }
    catch (error) {
        const content = (0, botPerms_1.whyFailed)(error, '티어 처리에 실패했어요.');
        if (i.deferred || i.replied)
            return i.editReply(content).catch(() => { });
        return i.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });
    }
}
