"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.copycfg = exports.GROUPS = exports.store = void 0;
exports.copyTo = copyTo;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const dashboardAccess_1 = require("../../services/dashboardAccess");
const fun_1 = require("../../services/fun");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const profanity_1 = require("../../services/profanity");
const raidGuard_1 = require("../../services/raidGuard");
const ttsOptions_1 = require("../../services/ttsOptions");
const dashboardLink_1 = require("../../utils/dashboardLink");
const lock_1 = require("../lock");
const meta_1 = require("../meta");
const kit_1 = require("../kit");
const WEEK = 7 * 86400000;
exports.store = (0, kit_1.featureStore)('copycfg', {}, () => ({ last: null }));
const bare = (s) => s.normalize('NFKC').toLowerCase();
function channel(w, id) {
    if (!id)
        return '';
    const c = w.from.channels.cache.get(id);
    if (!c)
        return '';
    const kind = (t) => t === discord_js_1.ChannelType.GuildAnnouncement ? discord_js_1.ChannelType.GuildText : t;
    const hit = w.to.channels.cache.find(x => bare(x.name) === bare(c.name) && kind(x.type) === kind(c.type));
    if (!hit)
        w.lost.add(`#${c.name}`);
    return hit?.id ?? '';
}
function role(w, id, give = false) {
    if (!id)
        return '';
    const r = w.from.roles.cache.get(id);
    if (!r)
        return '';
    const hit = w.to.roles.cache.find(x => x.id !== w.to.id && bare(x.name) === bare(r.name));
    if (hit && give)
        try {
            (0, opsShared_1.checkRole)(w.to, hit.id, w.actor, true);
        }
        catch {
            w.lost.add(`@${r.name}`);
            return '';
        }
    if (!hit)
        w.lost.add(`@${r.name}`);
    return hit?.id ?? '';
}
const keep = (l) => l.filter(Boolean);
function field(w, f, v) {
    switch (f.t) {
        case 'channel': return channel(w, v);
        case 'role': return role(w, v, f.give);
        case 'channels': return keep(v.map(x => channel(w, x)));
        case 'roles': return keep(v.map(x => role(w, x, f.give)));
        case 'member': return w.to.members.cache.has(v) ? v : '';
        case 'members': return v.filter(x => w.to.members.cache.has(x));
        case 'rows': return v.map(r => fields(w, f.cols, r));
        default: return v;
    }
}
const fields = (w, fs, v) => Object.fromEntries(Object.entries(fs).map(([k, f]) => [k, field(w, f, v[k] ?? f.def)]));
const feature = (id) => [id, {
        name: meta_1.FEATURE_TAB[id]?.name ?? (id === 'security' ? '보안 알림 채널' : id), read: g => kit_1.STORES.get(id).settings(g), back: (g, v) => kit_1.STORES.get(id).patch(g, v),
        copy: async (w) => { const s = kit_1.STORES.get(id); await s.save(w.to, fields(w, s.fields, s.settings(w.from.id)), w.actor); },
    }];
const PARTS = Object.fromEntries([
    ['automod', { name: '자동 관리와 제재 단계', read: moderation_1.autoModSettings, back: moderation_1.setAutoMod, copy: w => { const s = (0, moderation_1.autoModSettings)(w.from.id); (0, moderation_1.setAutoMod)(w.to.id, { ...s, exemptRoleIds: keep(s.exemptRoleIds.map(x => role(w, x))), ignoredChannelIds: keep(s.ignoredChannelIds.map(x => channel(w, x))) }); } }],
    ['filter', { name: '욕설 필터 단어', read: profanity_1.filterSettings, back: profanity_1.setFilter, copy: w => (0, profanity_1.setFilter)(w.to.id, (0, profanity_1.filterSettings)(w.from.id)) }],
    ['raid', { name: '레이드 방어', read: raidGuard_1.raidSettings, back: raidGuard_1.setRaidSettings, copy: w => { const s = (0, raidGuard_1.raidSettings)(w.from.id); return (0, raidGuard_1.saveRaidSettings)(w.to, { ...s, channelId: channel(w, s.channelId) || undefined, pingRoleId: role(w, s.pingRoleId) || undefined }); } }],
    ['tts', { name: 'TTS 읽기 설정', read: ttsOptions_1.ttsOptions, back: ttsOptions_1.setTtsOptions, copy: w => (0, ttsOptions_1.setTtsOptions)(w.to.id, (0, ttsOptions_1.ttsOptions)(w.from.id)) }],
    ['fun', { name: '포인트와 생일', read: fun_1.funSettings, back: fun_1.setFunSettings, copy: w => { const s = (0, fun_1.funSettings)(w.from.id); (0, fun_1.setFunSettings)(w.to.id, { ...s, gameChannels: keep(s.gameChannels.map(x => channel(w, x))), birthdayChannelId: channel(w, s.birthdayChannelId) || null, birthdayRoleId: role(w, s.birthdayRoleId, true) || null }); } }],
    ...['photoonly', 'autothread', 'nickrule', 'partner', 'multicast', 'security', 'phish', 'hacked', 'adminguard', 'impersonate', 'privacymask', 'night', 'sanction', 'tempban', 'appeal', 'chlock', 'tickettype', 'faq', 'suggest', 'rating', 'transcript', 'rulequiz', 'greet', 'invites', 'onboard', 'inactive', 'boost', 'weekly', 'bump', 'duty', 'todo', 'quietch', 'capsule', 'entrance', 'soundboard'].map(feature),
]);
exports.GROUPS = {
    safety: { name: '보안 지킴이와 레이드 방어', parts: ['security', 'phish', 'hacked', 'adminguard', 'impersonate', 'privacymask', 'night', 'raid'] },
    mod: { name: '자동 관리와 제재', parts: ['automod', 'sanction', 'tempban', 'appeal', 'chlock', 'photoonly', 'autothread'] },
    help: { name: '문의와 의견', parts: ['tickettype', 'faq', 'suggest', 'rating', 'transcript'] },
    people: { name: '멤버 챙기기', parts: ['greet', 'invites', 'onboard', 'inactive', 'boost', 'rulequiz', 'nickrule'] },
    ops: { name: '운영과 홍보', parts: ['weekly', 'bump', 'duty', 'todo', 'quietch', 'partner', 'multicast'] },
    member: { name: '민쭌봇 (TTS, 포인트, 놀이)', parts: ['tts', 'filter', 'fun', 'capsule', 'entrance', 'soundboard'] },
};
const memberIn = async (g, userId) => g.members.cache.get(userId) ?? await g.members.fetch(userId).catch(() => null);
async function adminIn(g, userId) { const m = await memberIn(g, userId); return m && (0, dashboardAccess_1.memberLevel)(m) === 'admin' ? m : null; }
async function myGuilds(guild, userId) {
    const out = [];
    for (const x of (0, bots_1.allGuilds)(guild.client)) {
        const g = (0, bots_1.guildFor)('manager', x.id, guild.client) ?? x;
        if (g.id !== guild.id && g.available !== false && await adminIn(g, userId))
            out.push(g);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, 'ko')).slice(0, 25);
}
async function copyTo(source, targetId, groups, userId) {
    const raw = (0, bots_1.allGuilds)(source.client).find(g => g.id === targetId), to = raw && ((0, bots_1.guildFor)('manager', raw.id, source.client) ?? raw), member = to && await adminIn(to, userId);
    if (!to || !member || to.id === source.id)
        throw new Error('어드민으로 있는 다른 서버를 골라 주세요.');
    if (!await adminIn(source, userId))
        throw new Error('이 서버의 어드민만 설정을 복사할 수 있어요.');
    const want = groups.filter(k => Object.prototype.hasOwnProperty.call(exports.GROUPS, k));
    if (!want.length)
        throw new Error('복사할 설정을 하나 이상 골라 주세요.');
    return (0, lock_1.ensureNoRace)(`copycfg:${to.id}`, async () => {
        const actor = { id: userId, member }, parts = want.flatMap(k => exports.GROUPS[k].parts), before = Object.fromEntries(parts.map(k => [k, structuredClone(PARTS[k].read(to.id))])), lost = new Set(), done = [], fails = [];
        exports.store.update(to.id, d => { d.last = { from: source.name, at: Date.now(), by: userId, before }; });
        for (const k of parts)
            try {
                await PARTS[k].copy({ from: source, to, actor, lost });
                done.push(PARTS[k].name);
            }
            catch (e) {
                fails.push(`${PARTS[k].name}: ${(0, kit_1.friendly)(e)}`);
            }
        return { name: to.name, done, fails, lost: [...lost] };
    });
}
function undo(guildId, now = Date.now()) {
    const l = exports.store.get(guildId).last;
    if (!l || now - l.at > WEEK)
        throw new Error('되돌릴 복사 기록이 없어요.');
    const fails = [];
    for (const [k, v] of Object.entries(l.before))
        try {
            PARTS[k]?.back(guildId, v);
        }
        catch (e) {
            fails.push(`${PARTS[k].name}: ${(0, kit_1.friendly)(e)}`);
        }
    exports.store.update(guildId, d => { d.last = null; });
    return fails;
}
const notes = (r) => [`${r.name} 서버로 ${r.done.length}가지를 복사했어요.`, ...(r.lost.length ? [`이름이 같은 채널이나 역할이 없어서 비워 둔 것: ${r.lost.slice(0, 20).join(', ')}${r.lost.length > 20 ? ` 외 ${r.lost.length - 20}개` : ''}`] : []), ...(r.fails.length ? [`복사하지 못한 것\n${r.fails.slice(0, 12).join('\n')}`] : [])];
const data = new discord_js_1.SlashCommandBuilder().setName('설정복사').setDescription('이 서버의 봇 설정을 내 다른 서버로 복사해요 (어드민)').setDMPermission(false).setDefaultMemberPermissions(8)
    .addStringOption(o => o.setName('서버').setDescription('설정을 받을 서버').setRequired(true).setAutocomplete(true)).addStringOption(o => o.setName('설정').setDescription('비우면 모두 복사해요').addChoices(...Object.entries(exports.GROUPS).map(([value, g]) => ({ value, name: g.name }))));
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond((await myGuilds(i.guild, i.user.id)).filter(g => g.name.includes(q)).map(g => ({ name: g.name.slice(0, 100), value: g.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => { const k = i.options.getString('설정'), r = await copyTo((0, opsShared_1.managerGuild)(i.guild), i.options.getString('서버', true), k ? [k] : Object.keys(exports.GROUPS), i.user.id); return { embeds: [(0, kit_1.card)(r.fails.length ? 'warn' : 'ok', '📋 설정을 복사했어요', `${notes(r).join('\n\n')}\n\n-# 받은 서버의 대시보드에서 7일 안에 되돌릴 수 있어요.`)], components: (0, dashboardLink_1.withDashboard)([], 'setups', i.guildId) }; }),
};
exports.copycfg = {
    id: 'copycfg', store: exports.store, commands: [command], isOn: () => null,
    adminActions: {
        run: async (c) => { const r = await copyTo((0, opsShared_1.managerGuild)(c.guild), c.b.to, Object.keys(exports.GROUPS).filter(k => c.b[k] === true), c.userId); return { toast: '복사했어요.', notes: notes(r) }; },
        undo: c => { const f = undo(c.guild.id); return { toast: '복사하기 전 설정으로 되돌렸어요.', notes: f }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), list = c.level === 'admin' ? await myGuilds(guild, c.userId) : [], last = exports.store.get(guild.id).last;
        return [
            { kind: 'intro', text: '이 서버에서 정한 봇 설정을 내 다른 서버로 한 번에 복사해요. 채널과 역할은 이름이 같은 것으로 이어요. 경고나 포인트 같은 기록은 옮기지 않아요.', commands: ['/설정복사'] },
            ...(last && Date.now() - last.at < WEEK ? [{ kind: 'note', tone: 'warn', title: `${last.from} 서버의 설정을 받았어요`, text: `${(0, kit_1.kstText)(last.at)}에 복사했어요. 7일 안에는 받기 전 설정으로 되돌릴 수 있어요. 그 뒤에 바꾼 설정도 함께 돌아가요.`, buttons: [{ label: '받기 전으로 되돌리기', tone: 'danger', action: 'copycfg.undo', confirm: '복사하기 전 설정으로 되돌릴까요?' }] }] : []),
            list.length ? { kind: 'form', title: '다른 서버로 복사하기', note: '받는 서버의 같은 설정은 이 서버 것으로 바뀌어요. 켜져 있는 기능은 그 서버에서도 바로 켜져요.', action: 'copycfg.run', button: '복사하기', fresh: true, fields: [{ key: 'to', t: 'select', label: '받을 서버', value: list[0].id, opts: list.map(g => [g.id, g.name]) }, ...Object.entries(exports.GROUPS).map(([key, g]) => ({ key, t: 'toggle', label: g.name, value: false, hint: g.parts.map(p => PARTS[p].name).join(', ') }))] }
                : { kind: 'note', title: '복사할 서버가 없어요', text: '만준봇이 있고 내가 어드민인 서버가 하나 더 있어야 해요.' },
        ];
    },
};
