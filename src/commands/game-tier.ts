import { whyFailed } from '../utils/botPerms';
import { ChannelType, ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown } from 'discord.js';
import { GAME_PRESETS, OTHER_GAME } from '../services/gameIcons';
import { resolveGame } from '../services/gameRecruit';
import { SERVERS, entryLine, gameKey, getTier, panelGameKey, panelMessage, refreshPanels, rememberPanel, removeTier, setTier } from '../services/gameTiers';

const gameChoices = () => [...GAME_PRESETS.map(p => ({ name: p.label, value: p.value })), { name: '기타 (직접 입력)', value: OTHER_GAME }];

export const data = new SlashCommandBuilder()
    .setName('티어')
    .setDescription('게임 티어 랭크 패널을 만들고, 멤버의 티어 정보를 관리합니다. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('패널').setDescription('티어 등록·수정·게임 전환 버튼이 있는 랭크 패널을 올립니다.')
        .addChannelOption(o => o.setName('채널').setDescription('패널을 올릴 채널 (비우면 이 채널)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand(s => s.setName('수정').setDescription('멤버의 티어 정보를 바꾸거나 대신 등록합니다. 비운 칸은 그대로 둬요.')
        .addUserOption(o => o.setName('대상').setDescription('바꿀 멤버').setRequired(true))
        .addStringOption(o => o.setName('게임').setDescription('게임 (목록에 없으면 기타를 고르고 직접입력에 적기)').setRequired(true).addChoices(...gameChoices()))
        .addStringOption(o => o.setName('직접입력').setDescription('기타를 골랐을 때 게임 이름').setMaxLength(80))
        .addStringOption(o => o.setName('게임이름').setDescription('게임 닉네임 ("-"를 적으면 디스코드 이름으로)').setMaxLength(32))
        .addStringOption(o => o.setName('최고티어').setDescription('최고 티어').setMaxLength(30))
        .addStringOption(o => o.setName('현재티어').setDescription('현재 티어').setMaxLength(30))
        .addStringOption(o => o.setName('서버').setDescription('서버').addChoices(...SERVERS.map(s => ({ name: s.label, value: s.value })), { name: '선택 안 함 (지우기)', value: 'none' })))
    .addSubcommand(s => s.setName('삭제').setDescription('멤버의 티어 등록을 지웁니다.')
        .addUserOption(o => o.setName('대상').setDescription('지울 멤버').setRequired(true))
        .addStringOption(o => o.setName('게임').setDescription('게임').setRequired(true).addChoices(...gameChoices()))
        .addStringOption(o => o.setName('직접입력').setDescription('기타를 골랐을 때 게임 이름').setMaxLength(80)));

export async function execute(i: ChatInputCommandInteraction) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.guild) throw new Error('서버에서만 사용할 수 있어요.');
        if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        if (sub === '패널') {
            const picked = i.options.getChannel('채널');
            const channel = picked ? await i.guild.channels.fetch(picked.id) : i.channel;
            if (!channel || !('send' in channel)) throw new Error('패널을 올릴 채팅 채널을 찾지 못했어요.');
            const me = await i.guild.members.fetchMe();
            if ('permissionsFor' in channel && !channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
            const key = panelGameKey(i.guild.id);
            const msg = await channel.send(panelMessage(i.guild.id, key, i.guild));
            rememberPanel(msg.id, { guildId: i.guild.id, channelId: channel.id, game: key });
            return i.reply({ content: `✅ <#${channel.id}>에 게임 티어 패널을 올렸어요.`, ephemeral: true });
        }
        const user = i.options.getUser('대상', true);
        const game = resolveGame(i.options.getString('게임', true), i.options.getString('직접입력'));
        if (sub === '삭제') {
            const ok = removeTier(i.guild.id, user.id, gameKey(game));
            if (!ok) throw new Error(`${user} 님은 **${escapeMarkdown(game)}** 티어를 등록하지 않았어요.`);
            await i.reply({ content: `🗑️ ${user} 님의 **${escapeMarkdown(game)}** 티어 등록을 지웠어요.`, ephemeral: true, allowedMentions: { parse: [] } });
            await refreshPanels(i.client, i.guild.id);
            return;
        }
        const member = await i.guild.members.fetch(user.id).catch(() => null);
        const prev = getTier(i.guild.id, user.id, gameKey(game));
        const nickOpt = i.options.getString('게임이름');
        const nick = nickOpt === '-' ? '' : nickOpt ?? (prev && !prev.nickIsDefault ? prev.nick : '');
        const { entry, created } = setTier(i.guild.id, user.id, {
            game, nick, defaultNick: member?.displayName ?? user.globalName ?? user.username,
            best: i.options.getString('최고티어'), current: i.options.getString('현재티어'), server: i.options.getString('서버'),
        });
        await i.reply({ content: `${created ? '✅ 대신 등록했어요' : '✏️ 수정했어요'} (${user})\n**${escapeMarkdown(entry.game)}** · ${entryLine(entry, user.id)}`, ephemeral: true, allowedMentions: { parse: [] } });
        await refreshPanels(i.client, i.guild.id);
    } catch (error) {
        const content = whyFailed(error, '티어 처리에 실패했어요.');
        if (i.deferred || i.replied) return i.editReply(content).catch(() => {});
        return i.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });
    }
}
