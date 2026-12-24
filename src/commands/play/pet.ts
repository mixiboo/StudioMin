import { ChatInputCommandInteraction, SlashCommandBuilder, escapeMarkdown } from 'discord.js';
import { setPlaySettings, playSettings, josa } from '../../services/playData';
import { FOODS, STARTERS, petOf, releasePet, renamePet, type Food } from '../../services/playPets';
import { careText, petBoardEmbed, petMessage } from '../../services/playViews';
import { PAGES, petScreen } from '../../services/petViews';
import { doAdopt, doFeed, doPlayPet, newsText } from '../../services/playRun';
import { withDashboard } from '../../utils/dashboardLink';
import { guarded, human, needManager } from './common';

export const data = new SlashCommandBuilder().setName('펫').setDescription('포인트로 밥을 주고 놀아 주면서 펫을 키워요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 펫(또는 다른 멤버의 펫)을 봐요.').addUserOption(o => o.setName('멤버').setDescription('비우면 나')))
    .addSubcommand(s => s.setName('입양').setDescription('펫을 한 마리 데려와요. 무료예요.')
        .addStringOption(o => o.setName('종류').setDescription('어떤 펫을 데려올까요?').setRequired(true).addChoices(...STARTERS.map(([value, x]) => ({ name: `${x.adult} ${x.name}`, value }))))
        .addStringOption(o => o.setName('이름').setDescription('펫 이름').setRequired(true).setMaxLength(12)))
    .addSubcommand(s => s.setName('밥주기').setDescription('포인트로 먹이를 사서 줘요. 친구 펫에게도 줄 수 있어요.')
        .addStringOption(o => o.setName('먹이').setDescription('먹이 종류').setRequired(true).addChoices(...Object.entries(FOODS).map(([value, x]) => ({ name: `${x.emoji} ${x.name}`, value }))))
        .addUserOption(o => o.setName('멤버').setDescription('이 멤버의 펫에게 줘요(비우면 내 펫)')))
    .addSubcommand(s => s.setName('놀아주기').setDescription('펫과 놀아요. 2시간마다 한 번, 무료예요.'))
    .addSubcommand(s => s.setName('이름').setDescription('펫 이름을 바꿔요.').addStringOption(o => o.setName('이름').setDescription('새 이름').setRequired(true).setMaxLength(12)))
    .addSubcommand(s => s.setName('순위').setDescription('가장 많이 자란 펫 10마리를 봐요.'))
    .addSubcommand(s => s.setName('메뉴').setDescription('모험, 대결, 레이드, 미니게임, 상점, 길드까지 모두 여기서 해요. 나만 보여요.').addStringOption(o => o.setName('화면').setDescription('바로 열 화면').addChoices(...Object.entries(PAGES).map(([value, [name, emoji]]) => ({ name: `${emoji} ${name}`, value })))))
    .addSubcommand(s => s.setName('보내주기').setDescription('대표 펫과 작별해요. 키운 기록이 사라지고 되돌릴 수 없어요.').addStringOption(o => o.setName('확인').setDescription('펫 이름을 그대로 써 주세요').setRequired(true).setMaxLength(12)))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 먹이 값을 정해요.')
        .addIntegerOption(o => o.setName('사료').setDescription('기본 30').setMinValue(0).setMaxValue(100000))
        .addIntegerOption(o => o.setName('간식').setDescription('기본 80').setMinValue(0).setMaxValue(100000))
        .addIntegerOption(o => o.setName('특식').setDescription('기본 200').setMinValue(0).setMaxValue(100000)));

export const execute = (raw: ChatInputCommandInteraction) => guarded(raw, async i => {
    const sub = i.options.getSubcommand(), g = i.guildId, me = i.user.id;
    if (sub === '보기') return i.reply({ ...petMessage(i.guild, human(i, '멤버', false).id), allowedMentions: { parse: [] } });
    if (sub === '메뉴') return i.reply({ ...petScreen(i.guild, me, i.options.getString('화면') ?? 'home'), ephemeral: true, allowedMentions: { parse: [] } });
    if (sub === '입양') { const p = doAdopt(g, me, i.options.getString('종류', true), i.options.getString('이름', true)); return i.reply({ content: `🥚 <@${me}>님이 **${escapeMarkdown(p.name)}**의 알을 데려왔어요! 레벨 3이 되면 ${josa(p.speciesName, '이', '가')} 태어나요.`, ...petMessage(i.guild, me), allowedMentions: { parse: [] } }); }
    if (sub === '밥주기') {
        const food = i.options.getString('먹이', true) as Food, to = human(i, '멤버', false).id, r = doFeed(g, me, to, food);
        return i.reply({ content: careText(r, `${FOODS[food].emoji} ${to === me ? '' : `<@${to}>님의 `}**${escapeMarkdown(r.pet.name)}**에게 ${josa(FOODS[food].name, '을', '를')} 줬어요.`) + newsText(g, me), components: withDashboard([], 'pet', g, '펫 화면', '🐾'), allowedMentions: { parse: [] } });
    }
    if (sub === '놀아주기') { const r = doPlayPet(g, me); return i.reply({ content: careText(r, `🧶 **${escapeMarkdown(josa(r.pet.name, '과', '와'))}** 신나게 놀았어요.`) + newsText(g, me), components: withDashboard([], 'pet', g, '펫 화면', '🐾'), ephemeral: true }); }
    if (sub === '이름') return i.reply({ content: `✏️ 이제 이름은 **${escapeMarkdown(renamePet(g, me, i.options.getString('이름', true)))}**예요.`.replace(/([가-힣])\*\*예요/, (_, c: string) => `${c}**${josa(c, '이에요', '예요').slice(1)}`), ephemeral: true });
    if (sub === '순위') return i.reply({ embeds: [petBoardEmbed(i.guild)], components: withDashboard([], 'pet', g, '펫 화면', '🐾'), allowedMentions: { parse: [] } });
    if (sub === '보내주기') {
        const p = petOf(g, me); if (!p) throw new Error('아직 펫이 없어요.');
        if (i.options.getString('확인', true).trim() !== p.name) throw new Error('확인 칸에 펫 이름을 그대로 써 주세요.');
        const bye = releasePet(g, me), next = petOf(g, me);
        return i.reply({ content: `👋 **${escapeMarkdown(bye)}**에게 작별 인사를 했어요. ${next ? `이제 대표 펫은 ${escapeMarkdown(josa(next.name, '이에요', '예요'))}.` : '언제든 새 펫을 데려올 수 있어요.'}`, ephemeral: true });
    }
    needManager(i);
    const patch: Record<string, number> = {};
    for (const [o, k] of [['사료', 'foodBasic'], ['간식', 'foodSnack'], ['특식', 'foodFeast']]) { const v = i.options.getInteger(o); if (v !== null) patch[k] = v; }
    const s = Object.keys(patch).length ? setPlaySettings(g, patch) : playSettings(g);
    return i.reply({ content: `🥣 먹이 값: 사료 ${s.foodBasic} · 간식 ${s.foodSnack} · 특식 ${s.foodFeast}포인트`, ephemeral: true });
});
