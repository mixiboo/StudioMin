"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleManageTemplateInteraction = handleManageTemplateInteraction;
const botPerms_1 = require("../utils/botPerms");
const node_crypto_1 = __importDefault(require("node:crypto"));
const discord_js_1 = require("discord.js");
const manageTemplates_1 = require("../services/manageTemplates");
const mtplCatalog_1 = require("../services/mtplCatalog");
const mtplDesign_1 = require("../services/mtplDesign");
const dashboardLink_1 = require("../utils/dashboardLink");
const COLOR = 0xB9A3E3;
const text = [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement];
const BASIC = ['welcome', 'leave', 'rules', 'roles'];
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('관리템플릿')
    .setDescription('환영·퇴장·규칙·역할 받기 글을 예쁘게 꾸며서 올리고 고쳐요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('시작').setDescription('처음이라면 여기부터 해요. 서버 종류와 분위기만 고르면 알아서 채워 드려요.'))
    .addSubcommand(s => s.setName('적용').setDescription('테마를 바로 골라 미리 보고 적용해요.')
    .addStringOption(o => o.setName('테마').setDescription('분위기').setRequired(true).addChoices(...manageTemplates_1.THEMES.map(t => ({ name: `${t.label} ─ ${t.description}`.slice(0, 100), value: t.id }))))
    .addStringOption(o => o.setName('항목').setDescription('적용할 것 (기본: 환영·퇴장·규칙·역할 받기)').addChoices({ name: '기본 네 가지 한 번에', value: 'all' }, ...manageTemplates_1.ITEMS.map(i => ({ name: `${i.emoji} ${i.label}만`, value: i.id }))))
    .addStringOption(o => o.setName('서버종류').setDescription('서버에 맞는 규칙과 안내 문구로 채워요').addChoices(...manageTemplates_1.SERVER_KINDS.map(k => ({ name: `${k.emoji} ${k.label} ─ ${k.description}`.slice(0, 100), value: k.id }))))
    .addStringOption(o => o.setName('역할세트').setDescription('역할 받기에 넣을 역할 묶음').addChoices(...manageTemplates_1.ROLE_SETS.map(s => ({ name: `${s.label} ─ ${s.description}`.slice(0, 100), value: s.id }))))
    .addChannelOption(o => o.setName('채널').setDescription('항목을 하나만 고르면 여기에 올려요').addChannelTypes(...text))
    .addChannelOption(o => o.setName('환영채널').setDescription('환영 메시지 채널 (비우면 지금 설정이나 알맞은 채널)').addChannelTypes(...text))
    .addChannelOption(o => o.setName('퇴장채널').setDescription('퇴장 메시지 채널 (비우면 지금 설정이나 환영 채널)').addChannelTypes(...text))
    .addChannelOption(o => o.setName('규칙채널').setDescription('규칙 안내를 올릴 채널 (비우면 알맞은 채널, 없으면 만들지 물어봐요)').addChannelTypes(...text))
    .addChannelOption(o => o.setName('역할채널').setDescription('역할 받기 글을 올릴 채널 (비우면 알맞은 채널, 없으면 만들지 물어봐요)').addChannelTypes(...text)))
    .addSubcommand(s => s.setName('수정').setDescription('지금 쓰는 글의 제목과 내용을 바로 고쳐요.'))
    .addSubcommand(s => s.setName('내템플릿').setDescription('저장해 둔 내 템플릿을 골라 적용해요.'))
    .addSubcommand(s => s.setName('목록').setDescription('테마와 역할 묶음, 지금 쓰고 있는 글을 봐요.'))
    .addSubcommand(s => s.setName('되돌리기').setDescription('마지막 적용을 되돌려요. 올린 글과 새로 만든 역할·채널을 지워요.'));
const wizards = new Map();
const LIFE = 14 * 60000;
function open(w) {
    const now = Date.now();
    for (const [k, v] of wizards)
        if (v.exp < now)
            wizards.delete(k);
    const token = node_crypto_1.default.randomBytes(6).toString('hex');
    wizards.set(token, { ...w, exp: now + LIFE });
    return token;
}
const id = (action, token) => `mtpl:${action}:${token}`;
const row = (...c) => new discord_js_1.ActionRowBuilder().addComponents(...c);
const button = (action, token, label, style = discord_js_1.ButtonStyle.Secondary) => new discord_js_1.ButtonBuilder().setCustomId(id(action, token)).setLabel(label).setStyle(style);
const chText = (v, item) => (item === 'dm' ? '새 멤버의 개인 메시지' : v === manageTemplates_1.NEW_CHANNEL ? `#${(0, manageTemplates_1.itemInfo)(item).newChannel} (새로 만들어요)` : v === manageTemplates_1.SAME_AS_WELCOME ? '환영 메시지와 같은 채널' : v ? `<#${v}>` : '채널을 못 찾았어요');
async function show(guild, w, token, i) {
    const step = (n) => (w.guided ? `${n}/4 · ` : '');
    if (w.step === 'kind')
        return {
            embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${step(1)}어떤 서버인가요?`).setDescription('고르면 서버에 맞는 규칙, 안내 글, 역할로 채워 드려요.\n마음에 안 들면 나중에 모두 바꿀 수 있으니 편하게 골라 주세요.')],
            components: [row(new discord_js_1.StringSelectMenuBuilder().setCustomId(id('kind', token)).setPlaceholder('서버 종류를 골라 주세요').addOptions(manageTemplates_1.SERVER_KINDS.map(k => ({ label: k.label, description: k.description, emoji: k.emoji, value: k.id })))), row(button('cancel', token, '그만두기'))],
        };
    if (w.step === 'theme') {
        const best = (0, mtplCatalog_1.kindOf)(w.kind)?.themes ?? [], list = [...manageTemplates_1.THEMES].sort((a, b) => (best.indexOf(a.id) + 1 || 99) - (best.indexOf(b.id) + 1 || 99));
        return {
            embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${step(2)}어떤 분위기가 좋아요?`).setDescription(`색, 제목 장식, 구분선이 한 번에 바뀌어요.\n${(0, mtplCatalog_1.kindOf)(w.kind)?.label ?? '서버'}에는 이런 분위기가 잘 어울려요: ${best.slice(0, 3).map(manageTemplates_1.themeLabel).join(', ')}`)],
            components: [row(new discord_js_1.StringSelectMenuBuilder().setCustomId(id('theme', token)).setPlaceholder('분위기를 골라 주세요').addOptions(list.map(t => ({ label: t.label.slice(0, 100), description: t.description.slice(0, 100), value: t.id })))), row(button('back', token, '이전'), button('cancel', token, '그만두기'))],
        };
    }
    if (w.step === 'items')
        return {
            embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${step(3)}무엇을 만들까요?`).setDescription(`추천하는 것을 미리 골라 뒀어요. 그대로 두고 다음을 눌러도 돼요.\n\n${manageTemplates_1.ITEMS.map(x => `${w.items.includes(x.id) ? '✅' : '▫️'} ${x.emoji} **${x.label}** ─ ${x.hint}`).join('\n')}`)],
            components: [row(new discord_js_1.StringSelectMenuBuilder().setCustomId(id('items', token)).setPlaceholder('만들 것을 모두 골라 주세요').setMinValues(1).setMaxValues(manageTemplates_1.ITEMS.length).addOptions(manageTemplates_1.ITEMS.map(x => ({ label: x.label, emoji: x.emoji, description: x.hint.slice(0, 100), value: x.id, default: w.items.includes(x.id) })))), row(button('back', token, '이전'), button('next', token, '다음', discord_js_1.ButtonStyle.Primary), button('cancel', token, '그만두기'))],
        };
    if (w.step === 'channel') {
        const { missing, blocked } = await (0, manageTemplates_1.missingChannels)(guild, { theme: w.theme, kind: w.kind, items: w.plan });
        const rows = (w.ask ?? []).map(x => ({ id: x, name: (0, manageTemplates_1.itemInfo)(x).newChannel, deleted: !!missing.find(m => m.id === x)?.deleted })), first = (0, manageTemplates_1.itemInfo)(rows[0].id), here = i.channel && text.includes(i.channel.type);
        return {
            embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('채널이 없어요. 새로 만들까요?').setDescription([
                    ...rows.map(r => `${(0, manageTemplates_1.itemInfo)(r.id).emoji} **${(0, manageTemplates_1.itemInfo)(r.id).label}** → \`#${r.name}\`${r.deleted ? ' (쓰던 채널이 지워졌어요)' : ''}`), '',
                    blocked ? `🔒 ${blocked}` : '새로 만들기를 누르면 위 이름으로 만들어요. 채널은 마지막에 올리기를 눌러야 생겨요.',
                    `있는 채널을 쓰려면 아래에서 골라 주세요.${rows.length > 1 ? ' 하나씩 차례로 물어봐요.' : ''}`,
                ].join('\n'))],
            components: [
                row(new discord_js_1.ChannelSelectMenuBuilder().setCustomId(id('pickch', token)).setPlaceholder(`${first.label}에 쓸 채널 고르기`).addChannelTypes(...text)),
                row(button('newch', token, rows.length > 1 ? `${rows.length}개 새로 만들기` : '새로 만들기', discord_js_1.ButtonStyle.Success).setDisabled(!!blocked), ...(here ? [button('herech', token, '지금 이 채널 쓰기')] : []), ...(w.guided ? [button('back', token, '이전')] : []), button('cancel', token, '그만두기')),
            ],
        };
    }
    const member = i.inCachedGuild() ? i.member : null, actor = { id: w.userId, member };
    const rows = await (0, manageTemplates_1.checkApply)(guild, { theme: w.theme, kind: w.kind, items: w.plan }, actor), bad = rows.filter(r => r.level === 'bad'), warn = rows.filter(r => r.level === 'warn');
    const mark = (x) => (bad.some(r => r.id === x) ? '⛔' : warn.some(r => r.id === x) ? '⚠️' : (0, manageTemplates_1.itemInfo)(x).emoji);
    const head = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${step(4)}이렇게 올릴게요`).setDescription([
        `**${(0, manageTemplates_1.themeLabel)(w.theme)}**${w.kind ? ` · ${(0, mtplCatalog_1.kindOf)(w.kind).label}` : ''}`, '',
        ...w.plan.map(p => `${mark(p.id)} **${(0, manageTemplates_1.itemInfo)(p.id).label}** → ${chText(p.channelId, p.id)}`),
        ...(bad.length ? ['', '**먼저 고쳐 주세요**', ...bad.map(r => `• ${r.text}`)] : []), ...(warn.length ? ['', '**알아 두세요**', ...warn.slice(0, 8).map(r => `• ${r.text}`)] : []),
        '', '아래 목록에서 글을 골라 미리 볼 수 있어요. 적용한 뒤에도 `/관리템플릿 되돌리기`로 돌릴 수 있어요.',
    ].join('\n').slice(0, 4000));
    const out = { embeds: [head], components: [], files: [] };
    const p = w.plan.find(x => x.id === w.view);
    if (p && member) {
        const roles = p.id === 'roles' ? (0, manageTemplates_1.rolePlan)(guild, p.design.roles, actor).filter(r => !r.problem).map((r, n) => ({ emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.existingId ?? `new${n}` })) : undefined;
        try {
            const m = await (0, manageTemplates_1.buildMessage)(p.id, p.design, { guild, vars: (0, manageTemplates_1.memberVars)(member), roles, roleText: r => `**@${r.name}**` });
            out.embeds.push(...(m.embeds.length ? m.embeds : [new discord_js_1.EmbedBuilder().setColor(COLOR).setDescription(m.content || '\u200b')]));
            out.files = m.files;
        }
        catch (e) {
            out.embeds.push(new discord_js_1.EmbedBuilder().setColor(0xED4245).setDescription((0, botPerms_1.whyFailed)(e)));
        }
    }
    out.components = (0, dashboardLink_1.withDashboard)([
        row(new discord_js_1.StringSelectMenuBuilder().setCustomId(id('view', token)).setPlaceholder('미리 볼 글을 골라 주세요').addOptions(w.plan.map(x => ({ label: (0, manageTemplates_1.itemInfo)(x.id).label, emoji: (0, manageTemplates_1.itemInfo)(x.id).emoji, value: x.id, default: x.id === w.view })))),
        row(...(w.guided ? [button('back', token, '이전')] : []), button('go', token, w.plan.length > 1 ? `${w.plan.length}개 한 번에 올리기` : '올리기', discord_js_1.ButtonStyle.Success).setDisabled(!!bad.length), button('cancel', token, '그만두기')),
    ], 'mtemplates', guild.id, '대시보드에서 꾸미기');
    return out;
}
async function planFor(guild, w, pick = {}) {
    const s = await (0, manageTemplates_1.suggestChannels)(guild);
    return w.items.map(x => ({ id: x, channelId: pick[x] ?? s[x].value, design: (0, manageTemplates_1.defaultDesign)(x, w.theme, w.kind, w.roleSet) }));
}
async function settle(guild, w) {
    w.ask = (await (0, manageTemplates_1.missingChannels)(guild, { theme: w.theme, kind: w.kind, items: w.plan })).missing.map(m => m.id);
    w.step = w.ask.length ? 'channel' : 'confirm';
    return w;
}
const resultText = (r) => `✨ **${r.theme}** 분위기로 올렸어요.\n${r.done.map(x => `• ${x.url ? `[${x.text}](${x.url})` : x.text}`).join('\n')}${r.warnings.length ? `\n\n⚠️ 확인해 주세요\n${r.warnings.map(x => `• ${x}`).join('\n')}` : ''}\n\n내용을 고치고 싶으면 \`/관리템플릿 수정\`이나 대시보드를 써 주세요.`.slice(0, 1990);
async function execute(interaction) {
    if (!interaction.inCachedGuild())
        return interaction.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = interaction.options.getSubcommand(), guild = interaction.guild, me = { guildId: guild.id, userId: interaction.user.id };
    const dash = (label = '대시보드에서 꾸미기') => (0, dashboardLink_1.withDashboard)([], 'mtemplates', guild.id, label);
    await interaction.deferReply({ ephemeral: true });
    try {
        if (sub === '시작') {
            const w = { ...me, step: 'kind', guided: true, theme: 'lavender', items: BASIC, plan: [], view: null };
            const token = open(w);
            return await interaction.editReply(await show(guild, wizards.get(token), token, interaction));
        }
        if (sub === '목록') {
            const use = await (0, manageTemplates_1.currentUse)(guild), e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🗂️ 관리 템플릿')
                .setDescription(`처음이면 \`/관리템플릿 시작\`을 써 주세요. 고르기만 하면 돼요.`)
                .addFields({ name: '지금 쓰고 있는 글', value: ([...use.auto.filter(a => a.on).map(a => `${(0, manageTemplates_1.itemInfo)(a.id).emoji} ${(0, manageTemplates_1.itemInfo)(a.id).label}${a.channelId ? ` → <#${a.channelId}>` : ''}`), ...use.posts.slice(0, 10).map(p => `${(0, manageTemplates_1.itemInfo)(p.item).emoji} [${(0, manageTemplates_1.itemInfo)(p.item).label}](${p.url}) → <#${p.channelId}>`)].join('\n') || '아직 없어요.').slice(0, 1024) }, { name: `테마 ${manageTemplates_1.THEMES.length}가지`, value: manageTemplates_1.THEMES.map(t => t.label).join(' · ').slice(0, 1024) }, { name: `역할 묶음 ${manageTemplates_1.ROLE_SETS.length}가지`, value: manageTemplates_1.ROLE_SETS.map(s => `**${s.label}** ─ ${s.description}`).join('\n').slice(0, 1024) }, { name: '만들 수 있는 글', value: manageTemplates_1.ITEMS.map(x => `${x.emoji} ${x.label}`).join(' · ') });
            const last = (0, manageTemplates_1.lastSummary)(guild.id);
            if (last)
                e.setFooter({ text: `마지막 적용: ${last.theme} · ${last.items.map(x => (0, manageTemplates_1.itemInfo)(x).label).join(', ')}` });
            return await interaction.editReply({ embeds: [e], components: dash() });
        }
        if (sub === '되돌리기') {
            const r = await (0, manageTemplates_1.undoTemplate)(guild);
            return await interaction.editReply({ content: `↩️ 되돌렸어요.\n${r.done.map(x => `• ${x}`).join('\n') || '바뀐 것이 없었어요.'}${r.warnings.length ? `\n\n⚠️ 확인해 주세요\n${r.warnings.map(x => `• ${x}`).join('\n')}` : ''}`.slice(0, 1990) });
        }
        if (sub === '수정') {
            const list = await editable(guild);
            if (!list.length)
                throw new manageTemplates_1.TplError('아직 고칠 글이 없어요. `/관리템플릿 시작`으로 먼저 만들어 주세요.');
            return await interaction.editReply({
                embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('어떤 글을 고칠까요?').setDescription('고르면 제목, 내용, 항목, 꼬리말, 색을 적는 창이 열려요.\n채널에 올린 글은 지우지 않고 그 자리에서 바뀌어요.\n버튼, 그림, 역할까지 바꾸려면 대시보드가 편해요.')],
                components: (0, dashboardLink_1.withDashboard)([row(new discord_js_1.StringSelectMenuBuilder().setCustomId('mtpl:pick').setPlaceholder('고칠 글을 골라 주세요').addOptions(list.slice(0, 25).map(x => ({ label: x.label.slice(0, 100), description: x.desc.slice(0, 100), emoji: x.emoji, value: x.key }))))], 'mtemplates', guild.id, '대시보드에서 꾸미기'),
            });
        }
        if (sub === '내템플릿') {
            const list = (0, manageTemplates_1.savedOf)(guild.id);
            if (!list.length)
                throw new manageTemplates_1.TplError('저장한 템플릿이 없어요. 대시보드의 관리 템플릿에서 꾸민 뒤 \'내 템플릿으로 저장\'을 눌러 주세요.');
            return await interaction.editReply({
                embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('내 템플릿').setDescription(list.map(t => `**${t.name}** ─ ${(0, manageTemplates_1.themeLabel)(t.theme)} · 글 ${t.on.length || Object.keys(t.items).length}개`).join('\n').slice(0, 4000))],
                components: (0, dashboardLink_1.withDashboard)([row(new discord_js_1.StringSelectMenuBuilder().setCustomId('mtpl:saved').setPlaceholder('적용할 템플릿을 골라 주세요').addOptions(list.map(t => ({ label: t.name.slice(0, 100), description: (0, manageTemplates_1.themeLabel)(t.theme), value: t.id }))))], 'mtemplates', guild.id, '대시보드에서 관리하기'),
            });
        }
        const o = interaction.options, one = o.getString('항목') || 'all', ch = (n) => o.getChannel(n)?.id ?? null;
        const items = one === 'all' ? BASIC : [one], base = { theme: o.getString('테마', true), kind: o.getString('서버종류') ?? undefined, roleSet: o.getString('역할세트') ?? undefined, items };
        const pick = { welcome: ch('환영채널'), leave: ch('퇴장채널'), rules: ch('규칙채널'), roles: ch('역할채널') };
        if (items.length === 1 && ch('채널'))
            pick[items[0]] = ch('채널');
        const token = open(await settle(guild, { ...me, step: 'confirm', guided: false, ...base, plan: await planFor(guild, base, pick), view: items[0] }));
        return await interaction.editReply(await show(guild, wizards.get(token), token, interaction));
    }
    catch (e) {
        return interaction.editReply({ content: `⚠️ ${(0, botPerms_1.whyFailed)(e)}`, embeds: [], components: [] });
    }
}
async function editable(guild) {
    const use = await (0, manageTemplates_1.currentUse)(guild), name = (c) => (c ? `#${guild.channels.cache.get(c)?.name ?? '삭제된 채널'}` : '개인 메시지');
    return [
        ...use.auto.filter(a => a.on && a.design).map(a => ({ key: `a:${a.id}`, item: a.id, channelId: a.channelId, messageId: '', theme: '', design: a.design, label: (0, manageTemplates_1.itemInfo)(a.id).label, emoji: (0, manageTemplates_1.itemInfo)(a.id).emoji, desc: `${name(a.channelId)} · 자동으로 보내는 글` })),
        ...use.posts.map(p => ({ key: `p:${p.messageId}`, item: p.item, channelId: p.channelId, messageId: p.messageId, theme: '', design: p.design, label: `${(0, manageTemplates_1.itemInfo)(p.item).label}${p.title ? ` ─ ${p.title}` : ''}`, emoji: (0, manageTemplates_1.itemInfo)(p.item).emoji, desc: `${name(p.channelId)} · 올린 글` })),
    ];
}
function editModal(key, label, d) {
    const field = (name, title, value, long, max, hint) => new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId(name).setLabel(title).setStyle(long ? discord_js_1.TextInputStyle.Paragraph : discord_js_1.TextInputStyle.Short).setRequired(false).setMaxLength(max).setPlaceholder(hint).setValue([...value].slice(0, max).join('')));
    return new discord_js_1.ModalBuilder().setCustomId(`mtpl:save:${key}`).setTitle(`${label} 고치기`.slice(0, 45)).addComponents(field('title', '제목', d.title, false, 200, '비우면 제목 없이 올려요'), field('body', '내용', d.body, true, 2000, '{user} 멤버, {server} 서버 이름, {memberCount} 멤버 수'), field('lines', '항목 (한 줄에 하나씩, 앞에 기호가 붙어요)', d.lines.join('\n'), true, 4000, '규칙처럼 줄마다 나눠 적어요'), field('footer', '꼬리말', d.footer, false, 200, '맨 아래 작은 글씨'), field('color', '색 (#B9A3E3처럼 적어요)', d.color, false, 7, '#B9A3E3'));
}
async function handleManageTemplateInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string')
        return false;
    if (i.customId.startsWith('mtr:')) {
        if (i.isButton() || i.isStringSelectMenu())
            await handlePanel(i);
        return true;
    }
    if (!i.customId.startsWith('mtpl:') || !(i.isButton() || i.isStringSelectMenu() || i.isChannelSelectMenu() || i.isModalSubmit()))
        return false;
    const [, action, a = '', b = ''] = i.customId.split(':');
    try {
        if (!i.inCachedGuild() || !i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new manageTemplates_1.TplError('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        const guild = i.guild;
        if (action === 'pick' && i.isStringSelectMenu()) {
            const x = (await editable(guild)).find(e => e.key === i.values[0]);
            if (!x)
                throw new manageTemplates_1.TplError('고칠 글을 찾지 못했어요. 명령어를 다시 써 주세요.');
            await i.showModal(editModal(x.key, (0, manageTemplates_1.itemInfo)(x.item).label, x.design));
            return true;
        }
        if (action === 'save' && i.isModalSubmit()) {
            await saveEdit(guild, `${a}:${b}`, i);
            return true;
        }
        if (action === 'saved' && i.isStringSelectMenu()) {
            const t = (0, manageTemplates_1.savedOf)(guild.id).find(x => x.id === i.values[0]);
            if (!t)
                throw new manageTemplates_1.TplError('내 템플릿을 찾지 못했어요.');
            await i.deferUpdate();
            const items = (t.on.length ? t.on : Object.keys(t.items)).filter(x => t.items[x]), s = await (0, manageTemplates_1.suggestChannels)(guild);
            const token = open(await settle(guild, { guildId: guild.id, userId: i.user.id, step: 'confirm', guided: false, theme: t.theme, kind: t.kind, items, plan: items.map(x => ({ id: x, channelId: s[x].value, design: t.items[x] })), view: items[0] }));
            await i.editReply(await show(guild, wizards.get(token), token, i));
            return true;
        }
        if (i.isModalSubmit())
            return true;
        await wizardStep(guild, a, action, i);
    }
    catch (e) {
        const content = `⚠️ ${(0, botPerms_1.whyFailed)(e)}`;
        if (i.deferred || i.replied)
            await i.editReply({ content, embeds: [], components: [], files: [] }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
async function wizardStep(guild, token, action, i) {
    const w = wizards.get(token);
    if (!w || w.exp < Date.now() || w.guildId !== guild.id)
        throw new manageTemplates_1.TplError('시간이 지나서 버튼이 만료됐어요. 명령어를 다시 써 주세요.');
    if (w.userId !== i.user.id)
        throw new manageTemplates_1.TplError('명령어를 쓴 사람만 누를 수 있어요.');
    const values = i.isButton() ? [] : i.values;
    if (action === 'cancel') {
        wizards.delete(token);
        await i.update({ content: '그만뒀어요. 바뀐 것은 없어요.', embeds: [], components: [], files: [] });
        return;
    }
    if (action === 'go') {
        if (w.step !== 'confirm')
            throw new manageTemplates_1.TplError('명령어를 다시 써 주세요.');
        wizards.delete(token);
        await i.update({ content: '올리고 있어요…', embeds: [], components: [], files: [], attachments: [] });
        const r = await (0, manageTemplates_1.applyTemplate)(guild, { theme: w.theme, kind: w.kind, items: w.plan }, i.user.id, i.inCachedGuild() ? i.member : null);
        await i.editReply({ content: resultText(r), components: (0, dashboardLink_1.withDashboard)([], 'mtemplates', guild.id, '대시보드에서 더 꾸미기') });
        return;
    }
    await i.deferUpdate();
    if (action === 'kind') {
        const k = (0, mtplCatalog_1.kindOf)(values[0]);
        if (k) {
            w.kind = k.id;
            w.theme = k.theme;
            w.items = [...k.items];
            w.step = 'theme';
        }
    }
    else if (action === 'theme') {
        if ((0, mtplCatalog_1.themeOf)(values[0])) {
            w.theme = values[0];
            w.step = 'items';
        }
    }
    else if (action === 'items')
        w.items = manageTemplates_1.ITEMS.map(x => x.id).filter(x => values.includes(x));
    else if (action === 'next') {
        w.plan = await planFor(guild, w);
        w.view = w.items[0];
        await settle(guild, w);
    }
    else if (w.step === 'channel' && ['newch', 'herech', 'pickch'].includes(action)) {
        const ask = w.ask ?? [], now = action === 'pickch' ? ask.slice(0, 1) : ask, to = action === 'newch' ? manageTemplates_1.NEW_CHANNEL : action === 'herech' ? i.channelId : values[0];
        for (const p of w.plan)
            if (now.includes(p.id) && to)
                p.channelId = to;
        w.ask = ask.slice(now.length);
        if (!w.ask.length)
            w.step = 'confirm';
    }
    else if (action === 'back')
        w.step = w.step === 'confirm' || w.step === 'channel' ? 'items' : w.step === 'items' ? 'theme' : 'kind';
    else if (action === 'view')
        w.view = values[0];
    const v = await show(guild, w, token, i);
    await i.editReply({ files: [], ...v, attachments: [] });
}
async function saveEdit(guild, key, i) {
    if (i.isFromMessage())
        await i.deferUpdate();
    else
        await i.deferReply({ ephemeral: true });
    const x = (await editable(guild)).find(e => e.key === key);
    if (!x)
        throw new manageTemplates_1.TplError('고칠 글을 찾지 못했어요. 명령어를 다시 써 주세요.');
    const v = (n) => i.fields.getTextInputValue(n), color = v('color').trim();
    if (color && !/^#?[0-9a-f]{6}$/i.test(color))
        throw new manageTemplates_1.TplError('색은 #B9A3E3처럼 여섯 자리로 적어 주세요.');
    const design = (0, manageTemplates_1.normalizeDesign)(x.item, { title: v('title'), body: v('body'), lines: v('lines').split('\n').map(s => s.trim()).filter(Boolean), footer: v('footer'), ...(color ? { color: color.startsWith('#') ? color : `#${color}` } : {}) }, x.design);
    const use = await (0, manageTemplates_1.currentUse)(guild), theme = ((0, manageTemplates_1.isAuto)(x.item) ? use.auto.find(a => a.id === x.item)?.themeId : use.posts.find(p => p.messageId === x.messageId)?.themeId) ?? 'clean';
    const lost = (await (0, manageTemplates_1.missingChannels)(guild, { theme, items: [{ id: x.item, channelId: x.channelId ?? '', design, ...(x.messageId ? { editId: x.messageId } : {}) }] })).missing;
    if (lost.length) {
        const token = open({ guildId: guild.id, userId: i.user.id, step: 'channel', guided: false, theme, items: [x.item], plan: [{ id: x.item, channelId: x.channelId ?? '', design }], ask: [x.item], view: x.item });
        await i.editReply(await show(guild, wizards.get(token), token, i));
        return;
    }
    const r = await (0, manageTemplates_1.applyTemplate)(guild, { theme, items: [{ id: x.item, channelId: x.channelId ?? '', design, ...(x.messageId ? { editId: x.messageId } : {}) }] }, i.user.id, i.inCachedGuild() ? i.member : null);
    await i.editReply({ content: `✏️ **${(0, manageTemplates_1.itemInfo)(x.item).label}**을(를) 고쳤어요.${r.warnings.length ? `\n⚠️ ${r.warnings.join('\n⚠️ ')}` : ''}\n마음에 안 들면 \`/관리템플릿 되돌리기\`로 돌릴 수 있어요.`, embeds: [], components: (0, dashboardLink_1.withDashboard)([], 'mtemplates', guild.id, '대시보드에서 더 꾸미기') });
}
async function handlePanel(i) {
    if (!i.inCachedGuild()) {
        await i.reply({ content: '시험으로 받은 글이라 눌러도 역할이 바뀌지 않아요. 서버에 올린 글에서 눌러 주세요.', ephemeral: true });
        return;
    }
    const mine = i.customId.startsWith(mtplDesign_1.PANEL_MINE), messageId = mine ? i.customId.slice(mtplDesign_1.PANEL_MINE.length) : i.message.id, panel = (0, manageTemplates_1.panelOf)(i.guildId, messageId);
    if (!panel) {
        await i.reply({ content: '이 글은 더 이상 쓰지 않아요. 운영진에게 알려 주세요.', ephemeral: true });
        return;
    }
    if (mine)
        await i.deferUpdate();
    else
        await i.deferReply({ ephemeral: true });
    try {
        const member = await i.member.fetch().catch(() => i.member);
        const r = await (0, manageTemplates_1.changePanelRoles)(member, panel, i.isButton() ? { toggle: i.customId.slice(mtplDesign_1.PANEL_BUTTON.length) } : mine ? { set: i.values } : { add: i.values });
        const out = [r.added.length ? `**${r.added.join(', ')}** 역할을 받았어요.` : '', r.removed.length ? `**${r.removed.join(', ')}** 역할을 뺐어요.` : '', r.failed.length ? `**${r.failed.join(', ')}** 역할은 바꾸지 못했어요. 운영진에게 알려 주세요.` : ''].filter(Boolean);
        if (!out.length)
            out.push('바뀐 역할이 없어요.');
        if (i.isButton()) {
            await i.editReply({ content: out.join('\n') });
            return;
        }
        const now = await i.member.fetch(true).catch(() => member), alive = panel.roles.filter(x => i.guild.roles.cache.has(x.roleId));
        await i.editReply({ content: `${out.join('\n')}\n지금 받은 역할은 아래에 골라져 있어요. 여기서 빼거나 더할 수 있어요.`, components: alive.length ? [(0, mtplDesign_1.roleMenu)(mtplDesign_1.PANEL_MINE + messageId, panel.single, alive, x => now.roles.cache.has(x))] : [] });
    }
    catch (e) {
        await i.editReply({ content: `⚠️ ${(0, botPerms_1.whyFailed)(e)}`, components: [] });
    }
}
