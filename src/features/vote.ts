import type { ChatInputCommandInteraction } from 'discord.js';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder } from 'discord.js';
import { BOT_NAMES, managerClient, type BotRole } from '../bots';
import { PERKS, VOTE_HOURS, claimVote, voteState, voteUrl, votingOn, type Perk } from '../services/voteUnlock';
import { dashboardButton } from '../utils/dashboardLink';
import { answer, card, kstText, minutesLabel, stamp, type Btn, type Feature, type Section } from './kit';

// 추천하고 열기: 한국 디스코드 리스트에서 추천하면 그 계정에 추가 기능이 열려요. 봇마다 화면이 하나씩이고, 하는 일은 같아요.
// 여는 규칙과 기록은 services/voteUnlock.ts에 있어요.

const perksOf = (role: BotRole) => (Object.keys(PERKS) as Perk[]).filter(k => PERKS[k].bot === role).map(k => PERKS[k]);
const left = (until: number) => minutesLabel(Math.max(1, Math.ceil((until - Date.now()) / 60_000)));

const OFF = '지금은 추천 없이 모든 기능을 쓸 수 있어요.';
/** 만준봇은 아직 추천을 받지 않아서, 앞으로 바뀐다는 말만 미리 해요. */
const soonText = (role: BotRole) => `${OFF}\n\n${BOT_NAMES[role]}이 한국 디스코드 리스트에 등록되면, 아래 기능은 추천한 사람에게 열리는 방식으로 바뀔 예정이에요. 바뀌기 전부터 ${BOT_NAMES[role]}을 쓰던 서버는 그대로 열려 있어요.`;
const GO = '하트 누르러 가기', CHECK = '추천했어요, 확인';
export function voteMessage(role: BotRole, guildId: string, userId: string) {
    const s = voteState(role, guildId, userId), name = BOT_NAMES[role];
    if (!s.on) return { embeds: [card('info', `💜 ${name} 추천`, role === 'manager' ? soonText(role) : OFF, role === 'manager' ? perksOf(role).map(p => [p.label, p.desc]) : [])], components: [] };
    const now = s.always ? '이 서버는 추천하지 않아도 **항상 열려 있어요**.' : s.until ? `지금 **열려 있어요**. ${stamp(s.until, 'f')}까지 쓸 수 있어요.` : '지금은 **닫혀 있어요**. 하트를 누르고 확인하면 바로 열려요.';
    const dash = dashboardButton(`vote${role}`, guildId);
    return {
        embeds: [card(s.open ? 'ok' : 'info', `💜 ${name} 추천`, `${now}\n\n추천한 계정에만 ${VOTE_HOURS}시간 열려요. ${name}이 있는 다른 서버에서도 똑같이 쓸 수 있어요.`, perksOf(role).map(p => [p.label, `${p.desc}\n-# ${p.free}`]))],
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(voteUrl(role)).setLabel(GO).setEmoji('💜'),
            new ButtonBuilder().setCustomId(`vote${role}:claim`).setStyle(ButtonStyle.Success).setLabel(CHECK),
            ...(dash ? [dash] : []))],
    };
}
export const voteCommand = {
    data: new SlashCommandBuilder().setName('추천').setDescription('봇을 추천하면 나에게 추가 기능이 열려요.').setDMPermission(false),
    execute: (i: ChatInputCommandInteraction) => { const m = managerClient(); return answer(i, () => voteMessage(m && i.client === m ? 'manager' : 'member', i.guildId!, i.user.id)); },
};

function make(role: BotRole): Feature {
    const id = `vote${role}`;
    return {
        id,
        isOn: () => votingOn(role),
        interact: (i, [what]) => answer(i, async () => {
            if (what !== 'claim' || !i.guildId) throw new Error('다시 눌러 주세요.');
            const r = await claimVote(role, i.user.id);
            return { embeds: [card('ok', '💜 추천해 주셔서 고마워요', `${BOT_NAMES[role]}의 추가 기능이 ${stamp(r.until, 'f')}까지 열렸어요.`)] };
        }),
        userActions: {
            claim: async c => { const r = await claimVote(role, c.userId); return { toast: `고마워요! 추가 기능이 ${kstText(r.until)}까지 열렸어요.` }; },
        },
        sections: c => {
            const s = voteState(role, c.guild.id, c.userId);
            const intro = { kind: 'intro', text: `${BOT_NAMES[role]}을 추천하면 내 계정에 추가 기능이 열려요. 추천 한 번에 ${VOTE_HOURS}시간이고, ${BOT_NAMES[role]}이 있는 모든 서버에서 쓸 수 있어요.`, commands: ['/추천'] };
            const grid = (open: boolean): Section => ({ kind: 'list', title: '추천하면 열리는 기능', empty: '', grid: true, items: perksOf(role).map(p => ({ title: p.label, sub: p.desc, text: p.free, badge: open ? '열림' : '닫힘', tone: open ? 'ok' : 'off' })) } as Section);
            if (!s.on && role === 'manager') return [{ ...intro, text: `앞으로 ${BOT_NAMES[role]}의 추가 기능은 추천하면 열리는 방식으로 바뀔 예정이에요.` }, { kind: 'note', title: '지금은 모두 열려 있어요', text: soonText(role), tone: 'ok' }, { ...grid(true), title: '추천으로 바뀔 기능' }] as Section[];
            if (!s.on) return [intro, { kind: 'note', title: '모두 열려 있어요', text: OFF, tone: 'ok' }] as Section[];
            const go: Btn = { label: GO, href: voteUrl(role), tone: s.always ? undefined : 'primary' };
            return [
                intro,
                { kind: 'note', title: s.always ? '이 서버는 항상 열려 있어요' : s.until ? `${left(s.until)} 남았어요` : '지금은 닫혀 있어요', tone: s.open ? 'ok' : 'warn',
                    text: s.always ? `추천하지 않아도 모든 기능을 쓸 수 있어요. 추천하면 다른 서버에서도 ${VOTE_HOURS}시간 동안 쓸 수 있어요.` : (s.until ? `${kstText(s.until)}까지 추가 기능을 쓸 수 있어요. ` : '') + `추천 페이지에서 하트를 누른 뒤, 여기로 돌아와 '${CHECK}'을 눌러 주세요.`,
                    buttons: [go, { label: CHECK, action: `${id}.claim` } as Btn] },
                grid(s.open),
                { kind: 'note', title: '알아 두세요', text: `추천은 계정마다 적용돼요. 다른 멤버도 쓰려면 각자 추천해야 해요.${role === 'member' ? '\n퀴즈와 채팅 게임은 시작하는 사람만 추천하면 돼요. 함께하는 것은 누구나 할 수 있어요.' : ''}\n시간이 끝나도 설정과 기록은 그대로 남아요.\n${role === 'member' ? '기본 TTS, 출석, 포인트, 레벨은' : '경고, 신고함, 레이드 방어 같은 안전 기능은'} 추천과 상관없이 언제나 쓸 수 있어요.` },
            ] as Section[];
        },
    };
}
export const votemember = make('member'), votemanager = make('manager');
