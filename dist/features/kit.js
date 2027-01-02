"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.paused = exports.kstDay = exports.kstMinutes = exports.avatarOf = exports.nameOf = exports.kstText = exports.stamp = exports.actorOf = exports.friendly = exports.linkRow = exports.pbtn = exports.panelId = exports.row = exports.btn = exports.STORES = exports.HHMM = exports.defaults = exports.F = void 0;
exports.readFields = readFields;
exports.featureStore = featureStore;
exports.eachGuild = eachGuild;
exports.addOptions = addOptions;
exports.readOptions = readOptions;
exports.showValue = showValue;
exports.describe = describe;
exports.fieldViews = fieldViews;
exports.formSection = formSection;
exports.card = card;
exports.slowly = slowly;
exports.modal = modal;
exports.answer = answer;
exports.needStaff = needStaff;
exports.settingsReply = settingsReply;
exports.minutesLabel = minutesLabel;
exports.loadPeople = loadPeople;
exports.inHours = inHours;
exports.nextKst = nextKst;
exports.loadAll = loadAll;
exports.missingPerms = missingPerms;
const settingWatch_1 = require("../utils/settingWatch");
const botPerms_1 = require("../utils/botPerms");
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const dashboardAccess_1 = require("../services/dashboardAccess");
const commandCatalog_1 = require("../services/commandCatalog");
const permCategories_1 = require("../services/permCategories");
const maintenance_1 = require("../services/maintenance");
const opsShared_1 = require("../services/opsShared");
const jsonStore_1 = require("../utils/jsonStore");
const dashboardLink_1 = require("../utils/dashboardLink");
const josa_1 = require("../utils/josa");
const meta_1 = require("./meta");
exports.F = {
    toggle: (def, label, o = {}) => ({ t: 'toggle', def, label, ...o }),
    int: (def, lo, hi, label, o = {}) => ({ t: 'int', def, lo, hi, label, ...o }),
    text: (def, max, label, o = {}) => ({ t: 'text', def, max, label, ...o }),
    area: (def, max, label, o = {}) => ({ t: 'area', def, max, label, ...o }),
    select: (def, opts, label, o = {}) => ({ t: 'select', def, opts, label, ...o }),
    channel: (label, o = {}) => ({ t: 'channel', def: '', label, kind: 'text', ...o }),
    channels: (label, o = {}) => ({ t: 'channels', def: [], label, kind: 'text', max: 25, ...o }),
    role: (label, o = {}) => ({ t: 'role', def: '', label, ...o }),
    roles: (label, o = {}) => ({ t: 'roles', def: [], label, max: 25, ...o }),
    time: (def, label, o = {}) => ({ t: 'time', def, label, ...o }),
    words: (max, len, label, o = {}) => ({ t: 'words', def: [], max, len, label, ...o }),
    rows: (cols, max, label, o = {}) => ({ t: 'rows', def: [], cols, max, label, ...o }),
    datetime: (label, o = {}) => ({ t: 'datetime', def: '', label, ...o }),
    color: (def, label, o = {}) => ({ t: 'color', def, label, ...o }),
    member: (label, o = {}) => ({ t: 'member', def: '', label, ...o }),
    members: (max, label, o = {}) => ({ t: 'members', def: [], max, label, ...o }),
};
const defaults = (fields) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, structuredClone(f.def)]));
exports.defaults = defaults;
const TYPES = {
    text: [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement], voice: [discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice], category: [discord_js_1.ChannelType.GuildCategory],
    any: [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement, discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice, discord_js_1.ChannelType.GuildForum],
};
const KIND_NAME = { text: '채팅 채널', voice: '음성 채널', category: '카테고리', any: '채널' };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
exports.HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
function readField(f, v, guild, actor) {
    const pick = () => new Error(`${(0, josa_1.josa)(f.label, '을', '를')} 골라주세요.`);
    const channel = (x, kind) => {
        const c = guild.channels.cache.get(String(x ?? ''));
        if (!c || !TYPES[kind].includes(c.type))
            throw new Error(`${f.label}: ${(0, josa_1.josa)(KIND_NAME[kind], '을', '를')} 다시 골라주세요.`);
        return c.id;
    };
    const role = (x, give) => {
        if (give)
            return (0, opsShared_1.checkRole)(guild, x, actor, true).id;
        const r = guild.roles.cache.get(String(x ?? ''));
        if (!r || r.id === guild.id)
            throw new Error(`${f.label}: 역할을 다시 골라주세요.`);
        return r.id;
    };
    const list = (x, max, min = 0) => {
        if (!Array.isArray(x))
            throw pick();
        const out = [...new Set(x.map(String))];
        if (out.length > max)
            throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} ${max}개까지 고를 수 있어요.`);
        if (out.length < min)
            throw new Error(`${(0, josa_1.josa)(f.label, '을', '를')} ${min}개 이상 골라주세요.`);
        return out;
    };
    const member = (x) => { const s = String(x ?? '').replace(/[<@!>\s]/g, ''); if (!/^\d{5,25}$/.test(s) && !guild.members.cache.has(s))
        throw new Error(`${f.label}: 멤버를 골라주세요.`); return s; };
    switch (f.t) {
        case 'toggle':
            if (typeof v !== 'boolean')
                throw new Error(`${f.label} 값을 확인해주세요.`);
            return v;
        case 'int': return (0, opsShared_1.intIn)(v, f.lo, f.hi, f.label);
        case 'text':
        case 'area': {
            const s = typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : null, min = f.min ?? 0;
            if (s === null || s.length > f.max || s.length < min)
                throw new Error(min ? `${(0, josa_1.josa)(f.label, '은', '는')} ${min}~${f.max}자로 입력해주세요.` : `${(0, josa_1.josa)(f.label, '은', '는')} ${f.max}자까지 쓸 수 있어요.`);
            return s;
        }
        case 'select':
            if (typeof v !== 'string' || !has(f.opts, v))
                throw pick();
            return v;
        case 'channel':
            if (!v) {
                if (f.must)
                    throw pick();
                return '';
            }
            return channel(v, f.kind);
        case 'channels': return list(v, f.max).map(x => channel(x, f.kind));
        case 'role':
            if (!v) {
                if (f.must)
                    throw pick();
                return '';
            }
            return role(v, f.give);
        case 'roles': return list(v, f.max).map(x => role(x, f.give));
        case 'time': {
            const s = String(v ?? '').trim().replace(/^(\d):/, '0$1:');
            if (!exports.HHMM.test(s))
                throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} 23:30처럼 시각으로 입력해주세요.`);
            return s;
        }
        case 'words': {
            const raw = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(/[\n,]/) : null;
            if (!raw)
                throw new Error(`${(0, josa_1.josa)(f.label, '을', '를')} 확인해주세요.`);
            const out = [...new Set(raw.map(x => x.trim()).filter(Boolean).map(x => f.norm ? f.norm(x) : x))];
            if (out.length > f.max)
                throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} ${f.max}개까지 넣을 수 있어요.`);
            const long = out.find(x => x.length > f.len);
            if (long)
                throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} 하나에 ${f.len}자까지 쓸 수 있어요: ${long.slice(0, 30)}`);
            return out;
        }
        case 'rows': {
            if (!Array.isArray(v))
                throw new Error(`${(0, josa_1.josa)(f.label, '을', '를')} 확인해주세요.`);
            if (v.length > f.max)
                throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} ${f.max}개까지 만들 수 있어요.`);
            return v.map(x => readFields(f.cols, x && typeof x === 'object' ? x : {}, guild, actor, true));
        }
        case 'datetime': {
            const s = String(v ?? ''), at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? Date.parse(s + ':00+09:00') : NaN;
            if (!Number.isFinite(at))
                throw new Error(`${f.label}: 날짜와 시각을 골라주세요.`);
            return s;
        }
        case 'color': {
            const s = String(v ?? '').replace(/^#/, '');
            if (!/^[0-9a-fA-F]{6}$/.test(s))
                throw new Error(`${(0, josa_1.josa)(f.label, '은', '는')} #5865F2 같은 6자리 값으로 입력해주세요.`);
            return '#' + s.toUpperCase();
        }
        case 'member':
            if (!v) {
                if (f.must)
                    throw pick();
                return '';
            }
            return member(v);
        case 'members': return list(v, f.max, f.min).map(member);
    }
}
function readFields(fields, input, guild, actor, all = false) {
    const out = {};
    for (const [k, f] of Object.entries(fields)) {
        const given = input && has(input, k) && input[k] !== undefined;
        if (given || all)
            out[k] = readField(f, given ? input[k] : structuredClone(f.def), guild, actor);
    }
    return out;
}
function featureStore(name, fields, empty, o = {}) {
    const store = (0, jsonStore_1.guildStore)('', node_path_1.default.join(process.env.FEATURES_DIR || 'data', `f-${name}.json`), () => ({ s: {}, d: empty() }));
    const settings = (guildId) => ({ ...(0, exports.defaults)(fields), ...store.get(guildId).s });
    const made = {
        name, fields, settings, ids: store.ids, flush: store.flushIfDirty,
        get: (guildId) => ({ ...empty(), ...store.get(guildId).d }),
        update: (guildId, fn) => store.update(guildId, v => { v.d = { ...empty(), ...v.d }; return fn(v.d); }),
        touch: (guildId, fn) => store.touch(guildId, v => { v.d = { ...empty(), ...v.d }; fn(v.d); }),
        patch: (guildId, p) => { const before = settings(guildId); store.update(guildId, v => { v.s = { ...v.s, ...p }; }); (0, settingWatch_1.settingChanged)(name, guildId, before, settings(guildId)); },
        async save(guild, input, actor) {
            const before = settings(guild.id), next = { ...before, ...readFields(fields, input, guild, actor) }, notes = [];
            const say = (x) => { if (typeof x === 'string')
                notes.push(x);
            else if (Array.isArray(x))
                notes.push(...x.map(String)); };
            say(await o.check?.(next, guild, before, actor));
            for (const [k, f] of Object.entries(fields)) {
                if (f.t !== 'channel' || !f.auto || !f.auto.when(next) || guild.channels.cache.has(next[k]))
                    continue;
                const r = await (0, opsShared_1.ensureStaffChannel)(guild, f.auto.name, f.auto.topic);
                next[k] = r.id;
                notes.push(r.made ? `관리진만 보는 ${f.auto.name} 채널을 만들었어요.` : `알림은 ${f.auto.name} 채널에 올릴게요.`);
            }
            store.update(guild.id, v => { v.s = next; });
            (0, settingWatch_1.settingChanged)(name, guild.id, before, next);
            say(await o.after?.(guild, next, before, actor));
            return { settings: next, notes };
        },
    };
    exports.STORES.set(name, made);
    return made;
}
exports.STORES = new Map();
async function eachGuild(store, bot, client, fn) {
    for (const id of store.ids()) {
        const guild = (0, bots_1.guildFor)(bot, id, client);
        if (!guild)
            continue;
        try {
            await fn(guild);
        }
        catch (e) {
            console.error('[기능] 서버 처리 실패:', e?.message);
        }
    }
}
function addOptions(sub, fields) {
    for (const f of Object.values(fields)) {
        if (!f.slash)
            continue;
        const base = (b) => b.setName(f.slash).setDescription((f.hint && `${f.label}: ${f.hint}`.length <= 100 ? `${f.label}: ${f.hint}` : f.label).slice(0, 100));
        if (f.t === 'toggle')
            sub.addBooleanOption(x => base(x));
        else if (f.t === 'int')
            sub.addIntegerOption(x => base(x).setMinValue(f.lo).setMaxValue(f.hi));
        else if (f.t === 'text' || f.t === 'area')
            sub.addStringOption(x => base(x).setMaxLength(f.max));
        else if (f.t === 'time')
            sub.addStringOption(x => base(x).setMaxLength(5));
        else if (f.t === 'select')
            sub.addStringOption(x => base(x).addChoices(...Object.entries(f.opts).slice(0, 25).map(([value, name]) => ({ name, value }))));
        else if (f.t === 'channel')
            sub.addChannelOption(x => base(x).addChannelTypes(...TYPES[f.kind]));
        else if (f.t === 'role')
            sub.addRoleOption(x => base(x));
    }
    return sub;
}
function readOptions(i, fields) {
    const out = {};
    for (const [k, f] of Object.entries(fields)) {
        if (!f.slash)
            continue;
        const o = i.options, v = f.t === 'toggle' ? o.getBoolean(f.slash) : f.t === 'int' ? o.getInteger(f.slash) : f.t === 'channel' ? o.getChannel(f.slash)?.id : f.t === 'role' ? o.getRole(f.slash)?.id : o.getString(f.slash);
        if (v !== null && v !== undefined)
            out[k] = v;
    }
    return out;
}
function showValue(f, v, web) {
    const ch = (id) => web ? '#' + (web.channels.cache.get(id)?.name ?? '없는 채널') : `<#${id}>`, ro = (id) => web ? '@' + (web.roles.cache.get(id)?.name ?? '없는 역할') : `<@&${id}>`;
    switch (f.t) {
        case 'toggle': return v ? '켜짐' : '꺼짐';
        case 'int': return `${Number(v).toLocaleString()}${f.unit ?? ''}`;
        case 'select': return f.opts[v] ?? '-';
        case 'channel': return v ? ch(v) : '정하지 않음';
        case 'role': return v ? ro(v) : '없음';
        case 'channels': return v.length ? v.map(ch).join(' ') : '없음';
        case 'roles': return v.length ? v.map(ro).join(' ') : '없음';
        case 'words': return v.length ? v.join(', ') : '없음';
        case 'rows': return `${v.length}개`;
        default: return String(v || '없음');
    }
}
function describe(fields, values, keys = Object.keys(fields)) {
    return keys.map(k => `• ${fields[k].label}: **${showValue(fields[k], values[k])}**`).join('\n').slice(0, 3500);
}
function fieldViews(fields, values, guild) {
    return Object.entries(fields).map(([key, f]) => {
        const v = { key, t: f.t, label: f.label, value: values[key] ?? f.def };
        if (f.hint)
            v.hint = f.hint;
        if (f.group)
            v.group = f.group;
        for (const k of ['lo', 'hi', 'unit', 'min', 'max', 'len', 'ph', 'must', 'byId', 'add', 'give'])
            if (f[k] !== undefined)
                v[k] = f[k];
        if (f.t === 'select')
            v.opts = Object.entries(f.opts);
        if ((f.t === 'channel' || f.t === 'channels') && f.kind !== 'text')
            v.opts = [...guild.channels.cache.values()].filter(c => TYPES[f.kind].includes(c.type)).sort((a, b) => (a.rawPosition ?? 0) - (b.rawPosition ?? 0)).map(c => [c.id, c.name]);
        const ids = f.t === 'channel' || f.t === 'role' || f.t === 'member' ? [v.value] : f.t === 'channels' || f.t === 'roles' || f.t === 'members' ? v.value : [];
        const named = ids.filter(Boolean).map(id => [id, f.t.startsWith('member') ? (0, exports.nameOf)(guild, id) : f.t.startsWith('role') ? guild.roles.cache.get(id)?.name : guild.channels.cache.get(id)?.name]).filter(x => x[1]);
        if (named.length)
            v.names = Object.fromEntries(named);
        if (f.t === 'rows')
            v.cols = fieldViews(f.cols, (0, exports.defaults)(f.cols), guild);
        return v;
    });
}
function formSection(title, fields, values, guild, o) {
    const { keys, ...rest } = o, use = keys ? Object.fromEntries(keys.map(k => [k, fields[k]])) : fields;
    return { kind: 'form', title, fields: fieldViews(use, values, guild), ...rest };
}
const TONES = { info: 0xB9A7F5, ok: 0x8FD19E, warn: 0xF3CF8A, alarm: 0xF29A9A, blue: 0x97C9F0, pink: 0xF7A8C8 };
function card(tone, title, text = '', fields = []) {
    const e = new discord_js_1.EmbedBuilder().setColor(TONES[tone]).setTitle(title.slice(0, 256));
    if (text)
        e.setDescription(text.slice(0, 4000));
    if (fields.length)
        e.addFields(fields.slice(0, 25).map(([name, value, inline]) => ({ name: name.slice(0, 256), value: (value || '-').slice(0, 1024), inline: !!inline })));
    return e;
}
const STYLES = { gray: discord_js_1.ButtonStyle.Secondary, blue: discord_js_1.ButtonStyle.Primary, green: discord_js_1.ButtonStyle.Success, red: discord_js_1.ButtonStyle.Danger };
const btn = (customId, label, style = 'gray', o = {}) => { const b = new discord_js_1.ButtonBuilder().setCustomId(customId).setLabel(label.slice(0, 80)).setStyle(STYLES[style]).setDisabled(!!o.off); if (o.emoji)
    b.setEmoji(o.emoji); return b; };
exports.btn = btn;
const row = (...list) => new discord_js_1.ActionRowBuilder().addComponents(list);
exports.row = row;
const lastShown = new Map();
function slowly(i, what, sec = 10, now = Date.now()) {
    const key = `${what}:${i.channelId}`, left = Math.ceil(((lastShown.get(key) ?? 0) + sec * 1000 - now) / 1000);
    if (left > 0)
        throw new Error(`방금 하나 올렸어요. ${left}초 뒤에 다시 눌러 주세요.`);
    lastShown.set(key, now);
    if (lastShown.size > 1000)
        for (const [k, t] of lastShown)
            if (now - t > 60000)
                lastShown.delete(k);
}
const panelId = (id, what) => `${meta_1.JOIN_PANELS.find(p => p.id === id).prefix}:p:${id}:${what}`;
exports.panelId = panelId;
const pbtn = (id, what, label, emoji, style = 'gray') => (0, exports.btn)((0, exports.panelId)(id, what), label, style, { emoji });
exports.pbtn = pbtn;
const linkRow = (label, url) => url ? [(0, exports.row)(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setLabel(label).setURL(url))] : [];
exports.linkRow = linkRow;
function modal(customId, title, inputs) {
    return new discord_js_1.ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45)).addComponents(...inputs.map(x => {
        const t = new discord_js_1.TextInputBuilder().setCustomId(x.id).setLabel(x.label.slice(0, 45)).setStyle(x.para ? discord_js_1.TextInputStyle.Paragraph : discord_js_1.TextInputStyle.Short).setRequired(!x.optional);
        if (x.max)
            t.setMaxLength(x.max);
        if (x.min)
            t.setMinLength(x.min);
        if (x.value)
            t.setValue(x.value.slice(0, x.max ?? 4000));
        if (x.ph)
            t.setPlaceholder(x.ph.slice(0, 100));
        return new discord_js_1.ActionRowBuilder().addComponents(t);
    }));
}
exports.friendly = botPerms_1.whyFailed;
const payload = (r) => ({ allowedMentions: { parse: [] }, ...(typeof r === 'string' ? { content: r } : r instanceof discord_js_1.EmbedBuilder ? { embeds: [r] } : r) });
async function answer(i, fn, o = {}) {
    if (o.update) {
        await i.deferUpdate();
        try {
            const r = await fn();
            if (r)
                await i.editReply(payload(r));
        }
        catch (e) {
            await i.followUp({ content: (0, exports.friendly)(e), ephemeral: true });
        }
        return;
    }
    await i.deferReply(o.public ? {} : { ephemeral: true });
    try {
        await i.editReply(payload(await fn() || '했어요.'));
    }
    catch (e) {
        const content = (0, exports.friendly)(e);
        if (!o.public) {
            await i.editReply({ content, embeds: [], components: [] });
            return;
        }
        await i.deleteReply().catch(() => { });
        await i.followUp({ content, ephemeral: true });
    }
}
function heldCats(c) {
    const m = c.member;
    if (!m?.guild)
        return [];
    if (c.commandName) {
        const name = meta_1.FEATURE_MENU[c.commandName] ?? c.commandName, cat = (0, commandCatalog_1.commandInfo)(name)?.category;
        return cat && (0, dashboardAccess_1.commandDecision)(m, name).granted ? [cat] : [];
    }
    const cat = c.customId ? (0, permCategories_1.categoryForCustomId)(c.customId) : null;
    return cat && (0, dashboardAccess_1.pressGranted)(m, cat) ? [cat] : [];
}
const actorOf = (c) => ({ id: c.userId ?? c.user.id, member: c.member ?? null, cats: heldCats(c) });
exports.actorOf = actorOf;
function needStaff(a, ...cats) {
    if (!cats.some(c => (0, opsShared_1.isStaff)(a.member, c) || a.cats?.includes(c)))
        throw new Error(`'${(0, permCategories_1.permCategory)(cats[0])?.label}' 기능을 맡은 사람이나 매니저 이상만 할 수 있어요.`);
}
async function settingsReply(i, id, store, extra = []) {
    const guild = i.guild, input = readOptions(i, store.fields), t = meta_1.FEATURE_TAB[id], wrote = Object.keys(input).length > 0;
    const notes = [...extra, ...(wrote ? (await store.save(guild, input, (0, exports.actorOf)(i))).notes : [])];
    const shown = Object.keys(store.fields).filter(k => store.fields[k].slash), text = describe(store.fields, store.settings(guild.id), shown);
    return { embeds: [card(wrote || extra.length ? 'ok' : 'info', wrote ? `${t.name} 설정을 저장했어요` : `${t.name} 설정`, [text, notes.join('\n'), Object.keys(store.fields).length > shown.length ? '-# 더 자세한 설정은 대시보드에 있어요.' : ''].filter(Boolean).join('\n\n'))], components: (0, dashboardLink_1.withDashboard)([], t.screen, guild.id) };
}
const stamp = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
exports.stamp = stamp;
function minutesLabel(min) {
    const d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60;
    return [d && `${d}일`, h && `${h}시간`, (m || (!d && !h)) && `${m}분`].filter(Boolean).join(' ');
}
const KST = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const kstText = (ms) => KST.format(ms);
exports.kstText = kstText;
const nameOf = (guild, id) => guild.members.cache.get(id)?.displayName ?? guild.client.users.cache.get(id)?.username ?? `나간 멤버(${id})`;
exports.nameOf = nameOf;
const avatarOf = (guild, id) => guild.members.cache.get(id)?.displayAvatarURL({ size: 64 }) ?? guild.client.users.cache.get(id)?.displayAvatarURL({ size: 64 }) ?? null;
exports.avatarOf = avatarOf;
async function loadPeople(guild, ids) {
    const miss = [...new Set(ids.filter((x) => !!x && /^\d{5,25}$/.test(x)))].filter(x => !guild.members.cache.has(x)).slice(0, 100);
    if (miss.length)
        await guild.members.fetch({ user: miss }).catch(() => null);
    for (const x of miss.filter(y => !guild.members.cache.has(y) && !guild.client.users.cache.has(y)).slice(0, 15))
        await guild.client.users.fetch(x).catch(() => null);
}
const DAY = 86400000, NINE = 9 * 3600000, minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const kstMinutes = (now = Date.now()) => Math.floor((now + NINE) % DAY / 60000);
exports.kstMinutes = kstMinutes;
const kstDay = (now = Date.now()) => new Date(now + NINE).toISOString().slice(0, 10);
exports.kstDay = kstDay;
function inHours(start, end, now = Date.now()) { const a = minutesOf(start), b = minutesOf(end), m = (0, exports.kstMinutes)(now); return a < b ? m >= a && m < b : m >= a || m < b; }
function nextKst(hhmm, now = Date.now()) { const t = Math.floor((now + NINE) / DAY) * DAY - NINE + minutesOf(hhmm) * 60000; return t > now ? t : t + DAY; }
const paused = (id) => { const t = meta_1.FEATURE_TAB[id]; return !!t && (0, maintenance_1.isFeatureBlocked)(t.bot, t.maint); };
exports.paused = paused;
const loadedAt = new Map();
async function loadAll(guild) {
    if (guild.members.cache.size >= guild.memberCount || (loadedAt.get(guild.id) ?? 0) > Date.now() - 600000)
        return;
    loadedAt.set(guild.id, Date.now());
    await guild.members.fetch().catch(() => null);
}
function missingPerms(guild, ...names) {
    const me = guild.members.me;
    if (!me)
        return [];
    const miss = names.filter(n => !me.permissions.has(discord_js_1.PermissionFlagsBits[n])).map(n => botPerms_1.PERM_NAME[n] ?? n);
    return miss.length ? [`봇에 ${miss.map(m => `'${m}'`).join(', ')} 권한이 필요해요. 디스코드 서버 설정 → 역할에서 켜 주세요.`] : [];
}
