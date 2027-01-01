"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.multicast = exports.store = void 0;
exports.targets = targets;
exports.prepare = prepare;
exports.send = send;
exports.erase = erase;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const lock_1 = require("../lock");
const kit_1 = require("../kit");
const HOUR = 3600000;
exports.store = (0, kit_1.featureStore)('multicast', { channelId: kit_1.F.channel('여러 서버 공지를 받을 채널', { slash: '채널', hint: '정하지 않으면 이 서버에는 올리지 않아요' }) }, () => ({ log: [] }));
const NEW = { title: kit_1.F.text('', 200, '제목', { min: 1, ph: '예: 새해 이벤트 안내' }), text: kit_1.F.area('', 3500, '내용', { min: 1 }), color: kit_1.F.color('#9DB8FF', '옆줄 색') };
const drafts = new Map();
const member = async (g, userId) => g.members.cache.get(userId) ?? await g.members.fetch(userId).catch(() => null);
async function why(g, userId) {
    const m = await member(g, userId);
    if (!m || !(0, opsShared_1.isStaff)(m, 'announce'))
        return '공지 권한이 없어요';
    const ch = (0, opsShared_1.textChannelOf)(g, exports.store.settings(g.id).channelId);
    if (!ch)
        return '받을 채널을 정하지 않았어요';
    try {
        (0, opsShared_1.needPermIn)({ id: userId, member: m }, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', ['announce']);
    }
    catch {
        return '그 채널에 글을 쓸 권한이 없어요';
    }
    const me = g.members.me;
    return me && !ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]) ? '봇이 그 채널에 글을 쓸 수 없어요' : '';
}
async function targets(client, userId) {
    const all = await Promise.all((0, bots_1.allGuilds)(client).map(async (x) => { const guild = (0, bots_1.guildFor)('manager', x.id, client) ?? x; return guild.available === false ? null : { guild, no: await why(guild, userId) }; }));
    return all.filter((x) => !!x && x.no !== '공지 권한이 없어요').sort((a, b) => a.guild.name.localeCompare(b.guild.name, 'ko'));
}
const look = (d) => { const c = (0, kit_1.card)('info', d.title, d.text); c.setColor(parseInt(d.color.slice(1), 16)); return c; };
async function prepare(guild, input, ids, userId) {
    const a = { id: userId, member: await member(guild, userId) }, v = (0, kit_1.readFields)(NEW, input, guild, a, true), ok = (await targets(guild.client, userId)).filter(t => !t.no && ids.includes(t.guild.id));
    if (!ok.length)
        throw new Error('보낼 서버를 하나 이상 골라 주세요. 받을 채널을 정한 서버에만 보낼 수 있어요.');
    for (const [k, d] of drafts)
        if (Date.now() - d.at > HOUR / 2)
            drafts.delete(k);
    const id = (0, jsonStore_1.shortId)();
    drafts.set(id, { ...v, to: ok.map(t => t.guild.id), from: guild.id, by: userId, at: Date.now() });
    return { id, draft: drafts.get(id), names: ok.map(t => t.guild.name) };
}
async function send(client, from, id, userId) {
    const d = drafts.get(String(id));
    if (!d || d.by !== userId || d.from !== from || Date.now() - d.at > HOUR / 2)
        throw new Error('미리 본 지 오래됐거나 이미 보낸 공지예요. 다시 적어 주세요.');
    drafts.delete(String(id));
    const sent = [], fails = [];
    for (const gid of d.to) {
        const raw = (0, bots_1.allGuilds)(client).find(g => g.id === gid), g = raw && ((0, bots_1.guildFor)('manager', gid, client) ?? raw);
        if (!g) {
            fails.push('봇이 나간 서버가 있어요.');
            continue;
        }
        const no = await why(g, userId);
        if (no) {
            fails.push(`${g.name}: ${no}`);
            continue;
        }
        const ch = (0, opsShared_1.textChannelOf)(g, exports.store.settings(gid).channelId);
        try {
            const m = await ch.send({ embeds: [look(d)], allowedMentions: { parse: [] } });
            sent.push({ guildId: gid, name: g.name, channelId: ch.id, msgId: m.id });
        }
        catch (e) {
            fails.push(`${g.name}: ${(0, kit_1.friendly)(e)}`);
        }
    }
    if (sent.length)
        exports.store.update(from, x => { x.log = [{ id: (0, jsonStore_1.shortId)(), title: d.title, at: Date.now(), by: userId, sent }, ...x.log].slice(0, 20); });
    return { sent, fails };
}
async function erase(client, from, id, userId) {
    return (0, lock_1.ensureNoRace)(`multicast:${from}`, async () => {
        const p = exports.store.get(from).log.find(x => x.id === id && x.by === userId);
        if (!p)
            throw new Error('보낸 공지를 찾지 못했어요.');
        const left = [];
        for (const s of p.sent) {
            const raw = (0, bots_1.allGuilds)(client).find(g => g.id === s.guildId), g = raw && ((0, bots_1.guildFor)('manager', s.guildId, client) ?? raw), m = g && await member(g, userId);
            if (!g)
                continue;
            if (!(0, opsShared_1.isStaff)(m ?? null, 'announce')) {
                left.push(s);
                continue;
            }
            await (0, opsShared_1.textChannelOf)(g, s.channelId)?.messages.delete(s.msgId).catch(e => { if (e?.code !== 10008)
                left.push(s); });
        }
        exports.store.update(from, x => { x.log = left.length ? x.log.map(y => y.id === p.id ? { ...y, sent: left } : y) : x.log.filter(y => y.id !== p.id); });
        return { gone: p.sent.length - left.length, left };
    });
}
const notes = (r) => [`${r.sent.length}개 서버에 올렸어요${r.sent.length ? `: ${r.sent.map(s => s.name).join(', ')}` : '.'}`, ...r.fails.map(x => `올리지 못했어요. ${x}`)];
const data = new discord_js_1.SlashCommandBuilder().setName('공지보내기').setDescription('내가 공지를 맡은 서버들에 같은 공지를 한 번에 올려요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('공지를 쓰고 미리 본 다음 보내요').addStringOption(o => o.setName('제목').setDescription('공지 제목').setRequired(true).setMaxLength(200)).addStringOption(o => o.setName('내용').setDescription('공지 내용. \\n을 적으면 줄이 바뀌어요').setRequired(true).setMaxLength(3500)).addStringOption(o => o.setName('서버').setDescription('비우면 받을 채널을 정한 모든 서버에 보내요').setAutocomplete(true)))
    .addSubcommand(s => s.setName('받을채널').setDescription('이 서버에서 공지를 받을 채널을 정해요').addChannelOption(o => o.setName('채널').setDescription('받을 채널').addChannelTypes(0, 5)));
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond((await targets(i.client, i.user.id)).filter(t => !t.no && t.guild.name.includes(q)).slice(0, 25).map(t => ({ name: t.guild.name.slice(0, 100), value: t.guild.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild);
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'announce');
        if (i.options.getSubcommand() === '받을채널')
            return (0, kit_1.settingsReply)(i, 'multicast', exports.store);
        const one = i.options.getString('서버'), ids = one ? [one] : (await targets(i.client, i.user.id)).map(t => t.guild.id), p = await prepare(guild, { ...(0, kit_1.defaults)(NEW), title: i.options.getString('제목', true), text: i.options.getString('내용', true).replace(/\\n/g, '\n') }, ids, i.user.id);
        return { content: `**${p.names.length}개 서버**에 이렇게 올라가요: ${p.names.join(', ')}`.slice(0, 1900), embeds: [look(p.draft)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`multicast:go:${p.id}`, `${p.names.length}개 서버에 보내기`, 'green'))], 'promo', guild.id) };
    }),
};
exports.multicast = {
    id: 'multicast', store: exports.store, commands: [command], isOn: () => null,
    interact: (i, [what, id]) => (0, kit_1.answer)(i, async () => { if (what !== 'go')
        throw new Error('알 수 없는 버튼이에요.'); (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'announce'); return { content: notes(await send(i.client, i.guildId, id, i.user.id)).join('\n').slice(0, 1900), embeds: [], components: [] }; }, { update: true }),
    actions: {
        preview: async (c) => {
            const g = (0, opsShared_1.managerGuild)(c.guild), p = await prepare(g, c.b, Object.keys(c.b).filter(k => k.startsWith('to_') && c.b[k] === true).map(k => k.slice(3)), c.userId);
            return { title: '이렇게 올라가요', show: [{ kind: 'note', title: p.draft.title, text: p.draft.text, buttons: [{ label: `${p.names.length}개 서버에 보내기`, action: 'multicast.send', data: { id: p.id }, tone: 'primary', confirm: `${p.names.join(', ')}에 지금 올릴까요?`, ok: '보내기' }] }, { kind: 'list', title: '보낼 서버', empty: '', items: p.names.map(title => ({ title })) }] };
        },
        send: async (c) => { const r = await send(c.client, c.guild.id, c.b.id, c.userId); return { toast: r.sent.length ? '공지를 보냈어요.' : '보내지 못했어요.', notes: notes(r) }; },
        erase: async (c) => { const r = await erase(c.client, c.guild.id, c.b.id, c.userId); return { toast: `${r.gone}개 서버에서 지웠어요.`, notes: r.left.map(s => `${s.name}: 지우지 못했어요. 권한을 확인해 주세요.`) }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), list = await targets(c.client, c.userId), ok = list.filter(t => !t.no), no = list.filter(t => t.no), pick = Object.fromEntries(ok.map(t => [`to_${t.guild.id}`, kit_1.F.toggle(true, t.guild.name, { group: '보낼 서버' })]));
        return [
            { kind: 'intro', text: '내가 공지를 맡은 서버들에 같은 공지를 한 번에 올려요. 서버마다 공지를 받을 채널을 먼저 정해 주세요.', commands: ['/공지보내기 쓰기', '/공지보내기 받을채널'] },
            (0, kit_1.formSection)('이 서버에서 받을 채널', exports.store.fields, exports.store.settings(guild.id), guild, { action: 'multicast.save' }),
            ok.length ? { kind: 'form', title: '공지 쓰기', note: '보내기 전에 어떻게 보이는지 먼저 보여 드려요. 멘션은 알림이 가지 않아요.', action: 'multicast.preview', button: '미리 보기', fields: (0, kit_1.fieldViews)({ ...NEW, ...pick }, { ...(0, kit_1.defaults)(NEW), ...(0, kit_1.defaults)(pick) }, guild) } : { kind: 'note', title: '보낼 수 있는 서버가 없어요', text: '공지를 받을 채널을 정하면 여기에서 공지를 쓸 수 있어요.' },
            ...(no.length ? [{ kind: 'list', title: '아직 보낼 수 없는 서버', empty: '', items: no.map((t) => ({ title: t.guild.name, sub: t.no, badge: '준비 안 됨', tone: 'off', buttons: [{ label: '설정하러 가기', href: (0, dashboardLink_1.dashboardUrl)('promo', t.guild.id) ?? '' }] })) }] : []),
            { kind: 'list', title: '내가 보낸 공지', note: '보낸 사람에게만 보여요.', empty: '아직 없어요.', items: exports.store.get(guild.id).log.filter(p => p.by === c.userId).map((p) => ({ title: p.title, sub: (0, kit_1.kstText)(p.at), text: p.sent.map(s => s.name).join(', '), badge: `${p.sent.length}개 서버`, buttons: [{ label: '모두 지우기', action: 'multicast.erase', data: { id: p.id }, tone: 'danger', confirm: '올린 공지를 모든 서버에서 지울까요?' }] })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('여러 서버에 보낸 공지 기록', (guildId, userId) => { if (!exports.store.get(guildId).log.some(p => p.by === userId))
    return false; exports.store.update(guildId, d => { d.log = d.log.filter(p => p.by !== userId); }); return true; });
