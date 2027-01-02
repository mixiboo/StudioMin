import { ChannelType, Events, PermissionFlagsBits, type APIEmbed, type Client, type Guild, type Message } from 'discord.js';
import type { BotRole } from '../bots';
import { JOIN_PANELS } from '../features/meta';
import { guildStore } from '../utils/jsonStore';
import { reactionRole } from './database';
import { liveRanking } from './liveRanking';
import { anyMaintenance, isFeatureBlocked, maintenanceEmbed, onMaintenanceChange, partForCustomId, upcomingMaintenanceOf, upcomingNoticeEmbed } from './maintenance';
import { startTempVoice } from './tempVoice';
import { sessions } from './tts';
import { allPanels } from './ttsSettings';
import { schedulePanel } from './ttsPanel';

// 점검 중인 기능의 패널(채널에 올려 둔 버튼 묶음)을 노란색 점검 카드로 바꾸고 버튼을 잠가요. 긴급 점검은 빨간색이에요.
// 미리 알림이 켜진 예정 점검은 시작 전 동안 원래 패널 아래에 안내 카드만 덧붙이고 버튼은 잠그지 않아요.
// 원래 카드와 버튼은 data/panel-notice.json에 적어 두었다가 점검이 끝나면 그대로 되돌려요. 메시지의 글(content)은 건드리지 않아요.
//
// 패널은 세 가지 방법으로 알아내요.
//  1) 봇이 패널을 올릴 때(messageCreate)  2) 처음 점검할 때 채널마다 최근 글 50개를 한 번 훑어서  3) 점검 중에 누가 패널 버튼을 눌렀을 때
// 버튼이 없는 실시간 랭킹과 반응 역할은 저장된 메시지 id로 찾아요.
// 새 패널을 만들면 아래 PANELS에 그 패널에만 있는 버튼 id와 이름을 더해 주세요.

/** [패널마다 꼭 있는 버튼·메뉴 id, 맡은 봇, 점검 기능, 카드 제목에 쓸 이름]. 투표 한 개, 신고 카드처럼 글마다 생기는 버튼은 넣지 않아요. */
export const PANELS: [RegExp, BotRole, string, string][] = [
    [/^tts:join$/, 'member', 'tts', 'TTS'], [/^tv:mute$/, 'member', 'tempvoice', '내 음성채널'],
    [/^recruit:open:/, 'member', 'games_recruit', '게임 모집'], [/^tier:register$/, 'member', 'games_recruit', '게임 티어'],
    [/^fun:checkin$/, 'member', 'fun', '출석체크·포인트'], [/^pet:open:home$/, 'member', 'play', '펫 키우기'], [/^confess:open$/, 'member', 'confess', '익명 고민함'],
    [/^stamps:go$/, 'member', 'fun', '출석 달력'], [/^giftbox:open:/, 'member', 'fun', '깜짝 상자'], [/^auction:bid:/, 'member', 'fun', '포인트 경매'],
    [/^goal:mine$/, 'member', 'fun', '서버 공동 목표'], [/^soundboard:play:(clap|pipe)$/, 'member', 'tts', '효과음'],
    [/^create-ticket-menu$/, 'manager', 'tickets', '문의하기'], [/^suggest:new$/, 'manager', 'tickets', '건의함'], [/^form:open:/, 'manager', 'forms', '지원서'],
    [/^verify:start$/, 'manager', 'welcome', '입장 인증'], [/^mtr:/, 'manager', 'welcome', '역할 받기'], [/^inviteevent:me$/, 'manager', 'welcome', '초대 이벤트'], [/^onboard:start$/, 'manager', 'welcome', '새 멤버 길잡이'],
    // 참여 패널은 features/meta.ts의 JOIN_PANELS에서 가져와요. 따로 더하지 않아도 돼요.
    ...JOIN_PANELS.map((p): [RegExp, BotRole, string, string] => [new RegExp(`^${p.prefix}:p:${p.id}:`), 'member', p.maint, p.name]),
];
interface Found { role: BotRole; feature: string; name: string; part?: string }

/** c 채널, b 올린 봇, r·f 맡은 봇과 점검 기능, n 이름, p 세부 항목, s 지금 붙어 있는 안내('' 없음, '?' 바꾸는 중), o 원래 카드와 버튼 */
interface Panel { c: string; b: string; r: BotRole; f: string; n: string; p?: string; s: string; o?: { embeds: APIEmbed[]; components: any[] } }
interface Saved { panels: Record<string, Panel>; /** 채널을 훑어본 봇 */ scanned: string[] }
const store = guildStore<Saved>('PANEL_NOTICE_FILE', 'data/panel-notice.json', () => ({ panels: {}, scanned: [] }));
const PANEL_MAX = 200, SCAN = 50, TICK_MS = 15_000, RETRY_MS = 10 * 60_000;

// ── 카드 바꾸기 ──
const isNotice = (e: { title?: string | null } | undefined) => /^(🛠️|🚨) .+ 기능은 (긴급 )?점검중입니다\.$/.test(e?.title ?? '') || /^⏰ .+ 기능이 곧 점검을 시작해요\.$/.test(e?.title ?? '');
/** 버튼과 메뉴를 잠가요. 대시보드 바로 가기 같은 링크 버튼은 그대로 둬요. */
const lock = (rows: any[]) => rows.map(r => ({ ...r, components: (r.components ?? []).map((c: any) => (c.type === 2 && c.style === 5 ? c : { ...c, disabled: true })) }));
/** 받은 카드에서 다시 보낼 수 있는 것만 남겨요. 메시지에 첨부한 그림은 attachment://로 적어야 카드 밖으로 빠져나오지 않아요. */
export function cleanEmbed(e: APIEmbed, channelId: string): APIEmbed {
    const url = (u?: string) => { const m = u?.match(/\/attachments\/(\d+)\/\d+\/([^/?]+)/); return m && m[1] === channelId ? `attachment://${m[2]}` : u; };
    const out: any = {};
    for (const k of ['title', 'description', 'url', 'timestamp', 'color', 'fields'] as const) if (e[k] !== undefined && e[k] !== null) out[k] = e[k];
    if (e.image?.url) out.image = { url: url(e.image.url) };
    if (e.thumbnail?.url) out.thumbnail = { url: url(e.thumbnail.url) };
    if (e.author?.name) out.author = { name: e.author.name, url: e.author.url, icon_url: url(e.author.icon_url) };
    if (e.footer?.text) out.footer = { text: e.footer.text, icon_url: url(e.footer.icon_url) };
    return out;
}
/** 첨부 그림이 있던 패널은 점검 카드에도 그 그림을 넣어요. */
function withArt(card: APIEmbed, own: APIEmbed[]): APIEmbed {
    const art = (k: 'image' | 'thumbnail') => own.map(e => e[k]).find(x => x?.url.startsWith('attachment://')), image = art('image'), thumbnail = art('thumbnail');
    return { ...card, ...(image ? { image } : {}), ...(thumbnail ? { thumbnail } : {}) };
}

// ── 패널 알아내기 ──
export function panelFeature(message: Pick<Message, 'components'>): Found | null {
    for (const row of message.components as unknown as { components?: { customId?: string | null; label?: string | null }[] }[]) for (const c of row.components ?? []) {
        // 펫 진화 자랑 글에도 같은 버튼이 있어요. 그 글은 패널이 아니에요.
        const hit = c.customId && c.label !== '나도 키우기' ? PANELS.find(([re]) => re.test(c.customId!)) : undefined;
        if (hit) return { role: hit[1], feature: hit[2], name: hit[3], part: partForCustomId(c.customId!) };
    }
    return null;
}
function remember(guildId: string, messageId: string, channelId: string, botId: string, at: Found) {
    const cur = store.get(guildId).panels[messageId];
    if (cur) {
        if (at.part && cur.p !== at.part) store.touch(guildId, d => { if (d.panels[messageId]) d.panels[messageId].p = at.part; });
        return;
    }
    store.touch(guildId, d => {
        d.panels[messageId] = { c: channelId, b: botId, r: at.role, f: at.feature, n: at.name, ...(at.part ? { p: at.part } : {}), s: '' };
        const ids = Object.keys(d.panels);
        // 오래된 것부터 잊어요. 점검 카드로 바뀐 패널은 되돌려야 해서 남겨 둬요.
        for (const id of ids.filter(x => !d.panels[x].s && x !== messageId).slice(0, Math.max(0, ids.length - PANEL_MAX))) delete d.panels[id];
    });
}
function forget(guildId: string, messageId: string) { if (store.get(guildId).panels[messageId]) store.touch(guildId, d => { delete d.panels[messageId]; }); }

/** 봇이 올린 글이 패널이면 기억해요. 점검 중에 눌린 패널도 여기로 와요. */
export function notePanel(message: Message | null | undefined) {
    if (!message?.guildId || !message.author || message.author.id !== message.client.user?.id || message.flags?.has('Ephemeral')) return;
    const at = panelFeature(message); if (!at) return;
    remember(message.guildId, message.id, message.channelId, message.author.id, at);
    if (isFeatureBlocked(at.role, at.feature, { guildId: message.guildId, part: at.part }) || upcomingMaintenanceOf(at.role, at.feature, { guildId: message.guildId, part: at.part })) poke();
}

const SCAN_TYPES = new Set<ChannelType>([ChannelType.GuildText, ChannelType.GuildAnnouncement]);
/** 이 기능을 만들기 전에 올린 패널을 찾아요. 서버와 봇마다 한 번만 해요. */
async function scan(guild: Guild, botId: string) {
    const me = guild.members.me; if (!me) return;
    for (const ch of [...guild.channels.cache.values()]) {
        if (!SCAN_TYPES.has(ch.type) || !ch.isTextBased() || !ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) continue;
        const list = await ch.messages.fetch({ limit: SCAN }).catch(() => null);
        for (const m of list?.values() ?? []) {
            const at = m.author.id === botId ? panelFeature(m) : null;
            if (at && at.feature !== 'confess') remember(guild.id, m.id, ch.id, botId, at);
        }
    }
    store.touch(guild.id, d => { if (!d.scanned.includes(botId)) d.scanned.push(botId); });
}
/** 버튼이 없는 패널: 실시간 랭킹과 반응 역할. 누가 올렸는지는 고칠 때 확인해요. */
async function savedPanels(guildId: string): Promise<[string, string, Found][]> {
    const rank = liveRanking(guildId), roles = await reactionRole.findMany({ where: { guildId } }), out = new Map<string, [string, string, Found]>();
    if (rank?.messageId) out.set(rank.messageId, [rank.messageId, rank.channelId, { role: 'member', feature: 'levels', name: '실시간 랭킹', part: 'ranking' }]);
    for (const x of roles) out.set(x.messageId, [x.messageId, x.channelId, { role: 'manager', feature: 'welcome', name: '반응 역할', part: 'reactionrole' }]);
    return [...out.values()];
}

// ── 바꾸고 되돌리기 ──
const GONE = new Set([10003, 10008, 50005]); // 채널·글이 없어졌거나 다른 사람이 올린 글
const waitUntil = new Map<string, number>();
function panelNoticeState(p: Panel, guildId: string): { kind: 'active' | 'notice' | 'none'; card: APIEmbed | null; sig: string } {
    const opts = { guildId, part: p.p };
    const active = maintenanceEmbed(p.r, p.f, p.n, opts);
    if (active) return { kind: 'active', card: active, sig: 'A:' + JSON.stringify(active) };
    const pre = upcomingNoticeEmbed(p.r, p.f, p.n, opts);
    if (pre) return { kind: 'notice', card: pre, sig: 'N:' + JSON.stringify(pre) };
    return { kind: 'none', card: null, sig: '' };
}

async function apply(client: Client, guildId: string, messageId: string) {
    const p = store.get(guildId).panels[messageId]; if (!p) return;
    try {
        const ch = await client.channels.fetch(p.c); if (!ch?.isTextBased()) return forget(guildId, messageId);
        const msg = await ch.messages.fetch({ message: messageId, force: true });
        if (msg.author.id !== client.user?.id) return forget(guildId, messageId);
        const st = panelNoticeState(p, guildId), shown = msg.embeds.some(e => isNotice(e)), set = (fn: (x: Panel) => void) => store.touch(guildId, d => { if (d.panels[messageId]) fn(d.panels[messageId]); });
        if (st.card) {
            // 원래 모습과 '바꾸는 중' 표시를 먼저 적어 둬요. 고치는 도중에 봇이 꺼져도 다음에 켤 때 되돌릴 수 있어요.
            const own = shown && p.o ? p.o : { embeds: msg.embeds.filter(e => !isNotice(e)).map(e => cleanEmbed(e.toJSON(), p.c)), components: msg.components.map(r => r.toJSON()) };
            set(x => { x.o = own; x.s = '?'; }); store.flushIfDirty();
            if (st.kind === 'active') await msg.edit({ embeds: [withArt(st.card, own.embeds)], components: lock(own.components), allowedMentions: { parse: [] } });
            else await msg.edit({ embeds: [...own.embeds.slice(0, 9), st.card], components: own.components, allowedMentions: { parse: [] } });
        } else if (shown && p.o) await msg.edit({ embeds: p.o.embeds, components: p.o.components, allowedMentions: { parse: [] } });
        set(x => { x.s = st.sig; if (!st.card) delete x.o; });
        waitUntil.delete(messageId);
    } catch (e) {
        if (GONE.has(Number((e as { code?: unknown }).code))) return forget(guildId, messageId);
        waitUntil.set(messageId, Date.now() + RETRY_MS);
        console.error('패널의 점검 안내를 바꾸지 못했어요. 10분 뒤에 다시 해요:', (e as Error)?.message ?? e);
    }
}

let bots: Client[] = [], running: Promise<void> | null = null, again = false;
const ready = () => bots.filter(b => b.isReady());

async function syncGuild(guildId: string) {
    const fix = async () => {
        for (const [id, p] of Object.entries(store.get(guildId).panels)) {
            const client = ready().find(b => b.user?.id === p.b);
            if (client && panelNoticeState(p, guildId).sig !== p.s && (waitUntil.get(id) ?? 0) <= Date.now()) await apply(client, guildId, id);
        }
        store.flushIfDirty();
    };
    await fix();
    if (!anyMaintenance()) return;
    for (const client of ready()) {
        const guild = client.guilds.cache.get(guildId), me = client.user!.id; if (!guild) continue;
        for (const [id, c, at] of await savedPanels(guildId)) {
            const miss = `${id}:${me}`;
            if (store.get(guildId).panels[id] || (!isFeatureBlocked(at.role, at.feature, { guildId, part: at.part }) && !upcomingMaintenanceOf(at.role, at.feature, { guildId, part: at.part })) || (waitUntil.get(miss) ?? 0) > Date.now()) continue;
            const ch = guild.channels.cache.get(c), msg = ch?.isTextBased() ? await ch.messages.fetch(id).catch(() => null) : null;
            if (msg?.author.id === me) remember(guildId, id, c, me, at); else waitUntil.set(miss, Date.now() + RETRY_MS);
        }
        if (!store.get(guildId).scanned.includes(me)) await scan(guild, me);
    }
    await fix();
}

const was = { tts: new Set<string>(), tempvoice: false };
const roomsOff = () => isFeatureBlocked('member', 'tempvoice', { part: 'tempvoice' });
/** 점검이 시작되면 읽던 글과 기다리던 글을 멈춰요. 타이머로 도는 일은 각 기능이 점검을 확인해요. */
function pauseWork() {
    for (const [gid, s] of [...sessions.entries()]) {
        if (isFeatureBlocked('member', 'tts', { guildId: gid, part: 'read' })) { was.tts.add(gid); s.stop(); }
    }
    if (roomsOff()) was.tempvoice = true;
}
/** 점검이 끝나면 밀린 일을 해요. 패널을 원래 모습으로 되돌린 다음에 불러요. */
function resumeWork() {
    for (const [id] of allPanels()) {
        if (was.tts.has(id) && !isFeatureBlocked('member', 'tts', { guildId: id, part: 'read' })) { was.tts.delete(id); schedulePanel(id); }
    }
    for (const gid of [...was.tts]) if (!isFeatureBlocked('member', 'tts', { guildId: gid, part: 'read' })) was.tts.delete(gid);
    if (was.tempvoice && !roomsOff()) { was.tempvoice = false; if (bots[0]) void startTempVoice(bots[0]).catch(() => console.error('음성방 정리 실패')); } // 점검하는 동안 빈 방 치우기
}

/** 모든 서버의 패널을 지금 점검 상태에 맞춰요. 이미 하고 있으면 끝난 뒤 한 번 더 해요. */
export function syncPanels(): Promise<void> {
    if (running) { again = true; return running; }
    running = (async () => {
        do {
            again = false;
            pauseWork();
            const ids = new Set([...store.ids(), ...(anyMaintenance() ? ready().flatMap(b => [...b.guilds.cache.keys()]) : [])]);
            for (const id of ids) await syncGuild(id).catch(e => console.error('패널 점검 안내 처리 실패:', e?.message ?? e));
            store.flushIfDirty();
            resumeWork();
        } while (again);
    })().finally(() => { running = null; });
    return running;
}
let soon: NodeJS.Timeout | null = null;
/** 여러 번 불러도 잠시 뒤 한 번만 맞춰요. */
function poke() { if (soon) return; soon = setTimeout(() => { soon = null; void syncPanels(); }, 1000); soon.unref(); }

export function startPanelNotices(list: (Client | null | undefined)[]) {
    bots = list.filter((b): b is Client => !!b);
    for (const bot of bots) {
        bot.on(Events.MessageCreate, m => notePanel(m));
        bot.on(Events.MessageDelete, m => { if (m.guildId) forget(m.guildId, m.id); });
        // 점검 중에 패널이 새로 고쳐져 점검 카드가 사라졌으면 다시 바꿔요. 새로 고친 모습을 원래 모습으로 기억해요.
        bot.on(Events.MessageUpdate, (_old, m) => {
            const p = m.guildId ? store.get(m.guildId).panels[m.id] : undefined;
            if (!p?.s || p.s === '?' || p.b !== bot.user?.id || !m.embeds || m.embeds.some(e => isNotice(e))) return;
            store.touch(m.guildId!, d => { d.panels[m.id].s = '?'; }); poke();
        });
    }
    onMaintenanceChange(poke); poke();
    // 점검이 예약한 시각에 시작하고 끝나는 것도 여기서 알아채요.
    const timer = setInterval(() => void syncPanels(), TICK_MS); timer.unref();
    return timer;
}
