import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { addPoints, funUser, returnPoints } from '../../services/fun';
import { intIn, isStaff } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { dropKey, onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, card, featureStore, fieldViews, formSection, kstText, needStaff, paused, settingsReply, stamp, type Command, type Feature, type Section, modal, pbtn, panelId, row, PanelBody } from '../kit';

// 포인트 저금통: 포인트를 넣어 두면 하루마다 이자가 붙어요. 이자는 하루 내내 들어 있던 만큼만 계산해요(잠깐 넣었다 빼도 더 받을 수 없어요).

const DAY = 86_400_000, LOG_MAX = 10;
interface Box { bal: number; /** 지난 이자 뒤로 가장 적었던 금액 */ low: number; at: number; got: number; log: { at: number; n: number; what: 'in' | 'out' | 'interest' }[] }
export const store = featureStore('bank', {
    enabled: F.toggle(true, '저금통 사용', { slash: '켜기', hint: '끄면 이자가 멈추고 꺼내기만 할 수 있어요' }),
    rate: F.int(1, 0, 10, '하루 이자', { unit: '%', slash: '이자' }),
    cap: F.int(300, 0, 100_000, '한 사람이 하루에 받을 수 있는 이자', { unit: '포인트까지', slash: '이자한도' }),
    max: F.int(100_000, 100, 100_000_000, '한 사람이 넣을 수 있는 포인트', { unit: '포인트까지', slash: '저금한도' }),
}, () => ({ box: {} as Record<string, Box> }));
const n = (x: number) => x.toLocaleString('ko-KR');
const mine = (guildId: string, userId: string): Box => store.get(guildId).box[userId] ?? { bal: 0, low: 0, at: 0, got: 0, log: [] };
const WHAT = { in: '넣었어요', out: '꺼냈어요', interest: '이자가 붙었어요' };
const note = (b: Box, at: number, v: number, what: 'in' | 'out' | 'interest') => { b.log = [{ at, n: v, what }, ...b.log].slice(0, LOG_MAX); };
export const interestOf = (b: Box, s: { rate: number; cap: number; max: number }) => Math.max(0, Math.min(Math.floor(b.low * s.rate / 100), s.cap, s.max - b.bal));
export function put(guildId: string, userId: string, raw: unknown, now = Date.now()) {
    const s = store.settings(guildId), v = intIn(raw, 1, 100_000_000, '넣을 포인트'), have = funUser(guildId, userId).points, b = mine(guildId, userId);
    if (!s.enabled) throw new Error('이 서버는 저금통을 꺼 두었어요. 꺼내기만 할 수 있어요.'); if (have < v) throw new Error(`포인트가 모자라요. 지금 ${n(have)} 포인트가 있어요.`); if (b.bal + v > s.max) throw new Error(`저금통에는 ${n(s.max)} 포인트까지 넣을 수 있어요. 지금 ${n(b.bal)} 포인트가 들어 있어요.`);
    addPoints(guildId, userId, -v, '저금통에 넣기'); store.update(guildId, d => { const x = d.box[userId] ??= { bal: 0, low: 0, at: now, got: 0, log: [] }; if (!x.bal) { x.at = now; x.low = v; } x.bal += v; note(x, now, v, 'in'); }); return v;
}
export function take(guildId: string, userId: string, raw: unknown, now = Date.now()) {
    const b = mine(guildId, userId), v = intIn(raw, 1, 100_000_000, '꺼낼 포인트'); if (b.bal < v) throw new Error(`저금통에는 ${n(b.bal)} 포인트가 들어 있어요.`);
    store.update(guildId, d => { const x = d.box[userId]; x.bal -= v; x.low = Math.min(x.low, x.bal); note(x, now, v, 'out'); }); returnPoints(guildId, userId, v, '저금통에서 꺼내기'); return v;
}
/** 하루가 지난 저금통에 이자를 넣어요. 봇이 오래 꺼져 있었어도 하루치만 줘요. */
function pay(guildId: string, now: number) {
    const s = store.settings(guildId); if (!s.enabled) return; const due = Object.entries(store.get(guildId).box).filter(([, b]) => b.bal > 0 && now - b.at >= DAY); if (!due.length) return;
    store.update(guildId, d => { for (const [id] of due) { const x = d.box[id], v = interestOf(x, s); x.at = now; if (v) { x.bal += v; x.got += v; note(x, now, v, 'interest'); } x.low = x.bal; } });
}
function view(guildId: string, userId: string, head = '') {
    const b = mine(guildId, userId), s = store.settings(guildId), next = b.bal && s.enabled && s.rate ? `${stamp(b.at + DAY)} **${n(interestOf(b, s))} 포인트**가 붙어요.` : '포인트를 넣으면 하루마다 이자가 붙어요.';
    return { embeds: [card(head ? 'ok' : 'info', '🐷 내 저금통', `${head ? head + '\n\n' : ''}들어 있는 포인트: **${n(b.bal)}**\n가진 포인트: **${n(funUser(guildId, userId).points)}**\n\n${next}`, b.log.length ? [['최근 기록', b.log.slice(0, 5).map(x => `${stamp(x.at)} ${n(x.n)} 포인트 ${WHAT[x.what]}`).join('\n')]] : [])], components: withDashboard([], 'together', guildId) };
}
const data = new SlashCommandBuilder().setName('저금통').setDescription('포인트를 넣어 두면 하루마다 이자가 붙어요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 저금통을 봐요'))
    .addSubcommand(s => s.setName('넣기').setDescription('포인트를 넣어요').addIntegerOption(o => o.setName('포인트').setDescription('넣을 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('꺼내기').setDescription('포인트를 꺼내요').addIntegerOption(o => o.setName('포인트').setDescription('꺼낼 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('이자와 한도를 정해요 (관리진)'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, () => {
        const sub = i.options.getSubcommand(), g = i.guildId!, u = i.user.id; if (sub === '설정') { needStaff(actorOf(i as any), 'fun'); return settingsReply(i, 'bank', store); }
        if (sub === '넣기') return view(g, u, `**${n(put(g, u, i.options.getInteger('포인트', true)))} 포인트**를 넣었어요.`); if (sub === '꺼내기') return view(g, u, `**${n(take(g, u, i.options.getInteger('포인트', true)))} 포인트**를 꺼냈어요.`); return view(g, u);
    }),
};
const amount = (label: string, hint: string) => ({ amount: F.int(100, 1, 100_000_000, label, { hint }) });
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => { const s = store.settings(g.id); return { embeds: [card('info', '🐷 포인트 저금통', s.enabled ? `포인트를 넣어 두면 하루마다 **${s.rate}%** 이자가 붙어요. 언제든 꺼낼 수 있어요.` : '지금은 저금통을 꺼 두어서 꺼내기만 할 수 있어요.')], components: withDashboard([row(...(s.enabled ? [pbtn('bank', 'put', '넣기', '📥', 'blue')] : []), pbtn('bank', 'take', '꺼내기', '📤'), pbtn('bank', 'mine', '내 저금통 보기', '🐷'))], 'together', g.id) }; },
    press: {
        put: i => i.showModal(modal(panelId('bank', 'putin'), '저금통에 넣기', [{ id: 'n', label: '넣을 포인트', max: 9, ph: `지금 ${n(funUser(i.guildId, i.user.id).points)} 포인트가 있어요` }])),
        take: i => i.showModal(modal(panelId('bank', 'takeout'), '저금통에서 꺼내기', [{ id: 'n', label: '꺼낼 포인트', max: 9, ph: `${n(mine(i.guildId, i.user.id).bal)} 포인트가 들어 있어요` }])),
        putin: i => answer(i, () => view(i.guildId, i.user.id, `**${n(put(i.guildId, i.user.id, i.fields.getTextInputValue('n')))} 포인트**를 넣었어요.`)),
        takeout: i => answer(i, () => view(i.guildId, i.user.id, `**${n(take(i.guildId, i.user.id, i.fields.getTextInputValue('n')))} 포인트**를 꺼냈어요.`)),
        mine: i => answer(i, () => view(i.guildId, i.user.id)),
    },
};
export const bank: Feature = {
    id: 'bank', store, panel: JOIN, commands: [command],
    tick: (_c, now) => { if (!paused('bank')) for (const id of store.ids()) pay(id, now); },
    userActions: { put: c => ({ toast: `${n(put(c.guild.id, c.userId, c.b.amount))} 포인트를 넣었어요.` }), take: c => ({ toast: `${n(take(c.guild.id, c.userId, c.b.amount))} 포인트를 꺼냈어요.` }) },
    sections: c => {
        const g = c.guild.id, s = store.settings(g), b = mine(g, c.userId), have = funUser(g, c.userId).points;
        return [
            { kind: 'intro', on: s.enabled, text: `포인트를 넣어 두면 하루마다 이자 ${s.rate}%가 붙어요. 언제든 꺼낼 수 있어요.`, commands: ['/저금통 넣기', '/저금통 꺼내기'] },
            { kind: 'stats', items: [{ label: '저금통', value: n(b.bal), hint: `${n(s.max)}까지 넣을 수 있어요` }, { label: '다음 이자', value: b.bal && s.enabled ? n(interestOf(b, s)) : '-', hint: b.bal && s.enabled ? kstText(b.at + DAY) : '넣고 하루 뒤부터' }, { label: '지금까지 받은 이자', value: n(b.got) }] },
            { kind: 'form', title: '넣기', action: 'bank.put', button: '넣기', fresh: true, fields: fieldViews(amount('넣을 포인트', `지금 ${n(have)} 포인트가 있어요`), {}, c.guild) },
            ...(b.bal ? [{ kind: 'form', title: '꺼내기', action: 'bank.take', button: '꺼내기', fresh: true, fields: fieldViews(amount('꺼낼 포인트', `${n(b.bal)} 포인트까지 꺼낼 수 있어요`), { amount: b.bal }, c.guild) }] : []),
            { kind: 'list', title: '최근 기록', empty: '아직 없어요.', items: b.log.map(x => ({ title: `${n(x.n)} 포인트`, sub: kstText(x.at), badge: WHAT[x.what], tone: x.what === 'interest' ? 'ok' : 'off' })) },
            { kind: 'note', title: '이자는 어떻게 계산해요?', text: '하루 내내 들어 있던 금액으로 계산해요. 새로 넣은 포인트는 다음 이자부터 들어가요. 저금통에 든 포인트는 포인트 순위에 나오지 않아요.' },
            ...(isStaff(c.member, 'fun') ? [formSection('서버 설정', store.fields, s, c.guild, { action: 'bank.save' })] : []),
        ] as Section[];
    },
};
onUserDelete('저금통', (guildId, userId) => { if (!store.get(guildId).box[userId]) return false; store.update(guildId, d => { dropKey(d.box, userId); }); return true; });
