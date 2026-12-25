"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SAME_AS_WELCOME = exports.NEW_CHANNEL = exports.KO_LEAVE = exports.KO_WELCOME = exports.fill = exports.catalog = exports.themeLabel = exports.draftOf = exports.autoOf = exports.savedOf = exports.postsOf = exports.lastApply = exports.historyOf = exports.DRAFTS_MAX = exports.POSTS_MAX = exports.HISTORY_MAX = exports.SAVED_MAX = exports.buildMessage = exports.normalizeDesign = exports.defaultDesign = exports.TplError = exports.isItem = exports.isAuto = exports.itemInfo = exports.THEMES = exports.SERVER_KINDS = exports.ROLE_SETS = exports.ITEMS = void 0;
exports.memberEmbed = memberEmbed;
exports.liveMemberDesign = liveMemberDesign;
exports.memberVars = memberVars;
exports.sendMemberMessage = sendMemberMessage;
exports.sendWelcomeDm = sendWelcomeDm;
exports.sendBoostThanks = sendBoostThanks;
exports.justBoosted = justBoosted;
exports.suggestChannels = suggestChannels;
exports.rolePlan = rolePlan;
exports.normalizeApply = normalizeApply;
exports.checkApply = checkApply;
exports.missingChannels = missingChannels;
exports.previewItem = previewItem;
exports.preview = preview;
exports.sendTest = sendTest;
exports.applyTemplate = applyTemplate;
exports.undoTemplate = undoTemplate;
exports.removePost = removePost;
exports.toggleAuto = toggleAuto;
exports.panelOf = panelOf;
exports.changePanelRoles = changePanelRoles;
exports.enforceSingle = enforceSingle;
exports.saveDraft = saveDraft;
exports.clearDraft = clearDraft;
exports.saveTemplate = saveTemplate;
exports.deleteTemplate = deleteTemplate;
exports.renameTemplate = renameTemplate;
exports.exportTemplate = exportTemplate;
exports.importTemplate = importTemplate;
exports.lastSummary = lastSummary;
exports.currentUse = currentUse;
const botPerms_1 = require("../utils/botPerms");
const node_zlib_1 = __importDefault(require("node:zlib"));
const discord_js_1 = require("discord.js");
const database_1 = require("./database");
const serverLog_1 = require("./serverLog");
const opsShared_1 = require("./opsShared");
const jsonStore_1 = require("../utils/jsonStore");
const mtplCatalog_1 = require("./mtplCatalog");
const mtplDesign_1 = require("./mtplDesign");
var mtplCatalog_2 = require("./mtplCatalog");
Object.defineProperty(exports, "ITEMS", { enumerable: true, get: function () { return mtplCatalog_2.ITEMS; } });
Object.defineProperty(exports, "ROLE_SETS", { enumerable: true, get: function () { return mtplCatalog_2.ROLE_SETS; } });
Object.defineProperty(exports, "SERVER_KINDS", { enumerable: true, get: function () { return mtplCatalog_2.SERVER_KINDS; } });
Object.defineProperty(exports, "THEMES", { enumerable: true, get: function () { return mtplCatalog_2.THEMES; } });
Object.defineProperty(exports, "itemInfo", { enumerable: true, get: function () { return mtplCatalog_2.itemInfo; } });
Object.defineProperty(exports, "isAuto", { enumerable: true, get: function () { return mtplCatalog_2.isAuto; } });
Object.defineProperty(exports, "isItem", { enumerable: true, get: function () { return mtplCatalog_2.isItem; } });
var mtplDesign_2 = require("./mtplDesign");
Object.defineProperty(exports, "TplError", { enumerable: true, get: function () { return mtplDesign_2.TplError; } });
Object.defineProperty(exports, "defaultDesign", { enumerable: true, get: function () { return mtplDesign_2.defaultDesign; } });
Object.defineProperty(exports, "normalizeDesign", { enumerable: true, get: function () { return mtplDesign_2.normalizeDesign; } });
Object.defineProperty(exports, "buildMessage", { enumerable: true, get: function () { return mtplDesign_2.buildMessage; } });
const empty = () => ({ v: 2, auto: {}, posts: {}, saved: [], drafts: {}, history: [] });
const store = (0, jsonStore_1.guildStore)('MTPL_FILE', 'data/manage-templates.json', empty);
function upgrade(d) {
    if (d?.v === 2)
        return d;
    const out = empty();
    if (d?.items && d?.before)
        out.history.push({ at: d.at, by: d.by, theme: d.theme, items: d.items, before: d.before, beforeAuto: {}, messages: d.messages ?? [], edits: [], createdRoles: d.createdRoles ?? [], createdChannels: [] });
    return out;
}
const read = (guildId) => upgrade(store.get(guildId));
const write = (guildId, fn) => store.update(guildId, raw => { const d = upgrade(raw); const r = fn(d); if (d !== raw) {
    for (const k of Object.keys(raw))
        delete raw[k];
    Object.assign(raw, d);
} return r; });
exports.SAVED_MAX = 20, exports.HISTORY_MAX = 10, exports.POSTS_MAX = 60, exports.DRAFTS_MAX = 10;
const historyOf = (guildId) => read(guildId).history;
exports.historyOf = historyOf;
const lastApply = (guildId) => { const h = (0, exports.historyOf)(guildId); return h[h.length - 1] ?? null; };
exports.lastApply = lastApply;
const postsOf = (guildId) => read(guildId).posts;
exports.postsOf = postsOf;
const savedOf = (guildId) => read(guildId).saved;
exports.savedOf = savedOf;
const autoOf = (guildId) => read(guildId).auto;
exports.autoOf = autoOf;
const draftOf = (guildId, userId) => read(guildId).drafts[userId] ?? null;
exports.draftOf = draftOf;
const hexNum = (c) => parseInt(c.replace('#', ''), 16);
const numHex = (n) => '#' + n.toString(16).padStart(6, '0').toUpperCase();
const themeLabel = (id) => (0, mtplCatalog_1.themeOf)(id)?.label ?? id;
exports.themeLabel = themeLabel;
const catalog = () => ({
    themes: mtplCatalog_1.THEMES.map(t => ({ id: t.id, label: t.label, description: t.description, color: t.color })),
    roleSets: mtplCatalog_1.ROLE_SETS.map(s => ({ id: s.id, label: s.label, description: s.description, roles: s.roles })),
    items: mtplCatalog_1.ITEMS.map(i => ({ id: i.id, label: i.label, emoji: i.emoji, type: i.type, hint: i.hint })),
});
exports.catalog = catalog;
const fill = (s, v) => s
    .replace(/{user}/g, v.mention).replace(/{username}/g, v.username).replace(/{server}/g, v.server).replace(/{memberCount}/g, String(v.memberCount));
exports.fill = fill;
exports.KO_WELCOME = '{user}님, {server}에 오신 걸 환영해요! {memberCount}번째 멤버예요.';
exports.KO_LEAVE = '{username}님이 서버를 떠났어요.';
const oldText = (w, raw) => (!raw || raw.startsWith('Welcome {user}!') || raw === '{user} has left the server.' ? (w ? exports.KO_WELCOME : exports.KO_LEAVE) : raw);
function memberEmbed(kind, cfg, v) {
    const w = kind === 'welcome';
    const title = (w ? cfg?.welcomeTitle : cfg?.leaveTitle) || (w ? 'Welcome! 🎉' : '👋 멤버 퇴장');
    const color = (w ? cfg?.welcomeColor : cfg?.leaveColor) ?? (w ? 0x57F287 : 0xED4245);
    const footer = w ? cfg?.welcomeFooter : cfg?.leaveFooter;
    const e = new discord_js_1.EmbedBuilder().setColor(color).setTitle((0, exports.fill)(title, v).slice(0, 256)).setDescription((0, exports.fill)(oldText(w, w ? cfg?.welcomeMessage : cfg?.leaveMessage), v).slice(0, 4000)).setTimestamp();
    if (v.avatar)
        e.setThumbnail(v.avatar);
    if (footer)
        e.setFooter({ text: (0, exports.fill)(footer, v).slice(0, 200) });
    return e;
}
function liveMemberDesign(kind, guildId, cfg) {
    const w = kind === 'welcome', saved = (0, exports.autoOf)(guildId)[kind];
    const base = saved?.design ?? { ...(0, mtplDesign_1.defaultDesign)(kind, 'clean'), deco: 'none', title: w ? 'Welcome! 🎉' : '👋 멤버 퇴장', color: w ? '#57F287' : '#ED4245', footer: '' };
    const title = w ? cfg?.welcomeTitle : cfg?.leaveTitle, color = w ? cfg?.welcomeColor : cfg?.leaveColor, footer = w ? cfg?.welcomeFooter : cfg?.leaveFooter;
    return { ...base, title: title || base.title, body: oldText(w, w ? cfg?.welcomeMessage : cfg?.leaveMessage), color: color === undefined || color === null ? base.color : numHex(color), footer: footer ?? '' };
}
function memberVars(m) {
    return (0, mtplDesign_1.varsOf)(m.guild, { mention: m.toString(), username: m.displayName || m.user?.username || '알 수 없는 멤버', avatar: m.user?.displayAvatarURL?.({ size: 256, extension: 'png' }) ?? null, userId: m.id, createdAt: m.user?.createdTimestamp });
}
async function reactAll(msg, emojis) { for (const e of emojis)
    await msg?.react(e).catch(() => { }); }
async function sendMemberMessage(kind, m) {
    const cfg = await database_1.db.guild.findUnique({ where: { id: m.guild.id } });
    const channelId = kind === 'welcome' ? cfg?.welcomeChannelId : cfg?.leaveChannelId;
    const ch = channelId ? m.guild.channels.cache.get(channelId) : undefined;
    if (!ch)
        return;
    if (!(0, exports.autoOf)(m.guild.id)[kind]) {
        await ch.send({ embeds: [memberEmbed(kind, cfg, { mention: m.toString(), username: m.user?.username ?? '알 수 없는 멤버', avatar: m.user?.displayAvatarURL(), server: m.guild.name, memberCount: m.guild.memberCount })] });
        return;
    }
    const d = liveMemberDesign(kind, m.guild.id, cfg);
    const msg = await ch.send(await (0, mtplDesign_1.buildMessage)(kind, d, { guild: m.guild, vars: memberVars(m) }));
    await reactAll(msg, d.reactions);
}
async function sendWelcomeDm(m) {
    const a = (0, exports.autoOf)(m.guild.id).dm;
    if (!a?.on || m.user.bot)
        return;
    await m.send(await (0, mtplDesign_1.buildMessage)('dm', a.design, { guild: m.guild, vars: memberVars(m) })).catch(() => { });
}
const boosted = new Map();
async function sendBoostThanks(m, now = Date.now()) {
    const a = (0, exports.autoOf)(m.guild.id).boost, key = `${m.guild.id}:${m.id}`;
    if (!a?.on || !a.channelId)
        return false;
    if (now - (boosted.get(key) ?? 0) < 60000)
        return false;
    if (boosted.size > 500)
        for (const [k, t] of boosted)
            if (now - t > 60000)
                boosted.delete(k);
    const ch = m.guild.channels.cache.get(a.channelId);
    if (!ch)
        return false;
    boosted.set(key, now);
    const msg = await ch.send(await (0, mtplDesign_1.buildMessage)('boost', a.design, { guild: m.guild, vars: memberVars(m) }));
    await reactAll(msg, a.design.reactions);
    return true;
}
function justBoosted(before, after, now = Date.now()) {
    const t = after.premiumSinceTimestamp;
    if (!t || (!before.partial && before.premiumSinceTimestamp === t))
        return false;
    return now - t < 120000;
}
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isText = (c) => !!c && (c.type === discord_js_1.ChannelType.GuildText || c.type === discord_js_1.ChannelType.GuildAnnouncement);
exports.NEW_CHANNEL = 'new', exports.SAME_AS_WELCOME = 'welcome';
function usedChannel(guildId, item, cfg) {
    if (item === 'welcome')
        return cfg?.welcomeChannelId ?? null;
    if (item === 'leave')
        return cfg?.leaveChannelId ?? null;
    if (item === 'boost')
        return (0, exports.autoOf)(guildId).boost?.channelId ?? null;
    return Object.values((0, exports.postsOf)(guildId)).filter(p => p.item === item).sort((a, b) => b.at - a.at)[0]?.channelId ?? null;
}
async function suggestChannels(guild) {
    const cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } });
    const chans = [...guild.channels.cache.values()].filter(isText), out = {};
    const alive = (id) => (id && chans.some(c => c.id === id) ? id : null);
    for (const it of mtplCatalog_1.ITEMS) {
        if (it.id === 'dm') {
            out.dm = { value: '', why: '개인 메시지로 보내요' };
            continue;
        }
        const now = alive(usedChannel(guild.id, it.id, cfg));
        if (now) {
            out[it.id] = { value: now, why: '지금 쓰고 있는 채널이에요' };
            continue;
        }
        let hit;
        for (const n of it.channelNames) {
            hit = chans.find(c => norm(c.name).includes(norm(n)));
            if (hit)
                break;
        }
        out[it.id] = hit ? { value: hit.id, why: '이름이 비슷한 채널을 찾았어요' }
            : it.id === 'leave' ? { value: exports.SAME_AS_WELCOME, why: '환영 메시지와 같은 채널에 보내요' }
                : { value: exports.NEW_CHANNEL, why: `알맞은 채널이 없어요. 올리기 전에 #${it.newChannel} 채널을 새로 만들지 물어볼게요` };
    }
    return out;
}
async function meOf(guild) { return guild.members.me ?? await guild.members.fetchMe(); }
const NEED = [[discord_js_1.PermissionFlagsBits.ViewChannel, '채널 보기'], [discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기'], [discord_js_1.PermissionFlagsBits.EmbedLinks, '링크 첨부'], [discord_js_1.PermissionFlagsBits.AttachFiles, '파일 첨부'], [discord_js_1.PermissionFlagsBits.AddReactions, '반응 추가하기'], [discord_js_1.PermissionFlagsBits.ReadMessageHistory, '메시지 기록 보기']];
function needsOf(item, d) {
    const reacts = d.reactions.length > 0 || (item === 'roles' && d.panel === 'reaction');
    return NEED.filter(([, n]) => (n === '파일 첨부' ? d.image === 'card' || d.image === 'upload' : n === '반응 추가하기' || n === '메시지 기록 보기' ? reacts : true));
}
const findRole = (guild, name) => guild.roles.cache.find(r => r.id !== guild.id && norm(r.name) !== '' && norm(r.name) === norm(name)) ?? null;
function rolePlan(guild, roles, actor) {
    const used = new Set();
    return roles.map(e => {
        const r = e.roleId ? guild.roles.cache.get(e.roleId) ?? findRole(guild, e.name) : findRole(guild, e.name);
        let problem = null;
        if (r) {
            try {
                (0, opsShared_1.checkRole)(guild, r.id, actor, true);
            }
            catch (x) {
                problem = x.message;
            }
            if (!problem && used.has(r.id))
                problem = '같은 역할이 두 번 들어 있어요.';
            used.add(r.id);
        }
        return { emoji: e.emoji, name: r?.name ?? e.name, desc: e.desc, color: e.color, existingId: r?.id ?? null, problem };
    });
}
function normalizeApply(input) {
    const theme = (0, mtplCatalog_1.themeOf)(String(input?.theme ?? ''));
    if (!theme)
        throw new mtplDesign_1.TplError('테마를 골라 주세요.');
    const kind = (0, mtplCatalog_1.kindOf)(String(input?.kind ?? ''))?.id, roleSet = (0, mtplCatalog_1.roleSetOf)(input?.roleSet)?.id;
    const raw = Array.isArray(input?.items) ? input.items : ['welcome', 'leave', 'rules', 'roles'];
    const items = [];
    for (const r of raw) {
        const id = typeof r === 'string' ? r : r?.id;
        if (!(0, mtplCatalog_1.isItem)(id) || items.some(x => x.id === id))
            continue;
        const ch = String((typeof r === 'object' ? r.channelId : undefined) ?? input?.channels?.[id] ?? '');
        items.push({
            id, channelId: /^\d{5,25}$/.test(ch) || ch === exports.NEW_CHANNEL || (ch === exports.SAME_AS_WELCOME && id === 'leave') ? ch : '',
            design: (0, mtplDesign_1.normalizeDesign)(id, typeof r === 'object' ? r.design : undefined, (0, mtplDesign_1.defaultDesign)(id, theme.id, kind, roleSet)),
            ...(typeof r === 'object' && /^\d{5,25}$/.test(String(r.editId ?? '')) ? { editId: String(r.editId) } : {}),
        });
    }
    if (!items.length)
        throw new mtplDesign_1.TplError('적용할 항목을 하나 이상 골라 주세요.');
    return { theme: theme.id, kind, items };
}
async function checkApply(guild, o, actor) {
    const bot = await meOf(guild), cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), rows = [];
    const add = (id, level, text) => rows.push({ id, level, text });
    for (const it of o.items) {
        const info = (0, mtplCatalog_1.itemInfo)(it.id), before = rows.length;
        try {
            (0, mtplDesign_1.checkReady)(it.id, it.design);
        }
        catch (e) {
            add(it.id, 'bad', e.message);
        }
        if (it.id !== 'dm') {
            const c = resolveChannel(guild, o, it, cfg);
            if (it.editId && !(0, exports.postsOf)(guild.id)[it.editId])
                add(it.id, 'bad', '고칠 글을 찾지 못했어요. 새로 올리기를 골라 주세요.');
            else if (c === exports.NEW_CHANNEL) {
                if (!bot.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels))
                    add(it.id, 'bad', `채널을 새로 만들려면 봇에 '채널 관리' 권한이 필요해요. 채널을 직접 골라도 돼요.`);
            }
            else if (!c)
                add(it.id, 'bad', `${info.label}을(를) 보낼 채널을 골라 주세요.`);
            else {
                const perms = c.permissionsFor(bot), miss = needsOf(it.id, it.design).filter(([p]) => !perms?.has(p)).map(([, n]) => n);
                if (miss.length)
                    add(it.id, 'bad', `#${c.name} 채널에서 봇에게 '${miss.join(', ')}' 권한을 켜 주세요.`);
            }
        }
        if (it.id === 'roles') {
            const plan = rolePlan(guild, it.design.roles, actor);
            if (!bot.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
                add(it.id, 'bad', `봇에 '역할 관리' 권한이 필요해요.`);
            else if (plan.length && plan.every(p => p.problem))
                add(it.id, 'bad', `줄 수 있는 역할이 없어요. ${plan[0].problem}`);
            else
                for (const p of plan)
                    if (p.problem)
                        add(it.id, 'warn', `${p.name} 역할은 빼고 올려요. ${p.problem}`);
        }
        if (rows.length === before)
            add(it.id, 'ok', '바로 적용할 수 있어요.');
    }
    return rows;
}
function resolveChannel(guild, o, it, cfg) {
    if (it.editId) {
        const p = (0, exports.postsOf)(guild.id)[it.editId], c = p && guild.channels.cache.get(p.channelId);
        return isText(c) ? c : null;
    }
    let v = it.channelId;
    if (it.id === 'leave' && (v === exports.SAME_AS_WELCOME || (!v && !cfg?.leaveChannelId))) {
        const w = o.items.find(x => x.id === 'welcome');
        v = w?.channelId || cfg?.welcomeChannelId || '';
    }
    if (!v && it.id === 'welcome')
        v = cfg?.welcomeChannelId ?? '';
    if (!v && it.id === 'leave')
        v = cfg?.leaveChannelId ?? '';
    if (!v && it.id === 'boost')
        v = (0, exports.autoOf)(guild.id).boost?.channelId ?? '';
    if (v === exports.NEW_CHANNEL)
        return exports.NEW_CHANNEL;
    const c = v ? guild.channels.cache.get(v) : null;
    return isText(c) ? c : null;
}
async function missingChannels(guild, o) {
    const cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), missing = [], gone = (id) => !!id && /^\d+$/.test(id) && !guild.channels.cache.has(id);
    for (const it of o.items) {
        if (it.id === 'dm')
            continue;
        const post = it.editId ? (0, exports.postsOf)(guild.id)[it.editId] : null;
        if (it.editId && !post)
            continue;
        if (it.id === 'leave' && (it.channelId === exports.SAME_AS_WELCOME || (!it.channelId && !cfg?.leaveChannelId)) && o.items.some(x => x.id === 'welcome'))
            continue;
        const c = resolveChannel(guild, o, it, cfg), name = (0, mtplCatalog_1.itemInfo)(it.id).newChannel;
        if (c && c !== exports.NEW_CHANNEL)
            continue;
        if (c === exports.NEW_CHANNEL && guild.channels.cache.some(x => isText(x) && x.name === name))
            continue;
        missing.push({ id: it.id, name, deleted: gone(post?.channelId ?? it.channelId) || gone(usedChannel(guild.id, it.id, cfg)) });
    }
    const can = !missing.length || (await meOf(guild)).permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels);
    return { missing, blocked: can ? null : "봇에 '채널 관리' 권한이 없어서 채널을 새로 만들 수 없어요. 봇 역할에 권한을 켜거나, 있는 채널을 골라 주세요." };
}
async function previewItem(guild, item, design, sample, actor, variant = 0) {
    const plan = item === 'roles' ? rolePlan(guild, design.roles, actor) : undefined;
    const roles = plan?.map((p, n) => ({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: p.existingId ?? `new${n}` }));
    const m = await (0, mtplDesign_1.buildMessage)(item, design, { guild, vars: (0, mtplDesign_1.varsOf)(guild, sample), roles, roleText: r => `**@${r.name}**`, preview: true, variant });
    return { id: item, content: m.content ?? '', embed: m.embeds[0]?.toJSON() ?? null, components: m.components.map(r => r.toJSON()), reactions: item === 'roles' && design.panel === 'reaction' ? design.roles.map(r => r.emoji) : design.reactions, roles: plan };
}
async function preview(guild, input, sample, actor = { id: '', member: null }) {
    const o = normalizeApply(input), cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), out = [];
    for (const it of o.items) {
        const c = it.id === 'dm' ? null : resolveChannel(guild, o, it, cfg);
        out.push({ ...(await previewItem(guild, it.id, it.design, sample, actor)), label: (0, mtplCatalog_1.itemInfo)(it.id).label, channelId: c === exports.NEW_CHANNEL ? exports.NEW_CHANNEL : c?.id ?? null });
    }
    return { theme: { id: o.theme, label: (0, exports.themeLabel)(o.theme) }, items: out };
}
async function sendTest(member, item, design) {
    (0, mtplDesign_1.checkReady)(item, design);
    const roles = item === 'roles' ? rolePlan(member.guild, design.roles, { id: member.id, member }).map((p, n) => ({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: p.existingId ?? `new${n}` })) : undefined;
    const m = await (0, mtplDesign_1.buildMessage)(item, design, { guild: member.guild, vars: memberVars(member), roles, roleText: r => `**@${r.name}**` });
    try {
        const sent = await member.send(m);
        await reactAll(sent, item === 'roles' && design.panel === 'reaction' ? design.roles.map(r => r.emoji) : design.reactions);
    }
    catch {
        throw new mtplDesign_1.TplError('DM을 보내지 못했어요. 서버 이름을 눌러 개인정보 보호 설정에서 다이렉트 메시지를 켜 주세요.');
    }
}
const busy = new Set();
async function locked(guildId, fn) {
    if (busy.has(guildId))
        throw new mtplDesign_1.TplError('다른 관리 템플릿 작업이 아직 끝나지 않았어요. 잠시 뒤 다시 해 주세요.', 409);
    busy.add(guildId);
    try {
        return await fn();
    }
    finally {
        busy.delete(guildId);
    }
}
const DB_KEYS = ['welcomeChannelId', 'welcomeMessage', 'welcomeTitle', 'welcomeColor', 'welcomeFooter', 'welcomeTheme', 'leaveChannelId', 'leaveMessage', 'leaveTitle', 'leaveColor', 'leaveFooter', 'leaveTheme'];
const msgUrl = (g, c, m) => `https://discord.com/channels/${g}/${c}${m ? '/' + m : ''}`;
const emojiKey = (e) => /^<a?:\w+:(\d+)>$/.exec(e)?.[1] ?? e;
async function createChannel(guild, item) {
    const info = (0, mtplCatalog_1.itemInfo)(item), same = guild.channels.cache.find(c => isText(c) && c.name === info.newChannel);
    if (same)
        return { ch: same, made: false };
    const bot = await meOf(guild), quiet = ['rules', 'roles', 'guide', 'faq', 'notice'].includes(item);
    const ch = await guild.channels.create({
        name: info.newChannel, type: discord_js_1.ChannelType.GuildText, reason: '관리 템플릿 채널 자동 생성',
        ...(quiet ? { permissionOverwrites: [{ id: guild.id, deny: [discord_js_1.PermissionFlagsBits.SendMessages] }, { id: bot.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.AttachFiles] }] } : {}),
    }).catch(() => { throw new mtplDesign_1.TplError(`#${info.newChannel} 채널을 만들지 못했어요. 봇의 '채널 관리' 권한을 확인하거나 채널을 직접 골라 주세요.`, 403); });
    return { ch: ch, made: true };
}
async function prepareRoles(guild, d, actor, created, warnings) {
    const out = [];
    for (const p of rolePlan(guild, d.roles, actor)) {
        if (p.problem) {
            warnings.push(`${p.name} 역할은 뺐어요. ${p.problem}`);
            continue;
        }
        let role = p.existingId ? guild.roles.cache.get(p.existingId) ?? null : null;
        if (!role) {
            try {
                role = await guild.roles.create({ name: p.name, permissions: [], ...(p.color ? { colors: { primaryColor: hexNum(p.color) } } : {}), mentionable: false, reason: '관리 템플릿 역할 자동 생성' });
                created.push(role.id);
            }
            catch {
                warnings.push(`${p.name} 역할을 만들지 못했어요.`);
                continue;
            }
        }
        out.push({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: role.id });
    }
    return out;
}
async function wireMessage(guild, item, d, msg, channelId, roles, warnings) {
    if (item !== 'roles') {
        for (const e of d.reactions)
            await msg.react(e).catch(() => warnings.push(`${e} 반응을 달지 못했어요.`));
        return undefined;
    }
    await database_1.db.reactionRole.deleteMany({ where: { messageId: msg.id } });
    const panel = { style: d.panel, single: d.single, roles: [] };
    for (const r of roles) {
        let key = emojiKey(r.emoji);
        if (d.panel === 'reaction') {
            try {
                const x = await msg.react(r.emoji);
                key = x?.emoji?.id ?? x?.emoji?.name ?? key;
            }
            catch {
                warnings.push(`${r.emoji} 반응을 달지 못했어요.`);
                continue;
            }
            await database_1.db.reactionRole.create({ data: { guildId: guild.id, messageId: msg.id, channelId, emoji: key, roleId: r.roleId } });
        }
        panel.roles.push({ key, emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.roleId });
    }
    return panel;
}
async function editMessage(guild, messageId, channelId, item, d, roles, hadReactions, warnings) {
    const ch = guild.channels.cache.get(channelId);
    const msg = await ch?.messages.fetch(messageId).catch(() => null);
    if (!msg)
        throw new mtplDesign_1.TplError('고칠 글이 디스코드에서 지워졌어요. 새로 올려 주세요.', 404);
    const built = await (0, mtplDesign_1.buildMessage)(item, d, { guild, vars: (0, mtplDesign_1.varsOf)(guild), roles });
    await msg.edit({ ...built, content: built.content ?? '', attachments: [] });
    if (hadReactions || d.reactions.length)
        await msg.reactions?.removeAll().catch(() => { });
    return wireMessage(guild, item, d, msg, channelId, roles, warnings);
}
const usesReactions = (p) => p.design.reactions.length > 0 || p.panel?.style === 'reaction';
async function applyTemplate(guild, input, by, member = null) {
    const o = normalizeApply(input), actor = { id: by ?? '', member };
    return locked(guild.id, async () => {
        const rows = await checkApply(guild, o, actor), bad = rows.filter(r => r.level === 'bad');
        if (bad.length)
            throw new mtplDesign_1.TplError(bad.map(r => (o.items.length > 1 ? `${(0, mtplCatalog_1.itemInfo)(r.id).label}: ${r.text}` : r.text)).join('\n'));
        const cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), data = read(guild.id), now = Date.now();
        const rec = { at: now, by, theme: o.theme, items: o.items.map(i => i.id), before: {}, beforeAuto: {}, messages: [], edits: [], createdRoles: [], createdChannels: [] };
        for (const k of DB_KEYS)
            rec.before[k] = cfg?.[k];
        const done = [], warnings = [], made = new Map();
        const newPosts = {}, newAuto = {};
        try {
            const channelOf = async (it) => {
                const c = resolveChannel(guild, o, it, cfg);
                if (c !== exports.NEW_CHANNEL)
                    return c;
                const key = it.id === 'leave' && it.channelId !== exports.NEW_CHANNEL ? 'welcome' : it.id;
                if (!made.has(key)) {
                    const r = await createChannel(guild, key);
                    made.set(key, r.ch);
                    if (r.made) {
                        rec.createdChannels.push(r.ch.id);
                        done.push({ text: `#${r.ch.name} 채널을 만들었어요`, url: msgUrl(guild.id, r.ch.id) });
                    }
                }
                return made.get(key);
            };
            for (const it of o.items) {
                const info = (0, mtplCatalog_1.itemInfo)(it.id), d = it.design;
                if ((0, mtplCatalog_1.isAuto)(it.id)) {
                    const ch = it.id === 'dm' ? null : await channelOf(it);
                    rec.beforeAuto[it.id] = data.auto[it.id] ?? null;
                    newAuto[it.id] = { on: true, channelId: ch?.id ?? null, design: d, theme: o.theme, at: now };
                    if (it.id === 'welcome' || it.id === 'leave') {
                        const w = it.id === 'welcome', patch = {};
                        patch[w ? 'welcomeChannelId' : 'leaveChannelId'] = ch.id;
                        patch[w ? 'welcomeMessage' : 'leaveMessage'] = d.body;
                        patch[w ? 'welcomeTitle' : 'leaveTitle'] = d.title;
                        patch[w ? 'welcomeColor' : 'leaveColor'] = hexNum(d.color);
                        patch[w ? 'welcomeFooter' : 'leaveFooter'] = d.footer;
                        patch[w ? 'welcomeTheme' : 'leaveTheme'] = o.theme;
                        await database_1.db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
                    }
                    done.push(ch ? { text: `${info.label} → #${ch.name}`, url: msgUrl(guild.id, ch.id) } : { text: `${info.label} → 새 멤버의 개인 메시지` });
                    continue;
                }
                const roles = it.id === 'roles' ? await prepareRoles(guild, d, actor, rec.createdRoles, warnings) : [];
                if (it.id === 'roles' && !roles.length) {
                    warnings.push('줄 수 있는 역할이 없어서 역할 받기 글은 올리지 않았어요.');
                    continue;
                }
                if (it.editId) {
                    const old = data.posts[it.editId];
                    rec.edits.push({ messageId: it.editId, before: old });
                    const panel = await editMessage(guild, it.editId, old.channelId, it.id, d, roles, usesReactions(old), warnings);
                    newPosts[it.editId] = { ...old, theme: o.theme, design: d, at: now, by, panel };
                    done.push({ text: `${info.label} 글을 고쳤어요`, url: msgUrl(guild.id, old.channelId, it.editId) });
                }
                else {
                    const ch = await channelOf(it), m = await ch.send(await (0, mtplDesign_1.buildMessage)(it.id, d, { guild, vars: (0, mtplDesign_1.varsOf)(guild), roles }));
                    rec.messages.push({ channelId: ch.id, messageId: m.id });
                    newPosts[m.id] = { item: it.id, channelId: ch.id, theme: o.theme, design: d, at: now, by };
                    newPosts[m.id].panel = await wireMessage(guild, it.id, d, m, ch.id, roles, warnings);
                    done.push({ text: `${info.label} → #${ch.name}`, url: msgUrl(guild.id, ch.id, m.id) });
                }
            }
        }
        finally {
            write(guild.id, s => {
                const again = new Set(Object.entries(newPosts).filter(([id]) => !s.posts[id]).map(([, p]) => p.item));
                for (const [id, p] of Object.entries(s.posts))
                    if (again.has(p.item) && !guild.channels.cache.has(p.channelId))
                        delete s.posts[id];
                Object.assign(s.auto, newAuto);
                Object.assign(s.posts, newPosts);
                s.history = [...s.history, rec].slice(-exports.HISTORY_MAX);
                const extra = Object.entries(s.posts).filter(([, p]) => !p.panel).sort((a, b) => a[1].at - b[1].at);
                while (Object.keys(s.posts).length > exports.POSTS_MAX && extra.length)
                    delete s.posts[extra.shift()[0]];
            });
        }
        return { theme: (0, exports.themeLabel)(o.theme), done, warnings };
    });
}
async function undoTemplate(guild) {
    return locked(guild.id, async () => {
        const rec = (0, exports.lastApply)(guild.id);
        if (!rec)
            throw new mtplDesign_1.TplError('되돌릴 관리 템플릿 기록이 없어요.');
        const done = [], warnings = [], posts = (0, exports.postsOf)(guild.id), restored = {};
        const autos = rec.items.filter(mtplCatalog_1.isAuto);
        if (rec.items.includes('welcome') || rec.items.includes('leave')) {
            const patch = {};
            for (const k of DB_KEYS)
                if (rec.items.includes(k.startsWith('welcome') ? 'welcome' : 'leave'))
                    patch[k] = rec.before[k];
            await database_1.db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
        }
        if (autos.length)
            done.push(`${autos.map(i => (0, mtplCatalog_1.itemInfo)(i).label).join(', ')} 설정을 전으로 돌렸어요`);
        for (const e of rec.edits) {
            const roles = (e.before.panel?.roles ?? []).filter(r => guild.roles.cache.has(r.roleId)).map(r => ({ emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.roleId }));
            try {
                const cur = posts[e.messageId];
                restored[e.messageId] = { ...e.before, panel: await editMessage(guild, e.messageId, e.before.channelId, e.before.item, e.before.design, roles, cur ? usesReactions(cur) : true, warnings) };
                done.push(`${(0, mtplCatalog_1.itemInfo)(e.before.item).label} 글을 고치기 전으로 돌렸어요`);
            }
            catch (x) {
                warnings.push(`${(0, mtplCatalog_1.itemInfo)(e.before.item).label}: ${(0, botPerms_1.whyFailed)(x)}`);
            }
        }
        for (const m of rec.messages) {
            await database_1.db.reactionRole.deleteMany({ where: { messageId: m.messageId } });
            try {
                (0, serverLog_1.quietDelete)(m.messageId);
                await guild.channels.cache.get(m.channelId)?.messages.delete(m.messageId);
            }
            catch { }
        }
        if (rec.messages.length)
            done.push(`올린 글 ${rec.messages.length}개를 지웠어요`);
        const gone = new Set(rec.messages.map(m => m.messageId)), inUse = new Set(Object.entries({ ...posts, ...restored }).filter(([id]) => !gone.has(id)).flatMap(([, p]) => p.panel?.roles.map(r => r.roleId) ?? []));
        let n = 0;
        for (const id of rec.createdRoles) {
            if (inUse.has(id))
                continue;
            const r = guild.roles.cache.get(id);
            if (r)
                try {
                    await r.delete('관리 템플릿 되돌리기');
                    n++;
                }
                catch {
                    warnings.push(`${r.name} 역할을 지우지 못했어요.`);
                }
        }
        if (n)
            done.push(`새로 만든 역할 ${n}개를 지웠어요`);
        for (const id of rec.createdChannels) {
            const c = guild.channels.cache.get(id);
            if (!c)
                continue;
            const talk = await c.messages.fetch({ limit: 20 }).then(ms => [...ms.values()].some(m => !m.author.bot)).catch(() => true);
            if (talk) {
                warnings.push(`#${c.name} 채널에는 멤버가 쓴 글이 있어서 남겨 뒀어요.`);
                continue;
            }
            try {
                await c.delete('관리 템플릿 되돌리기');
                done.push(`새로 만든 #${c.name} 채널을 지웠어요`);
            }
            catch {
                warnings.push(`#${c.name} 채널을 지우지 못했어요.`);
            }
        }
        write(guild.id, s => {
            for (const i of autos) {
                const b = rec.beforeAuto[i];
                if (b)
                    s.auto[i] = b;
                else
                    delete s.auto[i];
            }
            for (const id of gone)
                delete s.posts[id];
            Object.assign(s.posts, restored);
            s.history = s.history.filter(h => h.at !== rec.at);
        });
        return { done, warnings };
    });
}
async function removePost(guild, messageId) {
    const p = (0, exports.postsOf)(guild.id)[messageId];
    if (!p)
        throw new mtplDesign_1.TplError('올린 글을 찾지 못했어요.', 404);
    await database_1.db.reactionRole.deleteMany({ where: { messageId } });
    try {
        (0, serverLog_1.quietDelete)(messageId);
        await guild.channels.cache.get(p.channelId)?.messages.delete(messageId);
    }
    catch { }
    write(guild.id, s => { delete s.posts[messageId]; });
}
async function toggleAuto(guild, item, on) {
    if (!(0, mtplCatalog_1.isAuto)(item))
        throw new mtplDesign_1.TplError('켜고 끌 수 있는 항목이 아니에요.');
    const cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), a = (0, exports.autoOf)(guild.id)[item];
    const target = item === 'dm' ? null : usedChannel(guild.id, item, cfg) ?? a?.channelId;
    if (on && target && !guild.channels.cache.has(target))
        throw new mtplDesign_1.TplError("보내던 채널이 지워졌어요. '고치기'에서 '적용하기'를 누르면 새로 만들지 물어봐요.");
    if (item === 'welcome' || item === 'leave') {
        const key = item === 'welcome' ? 'welcomeChannelId' : 'leaveChannelId', now = cfg?.[key];
        if (on && !now && !a?.channelId)
            throw new mtplDesign_1.TplError('먼저 내용을 적용해 주세요.');
        if (!a && !on && now)
            write(guild.id, s => { s.auto[item] = { on, channelId: now, design: liveMemberDesign(item, guild.id, cfg), theme: 'clean', at: Date.now() }; });
        else if (a)
            write(guild.id, s => { s.auto[item] = { ...a, on, channelId: on ? a.channelId : now ?? a.channelId }; });
        const patch = { [key]: on ? now ?? a.channelId : undefined };
        await database_1.db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
        return;
    }
    if (!a)
        throw new mtplDesign_1.TplError('먼저 내용을 적용해 주세요.');
    write(guild.id, s => { s.auto[item] = { ...a, on }; });
}
function panelOf(guildId, messageId) { return (0, exports.postsOf)(guildId)[messageId]?.panel; }
async function changePanelRoles(member, panel, pick) {
    const guild = member.guild, ids = panel.roles.map(r => r.roleId), has = (id) => member.roles.cache.has(id);
    let want;
    if ('toggle' in pick) {
        if (!ids.includes(pick.toggle))
            throw new mtplDesign_1.TplError('이 글에 없는 역할이에요.');
        const on = !has(pick.toggle);
        want = new Set(panel.single ? (on ? [pick.toggle] : ids.filter(i => has(i) && i !== pick.toggle)) : [...ids.filter(i => has(i) && i !== pick.toggle), ...(on ? [pick.toggle] : [])]);
    }
    else if ('add' in pick) {
        const plus = pick.add.filter(i => ids.includes(i)).slice(0, panel.single ? 1 : undefined);
        want = new Set(panel.single && plus.length ? plus : [...ids.filter(has), ...plus]);
    }
    else
        want = new Set(pick.set.filter(i => ids.includes(i)).slice(0, panel.single ? 1 : undefined));
    const added = [], removed = [], failed = [];
    for (const r of panel.roles) {
        const role = guild.roles.cache.get(r.roleId);
        if (!role) {
            if (want.has(r.roleId))
                failed.push(r.name);
            continue;
        }
        if (want.has(role.id) === has(role.id))
            continue;
        try {
            if (want.has(role.id)) {
                (0, opsShared_1.checkRole)(guild, role.id, { id: '', member: null }, true);
                await member.roles.add(role, '역할 받기');
                added.push(role.name);
            }
            else {
                await member.roles.remove(role, '역할 받기');
                removed.push(role.name);
            }
        }
        catch {
            failed.push(role.name);
        }
    }
    return { added, removed, failed };
}
async function enforceSingle(member, message, roleId) {
    const panel = panelOf(member.guild.id, message.id);
    if (!panel?.single || panel.style !== 'reaction')
        return;
    for (const r of panel.roles) {
        if (r.roleId === roleId)
            continue;
        if (member.roles.cache.has(r.roleId))
            await member.roles.remove(r.roleId, '역할 받기: 하나만 고르기').catch(() => { });
        await message.reactions?.cache?.get(r.key)?.users.remove(member.id).catch(() => { });
    }
}
const DRAFT_BYTES = 200000;
function saveDraft(guildId, userId, input) {
    const theme = (0, mtplCatalog_1.themeOf)(String(input?.theme ?? ''))?.id ?? 'lavender', kind = (0, mtplCatalog_1.kindOf)(String(input?.kind ?? ''))?.id, old = (0, exports.draftOf)(guildId, userId);
    const items = {}, skipped = [];
    for (const { id } of mtplCatalog_1.ITEMS) {
        const r = input?.items?.[id];
        if (!r || typeof r !== 'object') {
            if (old?.items[id])
                items[id] = old.items[id];
            continue;
        }
        let design = old?.items[id]?.design ?? (0, mtplDesign_1.defaultDesign)(id, theme, kind);
        try {
            design = (0, mtplDesign_1.normalizeDesign)(id, r.design, design);
        }
        catch {
            skipped.push(id);
        }
        items[id] = { on: !!r.on, channelId: typeof r.channelId === 'string' && /^(\d{5,25}|new|welcome)$/.test(r.channelId) ? r.channelId : '', design, touched: !!r.touched };
    }
    const d = { theme, kind, items, at: Date.now() };
    if (JSON.stringify(d).length > DRAFT_BYTES)
        throw new mtplDesign_1.TplError('내용이 너무 많아서 저장하지 못했어요.');
    write(guildId, s => {
        s.drafts[userId] = d;
        const ids = Object.keys(s.drafts).sort((a, b) => s.drafts[a].at - s.drafts[b].at);
        while (ids.length > exports.DRAFTS_MAX)
            delete s.drafts[ids.shift()];
    });
    return { at: d.at, skipped };
}
function clearDraft(guildId, userId) { write(guildId, s => { delete s.drafts[userId]; }); }
function packDesigns(input, theme, kind) {
    const items = {}, on = [];
    for (const { id } of mtplCatalog_1.ITEMS) {
        const r = input?.items?.[id];
        if (!r)
            continue;
        items[id] = (0, mtplDesign_1.normalizeDesign)(id, r.design, (0, mtplDesign_1.defaultDesign)(id, theme, kind));
        if (r.on)
            on.push(id);
    }
    if (!Object.keys(items).length)
        throw new mtplDesign_1.TplError('저장할 내용이 없어요.');
    return { items, on };
}
function saveTemplate(guildId, input, by) {
    const name = (0, mtplDesign_1.cleanText)(input?.name, 40, '템플릿 이름').replace(/\s+/g, ' ').trim();
    if (!name)
        throw new mtplDesign_1.TplError('템플릿 이름을 적어 주세요.');
    const theme = (0, mtplCatalog_1.themeOf)(String(input?.theme ?? ''))?.id ?? 'lavender', kind = (0, mtplCatalog_1.kindOf)(String(input?.kind ?? ''))?.id, packed = packDesigns(input, theme, kind);
    return write(guildId, s => {
        const same = s.saved.find(x => x.name === name);
        if (!same && s.saved.length >= exports.SAVED_MAX)
            throw new mtplDesign_1.TplError(`내 템플릿은 서버마다 ${exports.SAVED_MAX}개까지 저장할 수 있어요.`);
        const t = { id: same?.id ?? (0, jsonStore_1.shortId)(), name, theme, kind, ...packed, at: Date.now(), by };
        s.saved = [t, ...s.saved.filter(x => x.id !== t.id)];
        return t;
    });
}
function deleteTemplate(guildId, id) { write(guildId, s => { const n = s.saved.findIndex(x => x.id === id); if (n < 0)
    throw new mtplDesign_1.TplError('내 템플릿을 찾지 못했어요.', 404); s.saved.splice(n, 1); }); }
function renameTemplate(guildId, id, raw) {
    const name = (0, mtplDesign_1.cleanText)(raw, 40, '템플릿 이름').replace(/\s+/g, ' ').trim();
    if (!name)
        throw new mtplDesign_1.TplError('템플릿 이름을 적어 주세요.');
    write(guildId, s => { const t = s.saved.find(x => x.id === id); if (!t)
        throw new mtplDesign_1.TplError('내 템플릿을 찾지 못했어요.', 404); if (s.saved.some(x => x.id !== id && x.name === name))
        throw new mtplDesign_1.TplError('같은 이름의 템플릿이 있어요.'); t.name = name; });
}
const CODE = 'MT1.';
const shareable = (d) => ({ ...d, roles: d.roles.map(r => ({ ...r, roleId: '' })), buttons: d.buttons.map(b => (b.type === 'channel' ? { ...b, value: '' } : b)), imageId: '', image: d.image === 'upload' ? 'none' : d.image });
function exportTemplate(guildId, id) {
    const t = (0, exports.savedOf)(guildId).find(x => x.id === id);
    if (!t)
        throw new mtplDesign_1.TplError('내 템플릿을 찾지 못했어요.', 404);
    const items = Object.fromEntries(Object.entries(t.items).map(([k, d]) => [k, shareable(d)]));
    return CODE + node_zlib_1.default.deflateRawSync(Buffer.from(JSON.stringify({ n: t.name, t: t.theme, k: t.kind, o: t.on, i: items }))).toString('base64url');
}
function importTemplate(guildId, code, by) {
    const s = String(code ?? '').replace(/\s+/g, '');
    if (!s.startsWith(CODE) || s.length > 60000)
        throw new mtplDesign_1.TplError('공유 코드가 맞는지 확인해 주세요. MT1. 으로 시작해요.');
    let v;
    try {
        v = JSON.parse(node_zlib_1.default.inflateRawSync(Buffer.from(s.slice(CODE.length), 'base64url'), { maxOutputLength: 400000 }).toString('utf8'));
    }
    catch {
        throw new mtplDesign_1.TplError('공유 코드를 읽지 못했어요. 처음부터 끝까지 복사했는지 확인해 주세요.');
    }
    const items = {};
    for (const [k, d] of Object.entries(v?.i ?? {}))
        if ((0, mtplCatalog_1.isItem)(k))
            items[k] = { on: Array.isArray(v.o) && v.o.includes(k), design: shareable((0, mtplDesign_1.normalizeDesign)(k, d, (0, mtplDesign_1.defaultDesign)(k, String(v.t ?? 'lavender')))) };
    let name = [...String(v?.n || '가져온 템플릿')].slice(0, 34).join('');
    const names = new Set((0, exports.savedOf)(guildId).map(x => x.name));
    if (names.has(name)) {
        let n = 2;
        while (names.has(`${name} (${n})`))
            n++;
        name = `${name} (${n})`;
    }
    return saveTemplate(guildId, { name, theme: v.t, kind: v.k, items }, by);
}
function lastSummary(guildId) {
    const r = (0, exports.lastApply)(guildId);
    if (!r)
        return null;
    return { at: r.at, by: r.by ?? null, theme: (0, exports.themeLabel)(r.theme), items: r.items, messages: r.messages.length, edits: r.edits.length, createdRoles: r.createdRoles.length, createdChannels: r.createdChannels.length };
}
async function currentUse(guild) {
    const cfg = await database_1.db.guild.findUnique({ where: { id: guild.id } }), auto = (0, exports.autoOf)(guild.id);
    const row = (id, on, channelId, design, theme) => ({ id, on, channelId: channelId ?? null, theme: theme ? (0, exports.themeLabel)(theme) : null, themeId: theme ?? null, title: design ? (0, mtplDesign_1.fillText)(design.title, (0, mtplDesign_1.varsOf)(guild, { mention: '새 멤버', username: '새 멤버' }), true) : '', design, at: auto[id]?.at ?? 0 });
    return {
        auto: [
            row('welcome', !!cfg?.welcomeChannelId, cfg?.welcomeChannelId ?? auto.welcome?.channelId, cfg?.welcomeChannelId || auto.welcome ? liveMemberDesign('welcome', guild.id, cfg) : null, cfg?.welcomeTheme),
            row('leave', !!cfg?.leaveChannelId, cfg?.leaveChannelId ?? auto.leave?.channelId, cfg?.leaveChannelId || auto.leave ? liveMemberDesign('leave', guild.id, cfg) : null, cfg?.leaveTheme),
            row('dm', !!auto.dm?.on, null, auto.dm?.design ?? null, auto.dm?.theme), row('boost', !!auto.boost?.on, auto.boost?.channelId, auto.boost?.design ?? null, auto.boost?.theme),
        ],
        posts: Object.entries((0, exports.postsOf)(guild.id)).map(([messageId, p]) => ({ messageId, item: p.item, channelId: p.channelId, theme: (0, exports.themeLabel)(p.theme), themeId: p.theme, title: (0, mtplDesign_1.fillText)(p.design.title, (0, mtplDesign_1.varsOf)(guild), true), at: p.at, by: p.by ?? null, design: p.design, url: msgUrl(guild.id, p.channelId, messageId) })).sort((a, b) => b.at - a.at),
    };
}
