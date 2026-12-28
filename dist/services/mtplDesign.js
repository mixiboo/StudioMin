"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PANEL_MINE = exports.PANEL_SELECT = exports.PANEL_BUTTON = exports.decoTitle = exports.isEmoji = exports.cleanText = exports.panelRole = exports.LIMITS = exports.PANEL_STYLES = exports.TplError = void 0;
exports.defaultDesign = defaultDesign;
exports.normalizeDesign = normalizeDesign;
exports.checkReady = checkReady;
exports.varsOf = varsOf;
exports.fillText = fillText;
exports.roleMenu = roleMenu;
exports.drawCard = drawCard;
exports.buildMessage = buildMessage;
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("./serverDecor");
const mtplCatalog_1 = require("./mtplCatalog");
const mtplCard_1 = require("./mtplCard");
const mtplImages_1 = require("./mtplImages");
class TplError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}
exports.TplError = TplError;
exports.PANEL_STYLES = [
    { id: 'button', label: '버튼', desc: '가장 쉬워요. 버튼을 누르면 바로 받아요.' },
    { id: 'select', label: '목록에서 고르기', desc: '역할이 많을 때 깔끔해요.' },
    { id: 'reaction', label: '이모지 반응', desc: '글 아래 이모지를 눌러 받아요.' },
];
exports.LIMITS = { title: 200, body: 2000, line: 300, lines: 25, footer: 200, author: 100, top: 500, fields: 8, buttons: 5, reactions: 5, variants: 5, roles: 20 };
const card = (bg, title, sub, picture) => ({ bg, layout: 'left', title, sub, picture, panel: true });
const emptyDesign = (t) => ({
    format: 'embed', title: '', deco: t.deco, body: '', lines: [], footer: '', color: t.color,
    bullet: t.bullet, customBullet: t.customBullet || '', divider: t.divider, customDivider: t.customDivider || '', spacing: false,
    author: '', timestamp: false, thumb: 'none', thumbUrl: '', image: 'none', imageUrl: '', imageId: '', card: card(t.card, '', '', false),
    top: '', mention: false, fields: [], buttons: [], reactions: [], variants: [], roles: [], panel: 'button', single: false, roleLine: t.roles.line,
});
const panelRole = (e) => ({ emoji: e.emoji, name: e.name, desc: e.desc || '', color: e.color || '', roleId: '' });
exports.panelRole = panelRole;
function defaultDesign(item, themeId, kindId, roleSetId) {
    const t = (0, mtplCatalog_1.themeOf)(themeId) ?? mtplCatalog_1.THEMES[0], k = (0, mtplCatalog_1.kindOf)(kindId), d = emptyDesign(t), [a, b, c] = t.marks;
    if (item === 'welcome')
        return { ...d, title: t.welcome.title, body: t.welcome.body, footer: t.welcome.footer, divider: 'none', thumb: 'avatar', timestamp: true, card: card(t.card, '환영해요, {username}님', '{server}의 {memberCount}번째 멤버예요', true) };
    if (item === 'leave')
        return { ...d, title: t.leave.title, body: t.leave.body, footer: t.leave.footer, color: t.leaveColor, divider: 'none', thumb: 'avatar', timestamp: true, card: card(t.card, '또 만나요, {username}님', '이제 {memberCount}명이 함께해요', true) };
    if (item === 'dm')
        return { ...d, title: `${a} ${'{server}에 온 걸 환영해요'}`, body: '{username}님, 들어와 주셔서 고마워요.\n처음이라면 아래 순서로 둘러보면 편해요.', lines: ['규칙을 읽어요', '역할을 골라요', '자기소개를 남기고 인사해요'], bullet: 'number', footer: '{server}에서 보낸 안내예요', thumb: 'server', card: card(t.card, '{server}', '환영해요, {username}님', false) };
    if (item === 'boost')
        return { ...d, title: `💎 부스트 고마워요`, body: `{user}님이 **{server}**를 부스트했어요!\n덕분에 서버가 더 좋아졌어요.\n\n> 지금까지 부스트 **{boostCount}개**`, footer: '진심으로 고마워요 ♡', color: '#FF7AE0', divider: 'none', thumb: 'avatar', timestamp: true, card: card('heart', '부스트 고마워요!', '{username}님 덕분에 부스트 {boostCount}개', true), reactions: ['💎', '🎉'] };
    if (item === 'rules')
        return { ...d, title: t.rules.title, body: t.rules.intro, lines: [...(k?.rules ?? t.rules.lines ?? mtplCatalog_1.RULE_LINES)], footer: t.rules.footer, card: card(t.card, '서버 규칙', '{server}', false) };
    if (item === 'guide')
        return { ...d, title: `${a} 서버 이용 안내`, body: '**{server}**에 처음 오셨나요?\n채널마다 하는 일을 알려 드릴게요.', lines: [...(k?.guide ?? ['📜 규칙 | 먼저 읽어 주세요', '💬 수다 | 편하게 이야기해요', '🎭 역할 받기 | 원하는 역할을 골라요', '🔊 음성방 | 들어가서 같이 놀아요'])].map(l => l.replace(/^(.+?) \| /, '**$1** ─ ')), bullet: 'none', footer: '궁금한 점은 언제든 물어봐 주세요', thumb: 'server', card: card(t.card, '서버 이용 안내', '{server}에서 즐겁게 지내는 방법', false) };
    if (item === 'intro')
        return { ...d, title: `${b} 자기소개 양식`, body: '아래 양식을 복사해서 채널에 적어 주세요.\n쓰기 싫은 칸은 비워도 괜찮아요.', lines: (k?.intro ?? ['이름(닉네임)', '좋아하는 것', '자주 오는 시간', '하고 싶은 말']).map(l => `**${l}** :`), footer: '서로 인사하면 금방 친해져요', reactions: ['👋'], card: card(t.card, '자기소개', '나를 소개해 주세요', false) };
    if (item === 'faq')
        return { ...d, title: `${c} 자주 묻는 질문`, body: '질문하기 전에 한 번 읽어 주세요.', lines: [], bullet: 'none', footer: '답이 없으면 운영진에게 물어봐 주세요', fields: (k?.faq ?? ['역할은 어떻게 받나요? | 역할 받기 채널에서 원하는 것을 누르면 바로 받아요.', '문의는 어디에 하나요? | 운영진을 부르거나 티켓을 열어 주세요.']).map(l => { const [q, ans] = l.split(' | '); return { name: `Q. ${q}`, value: ans, inline: false }; }), card: card(t.card, '자주 묻는 질문', '먼저 읽어 주세요', false) };
    if (item === 'notice')
        return { ...d, title: k?.notice?.title ?? '📢 공지 제목을 적어 주세요', body: k?.notice?.body ?? '안녕하세요, **{server}** 운영진이에요.\n여기에 알리고 싶은 내용을 적어 주세요.', lines: [...(k?.notice?.lines ?? ['**언제** : {date}', '**어디서** : 서버 안에서', '**누가** : 모두 함께'])], bullet: t.bullet === 'circle' || t.bullet === 'number' ? 'arrow' : t.bullet, footer: '{server} 운영진', timestamp: true, card: card(t.card, k?.notice?.card ?? '공지', '{server}', false) };
    const s = (0, mtplCatalog_1.roleSetOf)(roleSetId ?? k?.roleSet) ?? mtplCatalog_1.ROLE_SETS[0];
    return { ...d, title: t.roles.title.replace('{set}', s.label), body: t.roles.intro, footer: t.roles.footer, bullet: 'none', roles: s.roles.map(exports.panelRole), single: !!s.single, panel: s.roles.length > 10 ? 'select' : 'button', card: card(t.card, s.label, '원하는 역할을 골라 주세요', false) };
}
const HEX = /^#[0-9a-f]{6}$/i;
const len = (s) => [...s].length;
const cleanText = (v, max, what, def = '') => {
    if (v === undefined || v === null)
        return def;
    if (typeof v !== 'string')
        throw new TplError(`${what}을(를) 확인해 주세요.`);
    const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
    if (len(s) > max)
        throw new TplError(`${what}은(는) ${max}자까지 쓸 수 있어요.`);
    return s;
};
exports.cleanText = cleanText;
const httpsUrl = (v, what) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s)
        return '';
    let u = null;
    try {
        u = new URL(s);
    }
    catch { }
    if (!u || u.protocol !== 'https:' || s.length > 500)
        throw new TplError(`${what} 주소는 https:// 로 시작해야 해요.`);
    return s;
};
const CUSTOM_EMOJI = /^<a?:\w{2,32}:\d{15,22}>$/, UNICODE_EMOJI = /^(?:\p{Regional_Indicator}{2}|[#*0-9]\ufe0f?\u20e3|\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)*)$/u;
const isEmoji = (s) => CUSTOM_EMOJI.test(s) || UNICODE_EMOJI.test(s);
exports.isEmoji = isEmoji;
const emojiIn = (v, what, required = false) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s && !required)
        return '';
    if (!(0, exports.isEmoji)(s))
        throw new TplError(`${what}에는 이모지 하나만 넣어 주세요.`);
    return s;
};
const list = (v, max, what) => {
    if (v === undefined || v === null)
        return [];
    if (!Array.isArray(v))
        throw new TplError(`${what} 목록을 확인해 주세요.`);
    if (v.length > max)
        throw new TplError(`${what}은(는) ${max}개까지 넣을 수 있어요.`);
    return v;
};
const oneOf = (v, ids, def) => (ids.includes(v) ? v : def);
function normalizeDesign(item, input, base) {
    const v = input && typeof input === 'object' ? input : {}, auto = (0, mtplCatalog_1.isAuto)(item);
    const text = (k, max, what) => (0, exports.cleanText)(v[k], max, what, base[k]);
    const has = (k) => v[k] !== undefined && v[k] !== null;
    const d = {
        format: oneOf(v.format, ['embed', 'plain'], base.format),
        title: text('title', exports.LIMITS.title, '제목').replace(/\n/g, ' ').trim(), deco: oneOf(v.deco, mtplCatalog_1.TITLE_DECOS.map(x => x.id), base.deco),
        body: text('body', exports.LIMITS.body, '내용'),
        lines: has('lines') ? list(v.lines, exports.LIMITS.lines, '항목').map(l => (0, exports.cleanText)(l, exports.LIMITS.line, '항목 한 줄').trim()).filter(Boolean) : base.lines,
        footer: text('footer', exports.LIMITS.footer, '꼬리말').replace(/\n/g, ' ').trim(),
        color: typeof v.color === 'string' && HEX.test(v.color) ? v.color.toUpperCase() : base.color,
        bullet: oneOf(v.bullet, serverDecor_1.BULLETS.map(x => x.id), base.bullet), customBullet: (0, exports.cleanText)(v.customBullet, 12, '직접 적은 기호', base.customBullet).trim(),
        divider: oneOf(v.divider, serverDecor_1.DIVIDERS.map(x => x.id), base.divider), customDivider: (0, exports.cleanText)(v.customDivider, 60, '직접 적은 구분선', base.customDivider).trim(),
        spacing: typeof v.spacing === 'boolean' ? v.spacing : base.spacing,
        author: text('author', exports.LIMITS.author, '작성자 줄').replace(/\n/g, ' ').trim(), timestamp: typeof v.timestamp === 'boolean' ? v.timestamp : base.timestamp,
        thumb: oneOf(v.thumb, auto ? ['none', 'avatar', 'server', 'url'] : ['none', 'server', 'url'], base.thumb), thumbUrl: has('thumbUrl') ? httpsUrl(v.thumbUrl, '작은 그림') : base.thumbUrl,
        image: oneOf(v.image, ['none', 'card', 'url', 'upload'], base.image), imageUrl: has('imageUrl') ? httpsUrl(v.imageUrl, '큰 그림') : base.imageUrl,
        imageId: typeof v.imageId === 'string' && /^[0-9a-f]{24}\.(png|jpg)$/.test(v.imageId) ? v.imageId : has('imageId') ? '' : base.imageId,
        card: (0, mtplCard_1.normalizeCard)(v.card, base.card),
        top: text('top', exports.LIMITS.top, '위쪽 글'), mention: typeof v.mention === 'boolean' ? v.mention : base.mention,
        fields: has('fields') ? list(v.fields, exports.LIMITS.fields, '칸').map(f => ({ name: (0, exports.cleanText)(f?.name, 200, '칸 이름').trim(), value: (0, exports.cleanText)(f?.value, 1000, '칸 내용').trim(), inline: !!f?.inline })).filter(f => f.name || f.value) : base.fields,
        buttons: has('buttons') ? list(v.buttons, exports.LIMITS.buttons, '바로 가기 버튼').map(b => {
            const type = b?.type === 'url' ? 'url' : 'channel';
            return { label: (0, exports.cleanText)(b?.label, 60, '버튼 이름').replace(/\n/g, ' ').trim(), emoji: emojiIn(b?.emoji, '버튼 이모지'), type, value: type === 'url' ? httpsUrl(b?.value, '버튼') : /^\d{5,25}$/.test(String(b?.value ?? '')) ? String(b.value) : '' };
        }) : base.buttons,
        reactions: has('reactions') ? [...new Set(list(v.reactions, exports.LIMITS.reactions, '붙일 반응').map(e => emojiIn(e, '붙일 반응')).filter(Boolean))] : base.reactions,
        variants: auto && has('variants') ? list(v.variants, exports.LIMITS.variants, '번갈아 보낼 문구').map(x => (0, exports.cleanText)(x, exports.LIMITS.body, '번갈아 보낼 문구')).filter(x => x.trim()) : auto ? base.variants : [],
        roles: item !== 'roles' ? [] : has('roles') ? list(v.roles, exports.LIMITS.roles, '역할').map((r, n) => {
            const name = (0, exports.cleanText)(r?.name, 100, '역할 이름').replace(/\n/g, ' ').trim(), roleId = /^\d{5,25}$/.test(String(r?.roleId ?? '')) ? String(r.roleId) : '';
            if (!name && !roleId)
                throw new TplError(`${n + 1}번째 역할의 이름을 적어 주세요.`);
            return { emoji: emojiIn(r?.emoji, `'${name || n + 1}' 역할의 이모지`), name, desc: (0, exports.cleanText)(r?.desc, 80, '역할 설명').replace(/\n/g, ' ').trim(), color: typeof r?.color === 'string' && HEX.test(r.color) ? r.color.toUpperCase() : '', roleId };
        }) : base.roles,
        panel: oneOf(v.panel, ['button', 'select', 'reaction'], base.panel), single: typeof v.single === 'boolean' ? v.single : base.single,
        roleLine: text('roleLine', 60, '역할 줄 모양').replace(/\n/g, ' ') || '{emoji} {role}',
    };
    if (!/{role}/.test(d.roleLine))
        d.roleLine += ' {role}';
    if (item === 'roles' && d.panel === 'reaction') {
        const seen = new Set();
        for (const r of d.roles) {
            if (!r.emoji)
                throw new TplError(`이모지 반응 방식은 역할마다 이모지가 필요해요. '${r.name}' 역할에 이모지를 넣어 주세요.`);
            if (seen.has(r.emoji))
                throw new TplError(`${r.emoji} 이모지를 두 역할이 같이 쓰고 있어요. 하나를 바꿔 주세요.`);
            seen.add(r.emoji);
        }
    }
    return d;
}
function checkReady(item, d) {
    const label = (0, mtplCatalog_1.itemInfo)(item).label;
    if (item === 'roles' && !d.roles.length)
        throw new TplError('역할 받기에 역할을 하나 이상 넣어 주세요.');
    if (!d.title && !d.body.trim() && !d.lines.length && !d.fields.length && !d.top.trim() && d.image === 'none')
        throw new TplError(`${label}에 보여 줄 내용을 적어 주세요.`);
    for (const f of d.fields)
        if (!f.name || !f.value)
            throw new TplError(`${label}: 칸의 이름과 내용을 모두 적어 주세요.`);
    for (const b of d.buttons) {
        if (!b.value)
            throw new TplError(`${label}: 바로 가기 버튼에 연결할 ${b.type === 'url' ? '주소를 적어' : '채널을 골라'} 주세요.`);
        if (!b.label && !b.emoji)
            throw new TplError(`${label}: 바로 가기 버튼 이름을 적어 주세요.`);
    }
    if (d.thumb === 'url' && !d.thumbUrl)
        throw new TplError(`${label}: 작은 그림 주소를 적어 주세요.`);
    if (d.image === 'url' && !d.imageUrl)
        throw new TplError(`${label}: 큰 그림 주소를 적어 주세요.`);
    if (d.image === 'upload' && !d.imageId)
        throw new TplError(`${label}: 올릴 그림을 골라 주세요.`);
}
function varsOf(guild, who) {
    return {
        mention: who?.mention ?? '', username: who?.username ?? '', avatar: who?.avatar, userId: who?.userId,
        server: guild.name, serverIcon: guild.iconURL?.({ size: 256 }) ?? null, memberCount: guild.memberCount ?? 0, boostCount: guild.premiumSubscriptionCount ?? 0,
        accountAge: who?.createdAt ? Math.floor((Date.now() - who.createdAt) / 86400000) : undefined,
    };
}
const safeName = (s) => s.replace(/([*_~|`>#\\])/g, '\\$1');
function fillText(s, v, plain = false) {
    const map = {
        user: plain ? v.username : v.mention, username: plain ? v.username : safeName(v.username), server: plain ? v.server : safeName(v.server), memberCount: v.memberCount.toLocaleString('ko-KR'),
        boostCount: String(v.boostCount), accountAge: v.accountAge === undefined ? '' : String(v.accountAge),
        date: new Date().toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }),
    };
    return s.replace(/{(user|username|server|memberCount|boostCount|accountAge|date)}/g, (_, k) => map[k]);
}
const dividerText = (d) => (d.divider === 'custom' ? d.customDivider : serverDecor_1.DIVIDERS.find(x => x.id === d.divider)?.text ?? '');
const NUMBERED = ['code', 'circle', 'number', 'roman', 'dark'];
function lineText(d, l, i) {
    const b = d.bullet === 'custom' ? d.customBullet : serverDecor_1.BULLETS.find(x => x.id === d.bullet)?.fmt(i) ?? '';
    return b && (NUMBERED.includes(d.bullet) || !(0, serverDecor_1.existingEmoji)(l)) ? `${b} ${l}` : l;
}
const decoTitle = (d) => (d.title ? mtplCatalog_1.TITLE_DECOS.find(x => x.id === d.deco).fmt(d.title) : '');
exports.decoTitle = decoTitle;
function bodyText(item, d, ctx) {
    const pool = [d.body, ...d.variants].filter(x => x.trim());
    const main = pool.length > 1 ? pool[(ctx.variant ?? Math.floor(Math.random() * pool.length)) % pool.length] : d.body;
    const roleLines = item === 'roles' ? (ctx.roles ?? []).map(r => d.roleLine.replace('{emoji}', r.emoji).replace('{role}', ctx.roleText ? ctx.roleText(r) : `<@&${r.roleId}>`).trim() + (r.desc ? ` ─ ${r.desc}` : '')) : [];
    const lines = [...d.lines.map((l, i) => lineText(d, l, i)), ...roleLines], div = dividerText(d);
    const block = lines.join(d.spacing ? '\n\n' : '\n');
    return [main.trim(), ...(block ? [div, block, div] : [div])].filter(Boolean).join('\n');
}
exports.PANEL_BUTTON = 'mtr:b:', exports.PANEL_SELECT = 'mtr:s', exports.PANEL_MINE = 'mtr:m:';
function roleMenu(customId, single, roles, mine) {
    return new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(single ? '하나를 골라 주세요' : '원하는 만큼 골라 주세요').setMinValues(0).setMaxValues(single ? 1 : roles.length)
        .addOptions(roles.map(r => ({ label: r.name.slice(0, 100) || '역할', value: r.roleId, ...(r.desc ? { description: r.desc.slice(0, 100) } : {}), ...(r.emoji ? { emoji: (0, discord_js_1.parseEmoji)(r.emoji) } : {}), ...(mine ? { default: mine(r.roleId) } : {}) }))));
}
function panelRows(d, roles) {
    if (d.panel === 'reaction' || !roles.length)
        return [];
    if (d.panel === 'select')
        return [roleMenu(exports.PANEL_SELECT, d.single, roles)];
    const rows = [];
    for (let n = 0; n < roles.length; n += 5)
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(roles.slice(n, n + 5).map(r => {
            const b = new discord_js_1.ButtonBuilder().setCustomId(exports.PANEL_BUTTON + r.roleId).setStyle(discord_js_1.ButtonStyle.Secondary).setLabel(r.name.slice(0, 80) || '역할');
            return r.emoji ? b.setEmoji(r.emoji) : b;
        })));
    return rows;
}
function linkRow(d, guildId) {
    const bs = d.buttons.filter(b => b.value && (b.label || b.emoji)).map(b => {
        const x = new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(b.type === 'url' ? b.value : `https://discord.com/channels/${guildId}/${b.value}`);
        if (b.label)
            x.setLabel(b.label);
        if (b.emoji)
            x.setEmoji(b.emoji);
        return x;
    });
    return bs.length ? [new discord_js_1.ActionRowBuilder().addComponents(bs)] : [];
}
function drawCard(d, vars, item) {
    const c = { ...d.card, title: fillText(d.card.title, vars, true), sub: fillText(d.card.sub, vars, true) };
    const pic = !d.card.picture ? null : (0, mtplCatalog_1.isAuto)(item) && item !== 'dm' ? { url: vars.avatar, name: vars.username } : { url: vars.serverIcon, name: vars.server };
    return (0, mtplCard_1.renderMtplCard)(c, pic);
}
async function buildMessage(item, d, ctx) {
    const v = ctx.vars, desc = fillText(bodyText(item, d, ctx), v), title = fillText((0, exports.decoTitle)(d), v, true);
    const files = [];
    let imageUrl = null;
    if (d.image === 'url' && d.imageUrl)
        imageUrl = d.imageUrl;
    else if (d.image === 'card') {
        if (ctx.preview)
            imageUrl = 'attachment://card.png';
        else {
            const buf = await drawCard(d, v, item).catch(e => { console.error('관리 템플릿 카드 그림 실패:', e?.message); return null; });
            if (buf) {
                files.push(new discord_js_1.AttachmentBuilder(buf, { name: 'card.png' }));
                imageUrl = 'attachment://card.png';
            }
        }
    }
    else if (d.image === 'upload' && d.imageId) {
        const name = `image${d.imageId.slice(d.imageId.lastIndexOf('.'))}`;
        if (ctx.preview)
            imageUrl = `attachment://${name}`;
        else {
            const buf = (0, mtplImages_1.readImage)(ctx.guild.id, d.imageId);
            if (buf) {
                files.push(new discord_js_1.AttachmentBuilder(buf, { name }));
                imageUrl = `attachment://${name}`;
            }
        }
    }
    const top = fillText(d.top, v).trim(), ping = (0, mtplCatalog_1.isAuto)(item) && d.mention && v.mention ? v.mention : '';
    const components = [...(item === 'roles' ? panelRows(d, ctx.roles ?? []) : []), ...linkRow(d, ctx.guild.id)].slice(0, 5);
    const allowedMentions = { parse: [], ...(ping && v.userId ? { users: [v.userId] } : {}) };
    if (d.format === 'plain') {
        const foot = fillText(d.footer, v).trim();
        const fields = d.fields.map(f => `**${fillText(f.name, v)}**\n${fillText(f.value, v)}`).join('\n\n');
        const text = [ping && !top.includes(v.mention) ? ping : '', top, title ? `## ${title}` : '', desc, fields, foot ? `-# ${foot}` : ''].filter(Boolean).join('\n');
        if (len(text) > 2000)
            throw new TplError(`${(0, mtplCatalog_1.itemInfo)(item).label}이(가) 너무 길어요. 일반 글은 2000자까지예요. 내용을 줄이거나 상자 모양을 골라 주세요.`);
        return { content: text || undefined, embeds: [], components, files, allowedMentions };
    }
    if (len(desc) > 4000)
        throw new TplError(`${(0, mtplCatalog_1.itemInfo)(item).label}이(가) 너무 길어요. 4000자 안으로 줄여 주세요.`);
    const e = new discord_js_1.EmbedBuilder().setColor(parseInt(d.color.slice(1), 16));
    if (title)
        e.setTitle(title.slice(0, 256));
    if (desc)
        e.setDescription(desc);
    if (d.footer)
        e.setFooter({ text: fillText(d.footer, v, true) });
    if (d.author)
        e.setAuthor({ name: fillText(d.author, v, true) });
    if (d.timestamp)
        e.setTimestamp();
    if (d.fields.length)
        e.addFields(d.fields.map(f => ({ name: fillText(f.name, v, true).slice(0, 256) || '\u200b', value: fillText(f.value, v).slice(0, 1024) || '\u200b', inline: f.inline })));
    const thumb = d.thumb === 'avatar' ? v.avatar : d.thumb === 'server' ? v.serverIcon : d.thumb === 'url' ? d.thumbUrl : null;
    if (thumb)
        e.setThumbnail(thumb);
    if (imageUrl)
        e.setImage(imageUrl);
    if (!title && !desc && !imageUrl && !d.fields.length && !d.author)
        e.setDescription('\u200b');
    const content = [ping && !top.includes(v.mention) ? ping : '', top].filter(Boolean).join(' ');
    return { content: content || undefined, embeds: [e], components, files, allowedMentions };
}
