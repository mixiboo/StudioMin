"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nickrule = exports.store = void 0;
exports.toRule = toRule;
exports.wrong = wrong;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const HOUR = 3600000, CALL = 20, LIST = 60;
const TOKENS = { '{글자}': '[\\p{L}\\p{M}\\p{N} ]{1,20}', '{한글}': '[가-힣]{1,20}', '{영어}': '[A-Za-z]{1,20}', '{숫자}': '\\d{1,6}', '{아무거나}': '.{1,32}' };
function toRule(shape) {
    const parts = shape.trim().split(/(\{[^{}]*\})/).filter(Boolean);
    if (!parts.some(p => TOKENS[p]))
        throw new Error('모양에는 {글자}나 {숫자} 같은 칸이 하나 이상 있어야 해요.');
    const odd = parts.find(p => /^\{.*\}$/.test(p) && !TOKENS[p]);
    if (odd)
        throw new Error(`${odd}은(는) 쓸 수 없는 칸이에요. ${Object.keys(TOKENS).join(', ')} 중에서 써 주세요.`);
    if (parts.filter(p => TOKENS[p]).length > 6)
        throw new Error('칸은 6개까지 넣을 수 있어요.');
    if (parts.some((p, n) => TOKENS[p] && TOKENS[parts[n + 1]]))
        throw new Error('칸과 칸 사이에는 /나 띄어쓰기 같은 기호를 넣어 주세요.');
    return new RegExp('^' + parts.map(p => TOKENS[p] ?? (p.trim() ? `\\s*${p.trim().replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&').replace(/\s+/g, '\\s+')}\\s*` : '\\s+')).join('') + '$', 'u');
}
exports.store = (0, kit_1.featureStore)('nickrule', {
    enabled: kit_1.F.toggle(false, '별명 규칙 사용', { slash: '사용' }),
    shape: kit_1.F.text('{글자}/{숫자}', 100, '별명 모양', { min: 1, slash: '모양', ph: '{글자}/{숫자}/{글자}', hint: '{글자} {한글} {영어} {숫자} {아무거나}를 쓸 수 있어요' }),
    sample: kit_1.F.text('민준/20', 40, '보여 줄 예시', { slash: '예시', hint: '알림에 함께 적어요' }),
    channelId: kit_1.F.channel('알릴 채널', { slash: '채널', hint: '이 채널에서 멤버를 불러 알려요. 비우면 대시보드에만 보여요' }),
    hours: kit_1.F.int(24, 0, 168, '들어온 뒤 봐주는 시간', { unit: '시간', slash: '봐주는시간' }),
    roles: kit_1.F.roles('이 역할이 있는 멤버만 보기', { hint: '비우면 모두 봐요' }), except: kit_1.F.roles('보지 않을 역할'), staff: kit_1.F.toggle(false, '관리진도 보기'),
}, () => ({ since: 0, told: {}, ok: [] }), {
    check: n => { const r = toRule(n.shape); if (n.sample && !r.test(n.sample))
        throw new Error(`예시 '${n.sample}'이(가) 정한 모양에 맞지 않아요. 둘 중 하나를 고쳐 주세요.`); },
    after: (g, n, b) => { if (n.enabled && !b.enabled)
        exports.store.update(g.id, d => { d.since = Date.now(); }); if (n.shape !== b.shape)
        exports.store.update(g.id, d => { d.told = {}; }); },
});
const settled = (m, hours, now) => now - (m.joinedTimestamp ?? now) >= hours * HOUR;
function wrong(m, now = Date.now()) {
    const s = exports.store.settings(m.guild.id);
    if (m.user.bot || m.id === m.guild.ownerId || exports.store.get(m.guild.id).ok.includes(m.id) || !settled(m, s.hours, now))
        return false;
    if (s.roles.length && !m.roles.cache.some(r => s.roles.includes(r.id)) || m.roles.cache.some(r => s.except.includes(r.id)) || (!s.staff && (0, opsShared_1.isStaff)(m)))
        return false;
    try {
        return !toRule(s.shape).test(m.displayName);
    }
    catch {
        return false;
    }
}
async function call(guild, list, channelId = exports.store.settings(guild.id).channelId) {
    const s = exports.store.settings(guild.id), ch = (0, opsShared_1.textChannelOf)(guild, channelId), l = list.slice(0, CALL);
    if (!ch || !l.length)
        return 0;
    exports.store.update(guild.id, d => { for (const m of l)
        d.told[m.id] = m.displayName; const ids = Object.keys(d.told); for (const id of ids.slice(0, Math.max(0, ids.length - 3000)))
        delete d.told[id]; });
    await ch.send({ content: l.map(m => `<@${m.id}>`).join(' '), embeds: [(0, kit_1.card)('info', '✏️ 별명을 바꿔 주세요', `이 서버는 별명 모양을 정해 두었어요.\n\n모양: **${s.shape}**${s.sample ? `\n예시: **${s.sample}**` : ''}\n\n서버 이름을 누르고 서버 프로필 편집에서 바꿀 수 있어요.`)], components: (0, dashboardLink_1.withDashboard)([], 'tidy', guild.id), allowedMentions: { users: l.map(m => m.id) } });
    return l.length;
}
const fresh = (m) => exports.store.get(m.guild.id).told[m.id] !== m.displayName;
async function look(m) { if (exports.store.settings(m.guild.id).enabled && wrong(m) && fresh(m))
    await call(m.guild, [m]); }
async function tick(guild, now) {
    const s = exports.store.settings(guild.id), since = exports.store.get(guild.id).since;
    if (!s.enabled || !s.channelId || !since)
        return;
    await call(guild, [...guild.members.cache.filter(m => (m.joinedTimestamp ?? 0) >= since && wrong(m, now) && fresh(m)).values()]);
}
async function all(guild) { await (0, kit_1.loadAll)(guild); return [...guild.members.cache.filter(m => wrong(m)).values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko')); }
async function callAll(guild) {
    if (!(0, opsShared_1.textChannelOf)(guild, exports.store.settings(guild.id).channelId))
        throw new Error('알릴 채널을 먼저 정해 주세요.');
    const l = (await all(guild)).filter(fresh);
    if (!l.length)
        throw new Error('새로 알릴 멤버가 없어요. 이미 알린 멤버는 별명을 바꿀 때까지 다시 부르지 않아요.');
    const n = await call(guild, l);
    return `${n}명에게 알렸어요.${l.length > n ? ` ${l.length - n}명이 남았어요. 한 번 더 눌러 주세요.` : ''}`;
}
const data = new discord_js_1.SlashCommandBuilder().setName('별명규칙').setDescription('별명 모양을 정하고 안 맞는 멤버를 찾아요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('찾기').setDescription('모양에 안 맞는 멤버를 봐요')).addSubcommand(s => s.setName('알리기').setDescription('안 맞는 멤버를 채널에서 불러요 (한 번에 20명)'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('별명 모양과 알릴 채널을 정해요'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), sub = i.options.getSubcommand();
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'members');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'nickrule', exports.store);
        if (sub === '알리기')
            return callAll(guild);
        const l = await all(guild);
        return { embeds: [(0, kit_1.card)('info', '✏️ 모양에 안 맞는 별명', `모양: **${exports.store.settings(guild.id).shape}**\n\n${l.slice(0, 40).map(m => `• <@${m.id}> ${m.displayName}`).join('\n') || '모두 잘 맞아요.'}${l.length > 40 ? `\n외 ${l.length - 40}명` : ''}`)], components: (0, dashboardLink_1.withDashboard)([], 'tidy', guild.id) };
    }),
};
exports.nickrule = {
    id: 'nickrule', store: exports.store, commands: [command],
    on: {
        guildMemberUpdate: (o, n) => o?.displayName !== n.displayName ? look(n) : undefined,
        userUpdate: (o, n) => n.bot || o?.globalName === n.globalName ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', n.client, async (g) => { const m = exports.store.settings(g.id).enabled ? g.members.cache.get(n.id) : undefined; if (m && !m.nickname)
            await look(m); }),
        guildMemberRemove: (m) => { if (exports.store.get(m.guild.id).told[m.id] || exports.store.get(m.guild.id).ok.includes(m.id))
            exports.store.update(m.guild.id, d => { delete d.told[m.id]; d.ok = d.ok.filter(x => x !== m.id); }); },
    },
    tick: (client, now) => (0, kit_1.paused)('nickrule') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        all: async (c) => ({ toast: await callAll((0, opsShared_1.managerGuild)(c.guild)) }),
        one: async (c) => { const guild = (0, opsShared_1.managerGuild)(c.guild), m = await guild.members.fetch(String(c.b.id)).catch(() => null); if (!m)
            throw new Error('이미 서버를 나간 멤버예요.'); if (!await call(guild, [m]))
            throw new Error('알릴 채널을 먼저 정해 주세요.'); return { toast: `${m.displayName} 님에게 알렸어요.` }; },
        ok: c => { const id = String(c.b.id); if (!c.guild.members.cache.has(id))
            throw new Error('멤버를 찾지 못했어요.'); exports.store.update(c.guild.id, d => { d.ok = [...new Set([...d.ok, id])].slice(-500); }); },
        unok: c => { exports.store.update(c.guild.id, d => { d.ok = d.ok.filter(x => x !== c.b.id); }); },
        test: c => { const name = String(c.b.name ?? '').trim(), s = exports.store.settings(c.guild.id); if (!name)
            throw new Error('별명을 적어 주세요.'); const good = toRule(s.shape).test(name); return { title: '검사 결과', show: [{ kind: 'note', tone: good ? 'ok' : 'warn', title: good ? '모양에 맞아요' : '모양에 맞지 않아요', text: `${name}\n정한 모양: ${s.shape}` }] }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), l = await all(guild), kept = d.ok.map(id => guild.members.cache.get(id)).filter((m) => !!m);
        return [
            { kind: 'intro', on: s.enabled, text: '이름/나이처럼 별명 모양을 정해 두면, 안 맞는 멤버를 찾아 바꿔 달라고 알려요. 별명을 대신 바꾸거나 내보내지는 않아요.', commands: ['/별명규칙 찾기', '/별명규칙 설정'], warn: (0, kit_1.missingPerms)(guild, 'SendMessages') },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'nickrule.save' }),
            { kind: 'form', title: '별명 검사해 보기', note: '저장한 모양에 맞는지 봐요.', action: 'nickrule.test', button: '검사하기', fields: [{ key: 'name', t: 'text', label: '별명', value: '', max: 32, ph: s.sample }] },
            { kind: 'list', title: `안 맞는 멤버 ${l.length}명`, note: '별명 규칙을 켜기 전에도 미리 볼 수 있어요. 전부터 있던 멤버는 저절로 부르지 않아요.', empty: '모두 잘 맞아요.', buttons: l.length ? [{ label: '20명씩 알리기', action: 'nickrule.all', confirm: '채널에서 멤버를 불러 알릴까요? 이미 알린 멤버는 빼요.' }] : [], items: l.slice(0, LIST).map((m) => ({ title: m.displayName, sub: m.user.username, avatar: (0, kit_1.avatarOf)(guild, m.id), ...(d.told[m.id] === m.displayName ? { badge: '알렸어요', tone: 'off' } : {}), buttons: [{ label: '알리기', action: 'nickrule.one', data: { id: m.id } }, { label: '이 멤버는 괜찮아요', action: 'nickrule.ok', data: { id: m.id }, ok: '앞으로 보지 않을게요' }] })) },
            ...(kept.length ? [{ kind: 'list', title: '보지 않는 멤버', empty: '', items: kept.slice(0, LIST).map((m) => ({ title: m.displayName, avatar: (0, kit_1.avatarOf)(guild, m.id), buttons: [{ label: '다시 보기', action: 'nickrule.unok', data: { id: m.id }, ok: '다시 볼게요' }] })) }] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('별명 알림 기록', (guildId, userId) => { const d = exports.store.get(guildId); if (!d.told[userId] && !d.ok.includes(userId))
    return false; exports.store.update(guildId, x => { delete x.told[userId]; x.ok = x.ok.filter(y => y !== userId); }); return true; });
