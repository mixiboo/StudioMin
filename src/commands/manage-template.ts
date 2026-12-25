import { whyFailed } from '../utils/botPerms';
import crypto from 'node:crypto';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType, EmbedBuilder, ModalBuilder, PermissionFlagsBits, SlashCommandBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
    type ButtonInteraction, type ChannelSelectMenuInteraction, type ChatInputCommandInteraction, type Guild, type Interaction, type MessageActionRowComponentBuilder, type ModalSubmitInteraction, type StringSelectMenuInteraction,
} from 'discord.js';
import {
    ITEMS, ROLE_SETS, SERVER_KINDS, THEMES, NEW_CHANNEL, SAME_AS_WELCOME, TplError, applyTemplate, buildMessage, changePanelRoles, checkApply, currentUse, defaultDesign, isAuto, itemInfo, lastSummary, memberVars, missingChannels,
    normalizeDesign, panelOf, rolePlan, savedOf, suggestChannels, themeLabel, undoTemplate, type Design, type ItemId,
} from '../services/manageTemplates';
import { kindOf, themeOf } from '../services/mtplCatalog';
import { PANEL_BUTTON, PANEL_MINE, roleMenu } from '../services/mtplDesign';
import { withDashboard } from '../utils/dashboardLink';

// /관리템플릿: 환영·퇴장·규칙·역할 받기 같은 글 10가지를 테마로 꾸며서 올리고, 내용도 바로 고쳐요.
// 처음이면 '시작'이 서버 종류 → 분위기 → 항목 → 확인 순서로 하나씩 물어봐요. 자세한 꾸미기는 웹 대시보드가 편해요.

const COLOR = 0xB9A3E3;
const text = [ChannelType.GuildText, ChannelType.GuildAnnouncement] as const;
const BASIC: ItemId[] = ['welcome', 'leave', 'rules', 'roles'];
type Rows = ActionRowBuilder<MessageActionRowComponentBuilder>[];

export const data = new SlashCommandBuilder()
    .setName('관리템플릿')
    .setDescription('환영·퇴장·규칙·역할 받기 글을 예쁘게 꾸며서 올리고 고쳐요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('시작').setDescription('처음이라면 여기부터 해요. 서버 종류와 분위기만 고르면 알아서 채워 드려요.'))
    .addSubcommand(s => s.setName('적용').setDescription('테마를 바로 골라 미리 보고 적용해요.')
        .addStringOption(o => o.setName('테마').setDescription('분위기').setRequired(true).addChoices(...THEMES.map(t => ({ name: `${t.label} ─ ${t.description}`.slice(0, 100), value: t.id }))))
        .addStringOption(o => o.setName('항목').setDescription('적용할 것 (기본: 환영·퇴장·규칙·역할 받기)').addChoices({ name: '기본 네 가지 한 번에', value: 'all' }, ...ITEMS.map(i => ({ name: `${i.emoji} ${i.label}만`, value: i.id }))))
        .addStringOption(o => o.setName('서버종류').setDescription('서버에 맞는 규칙과 안내 문구로 채워요').addChoices(...SERVER_KINDS.map(k => ({ name: `${k.emoji} ${k.label} ─ ${k.description}`.slice(0, 100), value: k.id }))))
        .addStringOption(o => o.setName('역할세트').setDescription('역할 받기에 넣을 역할 묶음').addChoices(...ROLE_SETS.map(s => ({ name: `${s.label} ─ ${s.description}`.slice(0, 100), value: s.id }))))
        .addChannelOption(o => o.setName('채널').setDescription('항목을 하나만 고르면 여기에 올려요').addChannelTypes(...text))
        .addChannelOption(o => o.setName('환영채널').setDescription('환영 메시지 채널 (비우면 지금 설정이나 알맞은 채널)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('퇴장채널').setDescription('퇴장 메시지 채널 (비우면 지금 설정이나 환영 채널)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('규칙채널').setDescription('규칙 안내를 올릴 채널 (비우면 알맞은 채널, 없으면 만들지 물어봐요)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('역할채널').setDescription('역할 받기 글을 올릴 채널 (비우면 알맞은 채널, 없으면 만들지 물어봐요)').addChannelTypes(...text)))
    .addSubcommand(s => s.setName('수정').setDescription('지금 쓰는 글의 제목과 내용을 바로 고쳐요.'))
    .addSubcommand(s => s.setName('내템플릿').setDescription('저장해 둔 내 템플릿을 골라 적용해요.'))
    .addSubcommand(s => s.setName('목록').setDescription('테마와 역할 묶음, 지금 쓰고 있는 글을 봐요.'))
    .addSubcommand(s => s.setName('되돌리기').setDescription('마지막 적용을 되돌려요. 올린 글과 새로 만든 역할·채널을 지워요.'));

interface Plan { id: ItemId; channelId: string; design: Design }
interface Wizard { guildId: string; userId: string; step: 'kind' | 'theme' | 'items' | 'channel' | 'confirm'; guided: boolean; kind?: string; theme: string; roleSet?: string; items: ItemId[]; plan: Plan[]; ask?: ItemId[]; view: ItemId | null; exp: number }
const wizards = new Map<string, Wizard>();
const LIFE = 14 * 60_000; // 나만 보이는 답장은 15분까지만 고칠 수 있어요
function open(w: Omit<Wizard, 'exp'>) {
    const now = Date.now();
    for (const [k, v] of wizards) if (v.exp < now) wizards.delete(k);
    const token = crypto.randomBytes(6).toString('hex');
    wizards.set(token, { ...w, exp: now + LIFE });
    return token;
}
const id = (action: string, token: string) => `mtpl:${action}:${token}`;
const row = (...c: MessageActionRowComponentBuilder[]) => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...c);
const button = (action: string, token: string, label: string, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id(action, token)).setLabel(label).setStyle(style);
const chText = (v: string, item: ItemId) => (item === 'dm' ? '새 멤버의 개인 메시지' : v === NEW_CHANNEL ? `#${itemInfo(item).newChannel} (새로 만들어요)` : v === SAME_AS_WELCOME ? '환영 메시지와 같은 채널' : v ? `<#${v}>` : '채널을 못 찾았어요');

/** 화면 하나를 그려요. 단계마다 같은 답장을 고쳐서 보여 줘요. */
async function show(guild: Guild, w: Wizard, token: string, i: Interaction) {
    const step = (n: number) => (w.guided ? `${n}/4 · ` : '');
    if (w.step === 'kind') return {
        embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`${step(1)}어떤 서버인가요?`).setDescription('고르면 서버에 맞는 규칙, 안내 글, 역할로 채워 드려요.\n마음에 안 들면 나중에 모두 바꿀 수 있으니 편하게 골라 주세요.')],
        components: [row(new StringSelectMenuBuilder().setCustomId(id('kind', token)).setPlaceholder('서버 종류를 골라 주세요').addOptions(SERVER_KINDS.map(k => ({ label: k.label, description: k.description, emoji: k.emoji, value: k.id })))), row(button('cancel', token, '그만두기'))],
    };
    if (w.step === 'theme') {
        const best = kindOf(w.kind)?.themes ?? [], list = [...THEMES].sort((a, b) => (best.indexOf(a.id) + 1 || 99) - (best.indexOf(b.id) + 1 || 99));
        return {
            embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`${step(2)}어떤 분위기가 좋아요?`).setDescription(`색, 제목 장식, 구분선이 한 번에 바뀌어요.\n${kindOf(w.kind)?.label ?? '서버'}에는 이런 분위기가 잘 어울려요: ${best.slice(0, 3).map(themeLabel).join(', ')}`)],
            components: [row(new StringSelectMenuBuilder().setCustomId(id('theme', token)).setPlaceholder('분위기를 골라 주세요').addOptions(list.map(t => ({ label: t.label.slice(0, 100), description: t.description.slice(0, 100), value: t.id })))), row(button('back', token, '이전'), button('cancel', token, '그만두기'))],
        };
    }
    if (w.step === 'items') return {
        embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`${step(3)}무엇을 만들까요?`).setDescription(`추천하는 것을 미리 골라 뒀어요. 그대로 두고 다음을 눌러도 돼요.\n\n${ITEMS.map(x => `${w.items.includes(x.id) ? '✅' : '▫️'} ${x.emoji} **${x.label}** ─ ${x.hint}`).join('\n')}`)],
        components: [row(new StringSelectMenuBuilder().setCustomId(id('items', token)).setPlaceholder('만들 것을 모두 골라 주세요').setMinValues(1).setMaxValues(ITEMS.length).addOptions(ITEMS.map(x => ({ label: x.label, emoji: x.emoji, description: x.hint.slice(0, 100), value: x.id, default: w.items.includes(x.id) })))), row(button('back', token, '이전'), button('next', token, '다음', ButtonStyle.Primary), button('cancel', token, '그만두기'))],
    };
    if (w.step === 'channel') {
        // 올릴 채널이 없으면 마음대로 만들지 않고 먼저 물어봐요.
        const { missing, blocked } = await missingChannels(guild, { theme: w.theme, kind: w.kind, items: w.plan });
        const rows = (w.ask ?? []).map(x => ({ id: x, name: itemInfo(x).newChannel, deleted: !!missing.find(m => m.id === x)?.deleted })), first = itemInfo(rows[0].id), here = i.channel && (text as readonly ChannelType[]).includes(i.channel.type);
        return {
            embeds: [new EmbedBuilder().setColor(COLOR).setTitle('채널이 없어요. 새로 만들까요?').setDescription([
                ...rows.map(r => `${itemInfo(r.id).emoji} **${itemInfo(r.id).label}** → \`#${r.name}\`${r.deleted ? ' (쓰던 채널이 지워졌어요)' : ''}`), '',
                blocked ? `🔒 ${blocked}` : '새로 만들기를 누르면 위 이름으로 만들어요. 채널은 마지막에 올리기를 눌러야 생겨요.',
                `있는 채널을 쓰려면 아래에서 골라 주세요.${rows.length > 1 ? ' 하나씩 차례로 물어봐요.' : ''}`,
            ].join('\n'))],
            components: [
                row(new ChannelSelectMenuBuilder().setCustomId(id('pickch', token)).setPlaceholder(`${first.label}에 쓸 채널 고르기`).addChannelTypes(...text)),
                row(button('newch', token, rows.length > 1 ? `${rows.length}개 새로 만들기` : '새로 만들기', ButtonStyle.Success).setDisabled(!!blocked), ...(here ? [button('herech', token, '지금 이 채널 쓰기')] : []), ...(w.guided ? [button('back', token, '이전')] : []), button('cancel', token, '그만두기')),
            ],
        };
    }
    // 확인
    const member = i.inCachedGuild() ? i.member : null, actor = { id: w.userId, member };
    const rows = await checkApply(guild, { theme: w.theme, kind: w.kind, items: w.plan }, actor), bad = rows.filter(r => r.level === 'bad'), warn = rows.filter(r => r.level === 'warn');
    const mark = (x: ItemId) => (bad.some(r => r.id === x) ? '⛔' : warn.some(r => r.id === x) ? '⚠️' : itemInfo(x).emoji);
    const head = new EmbedBuilder().setColor(COLOR).setTitle(`${step(4)}이렇게 올릴게요`).setDescription([
        `**${themeLabel(w.theme)}**${w.kind ? ` · ${kindOf(w.kind)!.label}` : ''}`, '',
        ...w.plan.map(p => `${mark(p.id)} **${itemInfo(p.id).label}** → ${chText(p.channelId, p.id)}`),
        ...(bad.length ? ['', '**먼저 고쳐 주세요**', ...bad.map(r => `• ${r.text}`)] : []), ...(warn.length ? ['', '**알아 두세요**', ...warn.slice(0, 8).map(r => `• ${r.text}`)] : []),
        '', '아래 목록에서 글을 골라 미리 볼 수 있어요. 적용한 뒤에도 `/관리템플릿 되돌리기`로 돌릴 수 있어요.',
    ].join('\n').slice(0, 4000));
    const out: { embeds: EmbedBuilder[]; components: Rows; files?: any[]; content?: string } = { embeds: [head], components: [], files: [] };
    const p = w.plan.find(x => x.id === w.view);
    if (p && member) {
        const roles = p.id === 'roles' ? rolePlan(guild, p.design.roles, actor).filter(r => !r.problem).map((r, n) => ({ emoji: r.emoji, name: r.name, desc: r.desc, roleId: r.existingId ?? `new${n}` })) : undefined;
        try {
            const m = await buildMessage(p.id, p.design, { guild, vars: memberVars(member), roles, roleText: r => `**@${r.name}**` });
            out.embeds.push(...(m.embeds.length ? m.embeds : [new EmbedBuilder().setColor(COLOR).setDescription(m.content || '\u200b')])); out.files = m.files;
        } catch (e) { out.embeds.push(new EmbedBuilder().setColor(0xED4245).setDescription(whyFailed(e))); }
    }
    out.components = withDashboard([
        row(new StringSelectMenuBuilder().setCustomId(id('view', token)).setPlaceholder('미리 볼 글을 골라 주세요').addOptions(w.plan.map(x => ({ label: itemInfo(x.id).label, emoji: itemInfo(x.id).emoji, value: x.id, default: x.id === w.view })))),
        row(...(w.guided ? [button('back', token, '이전')] : []), button('go', token, w.plan.length > 1 ? `${w.plan.length}개 한 번에 올리기` : '올리기', ButtonStyle.Success).setDisabled(!!bad.length), button('cancel', token, '그만두기')),
    ], 'mtemplates', guild.id, '대시보드에서 꾸미기');
    return out;
}

async function planFor(guild: Guild, w: Pick<Wizard, 'items' | 'theme' | 'kind' | 'roleSet'>, pick: Partial<Record<ItemId, string | null>> = {}): Promise<Plan[]> {
    const s = await suggestChannels(guild);
    return w.items.map(x => ({ id: x, channelId: pick[x] ?? s[x].value, design: defaultDesign(x, w.theme, w.kind, w.roleSet) }));
}
/** 채널이 없는 글이 있으면 새로 만들지 묻는 단계로, 없으면 확인 단계로 가요. */
async function settle(guild: Guild, w: Omit<Wizard, 'exp'>) {
    w.ask = (await missingChannels(guild, { theme: w.theme, kind: w.kind, items: w.plan })).missing.map(m => m.id);
    w.step = w.ask.length ? 'channel' : 'confirm';
    return w;
}
const resultText = (r: Awaited<ReturnType<typeof applyTemplate>>) => `✨ **${r.theme}** 분위기로 올렸어요.\n${r.done.map(x => `• ${x.url ? `[${x.text}](${x.url})` : x.text}`).join('\n')}${r.warnings.length ? `\n\n⚠️ 확인해 주세요\n${r.warnings.map(x => `• ${x}`).join('\n')}` : ''}\n\n내용을 고치고 싶으면 \`/관리템플릿 수정\`이나 대시보드를 써 주세요.`.slice(0, 1990);

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inCachedGuild()) return interaction.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = interaction.options.getSubcommand(), guild = interaction.guild, me = { guildId: guild.id, userId: interaction.user.id };
    const dash = (label = '대시보드에서 꾸미기') => withDashboard<any>([], 'mtemplates', guild.id, label);
    await interaction.deferReply({ ephemeral: true });
    try {
        if (sub === '시작') {
            const w: Omit<Wizard, 'exp'> = { ...me, step: 'kind', guided: true, theme: 'lavender', items: BASIC, plan: [], view: null };
            const token = open(w);
            return await interaction.editReply(await show(guild, wizards.get(token)!, token, interaction));
        }
        if (sub === '목록') {
            const use = await currentUse(guild), e = new EmbedBuilder().setColor(COLOR).setTitle('🗂️ 관리 템플릿')
                .setDescription(`처음이면 \`/관리템플릿 시작\`을 써 주세요. 고르기만 하면 돼요.`)
                .addFields(
                    { name: '지금 쓰고 있는 글', value: ([...use.auto.filter(a => a.on).map(a => `${itemInfo(a.id).emoji} ${itemInfo(a.id).label}${a.channelId ? ` → <#${a.channelId}>` : ''}`), ...use.posts.slice(0, 10).map(p => `${itemInfo(p.item).emoji} [${itemInfo(p.item).label}](${p.url}) → <#${p.channelId}>`)].join('\n') || '아직 없어요.').slice(0, 1024) },
                    { name: `테마 ${THEMES.length}가지`, value: THEMES.map(t => t.label).join(' · ').slice(0, 1024) },
                    { name: `역할 묶음 ${ROLE_SETS.length}가지`, value: ROLE_SETS.map(s => `**${s.label}** ─ ${s.description}`).join('\n').slice(0, 1024) },
                    { name: '만들 수 있는 글', value: ITEMS.map(x => `${x.emoji} ${x.label}`).join(' · ') },
                );
            const last = lastSummary(guild.id);
            if (last) e.setFooter({ text: `마지막 적용: ${last.theme} · ${last.items.map(x => itemInfo(x).label).join(', ')}` });
            return await interaction.editReply({ embeds: [e], components: dash() });
        }
        if (sub === '되돌리기') {
            const r = await undoTemplate(guild);
            return await interaction.editReply({ content: `↩️ 되돌렸어요.\n${r.done.map(x => `• ${x}`).join('\n') || '바뀐 것이 없었어요.'}${r.warnings.length ? `\n\n⚠️ 확인해 주세요\n${r.warnings.map(x => `• ${x}`).join('\n')}` : ''}`.slice(0, 1990) });
        }
        if (sub === '수정') {
            const list = await editable(guild);
            if (!list.length) throw new TplError('아직 고칠 글이 없어요. `/관리템플릿 시작`으로 먼저 만들어 주세요.');
            return await interaction.editReply({
                embeds: [new EmbedBuilder().setColor(COLOR).setTitle('어떤 글을 고칠까요?').setDescription('고르면 제목, 내용, 항목, 꼬리말, 색을 적는 창이 열려요.\n채널에 올린 글은 지우지 않고 그 자리에서 바뀌어요.\n버튼, 그림, 역할까지 바꾸려면 대시보드가 편해요.')],
                components: withDashboard([row(new StringSelectMenuBuilder().setCustomId('mtpl:pick').setPlaceholder('고칠 글을 골라 주세요').addOptions(list.slice(0, 25).map(x => ({ label: x.label.slice(0, 100), description: x.desc.slice(0, 100), emoji: x.emoji, value: x.key }))))], 'mtemplates', guild.id, '대시보드에서 꾸미기'),
            });
        }
        if (sub === '내템플릿') {
            const list = savedOf(guild.id);
            if (!list.length) throw new TplError('저장한 템플릿이 없어요. 대시보드의 관리 템플릿에서 꾸민 뒤 \'내 템플릿으로 저장\'을 눌러 주세요.');
            return await interaction.editReply({
                embeds: [new EmbedBuilder().setColor(COLOR).setTitle('내 템플릿').setDescription(list.map(t => `**${t.name}** ─ ${themeLabel(t.theme)} · 글 ${t.on.length || Object.keys(t.items).length}개`).join('\n').slice(0, 4000))],
                components: withDashboard([row(new StringSelectMenuBuilder().setCustomId('mtpl:saved').setPlaceholder('적용할 템플릿을 골라 주세요').addOptions(list.map(t => ({ label: t.name.slice(0, 100), description: themeLabel(t.theme), value: t.id }))))], 'mtemplates', guild.id, '대시보드에서 관리하기'),
            });
        }
        // 적용
        const o = interaction.options, one = o.getString('항목') || 'all', ch = (n: string) => o.getChannel(n)?.id ?? null;
        const items = one === 'all' ? BASIC : [one as ItemId], base = { theme: o.getString('테마', true), kind: o.getString('서버종류') ?? undefined, roleSet: o.getString('역할세트') ?? undefined, items };
        const pick: Partial<Record<ItemId, string | null>> = { welcome: ch('환영채널'), leave: ch('퇴장채널'), rules: ch('규칙채널'), roles: ch('역할채널') };
        if (items.length === 1 && ch('채널')) pick[items[0]] = ch('채널');
        const token = open(await settle(guild, { ...me, step: 'confirm', guided: false, ...base, plan: await planFor(guild, base, pick), view: items[0] }));
        return await interaction.editReply(await show(guild, wizards.get(token)!, token, interaction));
    } catch (e: any) { return interaction.editReply({ content: `⚠️ ${whyFailed(e)}`, embeds: [], components: [] }); }
}

// ── 수정 ──
async function editable(guild: Guild) {
    const use = await currentUse(guild), name = (c: string | null) => (c ? `#${guild.channels.cache.get(c)?.name ?? '삭제된 채널'}` : '개인 메시지');
    return [
        ...use.auto.filter(a => a.on && a.design).map(a => ({ key: `a:${a.id}`, item: a.id, channelId: a.channelId, messageId: '', theme: '', design: a.design!, label: itemInfo(a.id).label, emoji: itemInfo(a.id).emoji, desc: `${name(a.channelId)} · 자동으로 보내는 글` })),
        ...use.posts.map(p => ({ key: `p:${p.messageId}`, item: p.item, channelId: p.channelId as string | null, messageId: p.messageId, theme: '', design: p.design, label: `${itemInfo(p.item).label}${p.title ? ` ─ ${p.title}` : ''}`, emoji: itemInfo(p.item).emoji, desc: `${name(p.channelId)} · 올린 글` })),
    ];
}
function editModal(key: string, label: string, d: Design) {
    const field = (name: string, title: string, value: string, long: boolean, max: number, hint: string) => new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId(name).setLabel(title).setStyle(long ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(false).setMaxLength(max).setPlaceholder(hint).setValue([...value].slice(0, max).join('')));
    return new ModalBuilder().setCustomId(`mtpl:save:${key}`).setTitle(`${label} 고치기`.slice(0, 45)).addComponents(
        field('title', '제목', d.title, false, 200, '비우면 제목 없이 올려요'),
        field('body', '내용', d.body, true, 2000, '{user} 멤버, {server} 서버 이름, {memberCount} 멤버 수'),
        field('lines', '항목 (한 줄에 하나씩, 앞에 기호가 붙어요)', d.lines.join('\n'), true, 4000, '규칙처럼 줄마다 나눠 적어요'),
        field('footer', '꼬리말', d.footer, false, 200, '맨 아래 작은 글씨'),
        field('color', '색 (#B9A3E3처럼 적어요)', d.color, false, 7, '#B9A3E3'),
    );
}

export async function handleManageTemplateInteraction(i: Interaction): Promise<boolean> {
    if (!('customId' in i) || typeof i.customId !== 'string') return false;
    if (i.customId.startsWith('mtr:')) { if (i.isButton() || i.isStringSelectMenu()) await handlePanel(i); return true; }
    if (!i.customId.startsWith('mtpl:') || !(i.isButton() || i.isStringSelectMenu() || i.isChannelSelectMenu() || i.isModalSubmit())) return false;
    const [, action, a = '', b = ''] = i.customId.split(':');
    try {
        if (!i.inCachedGuild() || !i.memberPermissions.has(PermissionFlagsBits.ManageGuild)) throw new TplError('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        const guild = i.guild;
        if (action === 'pick' && i.isStringSelectMenu()) {
            const x = (await editable(guild)).find(e => e.key === i.values[0]); if (!x) throw new TplError('고칠 글을 찾지 못했어요. 명령어를 다시 써 주세요.');
            await i.showModal(editModal(x.key, itemInfo(x.item).label, x.design)); return true;
        }
        if (action === 'save' && i.isModalSubmit()) { await saveEdit(guild, `${a}:${b}`, i); return true; }
        if (action === 'saved' && i.isStringSelectMenu()) {
            const t = savedOf(guild.id).find(x => x.id === i.values[0]); if (!t) throw new TplError('내 템플릿을 찾지 못했어요.');
            await i.deferUpdate();
            const items = (t.on.length ? t.on : Object.keys(t.items) as ItemId[]).filter(x => t.items[x]), s = await suggestChannels(guild);
            const token = open(await settle(guild, { guildId: guild.id, userId: i.user.id, step: 'confirm', guided: false, theme: t.theme, kind: t.kind, items, plan: items.map(x => ({ id: x, channelId: s[x].value, design: t.items[x]! })), view: items[0] }));
            await i.editReply(await show(guild, wizards.get(token)!, token, i)); return true;
        }
        if (i.isModalSubmit()) return true;
        await wizardStep(guild, a, action, i);
    } catch (e: any) {
        const content = `⚠️ ${whyFailed(e)}`;
        if (i.deferred || i.replied) await i.editReply({ content, embeds: [], components: [], files: [] }).catch(() => {});
        else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
async function wizardStep(guild: Guild, token: string, action: string, i: ButtonInteraction | StringSelectMenuInteraction | ChannelSelectMenuInteraction) {
    const w = wizards.get(token);
    if (!w || w.exp < Date.now() || w.guildId !== guild.id) throw new TplError('시간이 지나서 버튼이 만료됐어요. 명령어를 다시 써 주세요.');
    if (w.userId !== i.user.id) throw new TplError('명령어를 쓴 사람만 누를 수 있어요.');
    const values: string[] = i.isButton() ? [] : i.values;
    if (action === 'cancel') { wizards.delete(token); await i.update({ content: '그만뒀어요. 바뀐 것은 없어요.', embeds: [], components: [], files: [] }); return; }
    if (action === 'go') {
        if (w.step !== 'confirm') throw new TplError('명령어를 다시 써 주세요.');
        wizards.delete(token);
        await i.update({ content: '올리고 있어요…', embeds: [], components: [], files: [], attachments: [] });
        const r = await applyTemplate(guild, { theme: w.theme, kind: w.kind, items: w.plan }, i.user.id, i.inCachedGuild() ? i.member : null);
        await i.editReply({ content: resultText(r), components: withDashboard<any>([], 'mtemplates', guild.id, '대시보드에서 더 꾸미기') });
        return;
    }
    await i.deferUpdate();
    if (action === 'kind') { const k = kindOf(values[0]); if (k) { w.kind = k.id; w.theme = k.theme; w.items = [...k.items]; w.step = 'theme'; } }
    else if (action === 'theme') { if (themeOf(values[0])) { w.theme = values[0]; w.step = 'items'; } }
    else if (action === 'items') w.items = ITEMS.map(x => x.id).filter(x => values.includes(x));
    else if (action === 'next') { w.plan = await planFor(guild, w); w.view = w.items[0]; await settle(guild, w); }
    else if (w.step === 'channel' && ['newch', 'herech', 'pickch'].includes(action)) {
        const ask = w.ask ?? [], now = action === 'pickch' ? ask.slice(0, 1) : ask, to = action === 'newch' ? NEW_CHANNEL : action === 'herech' ? i.channelId : values[0];
        for (const p of w.plan) if (now.includes(p.id) && to) p.channelId = to;
        w.ask = ask.slice(now.length);
        if (!w.ask.length) w.step = 'confirm';
    }
    else if (action === 'back') w.step = w.step === 'confirm' || w.step === 'channel' ? 'items' : w.step === 'items' ? 'theme' : 'kind';
    else if (action === 'view') w.view = values[0] as ItemId;
    const v = await show(guild, w, token, i);
    await i.editReply({ files: [], ...v, attachments: [] });
}
async function saveEdit(guild: Guild, key: string, i: ModalSubmitInteraction) {
    if (i.isFromMessage()) await i.deferUpdate(); else await i.deferReply({ ephemeral: true });
    const x = (await editable(guild)).find(e => e.key === key); if (!x) throw new TplError('고칠 글을 찾지 못했어요. 명령어를 다시 써 주세요.');
    const v = (n: string) => i.fields.getTextInputValue(n), color = v('color').trim();
    if (color && !/^#?[0-9a-f]{6}$/i.test(color)) throw new TplError('색은 #B9A3E3처럼 여섯 자리로 적어 주세요.');
    const design = normalizeDesign(x.item, { title: v('title'), body: v('body'), lines: v('lines').split('\n').map(s => s.trim()).filter(Boolean), footer: v('footer'), ...(color ? { color: color.startsWith('#') ? color : `#${color}` } : {}) }, x.design);
    const use = await currentUse(guild), theme = (isAuto(x.item) ? use.auto.find(a => a.id === x.item)?.themeId : use.posts.find(p => p.messageId === x.messageId)?.themeId) ?? 'clean';
    // 쓰던 채널이 지워졌으면 고친 내용은 그대로 두고 새로 만들지 물어봐요.
    const lost = (await missingChannels(guild, { theme, items: [{ id: x.item, channelId: x.channelId ?? '', design, ...(x.messageId ? { editId: x.messageId } : {}) }] })).missing;
    if (lost.length) {
        const token = open({ guildId: guild.id, userId: i.user.id, step: 'channel', guided: false, theme, items: [x.item], plan: [{ id: x.item, channelId: x.channelId ?? '', design }], ask: [x.item], view: x.item });
        await i.editReply(await show(guild, wizards.get(token)!, token, i)); return;
    }
    const r = await applyTemplate(guild, { theme, items: [{ id: x.item, channelId: x.channelId ?? '', design, ...(x.messageId ? { editId: x.messageId } : {}) }] }, i.user.id, i.inCachedGuild() ? i.member : null);
    await i.editReply({ content: `✏️ **${itemInfo(x.item).label}**을(를) 고쳤어요.${r.warnings.length ? `\n⚠️ ${r.warnings.join('\n⚠️ ')}` : ''}\n마음에 안 들면 \`/관리템플릿 되돌리기\`로 돌릴 수 있어요.`, embeds: [], components: withDashboard<any>([], 'mtemplates', guild.id, '대시보드에서 더 꾸미기') });
}

// ── 역할 받기 버튼·목록 ──
async function handlePanel(i: ButtonInteraction | StringSelectMenuInteraction) {
    if (!i.inCachedGuild()) { await i.reply({ content: '시험으로 받은 글이라 눌러도 역할이 바뀌지 않아요. 서버에 올린 글에서 눌러 주세요.', ephemeral: true }); return; }
    // 채널의 목록에서 고르면 역할을 더하기만 하고, 나에게만 보이는 목록(지금 역할이 골라져 있어요)에서 빼요.
    // 나중에 다시 와서 하나만 더 고른 사람의 다른 역할이 빠지지 않게 하려는 거예요.
    const mine = i.customId.startsWith(PANEL_MINE), messageId = mine ? i.customId.slice(PANEL_MINE.length) : i.message.id, panel = panelOf(i.guildId, messageId);
    if (!panel) { await i.reply({ content: '이 글은 더 이상 쓰지 않아요. 운영진에게 알려 주세요.', ephemeral: true }); return; }
    if (mine) await i.deferUpdate(); else await i.deferReply({ ephemeral: true });
    try {
        const member = await i.member.fetch().catch(() => i.member);
        const r = await changePanelRoles(member, panel, i.isButton() ? { toggle: i.customId.slice(PANEL_BUTTON.length) } : mine ? { set: i.values } : { add: i.values });
        const out = [r.added.length ? `**${r.added.join(', ')}** 역할을 받았어요.` : '', r.removed.length ? `**${r.removed.join(', ')}** 역할을 뺐어요.` : '', r.failed.length ? `**${r.failed.join(', ')}** 역할은 바꾸지 못했어요. 운영진에게 알려 주세요.` : ''].filter(Boolean);
        if (!out.length) out.push('바뀐 역할이 없어요.');
        if (i.isButton()) { await i.editReply({ content: out.join('\n') }); return; }
        const now = await i.member.fetch(true).catch(() => member), alive = panel.roles.filter(x => i.guild.roles.cache.has(x.roleId));
        await i.editReply({ content: `${out.join('\n')}\n지금 받은 역할은 아래에 골라져 있어요. 여기서 빼거나 더할 수 있어요.`, components: alive.length ? [roleMenu(PANEL_MINE + messageId, panel.single, alive, x => now.roles.cache.has(x))] : [] });
    } catch (e: any) { await i.editReply({ content: `⚠️ ${whyFailed(e)}`, components: [] }); }
}
