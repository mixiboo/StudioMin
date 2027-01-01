"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.votemanager = exports.votemember = exports.voteCommand = void 0;
exports.voteMessage = voteMessage;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const voteUnlock_1 = require("../services/voteUnlock");
const dashboardLink_1 = require("../utils/dashboardLink");
const kit_1 = require("./kit");
const perksOf = (role) => Object.keys(voteUnlock_1.PERKS).filter(k => voteUnlock_1.PERKS[k].bot === role).map(k => voteUnlock_1.PERKS[k]);
const left = (until) => (0, kit_1.minutesLabel)(Math.max(1, Math.ceil((until - Date.now()) / 60000)));
const OFF = '지금은 추천 없이 모든 기능을 쓸 수 있어요.';
const soonText = (role) => `${OFF}\n\n${bots_1.BOT_NAMES[role]}이 한국 디스코드 리스트에 등록되면, 아래 기능은 추천한 사람에게 열리는 방식으로 바뀔 예정이에요. 바뀌기 전부터 ${bots_1.BOT_NAMES[role]}을 쓰던 서버는 그대로 열려 있어요.`;
const GO = '하트 누르러 가기', CHECK = '추천했어요, 확인';
function voteMessage(role, guildId, userId) {
    const s = (0, voteUnlock_1.voteState)(role, guildId, userId), name = bots_1.BOT_NAMES[role];
    if (!s.on)
        return { embeds: [(0, kit_1.card)('info', `💜 ${name} 추천`, role === 'manager' ? soonText(role) : OFF, role === 'manager' ? perksOf(role).map(p => [p.label, p.desc]) : [])], components: [] };
    const now = s.always ? '이 서버는 추천하지 않아도 **항상 열려 있어요**.' : s.until ? `지금 **열려 있어요**. ${(0, kit_1.stamp)(s.until, 'f')}까지 쓸 수 있어요.` : '지금은 **닫혀 있어요**. 하트를 누르고 확인하면 바로 열려요.';
    const dash = (0, dashboardLink_1.dashboardButton)(`vote${role}`, guildId);
    return {
        embeds: [(0, kit_1.card)(s.open ? 'ok' : 'info', `💜 ${name} 추천`, `${now}\n\n추천한 계정에만 ${voteUnlock_1.VOTE_HOURS}시간 열려요. ${name}이 있는 다른 서버에서도 똑같이 쓸 수 있어요.`, perksOf(role).map(p => [p.label, `${p.desc}\n-# ${p.free}`]))],
        components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL((0, voteUnlock_1.voteUrl)(role)).setLabel(GO).setEmoji('💜'), new discord_js_1.ButtonBuilder().setCustomId(`vote${role}:claim`).setStyle(discord_js_1.ButtonStyle.Success).setLabel(CHECK), ...(dash ? [dash] : []))],
    };
}
exports.voteCommand = {
    data: new discord_js_1.SlashCommandBuilder().setName('추천').setDescription('봇을 추천하면 나에게 추가 기능이 열려요.').setDMPermission(false),
    execute: (i) => { const m = (0, bots_1.managerClient)(); return (0, kit_1.answer)(i, () => voteMessage(m && i.client === m ? 'manager' : 'member', i.guildId, i.user.id)); },
};
function make(role) {
    const id = `vote${role}`;
    return {
        id,
        isOn: () => (0, voteUnlock_1.votingOn)(role),
        interact: (i, [what]) => (0, kit_1.answer)(i, async () => {
            if (what !== 'claim' || !i.guildId)
                throw new Error('다시 눌러 주세요.');
            const r = await (0, voteUnlock_1.claimVote)(role, i.user.id);
            return { embeds: [(0, kit_1.card)('ok', '💜 추천해 주셔서 고마워요', `${bots_1.BOT_NAMES[role]}의 추가 기능이 ${(0, kit_1.stamp)(r.until, 'f')}까지 열렸어요.`)] };
        }),
        userActions: {
            claim: async (c) => { const r = await (0, voteUnlock_1.claimVote)(role, c.userId); return { toast: `고마워요! 추가 기능이 ${(0, kit_1.kstText)(r.until)}까지 열렸어요.` }; },
        },
        sections: c => {
            const s = (0, voteUnlock_1.voteState)(role, c.guild.id, c.userId);
            const intro = { kind: 'intro', text: `${bots_1.BOT_NAMES[role]}을 추천하면 내 계정에 추가 기능이 열려요. 추천 한 번에 ${voteUnlock_1.VOTE_HOURS}시간이고, ${bots_1.BOT_NAMES[role]}이 있는 모든 서버에서 쓸 수 있어요.`, commands: ['/추천'] };
            const grid = (open) => ({ kind: 'list', title: '추천하면 열리는 기능', empty: '', grid: true, items: perksOf(role).map(p => ({ title: p.label, sub: p.desc, text: p.free, badge: open ? '열림' : '닫힘', tone: open ? 'ok' : 'off' })) });
            if (!s.on && role === 'manager')
                return [{ ...intro, text: `앞으로 ${bots_1.BOT_NAMES[role]}의 추가 기능은 추천하면 열리는 방식으로 바뀔 예정이에요.` }, { kind: 'note', title: '지금은 모두 열려 있어요', text: soonText(role), tone: 'ok' }, { ...grid(true), title: '추천으로 바뀔 기능' }];
            if (!s.on)
                return [intro, { kind: 'note', title: '모두 열려 있어요', text: OFF, tone: 'ok' }];
            const go = { label: GO, href: (0, voteUnlock_1.voteUrl)(role), tone: s.always ? undefined : 'primary' };
            return [
                intro,
                { kind: 'note', title: s.always ? '이 서버는 항상 열려 있어요' : s.until ? `${left(s.until)} 남았어요` : '지금은 닫혀 있어요', tone: s.open ? 'ok' : 'warn',
                    text: s.always ? `추천하지 않아도 모든 기능을 쓸 수 있어요. 추천하면 다른 서버에서도 ${voteUnlock_1.VOTE_HOURS}시간 동안 쓸 수 있어요.` : (s.until ? `${(0, kit_1.kstText)(s.until)}까지 추가 기능을 쓸 수 있어요. ` : '') + `추천 페이지에서 하트를 누른 뒤, 여기로 돌아와 '${CHECK}'을 눌러 주세요.`,
                    buttons: [go, { label: CHECK, action: `${id}.claim` }] },
                grid(s.open),
                { kind: 'note', title: '알아 두세요', text: `추천은 계정마다 적용돼요. 다른 멤버도 쓰려면 각자 추천해야 해요.${role === 'member' ? '\n퀴즈와 채팅 게임은 시작하는 사람만 추천하면 돼요. 함께하는 것은 누구나 할 수 있어요.' : ''}\n시간이 끝나도 설정과 기록은 그대로 남아요.\n${role === 'member' ? '기본 TTS, 출석, 포인트, 레벨은' : '경고, 신고함, 레이드 방어 같은 안전 기능은'} 추천과 상관없이 언제나 쓸 수 있어요.` },
            ];
        },
    };
}
exports.votemember = make('member'), exports.votemanager = make('manager');
