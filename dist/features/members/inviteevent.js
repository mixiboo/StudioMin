"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inviteevent = exports.store = void 0;
exports.ranks = ranks;
exports.winnersOf = winnersOf;
exports.start = start;
exports.finish = finish;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const lock_1 = require("../lock");
const kit_1 = require("../kit");
const invites_1 = require("./invites");
const HOUR = 3600000, TOP = 10;
const NEW = {
    title: kit_1.F.text('초대 이벤트', 60, '이벤트 이름', { min: 1, slash: '이름' }), prize: kit_1.F.text('', 200, '상품', { slash: '상품', ph: '예: 1등 기프티콘' }),
    days: kit_1.F.int(7, 1, 60, '며칠 동안 할까요', { unit: '일', slash: '기간' }), winners: kit_1.F.int(3, 1, 10, '몇 등까지 줄까요', { unit: '등', slash: '등수' }), least: kit_1.F.int(1, 1, 100, '적어도 몇 명을 초대해야 하나요', { unit: '명', slash: '최소초대' }),
    points: kit_1.F.int(0, 0, 100000, '받을 포인트', { unit: '포인트', slash: '포인트', hint: '등수에 든 사람 모두에게 줘요. 0이면 주지 않아요' }), channelId: kit_1.F.channel('올릴 채널', { must: true, slash: '채널' }),
};
exports.store = (0, kit_1.featureStore)('inviteevent', {}, () => ({ list: [] }));
const live = (guildId) => exports.store.get(guildId).list.find(e => !e.done);
function ranks(guildId, e, now = Date.now()) { return [...(0, invites_1.tally)(guildId, e.start, Math.min(e.end, now))].filter(([, t]) => t.n).map(([id, t]) => ({ id, n: t.n })).sort((a, b) => b.n - a.n); }
function winnersOf(list, e) { const ok = list.filter(r => r.n >= e.least), cut = ok[e.winners - 1]?.n ?? 0; return ok.filter(r => r.n >= cut).slice(0, 30); }
const gift = (e) => [e.prize, e.points ? `${e.points.toLocaleString('ko-KR')} 포인트` : ''].filter(Boolean).join(' + ');
const board = (l) => l.slice(0, TOP).map(r => `**${l.findIndex(x => x.n === r.n) + 1}등** <@${r.id}> · ${r.n}명`).join('\n');
function view(guildId, e) {
    const l = e.done ? e.won : ranks(guildId, e), head = e.off ? '취소된 이벤트예요.' : e.done ? '끝난 이벤트예요. 고마워요.' : `친구를 초대하고 순위에 올라 보세요. **${e.winners}등**까지 상품을 드려요.`;
    const c = (0, kit_1.card)(e.done ? 'warn' : 'pink', `📨 ${e.title}`, head, [['끝나는 때', (0, kit_1.stamp)(e.end, 'f'), true], ...(gift(e) ? [['상품', gift(e), true]] : []), ['적어도', `${e.least}명 초대`, true], [e.done ? '결과' : '지금 순위', board(l) || '아직 초대한 사람이 없어요.']]);
    return { embeds: [c.setFooter({ text: '나간 사람, 새 계정, 다시 들어온 사람은 세지 않아요' })], components: e.done ? [] : (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)('inviteevent:me', '내 초대 보기', 'green'))], 'newcomers', guildId), allowedMentions: { parse: [] } };
}
const edit = (guildId, id, p) => exports.store.update(guildId, d => { d.list = d.list.map(e => e.id === id ? { ...e, ...p } : e); return d.list.find(e => e.id === id); });
async function redraw(guild, e) { const ch = (0, opsShared_1.textChannelOf)(guild, e.channelId); if (ch && e.msgId)
    await ch.messages.edit(e.msgId, view(guild.id, e)).catch(() => { }); }
async function start(guild, input, a, now = Date.now()) {
    const v = (0, kit_1.readFields)(NEW, input, guild, a, true), ch = (0, opsShared_1.textChannelOf)(guild, v.channelId);
    if (!invites_1.store.settings(guild.id).enabled)
        throw new Error('초대 추적이 꺼져 있어요. 초대 추적 메뉴에서 먼저 켜 주세요.');
    return (0, lock_1.ensureNoRace)(`inviteevent:${guild.id}`, async () => {
        if (live(guild.id))
            throw new Error('이미 하고 있는 초대 이벤트가 있어요. 끝난 뒤에 새로 열어 주세요.');
        const { days, ...rest } = v, e = { ...rest, id: (0, jsonStore_1.shortId)(), start: now, end: now + days * 24 * HOUR, by: a.id, msgId: '', won: [] };
        const m = await ch.send(view(guild.id, e)).catch(() => { throw new Error('그 채널에 글을 올리지 못했어요. 봇 권한을 확인해 주세요.'); });
        exports.store.update(guild.id, d => { d.list = [{ ...e, msgId: m.id }, ...d.list].slice(0, 20); });
        return ch.id;
    });
}
async function finish(guild, x, now = Date.now()) {
    const won = winnersOf(ranks(guild.id, x, now), x), e = edit(guild.id, x.id, { done: true, end: Math.min(x.end, now), won });
    if (e.points)
        for (const w of won)
            (0, fun_1.addPoints)(guild.id, w.id, e.points, `초대 이벤트: ${e.title}`);
    await redraw(guild, e);
    const ids = won.map(w => w.id);
    await (0, opsShared_1.textChannelOf)(guild, e.channelId)?.send({ content: ids.map(x => `<@${x}>`).join(' ') || undefined, embeds: [(0, kit_1.card)('ok', `🏆 ${e.title} 결과`, won.length ? `${board(won)}\n\n${gift(e) ? `상품은 **${gift(e)}**이에요. ` : ''}축하해요!` : '이번에는 순위에 오른 사람이 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'newcomers', guild.id), allowedMentions: { users: ids } }).catch(() => { });
    return won.length;
}
async function tick(guild, now) {
    const e = live(guild.id);
    if (!e)
        return;
    if (now >= e.end) {
        await finish(guild, e, now);
        return;
    }
    if (now - (e.drawn ?? 0) >= 600000) {
        edit(guild.id, e.id, { drawn: now });
        await redraw(guild, e);
    }
}
const need = (guildId) => { const e = live(guildId); if (!e)
    throw new Error('지금 하고 있는 초대 이벤트가 없어요.'); return e; };
function mine(guildId, userId) {
    const e = need(guildId), l = ranks(guildId, e), me = l.find(r => r.id === userId), t = (0, invites_1.tally)(guildId, e.start, e.end).get(userId), out = [t?.left && `나간 사람 ${t.left}명`, t?.young && `새 계정 ${t.young}명`, t?.again && `다시 들어온 사람 ${t.again}명`].filter(Boolean).join(' · ');
    return (0, kit_1.card)('info', '📨 내 이벤트 초대', `${me ? `지금까지 **${me.n}명**을 초대해서 **${l.findIndex(r => r.n === me.n) + 1}등**이에요.` : '아직 초대한 사람이 없어요.'}${out ? `\n${out}은 세지 않았어요.` : ''}\n\n서버 이름을 누르고 초대하기에서 내 초대 링크를 만들어 보내 주세요.`);
}
const data = new discord_js_1.SlashCommandBuilder().setName('초대이벤트').setDescription('기간을 정해 초대를 많이 한 사람에게 상품을 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('순위').setDescription('지금 순위와 내 초대를 봐요')).addSubcommand(s => (0, kit_1.addOptions)(s.setName('시작').setDescription('초대 이벤트를 열어요 (관리진)'), NEW))
    .addSubcommand(s => s.setName('끝내기').setDescription('지금 끝내고 결과를 발표해요 (관리진)'));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i);
        if (sub === '순위') {
            const e = need(guild.id);
            return { embeds: [view(guild.id, e).embeds[0], mine(guild.id, i.user.id)] };
        }
        (0, kit_1.needStaff)(a, 'welcome');
        if (sub === '끝내기') {
            const n = await finish(guild, need(guild.id));
            return n ? `이벤트를 끝내고 ${n}명을 발표했어요.` : '이벤트를 끝냈어요. 순위에 오른 사람은 없었어요.';
        }
        return `<#${await start(guild, { ...(0, kit_1.defaults)(NEW), channelId: i.channelId, ...(0, kit_1.readOptions)(i, NEW) }, a)}>에 초대 이벤트를 올렸어요. 순위는 10분마다 바뀌어요.`;
    }),
};
exports.inviteevent = {
    id: 'inviteevent', store: exports.store, commands: [command], isOn: g => live(g) ? true : null,
    interact: (i, [what]) => (0, kit_1.answer)(i, () => { if (what !== 'me')
        throw new Error('알 수 없는 버튼이에요.'); return mine(i.guildId, i.user.id); }),
    tick: (client, now) => (0, kit_1.paused)('inviteevent') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        start: async (c) => { await start((0, opsShared_1.managerGuild)(c.guild), c.b, (0, kit_1.actorOf)(c)); return { toast: '초대 이벤트를 올렸어요.' }; }, finish: async (c) => { await finish((0, opsShared_1.managerGuild)(c.guild), need(c.guild.id)); return { toast: '이벤트를 끝내고 결과를 올렸어요.' }; },
        cancel: async (c) => { const g = (0, opsShared_1.managerGuild)(c.guild), e = edit(g.id, need(g.id).id, { done: true, off: true, end: Date.now() }); await redraw(g, e); return { toast: '이벤트를 취소했어요.' }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), e = live(guild.id), past = exports.store.get(guild.id).list.filter(x => x.done), l = e ? ranks(guild.id, e) : [], on = invites_1.store.settings(guild.id).enabled;
        await (0, kit_1.loadPeople)(guild, [...l.slice(0, 20).map(r => r.id), ...past.slice(0, 10).flatMap(x => x.won.map(w => w.id))]);
        return [
            { kind: 'intro', on: !!e, text: '기간을 정해 초대를 많이 한 멤버에게 상품을 줘요. 끝나면 저절로 순위를 발표하고 포인트도 줘요.', commands: ['/초대이벤트 시작', '/초대이벤트 순위'], warn: on ? [] : ['초대 추적이 꺼져 있어요. 초대 추적 메뉴에서 먼저 켜 주세요.'] },
            ...(e ? [{ kind: 'stats', items: [{ label: '끝나는 때', value: (0, kit_1.kstText)(e.end) }, { label: '초대한 멤버', value: `${l.length}명` }, { label: '들어온 멤버', value: `${l.reduce((n, r) => n + r.n, 0)}명` }] },
                { kind: 'note', title: e.title, text: `${gift(e) || '상품은 적지 않았어요.'}\n${e.winners}등까지, 적어도 ${e.least}명을 초대해야 해요.`, buttons: [{ label: '지금 끝내고 발표하기', action: 'inviteevent.finish', confirm: '지금 순위로 결과를 발표할까요? 되돌릴 수 없어요.' }, { label: '취소하기', action: 'inviteevent.cancel', tone: 'danger', confirm: '상품 없이 이벤트를 취소할까요?' }] },
                { kind: 'bars', title: '지금 순위', note: '나간 사람, 새 계정, 다시 들어온 사람은 빼고 세요.', empty: '아직 초대한 사람이 없어요.', items: l.slice(0, 20).map(r => ({ label: (0, kit_1.nameOf)(guild, r.id), value: r.n, text: `${r.n}명` })) }]
                : [{ kind: 'form', title: '이벤트 열기', note: '지금부터 들어온 멤버만 세요. 마지막 등수에 동점이 있으면 모두 함께 줘요.', action: 'inviteevent.start', button: '올리기', fresh: true, fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild) }]),
            { kind: 'list', title: '지난 이벤트', empty: '아직 없어요.', items: past.slice(0, 10).map((x) => ({ title: x.title, sub: `${(0, kit_1.kstText)(x.start)} ~ ${(0, kit_1.kstText)(x.end)}`, text: x.off ? '취소했어요' : x.won.map((w, n) => `${n + 1}. ${(0, kit_1.nameOf)(guild, w.id)} ${w.n}명`).join('\n') || '순위에 오른 사람이 없어요', avatar: x.won[0] ? (0, kit_1.avatarOf)(guild, x.won[0].id) : null })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('초대 이벤트 결과', (guildId, userId) => { if (!exports.store.get(guildId).list.some(e => e.by === userId || e.won.some(w => w.id === userId)))
    return false; exports.store.update(guildId, d => { d.list = d.list.map(e => ({ ...e, by: e.by === userId ? '' : e.by, won: e.won.filter(w => w.id !== userId) })); }); return true; });
