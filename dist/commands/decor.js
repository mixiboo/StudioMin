"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleDecorInteraction = handleDecorInteraction;
const node_crypto_1 = __importDefault(require("node:crypto"));
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("../services/serverDecor");
const choices = (l) => l.map(s => ({ name: s.label, value: s.id }));
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('꾸미기')
    .setDescription('채널·역할 이름과 색상, 규칙·공지 메시지, 서버 템플릿으로 서버를 꾸며요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널이름').setDescription('모든 채널과 카테고리 이름을 한 번에 꾸며요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('채널스타일').setDescription('채널 이름 모양 (기본: 🎮︱이름)').addChoices(...choices(serverDecor_1.CHANNEL_STYLES)))
    .addStringOption(o => o.setName('카테고리스타일').setDescription('카테고리 이름 모양 (기본: ━━ 💜 이름 ━━)').addChoices(...choices(serverDecor_1.CATEGORY_STYLES))))
    .addSubcommand(s => s.setName('역할').setDescription('역할 색상을 팔레트로 맞추고 이름 모양을 정리해요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('색상').setDescription('색상 팔레트 (기본: 라벤더)').addChoices(...choices(serverDecor_1.PALETTES)))
    .addStringOption(o => o.setName('이름스타일').setDescription('역할 이름 모양 (기본: 그대로 두기)').addChoices(...choices(serverDecor_1.ROLE_NAME_STYLES))))
    .addSubcommand(s => s.setName('메시지').setDescription('규칙·공지·환영·역할 안내를 예쁜 임베드로 올려요.')
    .addStringOption(o => o.setName('종류').setDescription('메시지 종류').setRequired(true).addChoices(...choices(serverDecor_1.EMBED_KINDS)))
    .addChannelOption(o => o.setName('채널').setDescription('올릴 채널 (비우면 이 채널)').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('구분선').setDescription('구분선 모양').addChoices(...choices(serverDecor_1.DIVIDERS)))
    .addStringOption(o => o.setName('기호').setDescription('항목 앞 기호').addChoices(...choices(serverDecor_1.BULLETS)))
    .addStringOption(o => o.setName('색상').setDescription('임베드 색 (예: #B9A3E3)').setMaxLength(7)))
    .addSubcommand(s => s.setName('템플릿').setDescription('서버 템플릿을 미리 보고 버튼 한 번으로 채널·역할을 만들어요.')
    .addStringOption(o => o.setName('채널스타일').setDescription('새 채널 이름 모양 (기본: 🎮︱이름)').addChoices(...choices(serverDecor_1.CHANNEL_STYLES.filter(s => s.id !== 'keep'))))
    .addStringOption(o => o.setName('카테고리스타일').setDescription('새 카테고리 이름 모양 (기본: ━━ 💜 이름 ━━)').addChoices(...choices(serverDecor_1.CATEGORY_STYLES.filter(s => s.id !== 'keep')))))
    .addSubcommand(s => s.setName('되돌리기').setDescription('마지막 꾸미기 작업을 되돌려요.')
    .addStringOption(o => o.setName('종류').setDescription('되돌릴 작업').setRequired(true).addChoices({ name: '채널 이름 꾸미기', value: 'channels' }, { name: '역할 색상·이름 정리', value: 'roles' }, { name: '템플릿 (만든 채널·역할 지우기)', value: 'template' })))
    .addSubcommand(s => s.setName('진행상황').setDescription('진행 중인 꾸미기 작업이 얼마나 됐는지 봐요.'));
const pending = new Map();
function remember(p) {
    const now = Date.now();
    for (const [k, v] of pending)
        if (v.exp < now)
            pending.delete(k);
    const token = node_crypto_1.default.randomBytes(6).toString('hex');
    pending.set(token, { ...p, exp: now + 15 * 60000 });
    return token;
}
const buttons = (token, apply, danger = false) => [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:go:${token}`).setLabel(apply).setEmoji('✨').setStyle(danger ? discord_js_1.ButtonStyle.Danger : discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary))];
function clip(lines, max = 3500) {
    const out = [];
    let len = 0;
    for (let i = 0; i < lines.length; i++) {
        if (len + lines[i].length + 1 > max) {
            out.push(`… 외 ${lines.length - i}개`);
            break;
        }
        out.push(lines[i]);
        len += lines[i].length + 1;
    }
    return out.join('\n');
}
const ICON = { category: '📁', text: '#', voice: '🔊', stage: '🎤', forum: '🗂️' };
function channelEmbed(guild, opts) {
    const rows = (0, serverDecor_1.channelPreview)(guild, opts);
    const changed = rows.filter(r => r.changed);
    const lines = rows.map(r => r.kind === 'category'
        ? `\n**${ICON.category} ${r.changed ? `${r.before} → ${r.after}` : r.after}**`
        : `${ICON[r.kind]} ${r.changed ? `${r.before} → **${r.after}**` : r.after}`);
    return { count: changed.length, embed: new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('✨ 채널 이름 꾸미기 미리보기')
            .setDescription(clip(lines).trim() || '채널이 없어요.')
            .setFooter({ text: `${changed.length}개 이름이 바뀌어요 · 같은 채널은 10분에 2번까지만 이름을 바꿀 수 있어요` }) };
}
function roleEmbed(guild, opts) {
    const rows = (0, serverDecor_1.rolePreview)(guild, opts);
    const changed = rows.filter(r => r.changed);
    const lines = rows.map(r => !r.editable ? `🔒 ${r.before} (봇보다 높거나 연동 역할)` : r.changed ? `\`${r.colorAfter}\` ${r.before}${r.after !== r.before ? ` → **${r.after}**` : ''}` : `\`${r.colorBefore}\` ${r.before}`);
    return { count: changed.length, embed: new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🎨 역할 색상·이름 정리 미리보기')
            .setDescription(clip(lines) || '역할이 없어요.').setFooter({ text: `${changed.length}개 역할이 바뀌어요 · 위 역할부터 진한 색이에요` }) };
}
function templateEmbed(guild, templateId, opts) {
    const p = (0, serverDecor_1.templatePlan)(guild, templateId, opts);
    const mark = (id) => (id ? ' `있음`' : ' `새로`');
    const lines = [
        `**역할** · ${p.roles.map(r => `${r.name}${mark(r.existingId)}`).join(', ')}`,
        ...p.categories.flatMap(c => [`\n**📁 ${c.name}**${mark(c.existingId)}`, ...c.channels.map(ch => `${ch.type === 'voice' ? '🔊' : '#'} ${ch.name}${mark(ch.existingId)}`)]),
    ];
    return { plan: p, embed: new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle(`🧩 ${p.label} 템플릿 미리보기`).setDescription(`${p.description}\n\n${clip(lines)}`)
            .setFooter({ text: `새로 만들 것: 역할 ${p.create.roles}개 · 카테고리 ${p.create.categories}개 · 채널 ${p.create.channels}개 · 기존 채널은 지우거나 바꾸지 않아요` }) };
}
const templateMenu = (token, selected) => new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId(`decor:tpl:${token}`).setPlaceholder('템플릿을 골라 주세요')
    .addOptions(serverDecor_1.TEMPLATES.map(t => ({ label: t.label, value: t.id, description: t.description.slice(0, 100), default: t.id === selected }))));
function jobText(guildId) {
    const j = (0, serverDecor_1.decorJob)(guildId);
    if (!j)
        return '진행 중인 꾸미기 작업이 없어요.';
    const bar = j.total ? '▰'.repeat(Math.round(((j.done + j.failed) / j.total) * 10)).padEnd(10, '▱') : '';
    const head = j.running ? `⏳ **${j.label}** 진행 중 ${bar} ${j.done + j.failed}/${j.total}` : `✅ **${j.label}** 끝났어요. 성공 ${j.done}개${j.failed ? ` · 실패 ${j.failed}개` : ''}`;
    return [head, ...j.errors.slice(0, 5).map(e => `· ${e}`)].join('\n');
}
function follow(i, guildId) {
    const until = Date.now() + 14 * 60000;
    const tick = async () => {
        const j = (0, serverDecor_1.decorJob)(guildId);
        await i.editReply({ content: jobText(guildId), embeds: [], components: [] }).catch(() => { });
        if (j?.running && Date.now() < until)
            setTimeout(tick, 3000);
    };
    setTimeout(tick, 1500);
}
function msgModal(token, kindId) {
    const k = serverDecor_1.EMBED_KINDS.find(x => x.id === kindId);
    const input = (id, label, style, value, max, required = false) => new discord_js_1.LabelBuilder().setLabel(label).setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId(id).setStyle(style).setRequired(required).setMaxLength(max).setValue(value));
    return new discord_js_1.ModalBuilder().setCustomId(`decor:msg:${token}`).setTitle(`${k.label} 꾸미기`).addLabelComponents(input('title', '제목', discord_js_1.TextInputStyle.Short, k.title, 256, true), input('intro', '머리말', discord_js_1.TextInputStyle.Paragraph, k.intro, 1000), input('lines', '항목 (한 줄에 하나)', discord_js_1.TextInputStyle.Paragraph, k.lines.join('\n'), 3000), input('footer', '꼬리말', discord_js_1.TextInputStyle.Short, k.footer, 200));
}
async function execute(i) {
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 사용할 수 있어요.');
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        const guild = i.guild, sub = i.options.getSubcommand();
        const base = { guildId: guild.id, userId: i.user.id };
        if (sub === '채널이름') {
            const opts = { channelStyle: i.options.getString('채널스타일') || 'bar', categoryStyle: i.options.getString('카테고리스타일') || 'line' };
            const { embed, count } = channelEmbed(guild, opts);
            const token = remember({ ...base, kind: 'channels', data: opts });
            return i.reply({ embeds: [embed], components: count ? buttons(token, `${count}개 적용하기`) : [], ephemeral: true });
        }
        if (sub === '역할') {
            const opts = { palette: i.options.getString('색상') || 'lavender', nameStyle: i.options.getString('이름스타일') || 'keep' };
            const { embed, count } = roleEmbed(guild, opts);
            const token = remember({ ...base, kind: 'roles', data: opts });
            return i.reply({ embeds: [embed], components: count ? buttons(token, `${count}개 적용하기`) : [], ephemeral: true });
        }
        if (sub === '메시지') {
            const picked = i.options.getChannel('채널');
            const kind = i.options.getString('종류', true);
            const token = remember({ ...base, kind: 'message', data: { channelId: picked?.id || i.channelId, input: { kind, divider: i.options.getString('구분선') || undefined, bullet: i.options.getString('기호') || undefined, color: i.options.getString('색상') || undefined } } });
            return i.showModal(msgModal(token, kind));
        }
        if (sub === '템플릿') {
            const opts = { channelStyle: i.options.getString('채널스타일') || 'bar', categoryStyle: i.options.getString('카테고리스타일') || 'line' };
            const token = remember({ ...base, kind: 'template', data: { opts } });
            const list = serverDecor_1.TEMPLATES.map(t => `**${t.label}** · ${t.description}`).join('\n');
            return i.reply({ embeds: [new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🧩 서버 템플릿').setDescription(`템플릿을 고르면 어떤 채널과 역할이 생기는지 먼저 보여 드려요.\n이미 있는 채널·역할은 그대로 두고 없는 것만 만들어요.\n\n${list}`)], components: [templateMenu(token)], ephemeral: true });
        }
        if (sub === '되돌리기') {
            const what = i.options.getString('종류', true);
            const token = remember({ ...base, kind: `undo:${what}`, data: null });
            const text = what === 'template' ? '⚠️ 마지막 템플릿으로 **새로 만든 채널과 역할을 지워요.** 그 채널에 올라온 메시지도 함께 사라지고 되살릴 수 없어요.' : what === 'roles' ? '마지막 역할 정리 전의 이름과 색상으로 되돌려요.' : '마지막 채널 이름 꾸미기 전의 이름으로 되돌려요.';
            return i.reply({ content: text, components: buttons(token, '되돌리기', what === 'template'), ephemeral: true });
        }
        return i.reply({ content: jobText(guild.id), ephemeral: true });
    }
    catch (error) {
        const content = error instanceof Error ? error.message : '꾸미기에 실패했어요.';
        if (i.deferred || i.replied)
            return i.editReply(content).catch(() => { });
        return i.reply({ content, ephemeral: true }).catch(() => { });
    }
}
function field(i, id) { try {
    return i.fields.getTextInputValue(id);
}
catch {
    return undefined;
} }
async function handleDecorInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('decor:'))
        return false;
    if (!i.isRepliable())
        return true;
    const [, action, token = ''] = i.customId.split(':');
    const p = pending.get(token);
    try {
        if (!p || p.exp < Date.now() || !i.inCachedGuild() || p.guildId !== i.guildId)
            throw new Error('시간이 지나서 버튼이 만료됐어요. 명령어를 다시 써 주세요.');
        if (p.userId !== i.user.id)
            throw new Error('명령어를 쓴 사람만 누를 수 있어요.');
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        const guild = i.guild;
        if (action === 'cancel' && i.isButton()) {
            pending.delete(token);
            await i.update({ content: '취소했어요.', embeds: [], components: [] });
            return true;
        }
        if (action === 'msg' && i.isModalSubmit()) {
            const input = { ...p.data.input, title: field(i, 'title'), intro: field(i, 'intro'), lines: field(i, 'lines'), footer: field(i, 'footer') };
            const embed = (0, serverDecor_1.decorEmbed)(input);
            p.data.input = input;
            p.kind = 'post';
            await i.reply({ content: `미리보기예요. <#${p.data.channelId}>에 이렇게 올라가요.`, embeds: [embed], components: buttons(token, '채널에 올리기'), ephemeral: true });
            return true;
        }
        if (action === 'tpl' && i.isStringSelectMenu()) {
            const id = i.values[0];
            p.data.template = id;
            const { embed, plan } = templateEmbed(guild, id, p.data.opts);
            const total = plan.create.roles + plan.create.categories + plan.create.channels;
            const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:go:${token}`).setLabel(total ? `이 템플릿 적용하기 (${total}개 만들기)` : '이미 모두 있어요').setEmoji('✨').setStyle(discord_js_1.ButtonStyle.Success).setDisabled(!total), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary));
            await i.update({ embeds: [embed], components: [templateMenu(token, id), row] });
            return true;
        }
        if (action === 'go' && i.isButton()) {
            pending.delete(token);
            if (p.kind === 'post') {
                const ch = guild.channels.cache.get(p.data.channelId);
                if (!ch || !('send' in ch))
                    throw new Error('채널을 찾지 못했어요.');
                const me = guild.members.me ?? await guild.members.fetchMe();
                if (!ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
                    throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
                await ch.send({ embeds: [(0, serverDecor_1.decorEmbed)(p.data.input)] });
                await i.update({ content: `✅ <#${ch.id}>에 올렸어요.`, embeds: [], components: [] });
                return true;
            }
            let r;
            if (p.kind === 'channels')
                r = await (0, serverDecor_1.applyChannelDecor)(guild, p.data, i.user.id);
            else if (p.kind === 'roles')
                r = await (0, serverDecor_1.applyRoleDecor)(guild, p.data, i.user.id);
            else if (p.kind === 'template') {
                if (!p.data.template)
                    throw new Error('템플릿을 먼저 골라 주세요.');
                r = await (0, serverDecor_1.applyTemplate)(guild, p.data.template, p.data.opts, i.user.id);
            }
            else if (p.kind === 'undo:channels')
                r = await (0, serverDecor_1.undoChannelDecor)(guild);
            else if (p.kind === 'undo:roles')
                r = await (0, serverDecor_1.undoRoleDecor)(guild);
            else if (p.kind === 'undo:template')
                r = await (0, serverDecor_1.undoTemplate)(guild);
            else
                throw new Error('알 수 없는 작업이에요.');
            await i.update({ content: `⏳ ${r.total}개 작업을 시작했어요. 여기서 진행 상황을 보여 드릴게요.`, embeds: [], components: [] });
            follow(i, guild.id);
            return true;
        }
        throw new Error('알 수 없는 버튼이에요.');
    }
    catch (error) {
        const content = error instanceof Error ? error.message : '꾸미기에 실패했어요.';
        if (i.replied || i.deferred)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
        return true;
    }
}
