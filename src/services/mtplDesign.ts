import {
    ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder, parseEmoji,
    type Guild, type MessageActionRowComponentBuilder,
} from 'discord.js';
import { BULLETS, DIVIDERS, existingEmoji } from './serverDecor';
import {
    RULE_LINES, THEMES, TITLE_DECOS, isAuto, itemInfo, kindOf, roleSetOf, themeOf, ROLE_SETS,
    type ItemId, type RoleSetEntry, type Theme,
} from './mtplCatalog';
import { normalizeCard, renderMtplCard, type CardOpts } from './mtplCard';
import { readImage } from './mtplImages';

// 관리 템플릿 항목 하나의 '모양과 내용'(Design). 웹 편집 화면·디스코드 창에서 고친 값은 모두 여기 normalizeDesign을 거쳐요.
// buildMessage가 디스코드에 보낼 메시지를 만들고, 미리보기도 같은 함수를 써서 보이는 것과 올라가는 것이 같아요.

export class TplError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

export type ThumbKind = 'none' | 'avatar' | 'server' | 'url';
export type ImageKind = 'none' | 'card' | 'url' | 'upload';
export type PanelStyle = 'button' | 'select' | 'reaction';
export interface LinkButton { label: string; emoji: string; type: 'channel' | 'url'; value: string }
export interface PanelRole { emoji: string; name: string; desc: string; color: string; roleId: string }
export interface Field { name: string; value: string; inline: boolean }
export interface Design {
    format: 'embed' | 'plain';
    title: string; deco: string; body: string; lines: string[]; footer: string; color: string;
    bullet: string; customBullet: string; divider: string; customDivider: string; spacing: boolean;
    author: string; timestamp: boolean;
    thumb: ThumbKind; thumbUrl: string;
    image: ImageKind; imageUrl: string; imageId: string; card: CardOpts;
    top: string; mention: boolean;
    fields: Field[]; buttons: LinkButton[]; reactions: string[]; variants: string[];
    roles: PanelRole[]; panel: PanelStyle; single: boolean; roleLine: string;
}
export const PANEL_STYLES: { id: PanelStyle; label: string; desc: string }[] = [
    { id: 'button', label: '버튼', desc: '가장 쉬워요. 버튼을 누르면 바로 받아요.' },
    { id: 'select', label: '목록에서 고르기', desc: '역할이 많을 때 깔끔해요.' },
    { id: 'reaction', label: '이모지 반응', desc: '글 아래 이모지를 눌러 받아요.' },
];
export const LIMITS = { title: 200, body: 2000, line: 300, lines: 25, footer: 200, author: 100, top: 500, fields: 8, buttons: 5, reactions: 5, variants: 5, roles: 20 };

// ── 기본 내용 ──
const card = (bg: string, title: string, sub: string, picture: boolean): CardOpts => ({ bg, layout: 'left', title, sub, picture, panel: true });
const emptyDesign = (t: Theme): Design => ({
    format: 'embed', title: '', deco: t.deco, body: '', lines: [], footer: '', color: t.color,
    bullet: t.bullet, customBullet: t.customBullet || '', divider: t.divider, customDivider: t.customDivider || '', spacing: false,
    author: '', timestamp: false, thumb: 'none', thumbUrl: '', image: 'none', imageUrl: '', imageId: '', card: card(t.card, '', '', false),
    top: '', mention: false, fields: [], buttons: [], reactions: [], variants: [], roles: [], panel: 'button', single: false, roleLine: t.roles.line,
});
export const panelRole = (e: RoleSetEntry): PanelRole => ({ emoji: e.emoji, name: e.name, desc: e.desc || '', color: e.color || '', roleId: '' });

/** 테마와 서버 종류로 항목 하나의 기본 내용을 만들어요. */
export function defaultDesign(item: ItemId, themeId: string, kindId?: string, roleSetId?: string): Design {
    const t = themeOf(themeId) ?? THEMES[0], k = kindOf(kindId), d = emptyDesign(t), [a, b, c] = t.marks;
    if (item === 'welcome') return { ...d, title: t.welcome.title, body: t.welcome.body, footer: t.welcome.footer, divider: 'none', thumb: 'avatar', timestamp: true, card: card(t.card, '환영해요, {username}님', '{server}의 {memberCount}번째 멤버예요', true) };
    if (item === 'leave') return { ...d, title: t.leave.title, body: t.leave.body, footer: t.leave.footer, color: t.leaveColor, divider: 'none', thumb: 'avatar', timestamp: true, card: card(t.card, '또 만나요, {username}님', '이제 {memberCount}명이 함께해요', true) };
    if (item === 'dm') return { ...d, title: `${a} ${'{server}에 온 걸 환영해요'}`, body: '{username}님, 들어와 주셔서 고마워요.\n처음이라면 아래 순서로 둘러보면 편해요.', lines: ['규칙을 읽어요', '역할을 골라요', '자기소개를 남기고 인사해요'], bullet: 'number', footer: '{server}에서 보낸 안내예요', thumb: 'server', card: card(t.card, '{server}', '환영해요, {username}님', false) };
    if (item === 'boost') return { ...d, title: `💎 부스트 고마워요`, body: `{user}님이 **{server}**를 부스트했어요!\n덕분에 서버가 더 좋아졌어요.\n\n> 지금까지 부스트 **{boostCount}개**`, footer: '진심으로 고마워요 ♡', color: '#FF7AE0', divider: 'none', thumb: 'avatar', timestamp: true, card: card('heart', '부스트 고마워요!', '{username}님 덕분에 부스트 {boostCount}개', true), reactions: ['💎', '🎉'] };
    if (item === 'rules') return { ...d, title: t.rules.title, body: t.rules.intro, lines: [...(k?.rules ?? t.rules.lines ?? RULE_LINES)], footer: t.rules.footer, card: card(t.card, '서버 규칙', '{server}', false) };
    if (item === 'guide') return { ...d, title: `${a} 서버 이용 안내`, body: '**{server}**에 처음 오셨나요?\n채널마다 하는 일을 알려 드릴게요.', lines: [...(k?.guide ?? ['📜 규칙 | 먼저 읽어 주세요', '💬 수다 | 편하게 이야기해요', '🎭 역할 받기 | 원하는 역할을 골라요', '🔊 음성방 | 들어가서 같이 놀아요'])].map(l => l.replace(/^(.+?) \| /, '**$1** ─ ')), bullet: 'none', footer: '궁금한 점은 언제든 물어봐 주세요', thumb: 'server', card: card(t.card, '서버 이용 안내', '{server}에서 즐겁게 지내는 방법', false) };
    if (item === 'intro') return { ...d, title: `${b} 자기소개 양식`, body: '아래 양식을 복사해서 채널에 적어 주세요.\n쓰기 싫은 칸은 비워도 괜찮아요.', lines: (k?.intro ?? ['이름(닉네임)', '좋아하는 것', '자주 오는 시간', '하고 싶은 말']).map(l => `**${l}** :`), footer: '서로 인사하면 금방 친해져요', reactions: ['👋'], card: card(t.card, '자기소개', '나를 소개해 주세요', false) };
    if (item === 'faq') return { ...d, title: `${c} 자주 묻는 질문`, body: '질문하기 전에 한 번 읽어 주세요.', lines: [], bullet: 'none', footer: '답이 없으면 운영진에게 물어봐 주세요', fields: (k?.faq ?? ['역할은 어떻게 받나요? | 역할 받기 채널에서 원하는 것을 누르면 바로 받아요.', '문의는 어디에 하나요? | 운영진을 부르거나 티켓을 열어 주세요.']).map(l => { const [q, ans] = l.split(' | '); return { name: `Q. ${q}`, value: ans, inline: false }; }), card: card(t.card, '자주 묻는 질문', '먼저 읽어 주세요', false) };
    if (item === 'notice') return { ...d, title: k?.notice?.title ?? '📢 공지 제목을 적어 주세요', body: k?.notice?.body ?? '안녕하세요, **{server}** 운영진이에요.\n여기에 알리고 싶은 내용을 적어 주세요.', lines: [...(k?.notice?.lines ?? ['**언제** : {date}', '**어디서** : 서버 안에서', '**누가** : 모두 함께'])], bullet: t.bullet === 'circle' || t.bullet === 'number' ? 'arrow' : t.bullet, footer: '{server} 운영진', timestamp: true, card: card(t.card, k?.notice?.card ?? '공지', '{server}', false) };
    const s = roleSetOf(roleSetId ?? k?.roleSet) ?? ROLE_SETS[0];
    return { ...d, title: t.roles.title.replace('{set}', s.label), body: t.roles.intro, footer: t.roles.footer, bullet: 'none', roles: s.roles.map(panelRole), single: !!s.single, panel: s.roles.length > 10 ? 'select' : 'button', card: card(t.card, s.label, '원하는 역할을 골라 주세요', false) };
}

// ── 값 확인 ──
const HEX = /^#[0-9a-f]{6}$/i;
const len = (s: string) => [...s].length;
export const cleanText = (v: unknown, max: number, what: string, def = '') => {
    if (v === undefined || v === null) return def;
    if (typeof v !== 'string') throw new TplError(`${what}을(를) 확인해 주세요.`);
    const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
    if (len(s) > max) throw new TplError(`${what}은(는) ${max}자까지 쓸 수 있어요.`);
    return s;
};
const httpsUrl = (v: unknown, what: string) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s) return '';
    let u: URL | null = null; try { u = new URL(s); } catch { /* 아래에서 안내해요 */ }
    if (!u || u.protocol !== 'https:' || s.length > 500) throw new TplError(`${what} 주소는 https:// 로 시작해야 해요.`);
    return s;
};
const CUSTOM_EMOJI = /^<a?:\w{2,32}:\d{15,22}>$/, UNICODE_EMOJI = /^(?:\p{Regional_Indicator}{2}|[#*0-9]\ufe0f?\u20e3|\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)*)$/u;
export const isEmoji = (s: string) => CUSTOM_EMOJI.test(s) || UNICODE_EMOJI.test(s);
const emojiIn = (v: unknown, what: string, required = false) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s && !required) return '';
    if (!isEmoji(s)) throw new TplError(`${what}에는 이모지 하나만 넣어 주세요.`);
    return s;
};
const list = (v: unknown, max: number, what: string): any[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) throw new TplError(`${what} 목록을 확인해 주세요.`);
    if (v.length > max) throw new TplError(`${what}은(는) ${max}개까지 넣을 수 있어요.`);
    return v;
};
const oneOf = <T extends string>(v: unknown, ids: readonly T[], def: T): T => (ids.includes(v as T) ? v as T : def);

/** 웹·디스코드에서 온 값을 확인해서 안전한 Design으로 만들어요. 빠진 값은 base(기본 내용)로 채워요. */
export function normalizeDesign(item: ItemId, input: any, base: Design): Design {
    const v = input && typeof input === 'object' ? input : {}, auto = isAuto(item);
    const text = (k: 'title' | 'body' | 'footer' | 'author' | 'top' | 'roleLine', max: number, what: string) => cleanText(v[k], max, what, base[k]);
    const has = (k: keyof Design) => v[k] !== undefined && v[k] !== null;
    const d: Design = {
        format: oneOf(v.format, ['embed', 'plain'], base.format),
        title: text('title', LIMITS.title, '제목').replace(/\n/g, ' ').trim(), deco: oneOf(v.deco, TITLE_DECOS.map(x => x.id), base.deco),
        body: text('body', LIMITS.body, '내용'),
        lines: has('lines') ? list(v.lines, LIMITS.lines, '항목').map(l => cleanText(l, LIMITS.line, '항목 한 줄').trim()).filter(Boolean) : base.lines,
        footer: text('footer', LIMITS.footer, '꼬리말').replace(/\n/g, ' ').trim(),
        color: typeof v.color === 'string' && HEX.test(v.color) ? v.color.toUpperCase() : base.color,
        bullet: oneOf(v.bullet, BULLETS.map(x => x.id), base.bullet), customBullet: cleanText(v.customBullet, 12, '직접 적은 기호', base.customBullet).trim(),
        divider: oneOf(v.divider, DIVIDERS.map(x => x.id), base.divider), customDivider: cleanText(v.customDivider, 60, '직접 적은 구분선', base.customDivider).trim(),
        spacing: typeof v.spacing === 'boolean' ? v.spacing : base.spacing,
        author: text('author', LIMITS.author, '작성자 줄').replace(/\n/g, ' ').trim(), timestamp: typeof v.timestamp === 'boolean' ? v.timestamp : base.timestamp,
        thumb: oneOf(v.thumb, auto ? ['none', 'avatar', 'server', 'url'] : ['none', 'server', 'url'], base.thumb), thumbUrl: has('thumbUrl') ? httpsUrl(v.thumbUrl, '작은 그림') : base.thumbUrl,
        image: oneOf(v.image, ['none', 'card', 'url', 'upload'], base.image), imageUrl: has('imageUrl') ? httpsUrl(v.imageUrl, '큰 그림') : base.imageUrl,
        imageId: typeof v.imageId === 'string' && /^[0-9a-f]{24}\.(png|jpg)$/.test(v.imageId) ? v.imageId : has('imageId') ? '' : base.imageId,
        card: normalizeCard(v.card, base.card),
        top: text('top', LIMITS.top, '위쪽 글'), mention: typeof v.mention === 'boolean' ? v.mention : base.mention,
        fields: has('fields') ? list(v.fields, LIMITS.fields, '칸').map(f => ({ name: cleanText(f?.name, 200, '칸 이름').trim(), value: cleanText(f?.value, 1000, '칸 내용').trim(), inline: !!f?.inline })).filter(f => f.name || f.value) : base.fields,
        buttons: has('buttons') ? list(v.buttons, LIMITS.buttons, '바로 가기 버튼').map(b => {
            const type = b?.type === 'url' ? 'url' as const : 'channel' as const;
            return { label: cleanText(b?.label, 60, '버튼 이름').replace(/\n/g, ' ').trim(), emoji: emojiIn(b?.emoji, '버튼 이모지'), type, value: type === 'url' ? httpsUrl(b?.value, '버튼') : /^\d{5,25}$/.test(String(b?.value ?? '')) ? String(b.value) : '' };
        }) : base.buttons,
        reactions: has('reactions') ? [...new Set(list(v.reactions, LIMITS.reactions, '붙일 반응').map(e => emojiIn(e, '붙일 반응')).filter(Boolean))] : base.reactions,
        variants: auto && has('variants') ? list(v.variants, LIMITS.variants, '번갈아 보낼 문구').map(x => cleanText(x, LIMITS.body, '번갈아 보낼 문구')).filter(x => x.trim()) : auto ? base.variants : [],
        roles: item !== 'roles' ? [] : has('roles') ? list(v.roles, LIMITS.roles, '역할').map((r, n) => {
            const name = cleanText(r?.name, 100, '역할 이름').replace(/\n/g, ' ').trim(), roleId = /^\d{5,25}$/.test(String(r?.roleId ?? '')) ? String(r.roleId) : '';
            if (!name && !roleId) throw new TplError(`${n + 1}번째 역할의 이름을 적어 주세요.`);
            return { emoji: emojiIn(r?.emoji, `'${name || n + 1}' 역할의 이모지`), name, desc: cleanText(r?.desc, 80, '역할 설명').replace(/\n/g, ' ').trim(), color: typeof r?.color === 'string' && HEX.test(r.color) ? r.color.toUpperCase() : '', roleId };
        }) : base.roles,
        panel: oneOf(v.panel, ['button', 'select', 'reaction'], base.panel), single: typeof v.single === 'boolean' ? v.single : base.single,
        roleLine: text('roleLine', 60, '역할 줄 모양').replace(/\n/g, ' ') || '{emoji} {role}',
    };
    if (!/{role}/.test(d.roleLine)) d.roleLine += ' {role}';
    if (item === 'roles' && d.panel === 'reaction') {
        const seen = new Set<string>();
        for (const r of d.roles) { if (!r.emoji) throw new TplError(`이모지 반응 방식은 역할마다 이모지가 필요해요. '${r.name}' 역할에 이모지를 넣어 주세요.`); if (seen.has(r.emoji)) throw new TplError(`${r.emoji} 이모지를 두 역할이 같이 쓰고 있어요. 하나를 바꿔 주세요.`); seen.add(r.emoji); }
    }
    return d;
}

/** 올리기 전에만 확인하는 것(적는 중에는 막지 않아요). */
export function checkReady(item: ItemId, d: Design) {
    const label = itemInfo(item).label;
    if (item === 'roles' && !d.roles.length) throw new TplError('역할 받기에 역할을 하나 이상 넣어 주세요.');
    if (!d.title && !d.body.trim() && !d.lines.length && !d.fields.length && !d.top.trim() && d.image === 'none') throw new TplError(`${label}에 보여 줄 내용을 적어 주세요.`);
    for (const f of d.fields) if (!f.name || !f.value) throw new TplError(`${label}: 칸의 이름과 내용을 모두 적어 주세요.`);
    for (const b of d.buttons) { if (!b.value) throw new TplError(`${label}: 바로 가기 버튼에 연결할 ${b.type === 'url' ? '주소를 적어' : '채널을 골라'} 주세요.`); if (!b.label && !b.emoji) throw new TplError(`${label}: 바로 가기 버튼 이름을 적어 주세요.`); }
    if (d.thumb === 'url' && !d.thumbUrl) throw new TplError(`${label}: 작은 그림 주소를 적어 주세요.`);
    if (d.image === 'url' && !d.imageUrl) throw new TplError(`${label}: 큰 그림 주소를 적어 주세요.`);
    if (d.image === 'upload' && !d.imageId) throw new TplError(`${label}: 올릴 그림을 골라 주세요.`);
}

// ── 문구 채우기 ──
export interface Vars { mention: string; username: string; avatar?: string | null; userId?: string; server: string; serverIcon?: string | null; memberCount: number; boostCount: number; accountAge?: number }
export function varsOf(guild: Guild, who?: { mention: string; username: string; avatar?: string | null; userId?: string; createdAt?: number }): Vars {
    return {
        mention: who?.mention ?? '', username: who?.username ?? '', avatar: who?.avatar, userId: who?.userId,
        server: guild.name, serverIcon: guild.iconURL?.({ size: 256 }) ?? null, memberCount: guild.memberCount ?? 0, boostCount: guild.premiumSubscriptionCount ?? 0,
        accountAge: who?.createdAt ? Math.floor((Date.now() - who.createdAt) / 86_400_000) : undefined,
    };
}
/** 이름에 든 서식 글자(* _ ~ | ` > #)가 글 모양을 깨지 않게 막아요. */
const safeName = (s: string) => s.replace(/([*_~|`>#\\])/g, '\\$1');
export function fillText(s: string, v: Vars, plain = false) {
    const map: Record<string, string> = {
        user: plain ? v.username : v.mention, username: plain ? v.username : safeName(v.username), server: plain ? v.server : safeName(v.server), memberCount: v.memberCount.toLocaleString('ko-KR'),
        boostCount: String(v.boostCount), accountAge: v.accountAge === undefined ? '' : String(v.accountAge),
        date: new Date().toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }),
    };
    return s.replace(/{(user|username|server|memberCount|boostCount|accountAge|date)}/g, (_, k: string) => map[k]);
}

// ── 메시지 만들기 ──
export interface RoleView { emoji: string; name: string; desc: string; roleId: string }
export interface BuildCtx { guild: Guild; vars: Vars; roles?: RoleView[]; roleText?: (r: RoleView) => string; preview?: boolean; variant?: number }
export interface Built { content?: string; embeds: EmbedBuilder[]; components: ActionRowBuilder<MessageActionRowComponentBuilder>[]; files: AttachmentBuilder[]; allowedMentions: { parse: []; users?: string[] } }

const dividerText = (d: Design) => (d.divider === 'custom' ? d.customDivider : DIVIDERS.find(x => x.id === d.divider)?.text ?? '');
const NUMBERED = ['code', 'circle', 'number', 'roman', 'dark'];
function lineText(d: Design, l: string, i: number) {
    const b = d.bullet === 'custom' ? d.customBullet : BULLETS.find(x => x.id === d.bullet)?.fmt(i) ?? '';
    // 이미 이모지로 시작하는 줄에는 모양 기호를 또 붙이지 않아요.
    return b && (NUMBERED.includes(d.bullet) || !existingEmoji(l)) ? `${b} ${l}` : l;
}
export const decoTitle = (d: Pick<Design, 'title' | 'deco'>) => (d.title ? TITLE_DECOS.find(x => x.id === d.deco)!.fmt(d.title) : '');

function bodyText(item: ItemId, d: Design, ctx: BuildCtx) {
    const pool = [d.body, ...d.variants].filter(x => x.trim());
    const main = pool.length > 1 ? pool[(ctx.variant ?? Math.floor(Math.random() * pool.length)) % pool.length] : d.body;
    const roleLines = item === 'roles' ? (ctx.roles ?? []).map(r => d.roleLine.replace('{emoji}', r.emoji).replace('{role}', ctx.roleText ? ctx.roleText(r) : `<@&${r.roleId}>`).trim() + (r.desc ? ` ─ ${r.desc}` : '')) : [];
    const lines = [...d.lines.map((l, i) => lineText(d, l, i)), ...roleLines], div = dividerText(d);
    const block = lines.join(d.spacing ? '\n\n' : '\n');
    return [main.trim(), ...(block ? [div, block, div] : [div])].filter(Boolean).join('\n');
}

export const PANEL_BUTTON = 'mtr:b:', PANEL_SELECT = 'mtr:s', PANEL_MINE = 'mtr:m:';
/** 역할 목록. mine을 주면 지금 가진 역할이 미리 골라져 있어요(고른 사람에게만 보이는 답장용). */
export function roleMenu(customId: string, single: boolean, roles: RoleView[], mine?: (roleId: string) => boolean) {
    return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(single ? '하나를 골라 주세요' : '원하는 만큼 골라 주세요').setMinValues(0).setMaxValues(single ? 1 : roles.length)
        .addOptions(roles.map(r => ({ label: r.name.slice(0, 100) || '역할', value: r.roleId, ...(r.desc ? { description: r.desc.slice(0, 100) } : {}), ...(r.emoji ? { emoji: parseEmoji(r.emoji) as any } : {}), ...(mine ? { default: mine(r.roleId) } : {}) }))));
}
function panelRows(d: Design, roles: RoleView[]): ActionRowBuilder<MessageActionRowComponentBuilder>[] {
    if (d.panel === 'reaction' || !roles.length) return [];
    if (d.panel === 'select') return [roleMenu(PANEL_SELECT, d.single, roles)];
    const rows: ActionRowBuilder<MessageActionRowComponentBuilder>[] = [];
    for (let n = 0; n < roles.length; n += 5) rows.push(new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(roles.slice(n, n + 5).map(r => {
        const b = new ButtonBuilder().setCustomId(PANEL_BUTTON + r.roleId).setStyle(ButtonStyle.Secondary).setLabel(r.name.slice(0, 80) || '역할');
        return r.emoji ? b.setEmoji(r.emoji) : b;
    })));
    return rows;
}
function linkRow(d: Design, guildId: string) {
    const bs = d.buttons.filter(b => b.value && (b.label || b.emoji)).map(b => {
        const x = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(b.type === 'url' ? b.value : `https://discord.com/channels/${guildId}/${b.value}`);
        if (b.label) x.setLabel(b.label); if (b.emoji) x.setEmoji(b.emoji);
        return x;
    });
    return bs.length ? [new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(bs)] : [];
}

/** 카드 그림을 그려요(미리보기도 같은 함수). */
export function drawCard(d: Design, vars: Vars, item: ItemId) {
    const c = { ...d.card, title: fillText(d.card.title, vars, true), sub: fillText(d.card.sub, vars, true) };
    const pic = !d.card.picture ? null : isAuto(item) && item !== 'dm' ? { url: vars.avatar, name: vars.username } : { url: vars.serverIcon, name: vars.server };
    return renderMtplCard(c, pic);
}

/** 디스코드에 보낼 메시지. preview면 그림 파일은 붙이지 않고 자리만 알려 줘요(웹이 따로 불러와요). */
export async function buildMessage(item: ItemId, d: Design, ctx: BuildCtx): Promise<Built> {
    const v = ctx.vars, desc = fillText(bodyText(item, d, ctx), v), title = fillText(decoTitle(d), v, true);
    const files: AttachmentBuilder[] = []; let imageUrl: string | null = null;
    if (d.image === 'url' && d.imageUrl) imageUrl = d.imageUrl;
    else if (d.image === 'card') {
        if (ctx.preview) imageUrl = 'attachment://card.png';
        else { const buf = await drawCard(d, v, item).catch(e => { console.error('관리 템플릿 카드 그림 실패:', (e as Error)?.message); return null; }); if (buf) { files.push(new AttachmentBuilder(buf, { name: 'card.png' })); imageUrl = 'attachment://card.png'; } }
    } else if (d.image === 'upload' && d.imageId) {
        const name = `image${d.imageId.slice(d.imageId.lastIndexOf('.'))}`;
        if (ctx.preview) imageUrl = `attachment://${name}`;
        else { const buf = readImage(ctx.guild.id, d.imageId); if (buf) { files.push(new AttachmentBuilder(buf, { name })); imageUrl = `attachment://${name}`; } }
    }
    const top = fillText(d.top, v).trim(), ping = isAuto(item) && d.mention && v.mention ? v.mention : '';
    const components = [...(item === 'roles' ? panelRows(d, ctx.roles ?? []) : []), ...linkRow(d, ctx.guild.id)].slice(0, 5);
    // 알림은 들어온 사람 본인에게만 갈 수 있어요. @everyone이나 역할 멘션을 적어도 알림은 가지 않아요.
    const allowedMentions: Built['allowedMentions'] = { parse: [], ...(ping && v.userId ? { users: [v.userId] } : {}) };
    if (d.format === 'plain') {
        const foot = fillText(d.footer, v).trim();
        const fields = d.fields.map(f => `**${fillText(f.name, v)}**\n${fillText(f.value, v)}`).join('\n\n');
        const text = [ping && !top.includes(v.mention) ? ping : '', top, title ? `## ${title}` : '', desc, fields, foot ? `-# ${foot}` : ''].filter(Boolean).join('\n');
        if (len(text) > 2000) throw new TplError(`${itemInfo(item).label}이(가) 너무 길어요. 일반 글은 2000자까지예요. 내용을 줄이거나 상자 모양을 골라 주세요.`);
        return { content: text || undefined, embeds: [], components, files, allowedMentions };
    }
    if (len(desc) > 4000) throw new TplError(`${itemInfo(item).label}이(가) 너무 길어요. 4000자 안으로 줄여 주세요.`);
    const e = new EmbedBuilder().setColor(parseInt(d.color.slice(1), 16));
    if (title) e.setTitle(title.slice(0, 256));
    if (desc) e.setDescription(desc);
    if (d.footer) e.setFooter({ text: fillText(d.footer, v, true) });
    if (d.author) e.setAuthor({ name: fillText(d.author, v, true) });
    if (d.timestamp) e.setTimestamp();
    if (d.fields.length) e.addFields(d.fields.map(f => ({ name: fillText(f.name, v, true).slice(0, 256) || '\u200b', value: fillText(f.value, v).slice(0, 1024) || '\u200b', inline: f.inline })));
    const thumb = d.thumb === 'avatar' ? v.avatar : d.thumb === 'server' ? v.serverIcon : d.thumb === 'url' ? d.thumbUrl : null;
    if (thumb) e.setThumbnail(thumb);
    if (imageUrl) e.setImage(imageUrl);
    if (!title && !desc && !imageUrl && !d.fields.length && !d.author) e.setDescription('\u200b');
    const content = [ping && !top.includes(v.mention) ? ping : '', top].filter(Boolean).join(' ');
    return { content: content || undefined, embeds: [e], components, files, allowedMentions };
}
