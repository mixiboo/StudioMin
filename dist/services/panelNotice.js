"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PANELS = void 0;
exports.cleanEmbed = cleanEmbed;
exports.panelFeature = panelFeature;
exports.notePanel = notePanel;
exports.syncPanels = syncPanels;
exports.startPanelNotices = startPanelNotices;
const discord_js_1 = require("discord.js");
const meta_1 = require("../features/meta");
const jsonStore_1 = require("../utils/jsonStore");
const database_1 = require("./database");
const liveRanking_1 = require("./liveRanking");
const maintenance_1 = require("./maintenance");
const tempVoice_1 = require("./tempVoice");
const tts_1 = require("./tts");
const ttsSettings_1 = require("./ttsSettings");
const ttsPanel_1 = require("./ttsPanel");
exports.PANELS = [
    [/^tts:join$/, 'member', 'tts', 'TTS'], [/^tv:mute$/, 'member', 'tempvoice', '내 음성채널'],
    [/^recruit:open:/, 'member', 'games_recruit', '게임 모집'], [/^tier:register$/, 'member', 'games_recruit', '게임 티어'],
    [/^fun:checkin$/, 'member', 'fun', '출석체크·포인트'], [/^pet:open:home$/, 'member', 'play', '펫 키우기'], [/^confess:open$/, 'member', 'confess', '익명 고민함'],
    [/^stamps:go$/, 'member', 'fun', '출석 달력'], [/^giftbox:open:/, 'member', 'fun', '깜짝 상자'], [/^auction:bid:/, 'member', 'fun', '포인트 경매'],
    [/^goal:mine$/, 'member', 'fun', '서버 공동 목표'], [/^soundboard:play:(clap|pipe)$/, 'member', 'tts', '효과음'],
    [/^create-ticket-menu$/, 'manager', 'tickets', '문의하기'], [/^suggest:new$/, 'manager', 'tickets', '건의함'], [/^form:open:/, 'manager', 'forms', '지원서'],
    [/^verify:start$/, 'manager', 'welcome', '입장 인증'], [/^mtr:/, 'manager', 'welcome', '역할 받기'], [/^inviteevent:me$/, 'manager', 'welcome', '초대 이벤트'], [/^onboard:start$/, 'manager', 'welcome', '새 멤버 길잡이'],
    ...meta_1.JOIN_PANELS.map((p) => [new RegExp(`^${p.prefix}:p:${p.id}:`), 'member', p.maint, p.name]),
];
const store = (0, jsonStore_1.guildStore)('PANEL_NOTICE_FILE', 'data/panel-notice.json', () => ({ panels: {}, scanned: [] }));
const PANEL_MAX = 200, SCAN = 50, TICK_MS = 15000, RETRY_MS = 10 * 60000;
const isNotice = (e) => /^(🛠️|🚨) .+ 기능은 (긴급 )?점검중입니다\.$/.test(e?.title ?? '') || /^⏰ .+ 기능이 곧 점검을 시작해요\.$/.test(e?.title ?? '');
const lock = (rows) => rows.map(r => ({ ...r, components: (r.components ?? []).map((c) => (c.type === 2 && c.style === 5 ? c : { ...c, disabled: true })) }));
function cleanEmbed(e, channelId) {
    const url = (u) => { const m = u?.match(/\/attachments\/(\d+)\/\d+\/([^/?]+)/); return m && m[1] === channelId ? `attachment://${m[2]}` : u; };
    const out = {};
    for (const k of ['title', 'description', 'url', 'timestamp', 'color', 'fields'])
        if (e[k] !== undefined && e[k] !== null)
            out[k] = e[k];
    if (e.image?.url)
        out.image = { url: url(e.image.url) };
    if (e.thumbnail?.url)
        out.thumbnail = { url: url(e.thumbnail.url) };
    if (e.author?.name)
        out.author = { name: e.author.name, url: e.author.url, icon_url: url(e.author.icon_url) };
    if (e.footer?.text)
        out.footer = { text: e.footer.text, icon_url: url(e.footer.icon_url) };
    return out;
}
function withArt(card, own) {
    const art = (k) => own.map(e => e[k]).find(x => x?.url.startsWith('attachment://')), image = art('image'), thumbnail = art('thumbnail');
    return { ...card, ...(image ? { image } : {}), ...(thumbnail ? { thumbnail } : {}) };
}
function panelFeature(message) {
    for (const row of message.components)
        for (const c of row.components ?? []) {
            const hit = c.customId && c.label !== '나도 키우기' ? exports.PANELS.find(([re]) => re.test(c.customId)) : undefined;
            if (hit)
                return { role: hit[1], feature: hit[2], name: hit[3], part: (0, maintenance_1.partForCustomId)(c.customId) };
        }
    return null;
}
function remember(guildId, messageId, channelId, botId, at) {
    const cur = store.get(guildId).panels[messageId];
    if (cur) {
        if (at.part && cur.p !== at.part)
            store.touch(guildId, d => { if (d.panels[messageId])
                d.panels[messageId].p = at.part; });
        return;
    }
    store.touch(guildId, d => {
        d.panels[messageId] = { c: channelId, b: botId, r: at.role, f: at.feature, n: at.name, ...(at.part ? { p: at.part } : {}), s: '' };
        const ids = Object.keys(d.panels);
        for (const id of ids.filter(x => !d.panels[x].s && x !== messageId).slice(0, Math.max(0, ids.length - PANEL_MAX)))
            delete d.panels[id];
    });
}
function forget(guildId, messageId) { if (store.get(guildId).panels[messageId])
    store.touch(guildId, d => { delete d.panels[messageId]; }); }
function notePanel(message) {
    if (!message?.guildId || !message.author || message.author.id !== message.client.user?.id || message.flags?.has('Ephemeral'))
        return;
    const at = panelFeature(message);
    if (!at)
        return;
    remember(message.guildId, message.id, message.channelId, message.author.id, at);
    if ((0, maintenance_1.isFeatureBlocked)(at.role, at.feature, { guildId: message.guildId, part: at.part }) || (0, maintenance_1.upcomingMaintenanceOf)(at.role, at.feature, { guildId: message.guildId, part: at.part }))
        poke();
}
const SCAN_TYPES = new Set([discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement]);
async function scan(guild, botId) {
    const me = guild.members.me;
    if (!me)
        return;
    for (const ch of [...guild.channels.cache.values()]) {
        if (!SCAN_TYPES.has(ch.type) || !ch.isTextBased() || !ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.ReadMessageHistory]))
            continue;
        const list = await ch.messages.fetch({ limit: SCAN }).catch(() => null);
        for (const m of list?.values() ?? []) {
            const at = m.author.id === botId ? panelFeature(m) : null;
            if (at && at.feature !== 'confess')
                remember(guild.id, m.id, ch.id, botId, at);
        }
    }
    store.touch(guild.id, d => { if (!d.scanned.includes(botId))
        d.scanned.push(botId); });
}
async function savedPanels(guildId) {
    const rank = (0, liveRanking_1.liveRanking)(guildId), roles = await database_1.reactionRole.findMany({ where: { guildId } }), out = new Map();
    if (rank?.messageId)
        out.set(rank.messageId, [rank.messageId, rank.channelId, { role: 'member', feature: 'levels', name: '실시간 랭킹', part: 'ranking' }]);
    for (const x of roles)
        out.set(x.messageId, [x.messageId, x.channelId, { role: 'manager', feature: 'welcome', name: '반응 역할', part: 'reactionrole' }]);
    return [...out.values()];
}
const GONE = new Set([10003, 10008, 50005]);
const waitUntil = new Map();
function panelNoticeState(p, guildId) {
    const opts = { guildId, part: p.p };
    const active = (0, maintenance_1.maintenanceEmbed)(p.r, p.f, p.n, opts);
    if (active)
        return { kind: 'active', card: active, sig: 'A:' + JSON.stringify(active) };
    const pre = (0, maintenance_1.upcomingNoticeEmbed)(p.r, p.f, p.n, opts);
    if (pre)
        return { kind: 'notice', card: pre, sig: 'N:' + JSON.stringify(pre) };
    return { kind: 'none', card: null, sig: '' };
}
async function apply(client, guildId, messageId) {
    const p = store.get(guildId).panels[messageId];
    if (!p)
        return;
    try {
        const ch = await client.channels.fetch(p.c);
        if (!ch?.isTextBased())
            return forget(guildId, messageId);
        const msg = await ch.messages.fetch({ message: messageId, force: true });
        if (msg.author.id !== client.user?.id)
            return forget(guildId, messageId);
        const st = panelNoticeState(p, guildId), shown = msg.embeds.some(e => isNotice(e)), set = (fn) => store.touch(guildId, d => { if (d.panels[messageId])
            fn(d.panels[messageId]); });
        if (st.card) {
            const own = shown && p.o ? p.o : { embeds: msg.embeds.filter(e => !isNotice(e)).map(e => cleanEmbed(e.toJSON(), p.c)), components: msg.components.map(r => r.toJSON()) };
            set(x => { x.o = own; x.s = '?'; });
            store.flushIfDirty();
            if (st.kind === 'active')
                await msg.edit({ embeds: [withArt(st.card, own.embeds)], components: lock(own.components), allowedMentions: { parse: [] } });
            else
                await msg.edit({ embeds: [...own.embeds.slice(0, 9), st.card], components: own.components, allowedMentions: { parse: [] } });
        }
        else if (shown && p.o)
            await msg.edit({ embeds: p.o.embeds, components: p.o.components, allowedMentions: { parse: [] } });
        set(x => { x.s = st.sig; if (!st.card)
            delete x.o; });
        waitUntil.delete(messageId);
    }
    catch (e) {
        if (GONE.has(Number(e.code)))
            return forget(guildId, messageId);
        waitUntil.set(messageId, Date.now() + RETRY_MS);
        console.error('패널의 점검 안내를 바꾸지 못했어요. 10분 뒤에 다시 해요:', e?.message ?? e);
    }
}
let bots = [], running = null, again = false;
const ready = () => bots.filter(b => b.isReady());
async function syncGuild(guildId) {
    const fix = async () => {
        for (const [id, p] of Object.entries(store.get(guildId).panels)) {
            const client = ready().find(b => b.user?.id === p.b);
            if (client && panelNoticeState(p, guildId).sig !== p.s && (waitUntil.get(id) ?? 0) <= Date.now())
                await apply(client, guildId, id);
        }
        store.flushIfDirty();
    };
    await fix();
    if (!(0, maintenance_1.anyMaintenance)())
        return;
    for (const client of ready()) {
        const guild = client.guilds.cache.get(guildId), me = client.user.id;
        if (!guild)
            continue;
        for (const [id, c, at] of await savedPanels(guildId)) {
            const miss = `${id}:${me}`;
            if (store.get(guildId).panels[id] || (!(0, maintenance_1.isFeatureBlocked)(at.role, at.feature, { guildId, part: at.part }) && !(0, maintenance_1.upcomingMaintenanceOf)(at.role, at.feature, { guildId, part: at.part })) || (waitUntil.get(miss) ?? 0) > Date.now())
                continue;
            const ch = guild.channels.cache.get(c), msg = ch?.isTextBased() ? await ch.messages.fetch(id).catch(() => null) : null;
            if (msg?.author.id === me)
                remember(guildId, id, c, me, at);
            else
                waitUntil.set(miss, Date.now() + RETRY_MS);
        }
        if (!store.get(guildId).scanned.includes(me))
            await scan(guild, me);
    }
    await fix();
}
const was = { tts: new Set(), tempvoice: false };
const roomsOff = () => (0, maintenance_1.isFeatureBlocked)('member', 'tempvoice', { part: 'tempvoice' });
function pauseWork() {
    for (const [gid, s] of [...tts_1.sessions.entries()]) {
        if ((0, maintenance_1.isFeatureBlocked)('member', 'tts', { guildId: gid, part: 'read' })) {
            was.tts.add(gid);
            s.stop();
        }
    }
    if (roomsOff())
        was.tempvoice = true;
}
function resumeWork() {
    for (const [id] of (0, ttsSettings_1.allPanels)()) {
        if (was.tts.has(id) && !(0, maintenance_1.isFeatureBlocked)('member', 'tts', { guildId: id, part: 'read' })) {
            was.tts.delete(id);
            (0, ttsPanel_1.schedulePanel)(id);
        }
    }
    for (const gid of [...was.tts])
        if (!(0, maintenance_1.isFeatureBlocked)('member', 'tts', { guildId: gid, part: 'read' }))
            was.tts.delete(gid);
    if (was.tempvoice && !roomsOff()) {
        was.tempvoice = false;
        if (bots[0])
            void (0, tempVoice_1.startTempVoice)(bots[0]).catch(() => console.error('음성방 정리 실패'));
    }
}
function syncPanels() {
    if (running) {
        again = true;
        return running;
    }
    running = (async () => {
        do {
            again = false;
            pauseWork();
            const ids = new Set([...store.ids(), ...((0, maintenance_1.anyMaintenance)() ? ready().flatMap(b => [...b.guilds.cache.keys()]) : [])]);
            for (const id of ids)
                await syncGuild(id).catch(e => console.error('패널 점검 안내 처리 실패:', e?.message ?? e));
            store.flushIfDirty();
            resumeWork();
        } while (again);
    })().finally(() => { running = null; });
    return running;
}
let soon = null;
function poke() { if (soon)
    return; soon = setTimeout(() => { soon = null; void syncPanels(); }, 1000); soon.unref(); }
function startPanelNotices(list) {
    bots = list.filter((b) => !!b);
    for (const bot of bots) {
        bot.on(discord_js_1.Events.MessageCreate, m => notePanel(m));
        bot.on(discord_js_1.Events.MessageDelete, m => { if (m.guildId)
            forget(m.guildId, m.id); });
        bot.on(discord_js_1.Events.MessageUpdate, (_old, m) => {
            const p = m.guildId ? store.get(m.guildId).panels[m.id] : undefined;
            if (!p?.s || p.s === '?' || p.b !== bot.user?.id || !m.embeds || m.embeds.some(e => isNotice(e)))
                return;
            store.touch(m.guildId, d => { d.panels[m.id].s = '?'; });
            poke();
        });
    }
    (0, maintenance_1.onMaintenanceChange)(poke);
    poke();
    const timer = setInterval(() => void syncPanels(), TICK_MS);
    timer.unref();
    return timer;
}
