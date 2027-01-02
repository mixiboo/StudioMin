"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPress = exports.roomName = exports.CHATTY = exports.mayMake = exports.placedAt = exports.panelOf = exports.panels = exports.store = void 0;
exports.usePanels = usePanels;
exports.put = put;
exports.make = make;
exports.drop = drop;
exports.setHome = setHome;
exports.refresh = refresh;
exports.tick = tick;
exports.forget = forget;
exports.press = press;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const maintenance_1 = require("../../services/maintenance");
const opsShared_1 = require("../../services/opsShared");
const permCategories_1 = require("../../services/permCategories");
const kit_1 = require("../kit");
const meta_1 = require("../meta");
exports.store = (0, kit_1.featureStore)('joinpanel', {}, () => ({ panels: {} }));
const ALL = new Map();
function usePanels(bodies) {
    for (const d of meta_1.JOIN_PANELS) {
        const b = bodies[d.id], cat = (0, permCategories_1.categoryForCustomId)(`${d.prefix}:p:${d.id}:x`);
        if (!b || !cat)
            throw new Error(`참여 패널이 덜 만들어졌어요: ${d.id}`);
        ALL.set(d.id, { ...d, ...b, cat });
    }
    const extra = Object.keys(bodies).find(id => !ALL.has(id));
    if (extra)
        throw new Error(`meta.ts의 JOIN_PANELS에 없는 패널이에요: ${extra}`);
}
const panels = () => [...ALL.values()];
exports.panels = panels;
const panelOf = (id) => { const p = ALL.get(String(id ?? '')); if (!p)
    throw new Error('없는 패널이에요. 목록에서 다시 골라 주세요.'); return p; };
exports.panelOf = panelOf;
const memberGuild = (g) => (0, bots_1.guildFor)('member', g.id, g.client) ?? g;
const placedAt = (g, id) => { const x = exports.store.get(g.id).panels[id]; return x && (0, opsShared_1.textChannelOf)(memberGuild(g), x.channelId) ? x : null; };
exports.placedAt = placedAt;
const message = (g, p) => { const v = p.view(g); return { embeds: v.embeds, components: v.components, allowedMentions: { parse: [] } }; };
const sign = (m) => JSON.stringify([m.embeds, m.components]);
const erase = async (g, x) => { if (x)
    await (0, opsShared_1.textChannelOf)(g, x.channelId)?.messages.delete(x.msgId).catch(() => { }); };
const working = new Set(), seen = new Map();
async function alone(key, fn) { if (working.has(key))
    throw new Error('지금 올리고 있어요. 잠시 뒤에 다시 눌러 주세요.'); working.add(key); try {
    return await fn();
}
finally {
    working.delete(key);
} }
function mayPost(a, ch, cat) { try {
    (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
}
catch {
    (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', [cat]);
} }
async function put(raw, id, channelId, a) {
    const g = memberGuild(raw), p = (0, exports.panelOf)(id), ch = (0, opsShared_1.textChannelOf)(g, String(channelId ?? ''));
    (0, kit_1.needStaff)(a, p.cat);
    if (!ch)
        throw new Error('패널을 올릴 채팅 채널을 골라 주세요.');
    mayPost(a, ch, p.cat);
    return place(g, p, ch);
}
function place(g, p, ch) {
    return alone(`${g.id}:${p.id}`, async () => {
        const m = message(g, p), sent = await ch.send(m), old = exports.store.get(g.id).panels[p.id];
        exports.store.update(g.id, d => { d.panels[p.id] = { channelId: ch.id, msgId: sent.id, sig: sign(m) }; });
        await erase(g, old);
        const say = await p.placed?.(g, ch.id);
        return typeof say === 'string' ? [say.replace(/<#(\d+|[\w-]+)>/g, (_, c) => `#${g.channels.cache.get(c)?.name ?? '채널'}`)] : [];
    });
}
const mayMake = (m) => !m || m.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels) || (0, opsShared_1.isStaff)(m, 'setup');
exports.mayMake = mayMake;
exports.CHATTY = new Set(['games', 'emojiquiz', 'typing', 'story', 'topic']);
const roomName = (p) => p.name.replace(/[\s·]+/g, '-');
exports.roomName = roomName;
const plainName = (s) => s.trim().toLowerCase().replace(/\s+/g, '-');
function overwrites(g, meId, parent, chat) {
    const from = parent && 'permissionOverwrites' in parent ? [...parent.permissionOverwrites.cache.values()] : [], list = from.map(o => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));
    const of = (id, type) => { let x = list.find(o => o.id === id); if (!x)
        list.push(x = { id, type, allow: 0n, deny: 0n }); return x; };
    if (!chat) {
        for (const o of list)
            o.allow &= ~discord_js_1.PermissionFlagsBits.SendMessages;
        of(g.id, 0).deny |= discord_js_1.PermissionFlagsBits.SendMessages;
    }
    const me = of(meId, 1), need = discord_js_1.PermissionFlagsBits.ViewChannel | discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.EmbedLinks | discord_js_1.PermissionFlagsBits.ReadMessageHistory;
    me.allow |= need;
    me.deny &= ~need;
    return list;
}
async function make(raw, id, o, a) {
    const g = memberGuild(raw), p = (0, exports.panelOf)(id);
    (0, kit_1.needStaff)(a, p.cat);
    if (!(0, exports.mayMake)(a.member))
        throw new Error("채널을 새로 만들려면 디스코드 '채널 관리' 권한이 필요해요. 이미 있는 채널을 골라 올릴 수도 있어요.");
    const name = (0, opsShared_1.textIn)(o.name || (0, exports.roomName)(p), 100, '채널 이름'), parentId = String(o.parentId ?? ''), parent = parentId ? g.channels.cache.get(parentId) ?? null : null;
    if (parentId && parent?.type !== discord_js_1.ChannelType.GuildCategory)
        throw new Error('카테고리를 다시 골라 주세요.');
    if (parent)
        (0, opsShared_1.needPermIn)(a, parent, discord_js_1.PermissionFlagsBits.ViewChannel, '채널 보기');
    if (g.channels.cache.some(c => c.type === discord_js_1.ChannelType.GuildText && (c.parentId ?? '') === parentId && plainName(c.name) === plainName(name)))
        throw new Error(`#${name} 채널이 이미 있어요. 다른 이름을 적거나, 채널 정하기에서 그 채널을 골라 주세요.`);
    return alone(`${g.id}:make`, async () => {
        const me = g.members.me ?? await g.members.fetchMe(), chat = o.chat === undefined || o.chat === null ? exports.CHATTY.has(p.id) : o.chat === true;
        const ch = await g.channels.create({ name, type: discord_js_1.ChannelType.GuildText, parent: parent?.id ?? null, topic: `버튼을 눌러 ${p.name}에 참여해요.`, permissionOverwrites: overwrites(g, me.id, parent, chat), reason: '참여 패널 채널 만들기' }).catch(e => { throw e?.code === 50013 ? new Error("봇이 채널을 만들지 못했어요. 서버 설정 → 역할에서 봇에 '채널 관리' 권한을 켜 주세요. 카테고리를 골랐다면 봇이 그 카테고리를 볼 수 있어야 해요.") : e; });
        try {
            const notes = await place(g, p, ch);
            if (p.home && !p.home.get(g.id)) {
                p.home.set(g.id, ch.id);
                notes.push(`${p.home.label}도 #${ch.name}(으)로 정했어요.`);
            }
            return { channel: ch, notes };
        }
        catch (e) {
            await ch.delete('참여 패널을 올리지 못했어요').catch(() => { });
            throw e;
        }
    });
}
async function drop(raw, id, a) {
    const g = memberGuild(raw), p = (0, exports.panelOf)(id), old = exports.store.get(g.id).panels[p.id];
    (0, kit_1.needStaff)(a, p.cat);
    if (!old)
        throw new Error('아직 올린 패널이 없어요.');
    await alone(`${g.id}:${p.id}`, async () => { exports.store.update(g.id, d => { delete d.panels[p.id]; }); await erase(g, old); });
}
function setHome(raw, id, channelId, a) {
    const g = memberGuild(raw), p = (0, exports.panelOf)(id), v = String(channelId ?? '');
    (0, kit_1.needStaff)(a, p.cat);
    if (!p.home)
        throw new Error('이 기능은 따로 정할 채널이 없어요.');
    if (v === (p.home.get(g.id) ?? ''))
        return;
    if (v) {
        const ch = (0, opsShared_1.textChannelOf)(g, v);
        if (!ch)
            throw new Error(`${p.home.label}을 다시 골라 주세요.`);
        mayPost(a, ch, p.cat);
    }
    p.home.set(g.id, v);
}
async function refresh(g, id) {
    const p = ALL.get(id), x = exports.store.get(g.id).panels[id], key = `${g.id}:${id}`;
    if (!p || !x || working.has(key) || (0, maintenance_1.isFeatureBlocked)('member', p.maint))
        return;
    const ch = (0, opsShared_1.textChannelOf)(g, x.channelId), m = message(g, p), sig = sign(m);
    if (!ch || sig === x.sig)
        return;
    working.add(key);
    try {
        await ch.messages.edit(x.msgId, m);
        exports.store.update(g.id, d => { if (d.panels[id]?.msgId === x.msgId)
            d.panels[id].sig = sig; });
    }
    catch (e) {
        if (e?.code === 10008)
            exports.store.update(g.id, d => { if (d.panels[id]?.msgId === x.msgId)
                delete d.panels[id]; });
        else
            console.error(`[참여 패널] ${p.name} 고치기 실패:`, e?.message);
    }
    finally {
        working.delete(key);
    }
}
async function tick(g, now) {
    for (const id of Object.keys(exports.store.get(g.id).panels)) {
        const key = `${g.id}:${id}`, gap = (ALL.get(id)?.every ?? 1) * 60000;
        if (now - (seen.get(key) ?? 0) < gap)
            continue;
        seen.set(key, now);
        await refresh(g, id);
    }
}
function forget(guildId, msgId) { const hit = Object.entries(exports.store.get(guildId).panels).find(([, x]) => x.msgId === msgId); if (hit)
    exports.store.update(guildId, d => { delete d.panels[hit[0]]; }); }
const isPress = (customId) => /^\w+:p:\w+:/.test(customId);
exports.isPress = isPress;
async function press(i) {
    const [, , id, what, ...rest] = String(i.customId).split(':'), p = ALL.get(id), fn = p?.press && Object.prototype.hasOwnProperty.call(p.press, what) ? p.press[what] : null;
    if (!i.guild) {
        await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
        return;
    }
    if (!fn) {
        await (0, kit_1.answer)(i, () => { throw new Error('지금은 쓰지 않는 버튼이에요. 관리진에게 패널을 새로 올려 달라고 해 주세요.'); });
        return;
    }
    await fn(i, rest);
    if ((p.every ?? 1) === 1)
        await refresh(i.guild, id).catch(() => { });
}
