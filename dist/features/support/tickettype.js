"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tickettype = exports.claimButton = exports.store = exports.typeName = void 0;
exports.ticketPanel = ticketPanel;
exports.postTicketPanel = postTicketPanel;
exports.findType = findType;
exports.ticketOpened = ticketOpened;
exports.dropGone = dropGone;
const discord_js_1 = require("discord.js");
const lock_1 = require("../lock");
const opsShared_1 = require("../../services/opsShared");
const ticketSystem_1 = require("../../utils/ticketSystem");
const kit_1 = require("../kit");
const TYPE = {
    name: kit_1.F.text('', 30, '이름', { min: 1, ph: '예: 결제 문의' }), emoji: kit_1.F.text('', 60, '이모지', { ph: '💬' }), desc: kit_1.F.text('', 100, '설명', { ph: '고를 때 이름 아래에 보여요' }),
    roleId: kit_1.F.role('담당 역할', { hint: '비우면 티켓 설치에서 정한 스태프 역할이 맡아요' }), guide: kit_1.F.area('', 500, '처음 안내 글', { ph: '예: 영수증 사진을 함께 올려 주세요' }),
};
const BASIC = [
    { name: '일반 문의', emoji: '💬', desc: '일반적인 문의 사항', roleId: '', guide: '' }, { name: '서버 신고 / 제보', emoji: '🚨', desc: '서버 내 문제점 신고 및 제보', roleId: '', guide: '' },
    { name: '이벤트 / 파트너십', emoji: '🎉', desc: '이벤트 및 파트너십 관련 문의', roleId: '', guide: '' },
];
const OLD = { general: '일반 문의', report: '서버 신고 / 제보', event: '이벤트 / 파트너십' };
const typeName = (v) => OLD[v] ?? v;
exports.typeName = typeName;
const EMOJI = /^(<a?:\w{2,32}:\d{5,25}>|[\p{Extended_Pictographic}\p{Regional_Indicator}][\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]*)$/u;
exports.store = (0, kit_1.featureStore)('tickettype', {
    types: kit_1.F.rows(TYPE, 10, '문의 종류', { add: '종류 더하기', def: BASIC }),
    panelTitle: kit_1.F.text('📩 1:1 문의', 100, '패널 제목', { min: 1, group: '문의 패널' }),
    panelText: kit_1.F.area('1:1 문의가 필요하신가요? 아래에서 문의 종류를 골라 주세요. 나와 담당자만 보는 채널이 열려요.', 1000, '패널 안내 글', { min: 1, group: '문의 패널' }),
    claim: kit_1.F.toggle(true, '"내가 맡을게요" 버튼 붙이기', { group: '담당과 답장' }),
    late: kit_1.F.int(0, 0, 10080, '답이 이만큼 늦으면 담당을 부르기', { unit: '분', hint: '0이면 부르지 않아요', group: '담당과 답장' }),
}, () => ({ open: {}, done: [], panels: [] }), {
    check: next => {
        if (!next.types.length)
            throw new Error('문의 종류를 하나 이상 남겨 주세요.');
        const seen = new Set();
        for (const t of next.types) {
            if (seen.has(t.name))
                throw new Error(`같은 이름이 두 번 있어요: ${t.name}`);
            seen.add(t.name);
            if (t.emoji && !EMOJI.test(t.emoji))
                throw new Error(`${t.name}: 이모지 칸에는 이모지 하나만 넣어 주세요.`);
        }
    },
    after: async (guild) => {
        const g = (0, opsShared_1.managerGuild)(guild), kept = [];
        for (const [c, m] of exports.store.get(guild.id).panels) {
            const ok = await (0, opsShared_1.textChannelOf)(g, c)?.messages.edit(m, ticketPanel(guild.id)).then(() => true, () => false);
            if (ok)
                kept.push([c, m]);
        }
        exports.store.update(guild.id, d => { d.panels = kept; });
        return kept.length ? '올려 둔 문의 패널도 바꿨어요.' : ticketSystem_1.ticketSystem.getSetup(guild.id) ? '바뀐 종류를 보이려면 아래에서 패널을 새로 올려 주세요.' : undefined;
    },
});
function ticketPanel(guildId) {
    const s = exports.store.settings(guildId), menu = new discord_js_1.StringSelectMenuBuilder().setCustomId('create-ticket-menu').setPlaceholder('문의 종류를 골라 주세요');
    menu.addOptions(s.types.map(t => ({ label: t.name, value: t.name, ...(t.desc ? { description: t.desc } : {}), ...(t.emoji ? { emoji: t.emoji } : {}) })));
    return { embeds: [(0, kit_1.card)('info', s.panelTitle, s.panelText)], components: [new discord_js_1.ActionRowBuilder().addComponents(menu)] };
}
async function postTicketPanel(guildId, channel) {
    const m = await channel.send(ticketPanel(guildId));
    exports.store.update(guildId, d => { d.panels = [...d.panels, [channel.id, m.id]].slice(-5); });
}
function findType(guildId, value) {
    const list = exports.store.settings(guildId).types;
    return list.find(t => t.name === (0, exports.typeName)(value)) ?? (value in OLD ? list[Object.keys(OLD).indexOf(value)] ?? list[0] : null);
}
const claimButton = (guildId) => exports.store.settings(guildId).claim ? [(0, kit_1.btn)('tickettype:claim', '내가 맡을게요', 'gray', { emoji: '🙋' })] : [];
exports.claimButton = claimButton;
function ticketOpened(guildId, channelId, userId, type, now = Date.now()) { exports.store.update(guildId, d => { d.open = { ...d.open, [channelId]: { userId, type, at: now, wait: now } }; }); }
function closed(guildId, channelId, now = Date.now()) {
    const t = exports.store.get(guildId).open[channelId];
    if (!t)
        return;
    exports.store.update(guildId, d => { const { [channelId]: _, ...rest } = d.open; d.open = rest; d.done = [{ type: t.type, at: t.at, end: now, first: t.first, by: t.by }, ...d.done].slice(0, 300); });
}
function dropGone(guild) { if (guild.available === false)
    return; for (const t of ticketSystem_1.ticketSystem.getActiveTickets(guild.id))
    if (!guild.channels.cache.has(t.channelId)) {
        ticketSystem_1.ticketSystem.closeTicket(guild.id, t.channelId);
        closed(guild.id, t.channelId);
    } }
const staffRole = (guild, type) => { const own = findType(guild.id, type)?.roleId; return own && guild.roles.cache.has(own) ? own : ticketSystem_1.ticketSystem.getSetup(guild.id)?.staffRole; };
function onMessage(m) {
    if (!m.guild || m.author?.bot || m.webhookId)
        return;
    const guildId = m.guild.id, ticket = ticketSystem_1.ticketSystem.getTicketByChannel(guildId, m.channelId);
    if (!ticket?.active)
        return;
    const now = Date.now(), t = exports.store.get(guildId).open[m.channelId] ?? { userId: ticket.userId, type: (0, exports.typeName)(ticket.category), at: now }, mine = m.author.id === ticket.userId;
    if (mine && t.wait)
        return;
    const next = mine ? { ...t, wait: now, told: undefined } : { ...t, wait: undefined, told: undefined, first: t.first ?? now };
    exports.store.touch(guildId, d => { d.open = { ...d.open, [m.channelId]: next }; });
}
async function tick(guild, now) {
    dropGone(guild);
    const late = exports.store.settings(guild.id).late;
    if (!late || (0, kit_1.paused)('tickettype'))
        return;
    for (const [id, t] of Object.entries(exports.store.get(guild.id).open)) {
        if (!t.wait || t.told || now - t.wait < late * 60000)
            continue;
        const ch = (0, opsShared_1.textChannelOf)(guild, id);
        if (!ch) {
            closed(guild.id, id);
            continue;
        }
        exports.store.update(guild.id, d => { d.open = { ...d.open, [id]: { ...t, told: now } }; });
        const by = t.by && guild.members.cache.has(t.by) ? t.by : undefined, role = by ? undefined : staffRole(guild, t.type);
        await ch.send({ content: `${by ? `<@${by}>` : role ? `<@&${role}>` : ''} 답을 기다리고 있어요. (${(0, kit_1.minutesLabel)(Math.floor((now - t.wait) / 60000))}째)`.trim(), allowedMentions: { users: by ? [by] : [], roles: role ? [role] : [] } }).catch(() => { });
    }
}
async function claim(guild, channelId, member, a = (0, kit_1.actorOf)({ userId: member.id, member, customId: 'tickettype:claim' })) {
    const ticket = ticketSystem_1.ticketSystem.getTicketByChannel(guild.id, channelId);
    if (!ticket?.active)
        throw new Error('열려 있는 문의가 아니에요.');
    const type = (0, exports.typeName)(ticket.category), role = staffRole(guild, type), setup = ticketSystem_1.ticketSystem.getSetup(guild.id);
    if (member.id === ticket.userId)
        throw new Error('문의한 본인은 담당이 될 수 없어요.');
    if (!(role && member.roles.cache.has(role)) && !(setup && member.roles.cache.has(setup.staffRole)))
        (0, kit_1.needStaff)(a, 'tickets');
    const t = exports.store.get(guild.id).open[channelId] ?? { userId: ticket.userId, type, at: Date.now() };
    const off = t.by === member.id;
    exports.store.update(guild.id, d => { d.open = { ...d.open, [channelId]: { ...t, by: off ? undefined : member.id } }; });
    return off ? `<@${member.id}> 님이 담당에서 빠졌어요. 다른 분이 맡아 주세요.` : `🙋 <@${member.id}> 님이 이 문의를 맡았어요.`;
}
exports.tickettype = {
    id: 'tickettype', store: exports.store, isOn: id => !!ticketSystem_1.ticketSystem.getSetup(id),
    on: { messageCreate: onMessage, channelDelete: (c) => { if (!c.guild)
            return; if (ticketSystem_1.ticketSystem.getTicketByChannel(c.guild.id, c.id)?.active)
            ticketSystem_1.ticketSystem.closeTicket(c.guild.id, c.id); closed(c.guild.id, c.id); } },
    tick: (client, now) => (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    interact: async (i, [what]) => { if (what === 'claim')
        await (0, kit_1.answer)(i, () => (0, lock_1.ensureNoRace)(`ticket:${i.channelId}`, () => claim(i.guild, i.channelId, i.member)), { public: true }); },
    actions: {
        panel: async (c) => {
            const guild = (0, opsShared_1.managerGuild)(c.guild), setup = ticketSystem_1.ticketSystem.getSetup(guild.id);
            if (!setup)
                throw new Error('티켓 메뉴에서 티켓을 먼저 설치해 주세요.');
            const ch = (0, opsShared_1.textChannelOf)(guild, setup.panelChannel);
            if (!ch)
                throw new Error('문의 패널을 올릴 채널이 없어졌어요. 티켓 메뉴에서 다시 정해 주세요.');
            await postTicketPanel(guild.id, ch);
            return { toast: `#${ch.name}에 패널을 올렸어요.` };
        },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), setup = ticketSystem_1.ticketSystem.getSetup(guild.id), now = Date.now();
        dropGone(guild);
        const live = ticketSystem_1.ticketSystem.getActiveTickets(guild.id).map(t => ({ ...(d.open[t.channelId] ?? { type: (0, exports.typeName)(t.category), at: 0 }), id: t.channelId, userId: t.userId }));
        const month = d.done.filter(x => x.end > now - 30 * 86400000), firsts = month.filter(x => x.first).map(x => x.first - x.at), by = {}, kinds = {};
        for (const x of [...month, ...live]) {
            kinds[x.type] = (kinds[x.type] ?? 0) + 1;
            if (x.by)
                by[x.by] = (by[x.by] ?? 0) + 1;
        }
        await (0, kit_1.loadPeople)(guild, [...live.map(x => x.userId), ...Object.keys(by)]);
        const bars = (o, name) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, value]) => ({ label: name(k), value, text: `${value}건` }));
        return [
            { kind: 'intro', on: !!setup, text: '문의 종류를 직접 만들고 종류마다 담당 역할을 정해요. 답이 늦으면 담당을 불러요.', warn: setup ? [] : ['아직 티켓을 설치하지 않았어요. 티켓 메뉴에서 먼저 설치해 주세요.'], buttons: [{ label: '티켓 메뉴 열기', go: 'tickets' }, ...(setup ? [{ label: '문의 패널 새로 올리기', action: 'tickettype.panel' }] : [])] },
            { kind: 'stats', items: [{ label: '열린 문의', value: `${live.length}건` }, { label: '답을 기다리는 문의', value: `${live.filter(x => x.wait).length}건` }, { label: '첫 답까지 평균', value: firsts.length ? (0, kit_1.minutesLabel)(Math.max(1, Math.round(firsts.reduce((a, b) => a + b, 0) / firsts.length / 60000))) : '-', hint: '최근 30일' }] },
            (0, kit_1.formSection)('종류와 패널', exports.store.fields, s, guild, { action: 'tickettype.save' }),
            { kind: 'list', title: '열린 문의', empty: '열린 문의가 없어요.', items: live.slice(0, 50).map((t) => ({ title: (0, kit_1.nameOf)(guild, t.userId), sub: `${t.type}${t.at ? ` · ${(0, kit_1.kstText)(t.at)}에 열림` : ''}`, text: t.by ? `담당: ${(0, kit_1.nameOf)(guild, t.by)}` : undefined, avatar: (0, kit_1.avatarOf)(guild, t.userId), badge: t.wait ? `${(0, kit_1.minutesLabel)(Math.max(1, Math.floor((now - t.wait) / 60000)))}째 기다림` : '답했어요', tone: t.wait ? 'warn' : 'ok', buttons: [{ label: '채널 열기', href: `https://discord.com/channels/${guild.id}/${t.id}` }] })) },
            { kind: 'bars', title: '종류별 문의', note: '최근 30일', empty: '아직 기록이 없어요.', items: bars(kinds, k => k) },
            { kind: 'bars', title: '담당자별로 맡은 문의', note: '최근 30일', empty: '아직 맡은 사람이 없어요.', items: bars(by, k => (0, kit_1.nameOf)(guild, k)) },
        ];
    },
};
