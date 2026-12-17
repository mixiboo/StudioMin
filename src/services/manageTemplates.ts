import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type Role, type TextChannel } from 'discord.js';
import { db } from './database';
import type { Guild as GuildConfig } from './database';
import { quietDelete } from './serverLog';

// 서버 관리 템플릿: 환영·퇴장 메시지, 규칙 안내, 반응 역할 패널을 테마 하나로 한 번에(또는 하나씩) 맞춰요.
// 디스코드 /관리템플릿 명령어와 웹 대시보드 '관리 템플릿' 화면이 같은 함수를 써요.

export type ItemId = 'welcome' | 'leave' | 'rules' | 'roles';
export const ITEMS: { id: ItemId; label: string; emoji: string }[] = [
    { id: 'welcome', label: '환영 메시지', emoji: '👋' },
    { id: 'leave', label: '퇴장 메시지', emoji: '🚪' },
    { id: 'rules', label: '규칙 안내', emoji: '📜' },
    { id: 'roles', label: '반응 역할 패널', emoji: '🎭' },
];
const isItem = (v: unknown): v is ItemId => ITEMS.some(i => i.id === v);

export interface MemberText { title: string; message: string; footer: string; color: string }
export interface ManageTheme {
    id: string; label: string; description: string; color: string;
    welcome: MemberText; leave: MemberText;
    rules: { title: string; intro: string; lines: string[]; footer: string };
    roles: { title: string; intro: string; footer: string; line: string };
    divider: string; bullet: (i: number) => string;
}

const circled = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];
const RULE_LINES = [
    '서로 존중하고 예쁜 말을 써요.',
    '욕설·비하·차별 발언은 하지 않아요.',
    '도배와 무분별한 멘션은 하지 않아요.',
    '광고·홍보는 운영진 허락을 받고 해요.',
    '나와 다른 사람의 개인정보를 지켜요.',
    '문제가 생기면 운영진에게 알려 주세요.',
];

export const THEMES: ManageTheme[] = [
    {
        id: 'lavender', label: '💜 라벤더', description: '민쭌봇 기본 테마. 은은한 보라색과 반짝이 장식', color: '#B9A3E3',
        welcome: { title: '˚₊‧ 💜 어서 와요 💜 ‧₊˚', color: '#B9A3E3', footer: '민쭌봇이 반겨 드려요 ♡',
            message: '{user}님, **{server}**에 오신 걸 환영해요!\n\n> 🌙 **{memberCount}번째** 멤버가 되셨어요\n> 📜 규칙을 먼저 읽어 주세요\n> 💬 편하게 인사 나눠요' },
        leave: { title: '˚₊‧ 🌙 또 만나요 ‧₊˚', color: '#8E7CC3', footer: '언제든 다시 놀러 와요',
            message: '**{username}**님이 {server}를 떠났어요.\n이제 **{memberCount}명**이 함께해요.' },
        rules: { title: '📜 ˚₊‧ 서버 규칙 ‧₊˚', intro: '모두가 편하게 지낼 수 있도록 꼭 지켜 주세요.', lines: RULE_LINES, footer: '규칙을 어기면 경고나 제재를 받을 수 있어요.' },
        roles: { title: '✧ {set} ✧', intro: '아래 이모지를 눌러 원하는 역할을 받아요.\n한 번 더 누르면 역할이 빠져요.', footer: '민쭌봇이 역할을 바로 드려요 ♡', line: '{emoji} ┊ {role}' },
        divider: '┈┈┈┈┈┈┈ ⋆˚✿˚⋆ ┈┈┈┈┈┈┈', bullet: i => circled[i] ?? `${i + 1}.`,
    },
    {
        id: 'sakura', label: '🌸 말랑 벚꽃', description: '분홍 벚꽃과 말랑한 말투의 귀여운 테마', color: '#FFB7C5',
        welcome: { title: '🌸 ꒰ 환영해요 ꒱ 🌸', color: '#FFB7C5', footer: '꽃길만 걸어요 ✿',
            message: '{user}님 안녕하세요! 🎀\n**{server}**에 놀러 와 줘서 고마워요.\n\n🌷 우리 서버의 **{memberCount}번째** 친구예요\n🌷 규칙 채널부터 둘러봐 주세요\n🌷 자기소개도 남겨 주면 좋아요' },
        leave: { title: '🌸 ꒰ 안녕, 또 봐요 ꒱', color: '#F497AE', footer: '다시 오면 꽃 피워 둘게요 ✿',
            message: '**{username}**님이 떠났어요. 🥺\n남은 친구는 **{memberCount}명**이에요.' },
        rules: { title: '🌸 ꒰ 우리 서버 약속 ꒱', intro: '다 같이 기분 좋게 지내기 위한 약속이에요. 🎀', lines: RULE_LINES, footer: '약속을 지켜 주는 당신이 최고예요 ♡' },
        roles: { title: '🌸 ꒰ {set} ꒱', intro: '마음에 드는 이모지를 콕 눌러 주세요! 🎀\n다시 누르면 역할이 빠져요.', footer: '언제든 바꿀 수 있어요 ✿', line: '{emoji} ‧ {role}' },
        divider: '✿ ┈┈┈┈┈┈┈┈┈┈┈┈ ✿', bullet: () => '🌷',
    },
    {
        id: 'clean', label: '🤍 깔끔 심플', description: '장식 없이 정돈된 공식 서버 느낌', color: '#7289DA',
        welcome: { title: '환영합니다', color: '#7289DA', footer: '즐거운 시간 보내세요',
            message: '{user}님, **{server}**에 오신 것을 환영해요.\n\n• 멤버 번호: **{memberCount}**\n• 규칙 채널을 먼저 확인해 주세요\n• 궁금한 점은 운영진에게 물어봐 주세요' },
        leave: { title: '멤버 퇴장', color: '#99AAB5', footer: '감사했어요',
            message: '**{username}**님이 서버를 나갔어요. 현재 멤버 **{memberCount}명**' },
        rules: { title: '서버 규칙', intro: '아래 규칙을 지켜 주세요.', lines: RULE_LINES, footer: '규칙 위반 시 경고, 타임아웃, 추방될 수 있어요.' },
        roles: { title: '{set}', intro: '이모지를 누르면 역할을 받고, 다시 누르면 빠져요.', footer: '역할은 언제든 바꿀 수 있어요', line: '{emoji}  {role}' },
        divider: '────────────────', bullet: i => `**${i + 1}.**`,
    },
    {
        id: 'game', label: '🎮 게임 네온', description: '게임 접속 알림처럼 신나는 네온 테마', color: '#39FF88',
        welcome: { title: '🎮 NEW PLAYER JOINED!', color: '#39FF88', footer: 'GLHF! 즐겜해요',
            message: '{user}님이 **{server}**에 접속했어요!\n\n🕹️ 플레이어 번호 **#{memberCount}**\n🎯 역할 채널에서 게임 역할을 받아 보세요\n🔊 음성 채널에서 같이 한 판 해요' },
        leave: { title: '🎮 PLAYER LEFT', color: '#FF4D6D', footer: 'GG, 또 만나요',
            message: '**{username}**님이 로그아웃했어요.\n남은 플레이어 **{memberCount}명**' },
        rules: { title: '🎮 서버 규칙 ─ READ ME', intro: '매너 있는 게임 문화를 위해 지켜 주세요.', lines: [...RULE_LINES.slice(0, 4), '트롤·고의 패배·핵 이야기는 하지 않아요.', '문제가 생기면 운영진에게 알려 주세요.'], footer: '규칙 위반은 경고 → 타임아웃 → 추방 순서예요.' },
        roles: { title: '🎮 {set} ─ SELECT', intro: '하는 게임을 골라 주세요! 같은 게임 친구를 찾기 쉬워져요.\n다시 누르면 빠져요.', footer: 'PRESS TO START', line: '▸ {emoji} {role}' },
        divider: '▰▰▰▰▰▰▰▰▰▰▰▰', bullet: () => '▸',
    },
    {
        id: 'night', label: '🌌 밤하늘', description: '별빛과 달이 있는 차분한 남색 테마', color: '#5B6CCF',
        welcome: { title: '✦ 새로운 별이 떴어요 ✦', color: '#5B6CCF', footer: '오늘 밤도 함께해요 ☾',
            message: '{user}님, **{server}**의 밤하늘에 오신 걸 환영해요.\n\n☾ **{memberCount}번째** 별이 되셨어요\n✦ 규칙을 읽고 천천히 둘러봐 주세요\n✧ 좋은 꿈 같은 시간 보내요' },
        leave: { title: '☾ 별 하나가 졌어요', color: '#3A4590', footer: '언젠가 다시 빛나길',
            message: '**{username}**님이 떠났어요.\n밤하늘엔 **{memberCount}개**의 별이 남았어요.' },
        rules: { title: '☾ 밤하늘 규칙 ✦', intro: '조용하고 따뜻한 밤을 위해 지켜 주세요.', lines: RULE_LINES, footer: '모두의 밤을 지켜 주세요 ✧' },
        roles: { title: '✦ {set} ✦', intro: '이모지를 눌러 나만의 별자리를 골라요.\n다시 누르면 빠져요.', footer: '☾ 언제든 바꿀 수 있어요', line: '✧ {emoji} {role}' },
        divider: '⋆ ˚｡⋆୨୧˚ ˚୨୧⋆｡˚ ⋆', bullet: () => '✦',
    },
    {
        id: 'forest', label: '🌿 포근한 숲', description: '초록 잎사귀와 나무처럼 편안한 테마', color: '#7BC47F',
        welcome: { title: '🌿 반가워요, 새 친구!', color: '#7BC47F', footer: '푹 쉬다 가요 🍃',
            message: '{user}님, **{server}** 숲에 오신 걸 환영해요!\n\n🌱 **{memberCount}번째** 새싹이 돋았어요\n🍃 규칙을 읽고 편하게 쉬어 가요\n🌳 같이 이야기 나눠요' },
        leave: { title: '🍂 잘 가요, 친구', color: '#C9A66B', footer: '숲은 늘 여기 있어요',
            message: '**{username}**님이 숲을 떠났어요.\n지금 **{memberCount}명**이 함께 있어요.' },
        rules: { title: '🌳 숲속 약속', intro: '모두가 편히 쉴 수 있는 숲을 만들어요.', lines: RULE_LINES, footer: '함께 가꾸는 숲이에요 🌱' },
        roles: { title: '🌿 {set}', intro: '이모지를 눌러 역할을 받아 가요.\n다시 누르면 빠져요.', footer: '🍃 언제든 바꿀 수 있어요', line: '🌱 {emoji} {role}' },
        divider: '🌿 ─────────── 🌿', bullet: () => '🍃',
    },
];

export interface RoleSetEntry { emoji: string; name: string; color?: string }
export interface RoleSet { id: string; label: string; description: string; roles: RoleSetEntry[] }
// 이모지는 변형 문자(FE0F)가 없는 것만 써요. 반응 이름이 달라져 역할을 못 찾는 일을 막아요.
export const ROLE_SETS: RoleSet[] = [
    { id: 'notify', label: '알림 받기', description: '공지·이벤트·게임 모집·방송 알림 역할', roles: [
        { emoji: '📢', name: '공지 알림' }, { emoji: '🎉', name: '이벤트 알림' }, { emoji: '🎮', name: '게임 모집 알림' }, { emoji: '📺', name: '방송 알림' }] },
    { id: 'games', label: '게임 역할', description: '많이 하는 게임별 역할', roles: [
        { emoji: '🔫', name: '발로란트' }, { emoji: '🏹', name: '리그 오브 레전드' }, { emoji: '🧱', name: '마인크래프트' }, { emoji: '🎯', name: '배틀그라운드' }, { emoji: '🦸', name: '오버워치' }, { emoji: '🌸', name: '원신' }] },
    { id: 'colors', label: '닉네임 색', description: '고른 색으로 닉네임 색이 바뀌는 역할', roles: [
        { emoji: '💜', name: '라벤더', color: '#B9A3E3' }, { emoji: '🩷', name: '벚꽃', color: '#FFB7C5' }, { emoji: '💙', name: '하늘', color: '#8EC5FF' },
        { emoji: '💚', name: '민트', color: '#8FE3C0' }, { emoji: '💛', name: '레몬', color: '#FFE58A' }, { emoji: '🧡', name: '피치', color: '#FFB68A' }] },
    { id: 'interests', label: '관심사', description: '그림·음악·공부 같은 관심사 역할', roles: [
        { emoji: '🎨', name: '그림' }, { emoji: '🎧', name: '음악' }, { emoji: '📚', name: '공부' }, { emoji: '🍳', name: '요리' }, { emoji: '🎬', name: '영화' }, { emoji: '📷', name: '사진' }] },
];

export const catalog = () => ({
    themes: THEMES.map(t => ({ id: t.id, label: t.label, description: t.description, color: t.color })),
    roleSets: ROLE_SETS.map(s => ({ id: s.id, label: s.label, description: s.description, roles: s.roles })),
    items: ITEMS,
});

// ── 환영·퇴장 임베드 (실제 입장·퇴장 이벤트와 미리보기가 같은 함수를 써요) ──
export interface MemberVars { mention: string; username: string; avatar?: string | null; server: string; memberCount: number }
export const fill = (s: string, v: MemberVars) => s
    .replace(/{user}/g, v.mention).replace(/{username}/g, v.username).replace(/{server}/g, v.server).replace(/{memberCount}/g, String(v.memberCount));
const hex = (c: string) => parseInt(c.replace('#', ''), 16);
export const KO_WELCOME = '{user}님, {server}에 오신 걸 환영해요! {memberCount}번째 멤버예요.';
export const KO_LEAVE = '{username}님이 서버를 떠났어요.';

export function memberEmbed(kind: 'welcome' | 'leave', cfg: Partial<GuildConfig> | null, v: MemberVars) {
    const w = kind === 'welcome';
    const raw = w ? cfg?.welcomeMessage : cfg?.leaveMessage;
    const message = !raw || raw.startsWith('Welcome {user}!') || raw === '{user} has left the server.' ? (w ? KO_WELCOME : KO_LEAVE) : raw;
    const title = (w ? cfg?.welcomeTitle : cfg?.leaveTitle) || (w ? 'Welcome! 🎉' : '👋 멤버 퇴장');
    const color = (w ? cfg?.welcomeColor : cfg?.leaveColor) ?? (w ? 0x57F287 : 0xED4245);
    const footer = w ? cfg?.welcomeFooter : cfg?.leaveFooter;
    const e = new EmbedBuilder().setColor(color).setTitle(fill(title, v).slice(0, 256)).setDescription(fill(message, v).slice(0, 4000)).setTimestamp();
    if (v.avatar) e.setThumbnail(v.avatar);
    if (footer) e.setFooter({ text: fill(footer, v).slice(0, 200) });
    return e;
}

// ── 규칙·반응 역할 임베드 ──
export function rulesEmbed(theme: ManageTheme) {
    const r = theme.rules;
    const body = [r.intro, theme.divider, ...r.lines.map((l, i) => `${theme.bullet(i)} ${l}`), theme.divider].join('\n');
    return new EmbedBuilder().setColor(hex(theme.color)).setTitle(r.title).setDescription(body).setFooter({ text: r.footer });
}
export function rolesEmbed(theme: ManageTheme, set: RoleSet, roleText: (e: RoleSetEntry) => string) {
    const r = theme.roles;
    const lines = set.roles.map(e => r.line.replace('{emoji}', e.emoji).replace('{role}', roleText(e)));
    return new EmbedBuilder().setColor(hex(theme.color)).setTitle(r.title.replace('{set}', set.label)).setDescription([r.intro, theme.divider, ...lines, theme.divider].join('\n')).setFooter({ text: r.footer });
}

// ── 고른 값 확인 ──
export class TplError extends Error { constructor(message: string, readonly status = 400) { super(message); } }
export interface ApplyOpts { theme: string; items: ItemId[]; channels?: Partial<Record<ItemId, string | null>>; roleSet?: string }
export function normalizeOpts(input: any): ApplyOpts {
    const theme = THEMES.find(t => t.id === String(input?.theme ?? ''));
    if (!theme) throw new TplError('테마를 골라 주세요.');
    const raw = Array.isArray(input?.items) ? input.items : input?.items === 'all' || !input?.items ? ITEMS.map(i => i.id) : [input.items];
    const items = [...new Set(raw.filter(isItem))] as ItemId[];
    if (!items.length) throw new TplError('적용할 항목을 하나 이상 골라 주세요.');
    const channels: Partial<Record<ItemId, string | null>> = {};
    for (const i of ITEMS) { const v = input?.channels?.[i.id]; if (typeof v === 'string' && /^\d{5,25}$/.test(v)) channels[i.id] = v; }
    const roleSet = ROLE_SETS.find(s => s.id === String(input?.roleSet ?? ''))?.id ?? ROLE_SETS[0].id;
    return { theme: theme.id, items, channels, roleSet };
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const findRole = (guild: Guild, name: string) => guild.roles.cache.find(r => r.id !== guild.id && norm(r.name) === norm(name)) ?? null;

async function me(guild: Guild) { return guild.members.me ?? await guild.members.fetchMe(); }
async function textChannel(guild: Guild, id: string | null | undefined, what: string, extra: bigint[] = []) {
    const c = id ? guild.channels.cache.get(id) : null;
    if (!c || (c.type !== ChannelType.GuildText && c.type !== ChannelType.GuildAnnouncement)) throw new TplError(`${what}을(를) 보낼 채팅 채널을 골라 주세요.`);
    const perms = c.permissionsFor(await me(guild));
    if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, ...extra])) throw new TplError(`봇에 #${c.name} 채널의 보기·메시지 보내기·임베드${extra.length ? '·반응 추가' : ''} 권한이 필요해요.`, 403);
    return c as TextChannel;
}

/** 채널을 비워 두면: 환영은 지금 설정, 퇴장은 지금 설정 → 환영 채널 순서로 채워요. */
function channelFor(cfg: GuildConfig | null, o: ApplyOpts, item: ItemId) {
    const c = o.channels?.[item];
    if (c) return c;
    if (item === 'welcome') return cfg?.welcomeChannelId ?? null;
    if (item === 'leave') return cfg?.leaveChannelId ?? o.channels?.welcome ?? cfg?.welcomeChannelId ?? null;
    return null;
}

export interface RolePlan { emoji: string; name: string; color: string | null; existingId: string | null; problem: string | null }
async function rolePlan(guild: Guild, set: RoleSet): Promise<RolePlan[]> {
    const top = (await me(guild)).roles.highest.position;
    return set.roles.map(e => {
        const r = findRole(guild, e.name);
        const problem = r && (r.managed || r.position >= top) ? '봇 역할보다 높거나 연동 역할이라 줄 수 없어요' : null;
        return { emoji: e.emoji, name: r?.name ?? e.name, color: e.color ?? null, existingId: r?.id ?? null, problem };
    });
}

export async function preview(guild: Guild, input: any, sample: { mention: string; username: string; avatar?: string | null }) {
    const o = normalizeOpts(input);
    const theme = THEMES.find(t => t.id === o.theme)!;
    const cfg = await db.guild.findUnique({ where: { id: guild.id } });
    const vars: MemberVars = { ...sample, server: guild.name, memberCount: guild.memberCount ?? 0 };
    const out: { id: ItemId; label: string; channelId: string | null; embed: any; roles?: RolePlan[] }[] = [];
    for (const it of o.items) {
        const label = ITEMS.find(i => i.id === it)!.label;
        const channelId = channelFor(cfg, o, it);
        if (it === 'welcome' || it === 'leave') {
            const t = theme[it];
            out.push({ id: it, label, channelId, embed: memberEmbed(it, { welcomeTitle: t.title, welcomeMessage: t.message, welcomeFooter: t.footer, welcomeColor: hex(t.color), leaveTitle: t.title, leaveMessage: t.message, leaveFooter: t.footer, leaveColor: hex(t.color) }, vars).toJSON() });
        } else if (it === 'rules') {
            out.push({ id: it, label, channelId, embed: rulesEmbed(theme).toJSON() });
        } else {
            const set = ROLE_SETS.find(s => s.id === o.roleSet)!;
            const roles = await rolePlan(guild, set);
            out.push({ id: it, label, channelId, embed: rolesEmbed(theme, set, e => `**${roles.find(r => r.emoji === e.emoji)?.name ?? e.name}**`).toJSON(), roles });
        }
    }
    return { theme: { id: theme.id, label: theme.label }, roleSet: o.roleSet, items: out };
}

// ── 되돌리기 기록 ──
type Before = Pick<GuildConfig, 'welcomeChannelId' | 'welcomeMessage' | 'welcomeTitle' | 'welcomeColor' | 'welcomeFooter' | 'leaveChannelId' | 'leaveMessage' | 'leaveTitle' | 'leaveColor' | 'leaveFooter' | 'welcomeTheme' | 'leaveTheme'>;
export interface LastApply { at: number; by?: string; theme: string; items: ItemId[]; before: Partial<Before>; messages: { channelId: string; messageId: string }[]; createdRoles: string[] }
type Data = { guilds: Record<string, LastApply> };
const file = () => path.resolve(process.env.MTPL_FILE || 'data/manage-templates.json');
function load(): Data {
    try { const d = JSON.parse(fs.readFileSync(file(), 'utf8')); if (d?.guilds) return d; } catch { /* 처음이면 빈 파일 */ }
    return { guilds: {} };
}
function save(d: Data) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
    fs.renameSync(tmp, file());
}
export const lastApply = (guildId: string) => load().guilds[guildId] ?? null;
function setLast(guildId: string, v: LastApply | null) { const d = load(); if (v) d.guilds[guildId] = v; else delete d.guilds[guildId]; save(d); }

const BEFORE_KEYS: (keyof Before)[] = ['welcomeChannelId', 'welcomeMessage', 'welcomeTitle', 'welcomeColor', 'welcomeFooter', 'leaveChannelId', 'leaveMessage', 'leaveTitle', 'leaveColor', 'leaveFooter', 'welcomeTheme', 'leaveTheme'];

export interface ApplyResult { theme: string; done: string[]; warnings: string[] }

/** 고른 항목을 적용해요. 먼저 모든 채널·권한을 확인하고, 하나라도 안 되면 아무것도 바꾸지 않아요. */
export async function applyTemplate(guild: Guild, input: any, by?: string): Promise<ApplyResult> {
    const o = normalizeOpts(input);
    const theme = THEMES.find(t => t.id === o.theme)!;
    const cfg = await db.guild.findUnique({ where: { id: guild.id } });
    const bot = await me(guild);

    // 1) 확인
    const ch: Partial<Record<ItemId, TextChannel>> = {};
    for (const it of o.items) {
        const label = ITEMS.find(i => i.id === it)!.label;
        ch[it] = await textChannel(guild, channelFor(cfg, o, it), label, it === 'roles' ? [PermissionFlagsBits.AddReactions, PermissionFlagsBits.ReadMessageHistory] : []);
    }
    const set = ROLE_SETS.find(s => s.id === o.roleSet)!;
    let plan: RolePlan[] = [];
    if (o.items.includes('roles')) {
        if (!bot.permissions.has(PermissionFlagsBits.ManageRoles)) throw new TplError('반응 역할 패널을 만들려면 봇에 역할 관리 권한이 필요해요.', 403);
        plan = await rolePlan(guild, set);
        if (plan.every(p => p.problem)) throw new TplError('줄 수 있는 역할이 없어요. 디스코드에서 봇 역할을 더 위로 올려 주세요.');
    }

    // 2) 적용
    const before: Partial<Before> = {};
    for (const k of BEFORE_KEYS) (before as any)[k] = (cfg as any)?.[k];
    const rec: LastApply = { at: Date.now(), by, theme: theme.id, items: o.items, before, messages: [], createdRoles: [] };
    const done: string[] = [], warnings: string[] = [];
    const patch: Partial<GuildConfig> = {};
    if (o.items.includes('welcome')) {
        const t = theme.welcome;
        Object.assign(patch, { welcomeChannelId: ch.welcome!.id, welcomeMessage: t.message, welcomeTitle: t.title, welcomeColor: hex(t.color), welcomeFooter: t.footer, welcomeTheme: theme.id });
        done.push(`환영 메시지 → #${ch.welcome!.name}`);
    }
    if (o.items.includes('leave')) {
        const t = theme.leave;
        Object.assign(patch, { leaveChannelId: ch.leave!.id, leaveMessage: t.message, leaveTitle: t.title, leaveColor: hex(t.color), leaveFooter: t.footer, leaveTheme: theme.id });
        done.push(`퇴장 메시지 → #${ch.leave!.name}`);
    }
    if (Object.keys(patch).length) await db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });

    try {
        if (o.items.includes('rules')) {
            const m = await ch.rules!.send({ embeds: [rulesEmbed(theme)], allowedMentions: { parse: [] } });
            rec.messages.push({ channelId: ch.rules!.id, messageId: m.id });
            done.push(`규칙 안내 → #${ch.rules!.name}`);
        }
        if (o.items.includes('roles')) {
            const roles: { entry: RoleSetEntry; role: Role }[] = [];
            for (const p of plan) {
                const entry = set.roles.find(e => e.emoji === p.emoji)!;
                if (p.problem) { warnings.push(`${p.name}: ${p.problem}`); continue; }
                let role = p.existingId ? guild.roles.cache.get(p.existingId) ?? null : null;
                if (!role) {
                    try {
                        role = await guild.roles.create({ name: entry.name, ...(entry.color ? { colors: { primaryColor: hex(entry.color) } } : {}), mentionable: false, reason: '민쭌봇 관리 템플릿' });
                        rec.createdRoles.push(role.id);
                    } catch { warnings.push(`${entry.name} 역할을 만들지 못했어요.`); continue; }
                }
                roles.push({ entry, role });
            }
            const embed = rolesEmbed(theme, { ...set, roles: roles.map(r => r.entry) }, e => `<@&${roles.find(r => r.entry === e)!.role.id}>`);
            const m = await ch.roles!.send({ embeds: [embed], allowedMentions: { parse: [] } });
            rec.messages.push({ channelId: ch.roles!.id, messageId: m.id });
            for (const { entry, role } of roles) {
                try { await m.react(entry.emoji); } catch { warnings.push(`${entry.emoji} 반응을 달지 못했어요.`); continue; }
                await db.reactionRole.create({ data: { guildId: guild.id, messageId: m.id, channelId: ch.roles!.id, emoji: entry.emoji, roleId: role.id } });
            }
            done.push(`반응 역할 패널(${set.label}, ${roles.length}개) → #${ch.roles!.name}`);
        }
    } finally {
        setLast(guild.id, rec);
    }
    return { theme: theme.label, done, warnings };
}

/** 마지막 적용을 되돌려요: 환영·퇴장 설정을 전으로, 올린 메시지와 새로 만든 역할은 지워요. */
export async function undoTemplate(guild: Guild) {
    const rec = lastApply(guild.id);
    if (!rec) throw new TplError('되돌릴 관리 템플릿 기록이 없어요.');
    const done: string[] = [];
    if (rec.items.includes('welcome') || rec.items.includes('leave')) {
        const keys = BEFORE_KEYS.filter(k => rec.items.includes(k.startsWith('welcome') ? 'welcome' : 'leave'));
        const patch: any = {};
        for (const k of keys) patch[k] = rec.before[k];
        await db.guild.upsert({ where: { id: guild.id }, update: patch, create: patch });
        done.push('환영·퇴장 설정을 전으로 돌렸어요');
    }
    for (const m of rec.messages) {
        await db.reactionRole.deleteMany({ where: { messageId: m.messageId } });
        try {
            const c = guild.channels.cache.get(m.channelId) as TextChannel | undefined;
            quietDelete(m.messageId);
            await c?.messages.delete(m.messageId);
        } catch { /* 이미 지워졌으면 넘어가요 */ }
    }
    if (rec.messages.length) done.push(`올린 메시지 ${rec.messages.length}개를 지웠어요`);
    let n = 0;
    for (const id of rec.createdRoles) { try { await guild.roles.cache.get(id)?.delete('민쭌봇 관리 템플릿 되돌리기'); n++; } catch { /* 넘어가요 */ } }
    if (n) done.push(`새로 만든 역할 ${n}개를 지웠어요`);
    setLast(guild.id, null);
    return { done };
}

/** 웹 '환영·퇴장' 화면과 /관리템플릿 상태에 보여 줄 값 */
export function lastSummary(guildId: string) {
    const r = lastApply(guildId);
    if (!r) return null;
    return { at: r.at, by: r.by ?? null, theme: THEMES.find(t => t.id === r.theme)?.label ?? r.theme, items: r.items, messages: r.messages.length, createdRoles: r.createdRoles.length };
}
