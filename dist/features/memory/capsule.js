"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.capsule = exports.store = void 0;
exports.parseDay = parseDay;
const discord_js_1 = require("discord.js");
const profanity_1 = require("../../services/profanity");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const DAY = 86400000, NINE = 9 * 3600000, MAX_DAYS = 1096, MINE_MAX = 10, BOX_MAX = 50, AT_ONCE = 10;
exports.store = (0, kit_1.featureStore)('capsule', {
    enabled: kit_1.F.toggle(true, '타임캡슐 사용', { slash: '켜기' }),
    friends: kit_1.F.toggle(true, '친구에게도 쓸 수 있게 하기', { slash: '친구편지' }),
    channelId: kit_1.F.channel('DM이 막힌 사람을 부를 채널', { slash: '채널', hint: '편지 내용은 올리지 않고, 본인만 볼 수 있는 열기 버튼을 올려요. 비우면 부르지 않아요' }),
}, () => ({ letters: [], closed: [] }));
function parseDay(raw, now = Date.now()) {
    const t = raw.trim().replace(/\s+/g, ' '), k = new Date(now + NINE), y = k.getUTCFullYear(), mo = k.getUTCMonth(), d = k.getUTCDate();
    const make = (yy, mm, dd, h = 9, mi = 0) => Date.UTC(yy, mm, dd, h, mi) - NINE;
    const later = t.match(/^(\d{1,4}) ?(일|주일?|개월|달|년) ?(?:뒤|후)?$/);
    if (later) {
        const n = Number(later[1]), u = later[2];
        if (u === '일' || u.startsWith('주'))
            return make(y, mo, d + n * (u === '일' ? 1 : 7));
        const m = mo + n * (u === '년' ? 12 : 1), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
        return make(y, m, Math.min(d, last));
    }
    const on = t.match(/^(?:(\d{4})[-./년] ?)?(\d{1,2})[-./월] ?(\d{1,2})일?(?: (\d{1,2}):(\d{2}))?$/);
    if (!on)
        return NaN;
    const mm = Number(on[2]) - 1, dd = Number(on[3]), h = on[4] ? Number(on[4]) : 9, mi = on[5] ? Number(on[5]) : 0, yy = on[1] ? Number(on[1]) : y;
    const ok = (x) => { const c = new Date(Date.UTC(x, mm, dd)); return c.getUTCMonth() === mm && c.getUTCDate() === dd; };
    if (h > 23 || mi > 59)
        return NaN;
    if (on[1])
        return ok(yy) ? make(yy, mm, dd, h, mi) : NaN;
    for (let n = 0; n < 9; n++)
        if (ok(y + n) && make(y + n, mm, dd, h, mi) > now)
            return make(y + n, mm, dd, h, mi);
    return NaN;
}
const opened = (guildId, userId) => exports.store.get(guildId).letters.filter(l => l.to === userId && l.opened).sort((a, b) => b.opened - a.opened);
const waiting = (guildId, userId) => exports.store.get(guildId).letters.filter(l => l.from === userId && !l.opened).sort((a, b) => a.openAt - b.openAt);
const who = (guild, l) => l.from === l.to ? '나에게 쓴 편지' : `${(0, kit_1.nameOf)(guild, l.from)} 님이 쓴 편지`;
const letterCard = (guild, l) => (0, kit_1.card)('pink', '💌 타임캡슐이 열렸어요', `${(0, kit_1.stamp)(l.at, 'D')}에 **${guild.name}**에서 ${l.from === l.to ? '내가 나에게' : `<@${l.from}> 님이`} 쓴 편지예요.\n\n${l.text}`);
async function write(guild, from, toRaw, openAt, raw, now = Date.now()) {
    const s = exports.store.settings(guild.id), to = toRaw || from, text = raw.trim();
    if (!s.enabled)
        throw new Error('이 서버는 타임캡슐을 꺼 두었어요.');
    if (!text)
        throw new Error('편지 내용을 적어 주세요.');
    if (!Number.isFinite(openAt))
        throw new Error('여는 날을 "1년 뒤", "12-25", "2027-12-25 20:00"처럼 적어 주세요.');
    if (openAt < now + 3600000)
        throw new Error('여는 날은 지금부터 한 시간 뒤보다 나중이어야 해요.');
    if (openAt > now + MAX_DAYS * DAY)
        throw new Error('타임캡슐은 3년 안으로 정해 주세요.');
    if (to !== from) {
        if (!s.friends)
            throw new Error('이 서버는 나에게만 편지를 쓸 수 있어요.');
        const m = await guild.members.fetch(to).catch(() => null);
        if (!m || m.user.bot)
            throw new Error('이 서버에 있는 멤버를 골라 주세요.');
        if (exports.store.get(guild.id).closed.includes(to))
            throw new Error('그분은 친구 편지를 받지 않고 있어요.');
        if ((0, profanity_1.findProfanity)(text, guild.id))
            throw new Error('이 서버는 욕설 필터가 켜져 있어요. 친구에게 쓰는 편지를 다시 적어 주세요.');
    }
    return exports.store.update(guild.id, d => {
        if (d.letters.filter(l => l.from === from && !l.opened).length >= MINE_MAX)
            throw new Error(`묻어 둘 수 있는 편지는 ${MINE_MAX}통까지예요. 하나가 열리면 더 쓸 수 있어요.`);
        const l = { id: (0, jsonStore_1.shortId)(), from, to, text: text.slice(0, 2000), at: now, openAt };
        d.letters.push(l);
        return l;
    });
}
function drop(guildId, id, userId) {
    return exports.store.update(guildId, d => {
        const l = d.letters.find(x => x.id === id && (x.opened ? x.to === userId : x.from === userId));
        if (!l)
            throw new Error('편지를 찾지 못했어요. 이미 열렸거나 지운 편지예요.');
        d.letters = d.letters.filter(x => x.id !== l.id);
        return l;
    });
}
const setClosed = (guildId, userId, on) => exports.store.update(guildId, d => { d.closed = d.closed.filter(x => x !== userId); if (on)
    d.closed.push(userId); });
const readable = (guildId, id, userId) => { const l = exports.store.get(guildId).letters.find(x => x.id === id && x.to === userId && x.opened); if (!l)
    throw new Error('이 편지는 받는 사람만 열 수 있어요. 지운 편지일 수도 있어요.'); return l; };
async function deliver(guild, now) {
    const due = exports.store.get(guild.id).letters.filter(l => !l.opened && l.openAt <= now).sort((a, b) => a.openAt - b.openAt).slice(0, AT_ONCE);
    if (!due.length)
        return;
    const ids = new Set(due.map(l => l.id));
    exports.store.update(guild.id, d => {
        for (const l of d.letters)
            if (ids.has(l.id))
                l.opened = now;
        for (const to of new Set(due.map(l => l.to))) {
            const old = new Set(d.letters.filter(l => l.to === to && l.opened).sort((a, b) => b.opened - a.opened).slice(BOX_MAX).map(l => l.id));
            if (old.size)
                d.letters = d.letters.filter(l => !old.has(l.id));
        }
    });
    const ch = (0, opsShared_1.textChannelOf)(guild, exports.store.settings(guild.id).channelId);
    for (const l of due) {
        const u = await guild.client.users.fetch(l.to).catch(() => null);
        const sent = await u?.send({ embeds: [letterCard(guild, l)], components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id), allowedMentions: { parse: [] } }).then(() => true, () => false);
        if (sent || !ch || !await guild.members.fetch(l.to).catch(() => null))
            continue;
        await ch.send({ content: `<@${l.to}>`, embeds: [(0, kit_1.card)('pink', '💌 타임캡슐이 도착했어요', 'DM이 닫혀 있어서 여기에서 알려 드려요. 버튼을 누르면 나에게만 보여요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`capsule:open:${l.id}`, '편지 열기', 'blue', { emoji: '💌' }))], 'memories', guild.id), allowedMentions: { users: [l.to] } }).catch(() => { });
    }
}
function boxReply(guild, userId) {
    const got = opened(guild.id, userId), wait = waiting(guild.id, userId), menus = [];
    if (got.length)
        menus.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('capsule:read').setPlaceholder('다시 읽을 편지').addOptions(got.slice(0, 25).map(l => ({ value: l.id, label: who(guild, l).slice(0, 100), description: `${(0, kit_1.kstText)(l.opened)}에 열렸어요`.slice(0, 100) })))));
    if (wait.length)
        menus.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('capsule:drop').setPlaceholder('버릴 편지 (되돌릴 수 없어요)').addOptions(wait.slice(0, 25).map(l => ({ value: l.id, label: `${l.to === l.from ? '나' : (0, kit_1.nameOf)(guild, l.to)}에게 쓴 편지`.slice(0, 100), description: `${(0, kit_1.kstText)(l.openAt)}에 열려요`.slice(0, 100) })))));
    menus.push((0, kit_1.row)((0, kit_1.btn)('capsule:write', '편지 쓰기', 'blue', { emoji: '✏️' })));
    return { embeds: [(0, kit_1.card)('pink', '💌 내 타임캡슐', `열린 편지 **${got.length}통** · 기다리는 편지 **${wait.length}통**`, wait.length ? [['기다리는 편지', wait.slice(0, 10).map(l => `• ${l.to === l.from ? '나' : `<@${l.to}>`}에게 · ${(0, kit_1.stamp)(l.openAt, 'D')} (${(0, kit_1.stamp)(l.openAt)})`).join('\n')]] : [])], components: (0, dashboardLink_1.withDashboard)(menus, 'memories', guild.id) };
}
const form = (to = '') => (0, kit_1.modal)(`capsule:send:${to}`, to ? '친구에게 타임캡슐 쓰기' : '나에게 타임캡슐 쓰기', [{ id: 'day', label: '여는 날', max: 30, ph: '1년 뒤, 30일 뒤, 12-25, 2027-12-25 20:00' }, { id: 'text', label: '편지', max: 2000, min: 1, para: true, ph: '열리는 날까지 아무도 볼 수 없어요' }]);
const data = new discord_js_1.SlashCommandBuilder().setName('타임캡슐').setDescription('나나 친구에게 쓴 편지를 정한 날에 열어요').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('편지를 써서 묻어요').addUserOption(o => o.setName('받는사람').setDescription('비우면 미래의 나에게 써요')))
    .addSubcommand(s => s.setName('보관함').setDescription('열린 편지와 기다리는 편지를 봐요'))
    .addSubcommand(s => s.setName('친구편지').setDescription('친구가 쓴 편지를 받을지 정해요').addBooleanOption(o => o.setName('받기').setDescription('끄면 아무도 나에게 편지를 쓸 수 없어요').setRequired(true)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('타임캡슐을 켜거나 꺼요 (관리진)'), exports.store.fields));
const command = {
    data,
    execute: async (i) => {
        const sub = i.options.getSubcommand(), guild = i.guild;
        if (sub === '쓰기') {
            const to = i.options.getUser('받는사람');
            return i.showModal(form(to && to.id !== i.user.id ? to.id : ''));
        }
        return (0, kit_1.answer)(i, () => {
            if (sub === '보관함')
                return boxReply(guild, i.user.id);
            if (sub === '친구편지') {
                const on = i.options.getBoolean('받기', true);
                setClosed(guild.id, i.user.id, !on);
                return on ? '이제 친구가 쓴 편지를 받아요.' : '이제 친구 편지를 받지 않아요. 이미 묻어 둔 편지는 그대로 열려요.';
            }
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'play');
            return (0, kit_1.settingsReply)(i, 'capsule', exports.store);
        });
    },
};
const NEW = { to: kit_1.F.member('받는 사람', { hint: '비우면 미래의 나에게 써요' }), when: kit_1.F.datetime('여는 날'), text: kit_1.F.area('', 2000, '편지', { min: 1, ph: '열리는 날까지 아무도 볼 수 없어요' }) };
const JOIN = {
    view: g => { const s = exports.store.settings(g.id); return { embeds: [(0, kit_1.card)('pink', '💌 타임캡슐', s.enabled ? '미래의 나나 친구에게 편지를 써 보세요. 정한 날이 되면 DM으로 열어 드려요.\n열리기 전에는 아무도 내용을 볼 수 없어요.' : '지금은 타임캡슐을 꺼 두었어요. 이미 받은 편지는 보관함에서 읽을 수 있어요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)(...(s.enabled ? [(0, kit_1.pbtn)('capsule', 'me', '나에게 쓰기', '✏️', 'blue'), ...(s.friends ? [(0, kit_1.pbtn)('capsule', 'friend', '친구에게 쓰기', '💌', 'blue')] : [])] : []), (0, kit_1.pbtn)('capsule', 'box', '내 보관함', '📦'))], 'memories', g.id) }; },
    press: {
        me: i => i.showModal(form()), box: i => (0, kit_1.answer)(i, () => boxReply(i.guild, i.user.id)),
        friend: i => (0, kit_1.answer)(i, () => ({ content: '편지를 받을 친구를 골라 주세요. 누가 썼는지는 편지가 열릴 때 보여요.', components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.UserSelectMenuBuilder().setCustomId((0, kit_1.panelId)('capsule', 'to')).setPlaceholder('멤버 고르기'))] })),
        to: i => i.showModal(form(i.values[0] === i.user.id ? '' : i.values[0])),
    },
};
exports.capsule = {
    id: 'capsule', store: exports.store, panel: JOIN, commands: [command],
    interact: async (i, [what, id]) => {
        if (what === 'write')
            return i.showModal(form());
        if (what === 'send')
            return (0, kit_1.answer)(i, async () => { const l = await write(i.guild, i.user.id, id, parseDay(i.fields.getTextInputValue('day')), i.fields.getTextInputValue('text')); return { embeds: [(0, kit_1.card)('ok', '💌 타임캡슐을 묻었어요', `${l.to === l.from ? '미래의 나' : `<@${l.to}> 님`}에게 ${(0, kit_1.stamp)(l.openAt, 'F')}에 열어 드릴게요. ${(0, kit_1.stamp)(l.openAt)}`)], components: (0, dashboardLink_1.withDashboard)([], 'memories', i.guildId) }; });
        if (what === 'open' || what === 'read')
            return (0, kit_1.answer)(i, () => ({ embeds: [letterCard(i.guild, readable(i.guildId, what === 'read' ? i.values[0] : id, i.user.id))] }));
        if (what === 'drop')
            return (0, kit_1.answer)(i, () => { drop(i.guildId, i.values[0], i.user.id); return boxReply(i.guild, i.user.id); }, { update: true });
    },
    tick: (client, now) => (0, kit_1.paused)('capsule') ? undefined : (0, kit_1.eachGuild)(exports.store, 'member', client, g => deliver(g, now)),
    userActions: {
        write: async (c) => { const v = c.b, when = Date.parse(`${v.when}:00+09:00`); const l = await write(c.guild, c.userId, String(v.to ?? ''), when, String(v.text ?? '')); return { toast: `${(0, kit_1.kstText)(l.openAt)}에 열어 드릴게요.` }; },
        drop: c => { drop(c.guild.id, c.b.id, c.userId); },
        friends: c => { setClosed(c.guild.id, c.userId, c.b.on !== true); },
    },
    sections: async (c) => {
        const s = exports.store.settings(c.guild.id), all = exports.store.get(c.guild.id), got = opened(c.guild.id, c.userId), wait = waiting(c.guild.id, c.userId), closed = all.closed.includes(c.userId), staff = (0, opsShared_1.isStaff)(c.member, 'play');
        await (0, kit_1.loadPeople)(c.guild, [...got, ...wait].flatMap(l => [l.from, l.to]));
        const gone = (l, ask) => [{ label: '버리기', tone: 'danger', action: 'capsule.drop', data: { id: l.id }, confirm: ask, ok: '버렸어요' }];
        return [
            { kind: 'intro', on: s.enabled, text: '미래의 나나 친구에게 편지를 써 두면 정한 날에 DM으로 열어 드려요. 열리기 전에는 관리진도 내용을 볼 수 없어요.', commands: ['/타임캡슐 쓰기', '/타임캡슐 보관함'] },
            ...(s.enabled ? [{ kind: 'form', title: '편지 쓰기', fields: (0, kit_1.fieldViews)(s.friends ? NEW : { when: NEW.when, text: NEW.text }, (0, kit_1.defaults)(NEW), c.guild), action: 'capsule.write', button: '묻기', ok: '타임캡슐을 묻었어요', fresh: true }] : []),
            { kind: 'list', title: '기다리는 편지', note: `${MINE_MAX}통까지 묻어 둘 수 있어요. 내용은 열리는 날까지 나에게도 보이지 않아요.`, empty: '아직 없어요.', items: wait.map((l) => ({ title: l.to === l.from ? '나에게' : `${(0, kit_1.nameOf)(c.guild, l.to)} 님에게`, sub: `${(0, kit_1.kstText)(l.openAt)}에 열려요`, badge: `${Math.max(1, Math.ceil((l.openAt - Date.now()) / DAY))}일 남음`, tone: 'warn', buttons: gone(l, '버리면 되돌릴 수 없어요. 버릴까요?') })) },
            { kind: 'list', title: '열린 편지', empty: '아직 열린 편지가 없어요.', items: got.map((l) => ({ title: who(c.guild, l), sub: `${(0, kit_1.kstText)(l.at)}에 써서 ${(0, kit_1.kstText)(l.opened)}에 열렸어요`, text: l.text, tone: 'ok', buttons: gone(l, '보관함에서 지울까요?') })) },
            ...(s.friends ? [{ kind: 'note', title: '친구 편지', text: closed ? '지금은 친구가 쓴 편지를 받지 않아요.' : '서버 친구가 나에게 편지를 쓸 수 있어요. 원하지 않으면 꺼 주세요.', buttons: [{ label: closed ? '친구 편지 받기' : '친구 편지 받지 않기', action: 'capsule.friends', data: { on: closed }, ok: '바꿨어요' }] }] : []),
            ...(staff ? [{ kind: 'stats', title: '이 서버의 타임캡슐', items: [{ label: '기다리는 편지', value: `${all.letters.filter(l => !l.opened).length}통` }, { label: '열린 편지', value: `${all.letters.filter(l => l.opened).length}통` }] }, (0, kit_1.formSection)('서버 설정', exports.store.fields, s, c.guild, { action: 'capsule.save' })] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('타임캡슐', (guildId, userId) => {
    const d = exports.store.get(guildId), mine = (l) => l.from === userId || l.to === userId;
    if (!d.letters.some(mine) && !d.closed.includes(userId))
        return false;
    exports.store.update(guildId, x => { x.letters = x.letters.filter(l => !mine(l)); x.closed = x.closed.filter(u => u !== userId); });
    return true;
});
