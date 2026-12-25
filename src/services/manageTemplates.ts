import { whyFailed } from '../utils/botPerms';
import zlib from 'node:zlib';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type GuildMember, type Message, type PartialGuildMember, type Role, type TextChannel } from 'discord.js';
import { db } from './database';
import type { Guild as GuildConfig } from './database';
import { quietDelete } from './serverLog';
import { checkRole, type Actor } from './opsShared';
import { guildStore, shortId } from '../utils/jsonStore';
import { ITEMS, ROLE_SETS, SERVER_KINDS, THEMES, isAuto, isItem, itemInfo, kindOf, roleSetOf, themeOf, type ItemId } from './mtplCatalog';
import { TplError, buildMessage, checkReady, cleanText, defaultDesign, fillText, normalizeDesign, varsOf, type Design, type PanelRole, type PanelStyle, type RoleView, type Vars } from './mtplDesign';

// 관리 템플릿: 환영·퇴장·규칙·역할 받기 같은 글 10가지를 테마로 꾸미고, 내용을 직접 고쳐서 한 번에(또는 하나씩) 올려요.
// 디스코드 /관리템플릿 명령어와 웹 대시보드 '관리 템플릿' 화면이 같은 함수를 써요.
// - 재료(테마·역할 묶음·서버 종류): mtplCatalog.ts  - 모양과 메시지 만들기: mtplDesign.ts  - 카드 그림: mtplCard.ts

export { ITEMS, ROLE_SETS, SERVER_KINDS, THEMES, itemInfo, isAuto, isItem, type ItemId } from './mtplCatalog';
export { TplError, defaultDesign, normalizeDesign, buildMessage, type Design } from './mtplDesign';

// ── 저장 ──
export interface AutoItem { on: boolean; channelId: string | null; design: Design; theme: string; at: number }
export interface Panel { style: PanelStyle; single: boolean; roles: { key: string; emoji: string; name: string; desc: string; roleId: string }[] }
export interface Post { item: ItemId; channelId: string; theme: string; design: Design; at: number; by?: string; panel?: Panel }
export interface SavedTemplate { id: string; name: string; theme: string; kind?: string; items: Partial<Record<ItemId, Design>>; on: ItemId[]; at: number; by?: string }
export interface Draft { theme: string; kind?: string; items: Partial<Record<ItemId, { on: boolean; channelId: string; design: Design; touched: boolean }>>; at: number }
type DbKeys = 'welcomeChannelId' | 'welcomeMessage' | 'welcomeTitle' | 'welcomeColor' | 'welcomeFooter' | 'welcomeTheme' | 'leaveChannelId' | 'leaveMessage' | 'leaveTitle' | 'leaveColor' | 'leaveFooter' | 'leaveTheme';
type Before = Partial<Pick<GuildConfig, DbKeys>>;
export interface ApplyRecord {
    at: number; by?: string; theme: string; items: ItemId[]; before: Before; beforeAuto: Partial<Record<ItemId, AutoItem | null>>;
    messages: { channelId: string; messageId: string }[]; edits: { messageId: string; before: Post }[]; createdRoles: string[]; createdChannels: string[];
}
interface Data { v: 2; auto: Partial<Record<ItemId, AutoItem>>; posts: Record<string, Post>; saved: SavedTemplate[]; drafts: Record<string, Draft>; history: ApplyRecord[] }
const empty = (): Data => ({ v: 2, auto: {}, posts: {}, saved: [], drafts: {}, history: [] });
const store = guildStore<Data>('MTPL_FILE', 'data/manage-templates.json', empty);
/** 예전 파일(마지막 적용 기록 하나만 있던 모양)도 읽어요. */
function upgrade(d: any): Data {
    if (d?.v === 2) return d;
    const out = empty();
    if (d?.items && d?.before) out.history.push({ at: d.at, by: d.by, theme: d.theme, items: d.items, before: d.before, beforeAuto: {}, messages: d.messages ?? [], edits: [], createdRoles: d.createdRoles ?? [], createdChannels: [] });
    return out;
}
const read = (guildId: string) => upgrade(store.get(guildId));
const write = <R>(guildId: string, fn: (d: Data) => R) => store.update(guildId, raw => { const d = upgrade(raw); const r = fn(d); if (d !== (raw as unknown)) { for (const k of Object.keys(raw)) delete (raw as any)[k]; Object.assign(raw, d); } return r; });

export const SAVED_MAX = 20, HISTORY_MAX = 10, POSTS_MAX = 60, DRAFTS_MAX = 10;
export const historyOf = (guildId: string) => read(guildId).history;
export const lastApply = (guildId: string): ApplyRecord | null => { const h = historyOf(guildId); return h[h.length - 1] ?? null; };
export const postsOf = (guildId: string) => read(guildId).posts;
export const savedOf = (guildId: string) => read(guildId).saved;
export const autoOf = (guildId: string) => read(guildId).auto;
export const draftOf = (guildId: string, userId: string) => read(guildId).drafts[userId] ?? null;

const hexNum = (c: string) => parseInt(c.replace('#', ''), 16);
const numHex = (n: number) => '#' + n.toString(16).padStart(6, '0').toUpperCase();
export const themeLabel = (id: string) => themeOf(id)?.label ?? id;

export const catalog = () => ({
    themes: THEMES.map(t => ({ id: t.id, label: t.label, description: t.description, color: t.color })),
    roleSets: ROLE_SETS.map(s => ({ id: s.id, label: s.label, description: s.description, roles: s.roles })),
    items: ITEMS.map(i => ({ id: i.id, label: i.label, emoji: i.emoji, type: i.type, hint: i.hint })),
});

// ── 예전 방식 환영·퇴장 임베드(관리 템플릿을 한 번도 안 쓴 서버) ──
export interface MemberVars { mention: string; username: string; avatar?: string | null; server: string; memberCount: number }
export const fill = (s: string, v: MemberVars) => s
    .replace(/{user}/g, v.mention).replace(/{username}/g, v.username).replace(/{server}/g, v.server).replace(/{memberCount}/g, String(v.memberCount));
export const KO_WELCOME = '{user}님, {server}에 오신 걸 환영해요! {memberCount}번째 멤버예요.';
export const KO_LEAVE = '{username}님이 서버를 떠났어요.';
const oldText = (w: boolean, raw?: string) => (!raw || raw.startsWith('Welcome {user}!') || raw === '{user} has left the server.' ? (w ? KO_WELCOME : KO_LEAVE) : raw);

export function memberEmbed(kind: 'welcome' | 'leave', cfg: Partial<GuildConfig> | null, v: MemberVars) {
    const w = kind === 'welcome';
    const title = (w ? cfg?.welcomeTitle : cfg?.leaveTitle) || (w ? 'Welcome! 🎉' : '👋 멤버 퇴장');
    const color = (w ? cfg?.welcomeColor : cfg?.leaveColor) ?? (w ? 0x57F287 : 0xED4245);
    const footer = w ? cfg?.welcomeFooter : cfg?.leaveFooter;
    const e = new EmbedBuilder().setColor(color).setTitle(fill(title, v).slice(0, 256)).setDescription(fill(oldText(w, w ? cfg?.welcomeMessage : cfg?.leaveMessage), v).slice(0, 4000)).setTimestamp();
    if (v.avatar) e.setThumbnail(v.avatar);
    if (footer) e.setFooter({ text: fill(footer, v).slice(0, 200) });
    return e;
}

/** 지금 서버에서 쓰는 환영·퇴장 모양. '환영·퇴장' 화면이나 명령어로 바꾼 제목·내용·색·꼬리말이 늘 먼저예요. */
export function liveMemberDesign(kind: 'welcome' | 'leave', guildId: string, cfg: Partial<GuildConfig> | null): Design {
    const w = kind === 'welcome', saved = autoOf(guildId)[kind];
    const base: Design = saved?.design ?? { ...defaultDesign(kind, 'clean'), deco: 'none', title: w ? 'Welcome! 🎉' : '👋 멤버 퇴장', color: w ? '#57F287' : '#ED4245', footer: '' };
    const title = w ? cfg?.welcomeTitle : cfg?.leaveTitle, color = w ? cfg?.welcomeColor : cfg?.leaveColor, footer = w ? cfg?.welcomeFooter : cfg?.leaveFooter;
    return { ...base, title: title || base.title, body: oldText(w, w ? cfg?.welcomeMessage : cfg?.leaveMessage), color: color === undefined || color === null ? base.color : numHex(color), footer: footer ?? '' };
}

// ── 일이 생기면 보내는 글(환영·퇴장·DM·부스트) ──
export function memberVars(m: GuildMember | PartialGuildMember): Vars {
    return varsOf(m.guild, { mention: m.toString(), username: m.displayName || m.user?.username || '알 수 없는 멤버', avatar: m.user?.displayAvatarURL?.({ size: 256, extension: 'png' }) ?? null, userId: m.id, createdAt: m.user?.createdTimestamp });
}
async function reactAll(msg: Message | undefined, emojis: string[]) { for (const e of emojis) await msg?.react(e).catch(() => {}); }

export async function sendMemberMessage(kind: 'welcome' | 'leave', m: GuildMember | PartialGuildMember) {
    const cfg = await db.guild.findUnique({ where: { id: m.guild.id } });
    const channelId = kind === 'welcome' ? cfg?.welcomeChannelId : cfg?.leaveChannelId;
    const ch = channelId ? m.guild.channels.cache.get(channelId) as TextChannel | undefined : undefined;
    if (!ch) return;
    if (!autoOf(m.guild.id)[kind]) {
        // 관리 템플릿을 안 쓰는 서버는 예전 모양 그대로 보내요.
        await ch.send({ embeds: [memberEmbed(kind, cfg, { mention: m.toString(), username: m.user?.username ?? '알 수 없는 멤버', avatar: m.user?.displayAvatarURL(), server: m.guild.name, memberCount: m.guild.memberCount })] });
        return;
    }
    const d = liveMemberDesign(kind, m.guild.id, cfg);
    const msg = await ch.send(await buildMessage(kind, d, { guild: m.guild, vars: memberVars(m) }) as any);
    await reactAll(msg, d.reactions);
}
export async function sendWelcomeDm(m: GuildMember) {
    const a = autoOf(m.guild.id).dm;
    if (!a?.on || m.user.bot) return;
    await m.send(await buildMessage('dm', a.design, { guild: m.guild, vars: memberVars(m) }) as any).catch(() => { /* DM을 막아 둔 사람이에요 */ });
}
const boosted = new Map<string, number>();
/** 부스트 감사 글. 한 사람의 부스트가 두 가지 신호로 겹쳐 와도 한 번만 올려요. */
export async function sendBoostThanks(m: GuildMember, now = Date.now()) {
    const a = autoOf(m.guild.id).boost, key = `${m.guild.id}:${m.id}`;
    if (!a?.on || !a.channelId) return false;
    if (now - (boosted.get(key) ?? 0) < 60_000) return false;
    if (boosted.size > 500) for (const [k, t] of boosted) if (now - t > 60_000) boosted.delete(k);
    const ch = m.guild.channels.cache.get(a.channelId) as TextChannel | undefined;
    if (!ch) return false;
    boosted.set(key, now);
    const msg = await ch.send(await buildMessage('boost', a.design, { guild: m.guild, vars: memberVars(m) }) as any);
    await reactAll(msg, a.design.reactions);
    return true;
}
/** 부스트를 막 시작했나요? 예전 정보가 없는 멤버(partial)는 시작한 시각으로 판단해요. */
export function justBoosted(before: { partial?: boolean; premiumSinceTimestamp?: number | null }, after: { premiumSinceTimestamp?: number | null }, now = Date.now()) {
    const t = after.premiumSinceTimestamp;
    if (!t || (!before.partial && before.premiumSinceTimestamp === t)) return false;
    return now - t < 120_000;
}

// ── 채널 고르기 ──
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isText = (c: any): c is TextChannel => !!c && (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
export const NEW_CHANNEL = 'new', SAME_AS_WELCOME = 'welcome';
/** 이 글이 지금 쓰고 있는(또는 마지막으로 올린) 채널 번호. 채널이 지워졌어도 번호는 그대로 돌려줘요. */
function usedChannel(guildId: string, item: ItemId, cfg: GuildConfig | null): string | null {
    if (item === 'welcome') return cfg?.welcomeChannelId ?? null;
    if (item === 'leave') return cfg?.leaveChannelId ?? null;
    if (item === 'boost') return autoOf(guildId).boost?.channelId ?? null;
    return Object.values(postsOf(guildId)).filter(p => p.item === item).sort((a, b) => b.at - a.at)[0]?.channelId ?? null;
}
/** 이름을 보고 알맞은 채널을 추천해요. 없으면 새로 만들기를 권해요. */
export async function suggestChannels(guild: Guild): Promise<Record<ItemId, { value: string; why: string }>> {
    const cfg = await db.guild.findUnique({ where: { id: guild.id } });
    const chans = [...guild.channels.cache.values()].filter(isText), out = {} as Record<ItemId, { value: string; why: string }>;
    const alive = (id?: string | null) => (id && chans.some(c => c.id === id) ? id : null);
    for (const it of ITEMS) {
        if (it.id === 'dm') { out.dm = { value: '', why: '개인 메시지로 보내요' }; continue; }
        const now = alive(usedChannel(guild.id, it.id, cfg));
        if (now) { out[it.id] = { value: now, why: '지금 쓰고 있는 채널이에요' }; continue; }
        let hit: TextChannel | undefined;
        for (const n of it.channelNames) { hit = chans.find(c => norm(c.name).includes(norm(n))); if (hit) break; }
        out[it.id] = hit ? { value: hit.id, why: '이름이 비슷한 채널을 찾았어요' }
            : it.id === 'leave' ? { value: SAME_AS_WELCOME, why: '환영 메시지와 같은 채널에 보내요' }
            : { value: NEW_CHANNEL, why: `알맞은 채널이 없어요. 올리기 전에 #${it.newChannel} 채널을 새로 만들지 물어볼게요` };
    }
    return out;
}

async function meOf(guild: Guild) { return guild.members.me ?? await guild.members.fetchMe(); }
const NEED: [bigint, string][] = [[PermissionFlagsBits.ViewChannel, '채널 보기'], [PermissionFlagsBits.SendMessages, '메시지 보내기'], [PermissionFlagsBits.EmbedLinks, '링크 첨부'], [PermissionFlagsBits.AttachFiles, '파일 첨부'], [PermissionFlagsBits.AddReactions, '반응 추가하기'], [PermissionFlagsBits.ReadMessageHistory, '메시지 기록 보기']];
function needsOf(item: ItemId, d: Design) {
    const reacts = d.reactions.length > 0 || (item === 'roles' && d.panel === 'reaction');
    return NEED.filter(([, n]) => (n === '파일 첨부' ? d.image === 'card' || d.image === 'upload' : n === '반응 추가하기' || n === '메시지 기록 보기' ? reacts : true));
}

// ── 역할 계획 ──
const findRole = (guild: Guild, name: string) => guild.roles.cache.find(r => r.id !== guild.id && norm(r.name) !== '' && norm(r.name) === norm(name)) ?? null;
export interface RolePlan { emoji: string; name: string; desc: string; color: string; existingId: string | null; problem: string | null }
/** 고른 역할을 쓸 수 있는지 봐요. 이름이 같은 역할은 다시 쓰고(꾸밈 글자는 무시), 없으면 새로 만들어요. */
export function rolePlan(guild: Guild, roles: PanelRole[], actor: Actor): RolePlan[] {
    const used = new Set<string>();
    return roles.map(e => {
        const r = e.roleId ? guild.roles.cache.get(e.roleId) ?? findRole(guild, e.name) : findRole(guild, e.name);
        let problem: string | null = null;
        if (r) { try { checkRole(guild, r.id, actor, true); } catch (x) { problem = (x as Error).message; } if (!problem && used.has(r.id)) problem = '같은 역할이 두 번 들어 있어요.'; used.add(r.id); }
        return { emoji: e.emoji, name: r?.name ?? e.name, desc: e.desc, color: e.color, existingId: r?.id ?? null, problem };
    });
}

// ── 적용할 값 정리 ──
export interface ApplyItem { id: ItemId; channelId: string; design: Design; editId?: string }
export interface ApplyInput { theme: string; kind?: string; items: ApplyItem[] }
/** 웹·디스코드에서 온 값을 정리해요. items는 [{id, channelId, design, editId}] 또는 예전처럼 ['welcome', …]도 돼요. */
export function normalizeApply(input: any): ApplyInput {
    const theme = themeOf(String(input?.theme ?? ''));
    if (!theme) throw new TplError('테마를 골라 주세요.');
    const kind = kindOf(String(input?.kind ?? ''))?.id, roleSet = roleSetOf(input?.roleSet)?.id;
    const raw: any[] = Array.isArray(input?.items) ? input.items : ['welcome', 'leave', 'rules', 'roles'];
    const items: ApplyItem[] = [];
    for (const r of raw) {
        const id = typeof r === 'string' ? r : r?.id;
        if (!isItem(id) || items.some(x => x.id === id)) continue;
        const ch = String((typeof r === 'object' ? r.channelId : undefined) ?? input?.channels?.[id] ?? '');
        items.push({
            id, channelId: /^\d{5,25}$/.test(ch) || ch === NEW_CHANNEL || (ch === SAME_AS_WELCOME && id === 'leave') ? ch : '',
            design: normalizeDesign(id, typeof r === 'object' ? r.design : undefined, defaultDesign(id, theme.id, kind, roleSet)),
            ...(typeof r === 'object' && /^\d{5,25}$/.test(String(r.editId ?? '')) ? { editId: String(r.editId) } : {}),
        });
    }
    if (!items.length) throw new TplError('적용할 항목을 하나 이상 골라 주세요.');
    return { theme: theme.id, kind, items };
}

export interface CheckRow { id: ItemId; level: 'ok' | 'warn' | 'bad'; text: string }
/** 적용하기 전에 막히는 것이 없는지 봐요. bad가 하나라도 있으면 적용하지 않아요. */
export async function checkApply(guild: Guild, o: ApplyInput, actor: Actor): Promise<CheckRow[]> {
    const bot = await meOf(guild), cfg = await db.guild.findUnique({ where: { id: guild.id } }), rows: CheckRow[] = [];
    const add = (id: ItemId, level: CheckRow['level'], text: string) => rows.push({ id, level, text });
    for (const it of o.items) {
        const info = itemInfo(it.id), before = rows.length;
        try { checkReady(it.id, it.design); } catch (e) { add(it.id, 'bad', (e as Error).message); }
        if (it.id !== 'dm') {
            const c = resolveChannel(guild, o, it, cfg);
            if (it.editId && !postsOf(guild.id)[it.editId]) add(it.id, 'bad', '고칠 글을 찾지 못했어요. 새로 올리기를 골라 주세요.');
            else if (c === NEW_CHANNEL) { if (!bot.permissions.has(PermissionFlagsBits.ManageChannels)) add(it.id, 'bad', `채널을 새로 만들려면 봇에 '채널 관리' 권한이 필요해요. 채널을 직접 골라도 돼요.`); }
            else if (!c) add(it.id, 'bad', `${info.label}을(를) 보낼 채널을 골라 주세요.`);
            else {
                const perms = c.permissionsFor(bot), miss = needsOf(it.id, it.design).filter(([p]) => !perms?.has(p)).map(([, n]) => n);
                if (miss.length) add(it.id, 'bad', `#${c.name} 채널에서 봇에게 '${miss.join(', ')}' 권한을 켜 주세요.`);
            }
        }
        if (it.id === 'roles') {
            const plan = rolePlan(guild, it.design.roles, actor);
            if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) add(it.id, 'bad', `봇에 '역할 관리' 권한이 필요해요.`);
            else if (plan.length && plan.every(p => p.problem)) add(it.id, 'bad', `줄 수 있는 역할이 없어요. ${plan[0].problem}`);
            else for (const p of plan) if (p.problem) add(it.id, 'warn', `${p.name} 역할은 빼고 올려요. ${p.problem}`);
        }
        if (rows.length === before) add(it.id, 'ok', '바로 적용할 수 있어요.');
    }
    return rows;
}
function resolveChannel(guild: Guild, o: ApplyInput, it: ApplyItem, cfg: GuildConfig | null): TextChannel | typeof NEW_CHANNEL | null {
    if (it.editId) { const p = postsOf(guild.id)[it.editId], c = p && guild.channels.cache.get(p.channelId); return isText(c) ? c : null; }
    let v = it.channelId;
    if (it.id === 'leave' && (v === SAME_AS_WELCOME || (!v && !cfg?.leaveChannelId))) { const w = o.items.find(x => x.id === 'welcome'); v = w?.channelId || cfg?.welcomeChannelId || ''; }
    if (!v && it.id === 'welcome') v = cfg?.welcomeChannelId ?? '';
    if (!v && it.id === 'leave') v = cfg?.leaveChannelId ?? '';
    if (!v && it.id === 'boost') v = autoOf(guild.id).boost?.channelId ?? '';
    if (v === NEW_CHANNEL) return NEW_CHANNEL;
    const c = v ? guild.channels.cache.get(v) : null;
    return isText(c) ? c : null;
}

export interface MissingChannel { id: ItemId; name: string; deleted: boolean }
/** 올릴 채널이 없는 글을 찾아요. 화면과 명령어가 이걸 보고 새로 만들지 물어봐요. blocked는 봇이 채널을 만들 수 없는 까닭이에요. */
export async function missingChannels(guild: Guild, o: ApplyInput): Promise<{ missing: MissingChannel[]; blocked: string | null }> {
    const cfg = await db.guild.findUnique({ where: { id: guild.id } }), missing: MissingChannel[] = [], gone = (id?: string | null) => !!id && /^\d+$/.test(id) && !guild.channels.cache.has(id);
    for (const it of o.items) {
        if (it.id === 'dm') continue;
        // 고칠 글의 기록이 없는 것은 채널 문제가 아니라서 적용 전 확인에서 알려 줘요.
        const post = it.editId ? postsOf(guild.id)[it.editId] : null;
        if (it.editId && !post) continue;
        // 환영과 같은 채널을 쓰는 퇴장은 환영 채널만 물어보면 돼요.
        if (it.id === 'leave' && (it.channelId === SAME_AS_WELCOME || (!it.channelId && !cfg?.leaveChannelId)) && o.items.some(x => x.id === 'welcome')) continue;
        const c = resolveChannel(guild, o, it, cfg), name = itemInfo(it.id).newChannel;
        if (c && c !== NEW_CHANNEL) continue;
        // 만들 채널과 이름이 같은 채널이 있으면 그 채널을 그대로 써요.
        if (c === NEW_CHANNEL && guild.channels.cache.some(x => isText(x) && x.name === name)) continue;
        missing.push({ id: it.id, name, deleted: gone(post?.channelId ?? it.channelId) || gone(usedChannel(guild.id, it.id, cfg)) });
    }
    const can = !missing.length || (await meOf(guild)).permissions.has(PermissionFlagsBits.ManageChannels);
    return { missing, blocked: can ? null : "봇에 '채널 관리' 권한이 없어서 채널을 새로 만들 수 없어요. 봇 역할에 권한을 켜거나, 있는 채널을 골라 주세요." };
}

// ── 미리보기 ──
export interface Sample { mention: string; username: string; avatar?: string | null; userId?: string; createdAt?: number }
export async function previewItem(guild: Guild, item: ItemId, design: Design, sample: Sample, actor: Actor, variant = 0) {
    const plan = item === 'roles' ? rolePlan(guild, design.roles, actor) : undefined;
    const roles: RoleView[] | undefined = plan?.map((p, n) => ({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: p.existingId ?? `new${n}` }));
    const m = await buildMessage(item, design, { guild, vars: varsOf(guild, sample), roles, roleText: r => `**@${r.name}**`, preview: true, variant });
    return { id: item, content: m.content ?? '', embed: m.embeds[0]?.toJSON() ?? null, components: m.components.map(r => r.toJSON()), reactions: item === 'roles' && design.panel === 'reaction' ? design.roles.map(r => r.emoji) : design.reactions, roles: plan };
}
/** 여러 항목을 한 번에 미리 봐요(디스코드 명령어용). */
export async function preview(guild: Guild, input: any, sample: Sample, actor: Actor = { id: '', member: null }) {
    const o = normalizeApply(input), cfg = await db.guild.findUnique({ where: { id: guild.id } }), out = [];
    for (const it of o.items) {
        const c = it.id === 'dm' ? null : resolveChannel(guild, o, it, cfg);
        out.push({ ...(await previewItem(guild, it.id, it.design, sample, actor)), label: itemInfo(it.id).label, channelId: c === NEW_CHANNEL ? NEW_CHANNEL : c?.id ?? null });
    }
    return { theme: { id: o.theme, label: themeLabel(o.theme) }, items: out };
}

/** 내 DM으로 시험 삼아 보내 봐요. 채널에는 아무것도 올리지 않아요. */
export async function sendTest(member: GuildMember, item: ItemId, design: Design) {
    checkReady(item, design);
    const roles = item === 'roles' ? rolePlan(member.guild, design.roles, { id: member.id, member }).map((p, n) => ({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: p.existingId ?? `new${n}` })) : undefined;
    const m = await buildMessage(item, design, { guild: member.guild, vars: memberVars(member), roles, roleText: r => `**@${r.name}**` });
    try { const sent = await member.send(m as any); await reactAll(sent, item === 'roles' && design.panel === 'reaction' ? design.roles.map(r => r.emoji) : design.reactions); }
    catch { throw new TplError('DM을 보내지 못했어요. 서버 이름을 눌러 개인정보 보호 설정에서 다이렉트 메시지를 켜 주세요.'); }
}

// ── 적용 ──
export interface ApplyResult { theme: string; done: { text: string; url?: string }[]; warnings: string[] }
const busy = new Set<string>();
async function locked<R>(guildId: string, fn: () => Promise<R>): Promise<R> {
    if (busy.has(guildId)) throw new TplError('다른 관리 템플릿 작업이 아직 끝나지 않았어요. 잠시 뒤 다시 해 주세요.', 409);
    busy.add(guildId);
    try { return await fn(); } finally { busy.delete(guildId); }
}
const DB_KEYS: DbKeys[] = ['welcomeChannelId', 'welcomeMessage', 'welcomeTitle', 'welcomeColor', 'welcomeFooter', 'welcomeTheme', 'leaveChannelId', 'leaveMessage', 'leaveTitle', 'leaveColor', 'leaveFooter', 'leaveTheme'];
const msgUrl = (g: string, c: string, m?: string) => `https://discord.com/channels/${g}/${c}${m ? '/' + m : ''}`;
const emojiKey = (e: string) => /^<a?:\w+:(\d+)>$/.exec(e)?.[1] ?? e;

async function createChannel(guild: Guild, item: ItemId) {
    const info = itemInfo(item), same = guild.channels.cache.find(c => isText(c) && c.name === info.newChannel);
    if (same) return { ch: same as TextChannel, made: false };
    const bot = await meOf(guild), quiet = ['rules', 'roles', 'guide', 'faq', 'notice'].includes(item);
    const ch = await guild.channels.create({
        name: info.newChannel, type: ChannelType.GuildText, reason: '관리 템플릿 채널 자동 생성',
        // 안내 글만 두는 채널은 멤버가 글을 쓰지 못하게 해요. 읽기는 서버 기본 설정을 따라가요.
        ...(quiet ? { permissionOverwrites: [{ id: guild.id, deny: [PermissionFlagsBits.SendMessages] }, { id: bot.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles] }] } : {}),
    }).catch(() => { throw new TplError(`#${info.newChannel} 채널을 만들지 못했어요. 봇의 '채널 관리' 권한을 확인하거나 채널을 직접 골라 주세요.`, 403); });
    return { ch: ch as TextChannel, made: true };
}

/** 역할을 준비해요(없으면 만들고, 줄 수 없는 것은 빼요). */
async function prepareRoles(guild: Guild, d: Design, actor: Actor, created: string[], warnings: string[]): Promise<RoleView[]> {
    const out: RoleView[] = [];
    for (const p of rolePlan(guild, d.roles, actor)) {
        if (p.problem) { warnings.push(`${p.name} 역할은 뺐어요. ${p.problem}`); continue; }
        let role: Role | null = p.existingId ? guild.roles.cache.get(p.existingId) ?? null : null;
        if (!role) {
            try { role = await guild.roles.create({ name: p.name, permissions: [], ...(p.color ? { colors: { primaryColor: hexNum(p.color) } } : {}), mentionable: false, reason: '관리 템플릿 역할 자동 생성' }); created.push(role.id); }
            catch { warnings.push(`${p.name} 역할을 만들지 못했어요.`); continue; }
        }
        out.push({ emoji: p.emoji, name: p.name, desc: p.desc, roleId: role.id });
    }
    return out;
}
/** 올린(또는 고친) 글에 반응을 달고 역할 연결을 새로 맞춰요. */
async function wireMessage(guild: Guild, item: ItemId, d: Design, msg: Message, channelId: string, roles: RoleView[], warnings: string[]): Promise<Panel | undefined> {
    if (item !== 'roles') { for (const e of d.reactions) await msg.react(e).catch(() => warnings.push(`${e} 반응을 달지 못했어요.`)); return undefined; }
    await db.reactionRole.deleteMany({ where: { messageId: msg.id } });
    const panel: Panel = { style: d.panel, single: d.single, roles: [] };
    for (const r of roles) {
        let key = emojiKey(r.emoji);
        if (d.panel === 'reaction') {
            try { const x = await msg.react(r.emoji); key = x?.emoji?.id ?? x?.emoji?.name ?? key; } catch { warnings.push(`${r.emoji} 반응을 달지 못했어요.`); continue; }
            await db.reactionRole.create({ data: { guildId: guild.id, messageId: msg.id, channelId, emoji: key, roleId: r.roleId } });
        }
        panel.roles.push({ key, emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.roleId });
    }
    return panel;
}
async function editMessage(guild: Guild, messageId: string, channelId: string, item: ItemId, d: Design, roles: RoleView[], hadReactions: boolean, warnings: string[]) {
    const ch = guild.channels.cache.get(channelId) as TextChannel | undefined;
    const msg = await ch?.messages.fetch(messageId).catch(() => null);
    if (!msg) throw new TplError('고칠 글이 디스코드에서 지워졌어요. 새로 올려 주세요.', 404);
    const built = await buildMessage(item, d, { guild, vars: varsOf(guild), roles });
    await msg.edit({ ...built, content: built.content ?? '', attachments: [] } as any);
    if (hadReactions || d.reactions.length) await msg.reactions?.removeAll().catch(() => {});
    return wireMessage(guild, item, d, msg, channelId, roles, warnings);
}
const usesReactions = (p: Post) => p.design.reactions.length > 0 || p.panel?.style === 'reaction';

/** 고른 항목을 적용해요. 먼저 모두 확인하고, 하나라도 안 되면 아무것도 바꾸지 않아요. */
export async function applyTemplate(guild: Guild, input: any, by?: string, member: GuildMember | null = null): Promise<ApplyResult> {
    const o = normalizeApply(input), actor: Actor = { id: by ?? '', member };
    return locked(guild.id, async () => {
        const rows = await checkApply(guild, o, actor), bad = rows.filter(r => r.level === 'bad');
        if (bad.length) throw new TplError(bad.map(r => (o.items.length > 1 ? `${itemInfo(r.id).label}: ${r.text}` : r.text)).join('\n'));
        const cfg = await db.guild.findUnique({ where: { id: guild.id } }), data = read(guild.id), now = Date.now();
        const rec: ApplyRecord = { at: now, by, theme: o.theme, items: o.items.map(i => i.id), before: {}, beforeAuto: {}, messages: [], edits: [], createdRoles: [], createdChannels: [] };
        for (const k of DB_KEYS) (rec.before as any)[k] = (cfg as any)?.[k];
        const done: ApplyResult['done'] = [], warnings: string[] = [], made = new Map<string, TextChannel>();
        const newPosts: Record<string, Post> = {}, newAuto: Partial<Record<ItemId, AutoItem>> = {};
        try {
            // 환영과 퇴장이 같은 새 채널을 쓰면 하나만 만들어요.
            const channelOf = async (it: ApplyItem) => {
                const c = resolveChannel(guild, o, it, cfg);
                if (c !== NEW_CHANNEL) return c!;
                const key = it.id === 'leave' && it.channelId !== NEW_CHANNEL ? 'welcome' : it.id;
                if (!made.has(key)) { const r = await createChannel(guild, key as ItemId); made.set(key, r.ch); if (r.made) { rec.createdChannels.push(r.ch.id); done.push({ text: `#${r.ch.name} 채널을 만들었어요`, url: msgUrl(guild.id, r.ch.id) }); } }
                return made.get(key)!;
            };
            for (const it of o.items) {
                const info = itemInfo(it.id), d = it.design;
                if (isAuto(it.id)) {
                    const ch = it.id === 'dm' ? null : await channelOf(it);
                    rec.beforeAuto[it.id] = data.auto[it.id] ?? null;
                    newAuto[it.id] = { on: true, channelId: ch?.id ?? null, design: d, theme: o.theme, at: now };
                    if (it.id === 'welcome' || it.id === 'leave') {
                        const w = it.id === 'welcome', patch: any = {};
                        patch[w ? 'welcomeChannelId' : 'leaveChannelId'] = ch!.id; patch[w ? 'welcomeMessage' : 'leaveMessage'] = d.body; patch[w ? 'welcomeTitle' : 'leaveTitle'] = d.title;
                        patch[w ? 'welcomeColor' : 'leaveColor'] = hexNum(d.color); patch[w ? 'welcomeFooter' : 'leaveFooter'] = d.footer; patch[w ? 'welcomeTheme' : 'leaveTheme'] = o.theme;
                        await db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
                    }
                    done.push(ch ? { text: `${info.label} → #${ch.name}`, url: msgUrl(guild.id, ch.id) } : { text: `${info.label} → 새 멤버의 개인 메시지` });
                    continue;
                }
                const roles = it.id === 'roles' ? await prepareRoles(guild, d, actor, rec.createdRoles, warnings) : [];
                if (it.id === 'roles' && !roles.length) { warnings.push('줄 수 있는 역할이 없어서 역할 받기 글은 올리지 않았어요.'); continue; }
                if (it.editId) {
                    const old = data.posts[it.editId];
                    rec.edits.push({ messageId: it.editId, before: old });
                    const panel = await editMessage(guild, it.editId, old.channelId, it.id, d, roles, usesReactions(old), warnings);
                    newPosts[it.editId] = { ...old, theme: o.theme, design: d, at: now, by, panel };
                    done.push({ text: `${info.label} 글을 고쳤어요`, url: msgUrl(guild.id, old.channelId, it.editId) });
                } else {
                    const ch = await channelOf(it), m = await ch.send(await buildMessage(it.id, d, { guild, vars: varsOf(guild), roles }) as any);
                    rec.messages.push({ channelId: ch.id, messageId: m.id });
                    newPosts[m.id] = { item: it.id, channelId: ch.id, theme: o.theme, design: d, at: now, by };
                    newPosts[m.id].panel = await wireMessage(guild, it.id, d, m, ch.id, roles, warnings);
                    done.push({ text: `${info.label} → #${ch.name}`, url: msgUrl(guild.id, ch.id, m.id) });
                }
            }
        } finally {
            write(guild.id, s => {
                // 채널이 지워져서 새 채널에 다시 올린 글은 예전 기록을 치워요.
                const again = new Set(Object.entries(newPosts).filter(([id]) => !s.posts[id]).map(([, p]) => p.item));
                for (const [id, p] of Object.entries(s.posts)) if (again.has(p.item) && !guild.channels.cache.has(p.channelId)) delete s.posts[id];
                Object.assign(s.auto, newAuto); Object.assign(s.posts, newPosts);
                s.history = [...s.history, rec].slice(-HISTORY_MAX);
                // 오래된 글 기록부터 정리하되, 역할 받기는 버튼이 멈추지 않게 남겨요.
                const extra = Object.entries(s.posts).filter(([, p]) => !p.panel).sort((a, b) => a[1].at - b[1].at);
                while (Object.keys(s.posts).length > POSTS_MAX && extra.length) delete s.posts[extra.shift()![0]];
            });
        }
        return { theme: themeLabel(o.theme), done, warnings };
    });
}

/** 마지막 적용을 되돌려요: 설정은 전으로, 올린 글·새 역할·빈 새 채널은 지우고, 고친 글은 고치기 전으로 돌려요. */
export async function undoTemplate(guild: Guild) {
    return locked(guild.id, async () => {
        const rec = lastApply(guild.id);
        if (!rec) throw new TplError('되돌릴 관리 템플릿 기록이 없어요.');
        const done: string[] = [], warnings: string[] = [], posts = postsOf(guild.id), restored: Record<string, Post> = {};
        const autos = rec.items.filter(isAuto);
        if (rec.items.includes('welcome') || rec.items.includes('leave')) {
            const patch: any = {};
            for (const k of DB_KEYS) if (rec.items.includes(k.startsWith('welcome') ? 'welcome' : 'leave')) patch[k] = (rec.before as any)[k];
            await db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
        }
        if (autos.length) done.push(`${autos.map(i => itemInfo(i).label).join(', ')} 설정을 전으로 돌렸어요`);
        for (const e of rec.edits) {
            const roles = (e.before.panel?.roles ?? []).filter(r => guild.roles.cache.has(r.roleId)).map(r => ({ emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.roleId }));
            try {
                const cur = posts[e.messageId];
                restored[e.messageId] = { ...e.before, panel: await editMessage(guild, e.messageId, e.before.channelId, e.before.item, e.before.design, roles, cur ? usesReactions(cur) : true, warnings) };
                done.push(`${itemInfo(e.before.item).label} 글을 고치기 전으로 돌렸어요`);
            } catch (x) { warnings.push(`${itemInfo(e.before.item).label}: ${whyFailed(x)}`); }
        }
        for (const m of rec.messages) {
            await db.reactionRole.deleteMany({ where: { messageId: m.messageId } });
            try { quietDelete(m.messageId); await (guild.channels.cache.get(m.channelId) as TextChannel | undefined)?.messages.delete(m.messageId); } catch { /* 이미 지워졌으면 넘어가요 */ }
        }
        if (rec.messages.length) done.push(`올린 글 ${rec.messages.length}개를 지웠어요`);
        // 다른 역할 받기 글에서도 쓰는 역할은 남겨요.
        const gone = new Set(rec.messages.map(m => m.messageId)), inUse = new Set(Object.entries({ ...posts, ...restored }).filter(([id]) => !gone.has(id)).flatMap(([, p]) => p.panel?.roles.map(r => r.roleId) ?? []));
        let n = 0;
        for (const id of rec.createdRoles) { if (inUse.has(id)) continue; const r = guild.roles.cache.get(id); if (r) try { await r.delete('관리 템플릿 되돌리기'); n++; } catch { warnings.push(`${r.name} 역할을 지우지 못했어요.`); } }
        if (n) done.push(`새로 만든 역할 ${n}개를 지웠어요`);
        for (const id of rec.createdChannels) {
            const c = guild.channels.cache.get(id) as TextChannel | undefined; if (!c) continue;
            const talk = await c.messages.fetch({ limit: 20 }).then(ms => [...ms.values()].some(m => !m.author.bot)).catch(() => true);
            if (talk) { warnings.push(`#${c.name} 채널에는 멤버가 쓴 글이 있어서 남겨 뒀어요.`); continue; }
            try { await c.delete('관리 템플릿 되돌리기'); done.push(`새로 만든 #${c.name} 채널을 지웠어요`); } catch { warnings.push(`#${c.name} 채널을 지우지 못했어요.`); }
        }
        write(guild.id, s => {
            for (const i of autos) { const b = rec.beforeAuto[i]; if (b) s.auto[i] = b; else delete s.auto[i]; }
            for (const id of gone) delete s.posts[id];
            Object.assign(s.posts, restored);
            s.history = s.history.filter(h => h.at !== rec.at);
        });
        return { done, warnings };
    });
}

/** 올린 글 하나를 지워요. */
export async function removePost(guild: Guild, messageId: string) {
    const p = postsOf(guild.id)[messageId];
    if (!p) throw new TplError('올린 글을 찾지 못했어요.', 404);
    await db.reactionRole.deleteMany({ where: { messageId } });
    try { quietDelete(messageId); await (guild.channels.cache.get(p.channelId) as TextChannel | undefined)?.messages.delete(messageId); } catch { /* 이미 지워졌으면 기록만 지워요 */ }
    write(guild.id, s => { delete s.posts[messageId]; });
}

/** 자동으로 보내는 항목을 잠깐 끄거나 다시 켜요. 내용은 그대로 남아요. */
export async function toggleAuto(guild: Guild, item: ItemId, on: boolean) {
    if (!isAuto(item)) throw new TplError('켜고 끌 수 있는 항목이 아니에요.');
    const cfg = await db.guild.findUnique({ where: { id: guild.id } }), a = autoOf(guild.id)[item];
    const target = item === 'dm' ? null : usedChannel(guild.id, item, cfg) ?? a?.channelId;
    if (on && target && !guild.channels.cache.has(target)) throw new TplError("보내던 채널이 지워졌어요. '고치기'에서 '적용하기'를 누르면 새로 만들지 물어봐요.");
    if (item === 'welcome' || item === 'leave') {
        const key = item === 'welcome' ? 'welcomeChannelId' as const : 'leaveChannelId' as const, now = cfg?.[key];
        if (on && !now && !a?.channelId) throw new TplError('먼저 내용을 적용해 주세요.');
        if (!a && !on && now) write(guild.id, s => { s.auto[item] = { on, channelId: now, design: liveMemberDesign(item, guild.id, cfg), theme: 'clean', at: Date.now() }; });
        else if (a) write(guild.id, s => { s.auto[item] = { ...a, on, channelId: on ? a.channelId : now ?? a.channelId }; });
        const patch = { [key]: on ? now ?? a!.channelId! : undefined };
        await db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
        return;
    }
    if (!a) throw new TplError('먼저 내용을 적용해 주세요.');
    write(guild.id, s => { s.auto[item] = { ...a, on }; });
}

// ── 역할 받기 버튼·목록 ──
export function panelOf(guildId: string, messageId: string) { return postsOf(guildId)[messageId]?.panel; }
/** 버튼·목록으로 역할을 주고 빼요. 고른 뒤에 바뀐 것을 글로 돌려줘요. */
export async function changePanelRoles(member: GuildMember, panel: Panel, pick: { toggle: string } | { set: string[] } | { add: string[] }) {
    const guild = member.guild, ids = panel.roles.map(r => r.roleId), has = (id: string) => member.roles.cache.has(id);
    let want: Set<string>;
    if ('toggle' in pick) {
        if (!ids.includes(pick.toggle)) throw new TplError('이 글에 없는 역할이에요.');
        const on = !has(pick.toggle);
        want = new Set(panel.single ? (on ? [pick.toggle] : ids.filter(i => has(i) && i !== pick.toggle)) : [...ids.filter(i => has(i) && i !== pick.toggle), ...(on ? [pick.toggle] : [])]);
    } else if ('add' in pick) {
        const plus = pick.add.filter(i => ids.includes(i)).slice(0, panel.single ? 1 : undefined);
        want = new Set(panel.single && plus.length ? plus : [...ids.filter(has), ...plus]);
    } else want = new Set(pick.set.filter(i => ids.includes(i)).slice(0, panel.single ? 1 : undefined));
    const added: string[] = [], removed: string[] = [], failed: string[] = [];
    for (const r of panel.roles) {
        const role = guild.roles.cache.get(r.roleId);
        if (!role) { if (want.has(r.roleId)) failed.push(r.name); continue; }
        if (want.has(role.id) === has(role.id)) continue;
        // 패널을 올린 뒤에 관리 권한이 생긴 역할은 주지 않아요.
        try { if (want.has(role.id)) { checkRole(guild, role.id, { id: '', member: null }, true); await member.roles.add(role, '역할 받기'); added.push(role.name); } else { await member.roles.remove(role, '역할 받기'); removed.push(role.name); } }
        catch { failed.push(role.name); }
    }
    return { added, removed, failed };
}
/** 이모지 반응 방식에서 '하나만 고르기'면 다른 역할과 반응을 빼요. */
export async function enforceSingle(member: GuildMember, message: { id: string; reactions?: any }, roleId: string) {
    const panel = panelOf(member.guild.id, message.id);
    if (!panel?.single || panel.style !== 'reaction') return;
    for (const r of panel.roles) {
        if (r.roleId === roleId) continue;
        if (member.roles.cache.has(r.roleId)) await member.roles.remove(r.roleId, '역할 받기: 하나만 고르기').catch(() => {});
        await message.reactions?.cache?.get(r.key)?.users.remove(member.id).catch(() => {});
    }
}

// ── 작업본과 내 템플릿 ──
const DRAFT_BYTES = 200_000;
/** 적던 내용을 저장해요. 다시 들어오면 이어서 고칠 수 있어요. 잘못된 칸이 있는 항목은 마지막으로 멀쩡했던 내용을 남겨요. */
export function saveDraft(guildId: string, userId: string, input: any) {
    const theme = themeOf(String(input?.theme ?? ''))?.id ?? 'lavender', kind = kindOf(String(input?.kind ?? ''))?.id, old = draftOf(guildId, userId);
    const items: Draft['items'] = {}, skipped: ItemId[] = [];
    for (const { id } of ITEMS) {
        const r = input?.items?.[id]; if (!r || typeof r !== 'object') { if (old?.items[id]) items[id] = old.items[id]; continue; }
        let design = old?.items[id]?.design ?? defaultDesign(id, theme, kind);
        try { design = normalizeDesign(id, r.design, design); } catch { skipped.push(id); }
        items[id] = { on: !!r.on, channelId: typeof r.channelId === 'string' && /^(\d{5,25}|new|welcome)$/.test(r.channelId) ? r.channelId : '', design, touched: !!r.touched };
    }
    const d: Draft = { theme, kind, items, at: Date.now() };
    if (JSON.stringify(d).length > DRAFT_BYTES) throw new TplError('내용이 너무 많아서 저장하지 못했어요.');
    write(guildId, s => {
        s.drafts[userId] = d;
        const ids = Object.keys(s.drafts).sort((a, b) => s.drafts[a].at - s.drafts[b].at);
        while (ids.length > DRAFTS_MAX) delete s.drafts[ids.shift()!];
    });
    return { at: d.at, skipped };
}
export function clearDraft(guildId: string, userId: string) { write(guildId, s => { delete s.drafts[userId]; }); }

function packDesigns(input: any, theme: string, kind?: string) {
    const items: SavedTemplate['items'] = {}, on: ItemId[] = [];
    for (const { id } of ITEMS) { const r = input?.items?.[id]; if (!r) continue; items[id] = normalizeDesign(id, r.design, defaultDesign(id, theme, kind)); if (r.on) on.push(id); }
    if (!Object.keys(items).length) throw new TplError('저장할 내용이 없어요.');
    return { items, on };
}
export function saveTemplate(guildId: string, input: any, by?: string): SavedTemplate {
    const name = cleanText(input?.name, 40, '템플릿 이름').replace(/\s+/g, ' ').trim();
    if (!name) throw new TplError('템플릿 이름을 적어 주세요.');
    const theme = themeOf(String(input?.theme ?? ''))?.id ?? 'lavender', kind = kindOf(String(input?.kind ?? ''))?.id, packed = packDesigns(input, theme, kind);
    return write(guildId, s => {
        const same = s.saved.find(x => x.name === name);
        if (!same && s.saved.length >= SAVED_MAX) throw new TplError(`내 템플릿은 서버마다 ${SAVED_MAX}개까지 저장할 수 있어요.`);
        const t: SavedTemplate = { id: same?.id ?? shortId(), name, theme, kind, ...packed, at: Date.now(), by };
        s.saved = [t, ...s.saved.filter(x => x.id !== t.id)];
        return t;
    });
}
export function deleteTemplate(guildId: string, id: string) { write(guildId, s => { const n = s.saved.findIndex(x => x.id === id); if (n < 0) throw new TplError('내 템플릿을 찾지 못했어요.', 404); s.saved.splice(n, 1); }); }
export function renameTemplate(guildId: string, id: string, raw: unknown) {
    const name = cleanText(raw, 40, '템플릿 이름').replace(/\s+/g, ' ').trim(); if (!name) throw new TplError('템플릿 이름을 적어 주세요.');
    write(guildId, s => { const t = s.saved.find(x => x.id === id); if (!t) throw new TplError('내 템플릿을 찾지 못했어요.', 404); if (s.saved.some(x => x.id !== id && x.name === name)) throw new TplError('같은 이름의 템플릿이 있어요.'); t.name = name; });
}

// 공유 코드: 다른 서버에서도 쓸 수 있게 글자로 바꿔요. 채널·역할 번호와 직접 올린 그림은 빼요.
const CODE = 'MT1.';
const shareable = (d: Design): Design => ({ ...d, roles: d.roles.map(r => ({ ...r, roleId: '' })), buttons: d.buttons.map(b => (b.type === 'channel' ? { ...b, value: '' } : b)), imageId: '', image: d.image === 'upload' ? 'none' : d.image });
export function exportTemplate(guildId: string, id: string) {
    const t = savedOf(guildId).find(x => x.id === id); if (!t) throw new TplError('내 템플릿을 찾지 못했어요.', 404);
    const items = Object.fromEntries(Object.entries(t.items).map(([k, d]) => [k, shareable(d!)]));
    return CODE + zlib.deflateRawSync(Buffer.from(JSON.stringify({ n: t.name, t: t.theme, k: t.kind, o: t.on, i: items }))).toString('base64url');
}
export function importTemplate(guildId: string, code: unknown, by?: string) {
    const s = String(code ?? '').replace(/\s+/g, '');
    if (!s.startsWith(CODE) || s.length > 60_000) throw new TplError('공유 코드가 맞는지 확인해 주세요. MT1. 으로 시작해요.');
    let v: any;
    try { v = JSON.parse(zlib.inflateRawSync(Buffer.from(s.slice(CODE.length), 'base64url'), { maxOutputLength: 400_000 }).toString('utf8')); } catch { throw new TplError('공유 코드를 읽지 못했어요. 처음부터 끝까지 복사했는지 확인해 주세요.'); }
    const items: any = {};
    for (const [k, d] of Object.entries(v?.i ?? {})) if (isItem(k)) items[k] = { on: Array.isArray(v.o) && v.o.includes(k), design: shareable(normalizeDesign(k, d, defaultDesign(k, String(v.t ?? 'lavender')))) };
    let name = [...String(v?.n || '가져온 템플릿')].slice(0, 34).join('');
    const names = new Set(savedOf(guildId).map(x => x.name)); if (names.has(name)) { let n = 2; while (names.has(`${name} (${n})`)) n++; name = `${name} (${n})`; }
    return saveTemplate(guildId, { name, theme: v.t, kind: v.k, items }, by);
}

// ── 화면에 보여 줄 값 ──
export function lastSummary(guildId: string) {
    const r = lastApply(guildId); if (!r) return null;
    return { at: r.at, by: r.by ?? null, theme: themeLabel(r.theme), items: r.items, messages: r.messages.length, edits: r.edits.length, createdRoles: r.createdRoles.length, createdChannels: r.createdChannels.length };
}
/** 지금 서버에서 쓰고 있는 것: 자동으로 보내는 글과 채널에 올린 글 */
export async function currentUse(guild: Guild) {
    const cfg = await db.guild.findUnique({ where: { id: guild.id } }), auto = autoOf(guild.id);
    const row = (id: ItemId, on: boolean, channelId: string | null | undefined, design: Design | null, theme?: string) => ({ id, on, channelId: channelId ?? null, theme: theme ? themeLabel(theme) : null, themeId: theme ?? null, title: design ? fillText(design.title, varsOf(guild, { mention: '새 멤버', username: '새 멤버' }), true) : '', design, at: auto[id]?.at ?? 0 });
    return {
        auto: [
            row('welcome', !!cfg?.welcomeChannelId, cfg?.welcomeChannelId ?? auto.welcome?.channelId, cfg?.welcomeChannelId || auto.welcome ? liveMemberDesign('welcome', guild.id, cfg) : null, cfg?.welcomeTheme),
            row('leave', !!cfg?.leaveChannelId, cfg?.leaveChannelId ?? auto.leave?.channelId, cfg?.leaveChannelId || auto.leave ? liveMemberDesign('leave', guild.id, cfg) : null, cfg?.leaveTheme),
            row('dm', !!auto.dm?.on, null, auto.dm?.design ?? null, auto.dm?.theme), row('boost', !!auto.boost?.on, auto.boost?.channelId, auto.boost?.design ?? null, auto.boost?.theme),
        ],
        posts: Object.entries(postsOf(guild.id)).map(([messageId, p]) => ({ messageId, item: p.item, channelId: p.channelId, theme: themeLabel(p.theme), themeId: p.theme, title: fillText(p.design.title, varsOf(guild), true), at: p.at, by: p.by ?? null, design: p.design, url: msgUrl(guild.id, p.channelId, messageId) })).sort((a, b) => b.at - a.at),
    };
}
