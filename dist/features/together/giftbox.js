"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.giftbox = exports.open = exports.store = void 0;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const MIN = 60000, LIFE = 15 * MIN;
exports.store = (0, kit_1.featureStore)('giftbox', {
    enabled: kit_1.F.toggle(false, '깜짝 상자 사용', { slash: '켜기' }),
    channels: kit_1.F.channels('상자가 나올 채널', { max: 10, hint: '여러 곳이면 그때그때 한 곳을 골라요' }),
    perDay: kit_1.F.int(3, 1, 20, '하루에 나올 상자 수', { slash: '개수' }),
    low: kit_1.F.int(50, 1, 100000, '가장 적은 포인트', { slash: '최소' }), high: kit_1.F.int(200, 1, 100000, '가장 많은 포인트', { slash: '최대' }),
    from: kit_1.F.time('12:00', '나오기 시작하는 시각'), to: kit_1.F.time('23:30', '그만 나오는 시각'),
    busy: kit_1.F.toggle(true, '30분 안에 대화가 있을 때만 나오기', { slash: '대화있을때만', hint: '아무도 없을 때 혼자 열리지 않게 해요' }),
}, () => ({ next: 0, boxes: [], log: [] }), { check: s => { if (s.enabled && !s.channels.length)
        throw new Error('상자가 나올 채널을 하나 이상 골라주세요.'); if (s.low > s.high)
        throw new Error('가장 적은 포인트가 가장 많은 포인트보다 클 수 없어요.'); }, after: (g, s, b) => { if (!s.enabled || !b.enabled || s.perDay !== b.perDay || s.from !== b.from || s.to !== b.to)
        exports.store.update(g.id, d => { d.next = 0; }); } });
const lastChat = new Map();
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const span = (s) => (mins(s.to) - mins(s.from) + 1440) % 1440 || 1440;
const open = (s, now) => ((0, kit_1.kstMinutes)(now) - mins(s.from) + 1440) % 1440 < span(s);
exports.open = open;
const gap = (s) => Math.round(span(s) * MIN / s.perDay * (0.4 + Math.random() * 1.2));
const memberGuild = (g) => (0, bots_1.guildFor)('member', g.id, g.client) ?? g;
async function drop(guild, channelId, now = Date.now()) {
    const s = exports.store.settings(guild.id), ch = (0, opsShared_1.textChannelOf)(guild, channelId);
    if (!ch)
        throw new Error('상자를 놓을 채널을 찾지 못했어요.');
    const b = { id: (0, jsonStore_1.shortId)(), channelId, msgId: '', points: s.low + Math.floor(Math.random() * (s.high - s.low + 1)), until: now + LIFE };
    exports.store.update(guild.id, d => { d.boxes.push(b); });
    try {
        const m = await ch.send({ embeds: [(0, kit_1.card)('pink', '🎁 깜짝 상자가 나타났어요', '가장 먼저 여는 사람이 안에 든 포인트를 가져가요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`giftbox:open:${b.id}`, '상자 열기', 'green', { emoji: '🎁' }))], 'together', guild.id) });
        exports.store.update(guild.id, d => { const x = d.boxes.find(y => y.id === b.id); if (x)
            x.msgId = m.id; });
    }
    catch (e) {
        exports.store.update(guild.id, d => { d.boxes = d.boxes.filter(x => x.id !== b.id); });
        throw e;
    }
}
function take(guildId, id, userId, now = Date.now()) {
    const b = exports.store.get(guildId).boxes.find(x => x.id === id);
    if (!b || b.until < now)
        throw new Error('아쉬워요. 이미 열렸거나 사라진 상자예요.');
    exports.store.update(guildId, d => { d.boxes = d.boxes.filter(x => x.id !== id); d.log = [{ at: now, userId, points: b.points }, ...d.log].slice(0, 50); });
    (0, fun_1.addPoints)(guildId, userId, b.points, '깜짝 상자');
    return b;
}
async function tick(guild, now) {
    const s = exports.store.settings(guild.id), d = exports.store.get(guild.id), gone = d.boxes.filter(b => b.until < now);
    if (gone.length) {
        exports.store.update(guild.id, x => { x.boxes = x.boxes.filter(b => b.until >= now); });
        for (const b of gone)
            await (0, opsShared_1.textChannelOf)(guild, b.channelId)?.messages.edit(b.msgId, { embeds: [(0, kit_1.card)('warn', '🎁 상자가 사라졌어요', '아무도 열지 않아서 사라졌어요. 다음에는 빨리 열어 봐요.')], components: [] }).catch(() => { });
    }
    if (!s.enabled)
        return;
    if (!d.next) {
        exports.store.update(guild.id, x => { x.next = now + gap(s); });
        return;
    }
    if (now < d.next || !(0, exports.open)(s, now))
        return;
    const list = s.channels.filter(c => (0, opsShared_1.textChannelOf)(guild, c) && (!s.busy || now - (lastChat.get(c) ?? 0) < 30 * MIN));
    if (!list.length)
        return;
    exports.store.update(guild.id, x => { x.next = now + gap(s); });
    await drop(guild, list[Math.floor(Math.random() * list.length)], now);
}
const data = new discord_js_1.SlashCommandBuilder().setName('깜짝상자').setDescription('가장 먼저 열면 포인트를 받는 상자가 나타나요').setDMPermission(false)
    .addSubcommand(s => s.setName('기록').setDescription('최근에 누가 열었는지 봐요')).addSubcommand(s => s.setName('놓기').setDescription('이 채널에 지금 상자를 놓아요 (관리진)'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('개수와 포인트를 정해요 (관리진)').addChannelOption(o => o.setName('채널').setDescription('상자가 나올 채널 하나').addChannelTypes(0, 5)), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), guild = memberGuild(i.guild), log = exports.store.get(guild.id).log.slice(0, 10);
        if (sub === '기록')
            return { embeds: [(0, kit_1.card)('info', '🎁 깜짝 상자 기록', log.map(x => `<@${x.userId}> · ${x.points.toLocaleString('ko-KR')} 포인트 · <t:${Math.floor(x.at / 1000)}:R>`).join('\n') || '아직 아무도 열지 않았어요.')], components: (0, dashboardLink_1.withDashboard)([], 'together', guild.id) };
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'fun');
        if (sub === '놓기') {
            await drop(guild, i.channelId);
            return '상자를 놓았어요.';
        }
        const ch = i.options.getChannel('채널');
        if (ch)
            await exports.store.save(guild, { channels: [ch.id] }, (0, kit_1.actorOf)(i));
        return (0, kit_1.settingsReply)(i, 'giftbox', exports.store, ch ? [`상자는 <#${ch.id}> 채널에 나와요.`] : []);
    }),
};
exports.giftbox = {
    id: 'giftbox', store: exports.store, commands: [command],
    on: { messageCreate: (m) => { if (m.guild && !m.author.bot && exports.store.settings(m.guild.id).enabled)
            lastChat.set(m.channelId, m.createdTimestamp); } },
    interact: (i, [, id]) => (0, kit_1.answer)(i, () => { const b = take(i.guildId, id, i.user.id); return { embeds: [(0, kit_1.card)('ok', '🎁 상자가 열렸어요', `<@${i.user.id}> 님이 가장 먼저 열어서 **${b.points.toLocaleString('ko-KR')} 포인트**를 받았어요.`)], components: [] }; }, { update: true }),
    tick: (client, now) => (0, kit_1.paused)('giftbox') ? undefined : (0, kit_1.eachGuild)(exports.store, 'member', client, g => tick(g, now)),
    actions: { drop: async (c) => { const g = memberGuild(c.guild), s = exports.store.settings(g.id); if (!s.channels.length)
            throw new Error('상자가 나올 채널을 먼저 골라 저장해 주세요.'); await drop(g, s.channels[Math.floor(Math.random() * s.channels.length)]); } },
    sections: async (c) => {
        const s = exports.store.settings(c.guild.id), log = exports.store.get(c.guild.id).log.slice(0, 15), staff = (0, opsShared_1.isStaff)(c.member, 'fun');
        await (0, kit_1.loadPeople)(c.guild, log.map(x => x.userId));
        return [
            { kind: 'intro', on: s.enabled, text: '채널에 갑자기 상자가 나타나요. 가장 먼저 열면 포인트를 받아요.', commands: ['/깜짝상자 기록', '/깜짝상자 놓기'], warn: staff ? (0, kit_1.missingPerms)(c.guild, 'SendMessages', 'EmbedLinks') : [] },
            ...(staff ? [(0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'giftbox.save' }), { kind: 'note', title: '지금 하나 놓아 보기', text: '고른 채널 중 한 곳에 상자를 바로 놓아요. 15분 동안 아무도 안 열면 사라져요.', buttons: [{ label: '상자 놓기', action: 'giftbox.drop', ok: '상자를 놓았어요' }] }] : []),
            { kind: 'list', title: '최근에 연 사람', empty: '아직 없어요.', items: log.map(x => ({ title: (0, kit_1.nameOf)(c.guild, x.userId), avatar: (0, kit_1.avatarOf)(c.guild, x.userId), sub: (0, kit_1.kstText)(x.at), badge: `${x.points.toLocaleString('ko-KR')} 포인트`, tone: 'ok' })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('깜짝 상자 기록', (guildId, userId) => { if (!exports.store.get(guildId).log.some(x => x.userId === userId))
    return false; exports.store.update(guildId, d => { d.log = d.log.filter(x => x.userId !== userId); }); return true; });
