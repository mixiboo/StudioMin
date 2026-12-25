import { whyFailed } from '../../utils/botPerms';
import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { GAME_KINDS, GAME_NAMES, funSettings, funUser, gameBoard } from '../../services/fun';
import { rpsStart, startBaseball, startChosung, startWordChain, stopGame } from '../../services/funGames';
import { CHOSUNG_TOPICS } from '../../services/funWords';
import { withDashboard } from '../../utils/dashboardLink';

export const data = new SlashCommandBuilder()
    .setName('게임')
    .setDescription('채팅으로 하는 미니게임이에요. 이기면 포인트를 받아요.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('가위바위보').setDescription('민쭌봇이나 다른 멤버와 가위바위보를 해요.').addUserOption(o => o.setName('상대').setDescription('대결할 멤버(비우면 봇과 해요)')))
    .addSubcommand(s => s.setName('숫자야구').setDescription('서로 다른 숫자 세 개를 10번 안에 맞혀요.'))
    .addSubcommand(s => s.setName('끝말잇기').setDescription('이 채널에서 다 같이 끝말잇기를 해요.')
        .addIntegerOption(o => o.setName('제한시간').setDescription('단어마다 기다리는 시간(초, 기본 30)').setMinValue(10).setMaxValue(120)))
    .addSubcommand(s => s.setName('초성퀴즈').setDescription('초성을 보고 단어를 먼저 맞혀요.')
        .addStringOption(o => o.setName('주제').setDescription('비우면 아무거나').addChoices(...CHOSUNG_TOPICS.map(t => ({ name: t, value: t }))))
        .addIntegerOption(o => o.setName('라운드').setDescription('문제 수 (기본 5)').setMinValue(1).setMaxValue(10))
        .addIntegerOption(o => o.setName('제한시간').setDescription('문제마다 시간(초, 기본 30)').setMinValue(10).setMaxValue(120)))
    .addSubcommand(s => s.setName('그만').setDescription('이 채널에서 하는 게임(또는 내 숫자야구)을 끝내요.'))
    .addSubcommand(s => s.setName('전적').setDescription('내 게임 전적과 서버 승리 순위를 봐요.'));

export async function execute(i: ChatInputCommandInteraction) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.inCachedGuild() || !i.channel || !('send' in i.channel)) throw new Error('서버 채팅 채널에서만 쓸 수 있어요.');
        const ch = { id: i.channelId, guildId: i.guildId, send: (o: any) => (i.channel as any).send(o) };
        if (sub === '가위바위보') {
            const opp = i.options.getUser('상대');
            if (opp?.bot) throw new Error('봇과 하려면 상대를 비워 주세요.');
            return i.reply(rpsStart(i.guildId, i.channelId, i.user.id, opp?.id) as any);
        }
        if (sub === '숫자야구') { await i.reply({ content: '⚾ 숫자야구를 시작해요!', ephemeral: true }); return startBaseball(ch, i.user.id); }
        if (sub === '끝말잇기') { await i.reply({ content: '🔤 끝말잇기를 시작해요!', ephemeral: true }); return startWordChain(ch, i.user.id, i.options.getInteger('제한시간') ?? 30); }
        if (sub === '초성퀴즈') { await i.reply({ content: '🔡 초성 퀴즈를 시작해요!', ephemeral: true }); return startChosung(ch, i.user.id, { topic: i.options.getString('주제'), rounds: i.options.getInteger('라운드') ?? 5, seconds: i.options.getInteger('제한시간') ?? 30 }); }
        if (sub === '그만') return i.reply({ content: await stopGame(i.channelId, i.user.id, i.memberPermissions.has(PermissionFlagsBits.ManageMessages)), ephemeral: true });
        const u = funUser(i.guildId, i.user.id), s = funSettings(i.guildId);
        const mine = GAME_KINDS.map(k => `${GAME_NAMES[k]} **${u.wins[k] || 0}**승`).join(' · ');
        const top = gameBoard(i.guildId, 5).map((x, n) => `${n + 1}. <@${x.id}> ${x.wins}승`).join('\n') || '아직 없어요.';
        return i.reply({ content: `🎮 **내 전적**\n${mine}\n\n🏆 **승리 순위**\n${top}\n\n이기면 ${s.gameReward}포인트${s.gameDailyLimit ? ` (하루 ${s.gameDailyLimit}번까지, 오늘 ${u.rewardDay && u.rewardDay === new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) ? u.rewardsToday || 0 : 0}번 받음)` : ''}`, components: withDashboard([], 'games', i.guildId, '대시보드 전적', '🎮'), ephemeral: true, allowedMentions: { parse: [] } });
    } catch (e) {
        const content = whyFailed(e, '게임을 시작하지 못했어요.');
        if (i.replied || i.deferred) return i.followUp({ content, ephemeral: true }); return i.reply({ content, ephemeral: true });
    }
}
