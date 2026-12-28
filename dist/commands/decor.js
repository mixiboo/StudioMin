"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleDecorInteraction = handleDecorInteraction;
const botPerms_1 = require("../utils/botPerms");
const node_crypto_1 = __importDefault(require("node:crypto"));
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("../services/serverDecor");
const expressionPack_1 = require("../services/expressionPack");
const choices = (l) => l.map(s => ({ name: s.label, value: s.id }));
const AUTO = { 채널스타일: serverDecor_1.CHANNEL_STYLES, 카테고리스타일: serverDecor_1.CATEGORY_STYLES, 이름스타일: serverDecor_1.ROLE_NAME_STYLES, 색상: serverDecor_1.PALETTES };
const pickId = (key, v) => { if (!v)
    return v; const l = AUTO[key] ?? []; return (l.find(x => x.id === v) ?? l.find(x => x.label === v))?.id ?? v; };
const presetKind = { 채널이름: 'channels', 역할: 'roles', 메시지: 'embed', 채널설명: 'topics' };
const warnLine = (n) => { const l = (0, serverDecor_1.decorLoad)(n); return `${l.level === 'ok' ? '🟢' : l.level === 'many' ? '🟡' : '🔴'} 작업량 ${n}개 · ${l.label}`; };
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('꾸미기')
    .setDescription('채널·역할 이름과 색상, 규칙·공지 메시지, 서버 템플릿으로 서버를 꾸며요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널이름').setDescription('모든 채널과 카테고리 이름을 한 번에 꾸며요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('채널스타일').setDescription('채널 이름 모양 (기본: 🎮︱이름) · 글자를 치면 찾아 줘요').setAutocomplete(true))
    .addStringOption(o => o.setName('카테고리스타일').setDescription('카테고리 이름 모양 (기본: ━━ 💜 이름 ━━)').setAutocomplete(true))
    .addStringOption(o => o.setName('이모지테마').setDescription('채널 앞 이모지 (기본: 이름에 맞춰 자동)').addChoices(...choices(serverDecor_1.EMOJI_THEMES)))
    .addStringOption(o => o.setName('직접모양').setDescription('직접 만들기일 때. {이모지} {이름} {번호} {카테고리}를 쓸 수 있어요').setMaxLength(40))
    .addStringOption(o => o.setName('카테고리직접모양').setDescription('카테고리스타일을 직접 만들기로 골랐을 때. 예: ⋆ {이모지} {이름} ⋆').setMaxLength(40))
    .addStringOption(o => o.setName('번호모양').setDescription('번호 스타일·{번호}에 쓸 모양 (기본: 01)').addChoices(...choices(serverDecor_1.NUMBER_STYLES)))
    .addBooleanOption(o => o.setName('번호이어서').setDescription('번호를 카테고리마다 새로 세지 않고 서버 전체에 이어서 세요'))
    .addStringOption(o => o.setName('프리셋').setDescription('대시보드에서 저장한 내 프리셋 불러오기').setAutocomplete(true)))
    .addSubcommand(s => s.setName('역할').setDescription('역할 색상을 팔레트로 맞추고 이름 모양을 정리해요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('색상').setDescription('색상 팔레트 (기본: 라벤더) · 글자를 치면 찾아 줘요').setAutocomplete(true))
    .addStringOption(o => o.setName('이름스타일').setDescription('역할 이름 모양 (기본: 그대로 두기)').setAutocomplete(true))
    .addStringOption(o => o.setName('프리셋').setDescription('대시보드에서 저장한 내 프리셋 불러오기').setAutocomplete(true))
    .addStringOption(o => o.setName('직접색').setDescription('색상을 직접 고르기로 했을 때. 예: #FFB3C1 #BDB2FF').setMaxLength(60))
    .addBooleanOption(o => o.setName('거꾸로').setDescription('아래 역할일수록 진한 색으로'))
    .addStringOption(o => o.setName('앞꾸밈').setDescription('이름스타일 직접 만들기: 이름 앞에 붙일 글자').setMaxLength(20))
    .addStringOption(o => o.setName('뒤꾸밈').setDescription('이름스타일 직접 만들기: 이름 뒤에 붙일 글자').setMaxLength(20)))
    .addSubcommand(s => s.setName('메시지').setDescription('규칙·공지·환영·역할 안내를 예쁜 임베드로 올려요.')
    .addStringOption(o => o.setName('종류').setDescription('메시지 종류').setRequired(true).addChoices(...choices(serverDecor_1.EMBED_KINDS)))
    .addChannelOption(o => o.setName('채널').setDescription('올릴 채널 (비우면 이 채널)').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName('분위기').setDescription('구분선·기호·색을 한 번에 (기본: 라벤더)').addChoices(...choices(serverDecor_1.EMBED_PRESETS)))
    .addStringOption(o => o.setName('구분선').setDescription('구분선 모양').addChoices(...choices(serverDecor_1.DIVIDERS)))
    .addStringOption(o => o.setName('기호').setDescription('항목 앞 기호').addChoices(...choices(serverDecor_1.BULLETS)))
    .addStringOption(o => o.setName('색상').setDescription('임베드 색 (예: #B9A3E3)').setMaxLength(7))
    .addStringOption(o => o.setName('직접구분선').setDescription('구분선을 직접 적기로 골랐을 때 쓸 글자').setMaxLength(60))
    .addStringOption(o => o.setName('직접기호').setDescription('기호를 직접 적기로 골랐을 때 쓸 글자').setMaxLength(8))
    .addStringOption(o => o.setName('작은그림').setDescription('오른쪽 위 작은 그림 주소 (https://)').setMaxLength(500))
    .addStringOption(o => o.setName('작성자').setDescription('제목 위에 작게 나오는 줄').setMaxLength(100))
    .addBooleanOption(o => o.setName('시간표시').setDescription('맨 아래에 올린 시간을 보여 줘요'))
    .addStringOption(o => o.setName('프리셋').setDescription('대시보드에서 저장한 내 프리셋 불러오기').setAutocomplete(true)))
    .addSubcommand(s => s.setName('채널설명').setDescription('텍스트 채널 위에 뜨는 설명(주제)을 한 번에 꾸며요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('모양').setDescription('설명 모양 (기본: ✦ 설명 ✦)').addChoices(...choices(serverDecor_1.TOPIC_STYLES)))
    .addStringOption(o => o.setName('문구').setDescription('설명 문구를 고르는 방법 (기본: 있는 설명은 살리고 없으면 추천)').addChoices(...choices(serverDecor_1.TOPIC_SOURCES)))
    .addStringOption(o => o.setName('직접모양').setDescription('모양을 직접 만들기로 골랐을 때. 예: ୨ {설명} ୧').setMaxLength(60))
    .addStringOption(o => o.setName('프리셋').setDescription('대시보드에서 저장한 내 프리셋 불러오기').setAutocomplete(true)))
    .addSubcommand(s => s.setName('서버이름').setDescription('서버 이름에 꾸밈을 넣어요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('이름스타일').setDescription('이름 모양 (기본: ✦ 이름)').setAutocomplete(true))
    .addStringOption(o => o.setName('새이름').setDescription('이름 자체도 바꾸려면 적어 주세요').setMaxLength(90))
    .addStringOption(o => o.setName('앞꾸밈').setDescription('직접 만들기: 이름 앞에 붙일 글자').setMaxLength(20))
    .addStringOption(o => o.setName('뒤꾸밈').setDescription('직접 만들기: 이름 뒤에 붙일 글자').setMaxLength(20)))
    .addSubcommand(s => s.setName('템플릿').setDescription('서버 템플릿을 미리 보고 버튼 한 번으로 채널·역할을 만들어요.')
    .addStringOption(o => o.setName('채널스타일').setDescription('새 채널 이름 모양 (기본: 🎮︱이름)').setAutocomplete(true))
    .addStringOption(o => o.setName('카테고리스타일').setDescription('새 카테고리 이름 모양 (기본: ━━ 💜 이름 ━━)').setAutocomplete(true)))
    .addSubcommand(s => s.setName('다시만들기').setDescription('⚠️ 역할이나 채널을 모두 지우고 새로 만들어요. 지운 채팅·역할은 되살릴 수 없어요.')
    .addStringOption(o => o.setName('종류').setDescription('다시 만들 것').setRequired(true).addChoices({ name: '역할 전체', value: 'roles' }, { name: '채널·카테고리 전체', value: 'channels' }))
    .addStringOption(o => o.setName('구조').setDescription('어떤 채널이나 역할로 만들지 (기본: 지금 구조)').addChoices({ name: '지금 구조 그대로', value: 'current' }, ...serverDecor_1.TEMPLATES.map(t => ({ name: `템플릿 ${t.label}`, value: t.id }))))
    .addStringOption(o => o.setName('채널스타일').setDescription('채널 이름 모양').setAutocomplete(true))
    .addStringOption(o => o.setName('카테고리스타일').setDescription('카테고리 이름 모양').setAutocomplete(true))
    .addStringOption(o => o.setName('이모지테마').setDescription('채널 앞 이모지').addChoices(...choices(serverDecor_1.EMOJI_THEMES)))
    .addStringOption(o => o.setName('색상').setDescription('역할 색상 팔레트').setAutocomplete(true))
    .addStringOption(o => o.setName('이름스타일').setDescription('역할 이름 모양').setAutocomplete(true)))
    .addSubcommand(s => s.setName('채널전체삭제').setDescription('⚠️ 서버의 채널을 모두 지워요. 서버 주인만 쓸 수 있고, 채팅은 되살릴 수 없어요.'))
    .addSubcommand(s => s.setName('이모지묶음').setDescription('준비된 이모지와 스티커를 서버에 한 번에 올려요. 먼저 미리 보여 드려요.')
    .addStringOption(o => o.setName('묶음').setDescription('올릴 묶음 (기본: 네잎클로버)').addChoices(...choices((0, expressionPack_1.expressionPacks)()))))
    .addSubcommand(s => s.setName('되돌리기').setDescription('마지막 꾸미기 작업을 되돌려요.')
    .addStringOption(o => o.setName('종류').setDescription('되돌릴 작업').setRequired(true).addChoices({ name: '채널 이름 꾸미기', value: 'channels' }, { name: '역할 색상·이름 정리', value: 'roles' }, { name: '채널 설명 꾸미기', value: 'topics' }, { name: '서버 이름 꾸미기', value: 'server' }, { name: '이모지·스티커 묶음 (올린 것 지우기)', value: 'pack' }, { name: '템플릿 (만든 채널·역할 지우기)', value: 'template' })))
    .addSubcommand(s => s.setName('진행상황').setDescription('진행 중인 꾸미기 작업이 얼마나 됐는지 봐요.'))
    .addSubcommand(s => s.setName('다시시도').setDescription('지난 꾸미기에서 적용되지 않은 항목만 다시 시도해요.'));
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
            .addFields({ name: warnLine(changed.length), value: `⚠️ ${serverDecor_1.DECOR_WARNING}` })
            .setFooter({ text: `${changed.length}개 이름이 바뀌어요 · 같은 채널은 10분에 2번까지만 이름을 바꿀 수 있어요` }) };
}
function roleEmbed(guild, opts) {
    const rows = (0, serverDecor_1.rolePreview)(guild, opts);
    const changed = rows.filter(r => r.changed);
    const lines = rows.map(r => !r.editable ? `🔒 ${r.before} (봇보다 높거나 연동 역할)` : r.changed ? `\`${r.colorAfter}\` ${r.before}${r.after !== r.before ? ` → **${r.after}**` : ''}` : `\`${r.colorBefore}\` ${r.before}`);
    return { count: changed.length, embed: new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🎨 역할 색상·이름 정리 미리보기')
            .setDescription(clip(lines) || '역할이 없어요.').addFields({ name: warnLine(changed.length), value: `⚠️ ${serverDecor_1.DECOR_WARNING}` }).setFooter({ text: `${changed.length}개 역할이 바뀌어요 · 위 역할부터 진한 색이에요` }) };
}
function topicEmbed(guild, opts) {
    const rows = (0, serverDecor_1.topicPreview)(guild, opts);
    const changed = rows.filter(r => r.changed);
    const lines = rows.map(r => `# ${r.name}\n${r.changed ? `　${r.before ? `~~${r.before.slice(0, 60)}~~ → ` : ''}**${r.after.slice(0, 120)}**` : `　${r.after.slice(0, 120) || '(설명 없음)'}`}`);
    return { count: changed.length, embed: new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('📝 채널 설명 꾸미기 미리보기')
            .setDescription(clip(lines) || '텍스트 채널이 없어요.').addFields({ name: warnLine(changed.length), value: `⚠️ ${serverDecor_1.DECOR_WARNING}` })
            .setFooter({ text: `${changed.length}개 설명이 바뀌어요 · 채널 이름과 설명은 합쳐서 10분에 2번까지만 바꿀 수 있어요` }) };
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
const REBUILD_WARN = '⚠️ **되돌릴 수 없어요.** 지운 채널의 채팅 내용, 역할과 그 권한 설정은 다시 살릴 수 없어요. 민쭌봇의 TTS 채널·로그 채널·자동 삭제 같은 채널 설정도 새 채널로 다시 해 줘야 해요.';
function rebuildEmbed(guild, what, opts) {
    if (what === 'roles') {
        const p = (0, serverDecor_1.roleRebuildPlan)(guild, opts);
        const lines = [`**새로 만들 역할 ${p.roles.length}개**`, ...p.roles.map(r => `\`${r.color}\` ${r.name}${r.matchId ? ` · 멤버 ${r.members}명 옮김` : ''}`), '', `**지울 역할 ${p.delete.length}개** · ${p.delete.map(r => r.name).join(', ') || '없음'}`, p.locked.length ? `🔒 그대로 두는 역할: ${p.locked.join(', ')}` : ''];
        return { embed: new discord_js_1.EmbedBuilder().setColor(0xE5677F).setTitle('🧨 역할 전체 다시 만들기').setDescription(`${REBUILD_WARN}\n같은 이름의 역할은 권한과 멤버를 새 역할로 옮겨요.\n\n${clip(lines.filter(x => x !== ''), 3000)}`) };
    }
    const p = (0, serverDecor_1.channelRebuildPlan)(guild, opts);
    const lines = [`**새로 만들 구조 (${p.create}개)**`, ...p.categories.flatMap(c => [...(c.name ? [`\n**📁 ${c.name}**`] : []), ...c.channels.map(ch => `${ch.type === 'voice' ? '🔊' : '#'} ${ch.name}`)]), '', `**지울 채널·카테고리 ${p.delete.length}개**`, p.kept.length ? `🔒 커뮤니티 필수 채널이라 남겨요: ${p.kept.join(', ')}` : ''];
    return { embed: new discord_js_1.EmbedBuilder().setColor(0xE5677F).setTitle('🧨 채널 전체 다시 만들기').setDescription(`${REBUILD_WARN}\n같은 이름 채널의 공개·비공개 권한과 주제는 새 채널로 옮겨요.\n\n${clip(lines.filter(x => x !== ''), 3000)}`) };
}
function rebuildModal(token, what, text) {
    const modal = new discord_js_1.ModalBuilder().setCustomId(`decor:rebuildgo:${token}`).setTitle(what === 'roles' ? '역할 전체 다시 만들기' : '채널 전체 다시 만들기');
    const labels = [];
    if (text.length <= 4000)
        labels.push(new discord_js_1.LabelBuilder().setLabel(what === 'roles' ? '만들 역할 (한 줄에 하나, 위 역할부터)' : '만들 구조 ([카테고리], 🔊 음성 채널)').setDescription(what === 'roles' ? '색을 정하려면 뒤에 #FFB3C1처럼 붙여요.' : '줄을 지우거나 더해서 고칠 수 있어요.')
            .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('text').setStyle(discord_js_1.TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000).setValue(text)));
    labels.push(new discord_js_1.LabelBuilder().setLabel(`정말 지우려면 "${serverDecor_1.REBUILD_CONFIRM}"라고 적어 주세요`).setDescription('지운 채팅과 역할은 되살릴 수 없어요.')
        .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('confirm').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(10).setPlaceholder(serverDecor_1.REBUILD_CONFIRM)));
    return modal.addLabelComponents(...labels);
}
function wipeView(guild, token, data) {
    const p = (0, serverDecor_1.channelWipePlan)(guild, [data.here, ...data.keep]);
    const line = (c) => `${ICON[c.kind]} ${c.name}`;
    const lines = [`**지울 것 ${p.delete.length}개**`, ...p.delete.map(line)];
    const embed = new discord_js_1.EmbedBuilder().setColor(0xE5677F).setTitle('🧨 채널 전체 삭제')
        .setDescription(`⚠️ **채팅 내용은 되살릴 수 없어요.** 지운 채널의 메시지, 사진, 스레드가 모두 사라져요. TTS 채널이나 로그 채널 같은 봇 설정도 다시 해 줘야 해요.\n지우기 전에 서버 백업을 저절로 만들어요. 채널 이름과 권한은 \`/서버백업 복원\`으로 다시 만들 수 있어요.\n\n${clip(lines, 2400)}`)
        .addFields({ name: `🔒 남길 것 ${p.kept.length}개`, value: clip(p.kept.map(line), 900) || '없음' })
        .setFooter({ text: '지금 이 채널과 커뮤니티 필수 채널, 그 채널이 들어 있는 카테고리는 남겨요' });
    return { embeds: [embed], components: [
            new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ChannelSelectMenuBuilder().setCustomId(`decor:wipekeep:${token}`).setPlaceholder('더 남길 채널 고르기 (안 골라도 돼요)').setMinValues(0).setMaxValues(25).setDefaultChannels(data.keep)),
            new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:wipe:${token}`).setLabel(p.delete.length ? `${p.delete.length}개 지우기` : '지울 채널이 없어요').setEmoji('🗑️').setStyle(discord_js_1.ButtonStyle.Danger).setDisabled(!p.delete.length), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary)),
        ] };
}
const wipeModal = (token) => new discord_js_1.ModalBuilder().setCustomId(`decor:wipego:${token}`).setTitle('채널 전체 삭제').addLabelComponents(new discord_js_1.LabelBuilder().setLabel(`정말 지우려면 "${serverDecor_1.WIPE_CONFIRM}"라고 적어 주세요`).setDescription('지운 채팅은 되살릴 수 없어요.')
    .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('confirm').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(20).setPlaceholder(serverDecor_1.WIPE_CONFIRM)));
function freshView(guild, token, templateId, opts) {
    const f = (0, serverDecor_1.freshPlan)(guild, templateId, opts), c = f.plan.create;
    const embed = new discord_js_1.EmbedBuilder().setColor(0xE5677F).setTitle('🧨 모두 지우고 새로 시작')
        .setDescription(`⚠️ **채팅 내용은 되살릴 수 없어요.** 지금 있는 채널과 역할을 모두 지우고 **${f.plan.label}** 템플릿으로 바꿔요. TTS 채널이나 로그 채널 같은 봇 설정도 다시 해 줘야 해요.\n먼저 서버 백업을 만들고, 새 채널과 역할을 다 만든 다음에 옛 것을 지워요.\n\n새로 만들 것: 역할 ${c.roles}개 · 카테고리 ${c.categories}개 · 채널 ${c.channels}개`)
        .addFields({ name: `🗑️ 지울 채널 ${f.delete.channels.length}개`, value: clip(f.delete.channels.map(x => `${ICON[x.kind]} ${x.name}`), 1000) || '없음' }, { name: `🗑️ 지울 역할 ${f.delete.roles.length}개`, value: clip(f.delete.roles.map(x => `${x.name}${x.members ? ` (${x.members}명)` : ''}`), 1000) || '없음' }, { name: '🔒 남길 것', value: clip([...f.kept.map(x => x.name), ...f.locked], 900) || '없음' })
        .setFooter({ text: '같은 이름의 역할은 가진 멤버를 새 역할로 옮겨요' });
    return { embeds: [embed], components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:fresh:${token}`).setLabel('모두 지우고 새로 시작').setEmoji('🗑️').setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary))] };
}
const freshModal = (token) => new discord_js_1.ModalBuilder().setCustomId(`decor:freshgo:${token}`).setTitle('모두 지우고 새로 시작').addLabelComponents(new discord_js_1.LabelBuilder().setLabel(`정말 지우려면 "${serverDecor_1.FRESH_CONFIRM}"라고 적어 주세요`).setDescription('지운 채팅은 되살릴 수 없어요.')
    .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('confirm').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder(serverDecor_1.FRESH_CONFIRM)));
const packModal = (token, lines) => new discord_js_1.ModalBuilder().setCustomId(`decor:packgo:${token}`).setTitle('이모지·스티커 이용 조건')
    .addTextDisplayComponents(t => t.setContent(lines.map((x, k) => `${k + 1}. ${x}`).join('\n')))
    .addLabelComponents(new discord_js_1.LabelBuilder().setLabel(`동의하면 "${expressionPack_1.PACK_AGREE}"를 적어 주세요`).setDescription('똑같이 적어야 올라가요.')
    .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('typed').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(20).setPlaceholder('여기에 직접 적어 주세요')));
const templateMenu = (token, selected) => new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId(`decor:tpl:${token}`).setPlaceholder('템플릿을 골라 주세요')
    .addOptions(serverDecor_1.TEMPLATES.map(t => ({ label: t.label, value: t.id, description: t.description.slice(0, 100), default: t.id === selected }))));
function jobText(guildId) {
    const j = (0, serverDecor_1.decorJob)(guildId);
    if (!j)
        return '진행 중인 꾸미기 작업이 없어요.';
    const bar = j.total ? '▰'.repeat(Math.round(((j.done + j.failed) / j.total) * 10)).padEnd(10, '▱') : '';
    const head = j.running ? `⏳ **${j.label}** 진행 중 ${bar} ${j.done + j.failed}/${j.total}` : `${j.failed ? '⚠️' : '✅'} **${j.label}** 끝났어요. 성공 ${j.done}개${j.failed ? ` · 적용 안 됨 ${j.failed}개` : ''}`;
    const tail = !j.running && j.failed ? [`\n${serverDecor_1.DECOR_WARNING}`, j.retryable ? `아래 버튼이나 \`/꾸미기 다시시도\`로 적용되지 않은 ${j.retryable}개만 다시 할 수 있어요.` : ''] : [];
    return [head, ...j.errors.slice(0, 5).map(e => `· ${e}`), ...tail].filter(Boolean).join('\n');
}
const retryRow = (token, n) => [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:retry:${token}`).setLabel(`적용 안 된 ${n}개 다시 시도`).setEmoji('🔁').setStyle(discord_js_1.ButtonStyle.Primary))];
function follow(i, guildId) {
    const until = Date.now() + 14 * 60000;
    const tick = async () => {
        const j = (0, serverDecor_1.decorJob)(guildId);
        const done = !j?.running;
        const components = done && j?.retryable ? retryRow(remember({ guildId, userId: i.user.id, kind: 'retry', data: null }), j.retryable) : [];
        await i.editReply({ content: jobText(guildId), embeds: [], components }).catch(() => { });
        if (j?.running && Date.now() < until)
            setTimeout(tick, 3000);
    };
    setTimeout(tick, 1500);
}
function msgModal(token, kindId) {
    const k = serverDecor_1.EMBED_KINDS.find(x => x.id === kindId);
    const input = (id, label, style, value, max, required = false) => new discord_js_1.LabelBuilder().setLabel(label).setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId(id).setStyle(style).setRequired(required).setMaxLength(max).setValue(value));
    return new discord_js_1.ModalBuilder().setCustomId(`decor:msg:${token}`).setTitle(`${k.label} 꾸미기`).addLabelComponents(input('title', '제목', discord_js_1.TextInputStyle.Short, k.title, 256, true), input('intro', '머리말', discord_js_1.TextInputStyle.Paragraph, k.intro, 1000), input('lines', '항목 (한 줄에 하나)', discord_js_1.TextInputStyle.Paragraph, k.lines.join('\n'), 3000), input('footer', '꼬리말', discord_js_1.TextInputStyle.Short, k.footer, 200), input('fields', '칸 (한 줄에 "이름 | 내용", 끝에 | 나란히)', discord_js_1.TextInputStyle.Paragraph, '', 3000));
}
async function execute(i) {
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 사용할 수 있어요.');
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        const guild = i.guild, sub = i.options.getSubcommand();
        const base = { guildId: guild.id, userId: i.user.id };
        const preset = (() => {
            const key = i.options.getString('프리셋', false);
            if (!key)
                return {};
            const p = (0, serverDecor_1.findPreset)(guild.id, presetKind[sub] ?? '', key);
            if (!p)
                throw new Error('그 프리셋을 찾지 못했어요. 대시보드 서버 꾸미기에서 저장한 프리셋을 골라 주세요.');
            return p.opts;
        })();
        const g = (name) => pickId(name, i.options.getString(name));
        if (sub === '채널이름') {
            const opts = { ...preset, channelStyle: g('채널스타일') || preset.channelStyle || 'bar', categoryStyle: g('카테고리스타일') || preset.categoryStyle || 'line', emojiTheme: i.options.getString('이모지테마') || preset.emojiTheme || 'auto', channelPattern: i.options.getString('직접모양') || preset.channelPattern || undefined, categoryPattern: i.options.getString('카테고리직접모양') || preset.categoryPattern || undefined, numberStyle: i.options.getString('번호모양') || preset.numberStyle || 'pad', numberScope: i.options.getBoolean('번호이어서') ? 'all' : (preset.numberScope || 'category') };
            const { embed, count } = channelEmbed(guild, opts);
            const token = remember({ ...base, kind: 'channels', data: opts });
            return i.reply({ embeds: [embed], components: count ? buttons(token, `${count}개 적용하기`) : [], ephemeral: true });
        }
        if (sub === '역할') {
            const direct = (i.options.getString('직접색') || '').split(/[\s,]+/).filter(Boolean);
            const opts = { ...preset, palette: g('색상') || preset.palette || 'lavender', nameStyle: g('이름스타일') || preset.nameStyle || 'keep', colors: direct.length ? direct : preset.colors, reverse: i.options.getBoolean('거꾸로') ?? !!preset.reverse, prefix: i.options.getString('앞꾸밈') ?? preset.prefix, suffix: i.options.getString('뒤꾸밈') ?? preset.suffix };
            const { embed, count } = roleEmbed(guild, opts);
            const token = remember({ ...base, kind: 'roles', data: opts });
            return i.reply({ embeds: [embed], components: count ? buttons(token, `${count}개 적용하기`) : [], ephemeral: true });
        }
        if (sub === '메시지') {
            const picked = i.options.getChannel('채널');
            const kind = i.options.getString('종류', true);
            const token = remember({ ...base, kind: 'message', data: { channelId: picked?.id || i.channelId, input: { ...preset, kind, preset: i.options.getString('분위기') || preset.preset || undefined, divider: i.options.getString('구분선') || preset.divider || undefined, bullet: i.options.getString('기호') || preset.bullet || undefined, color: i.options.getString('색상') || preset.color || undefined,
                        customDivider: i.options.getString('직접구분선') || preset.customDivider || undefined, customBullet: i.options.getString('직접기호') || preset.customBullet || undefined, thumbnail: i.options.getString('작은그림') || preset.thumbnail || undefined, author: i.options.getString('작성자') || preset.author || undefined, timestamp: i.options.getBoolean('시간표시') ?? !!preset.timestamp } } });
            return i.showModal(msgModal(token, kind));
        }
        if (sub === '채널설명') {
            const opts = { ...preset, topicStyle: i.options.getString('모양') || preset.topicStyle || 'star', source: i.options.getString('문구') || preset.source || 'auto', topicPattern: i.options.getString('직접모양') || preset.topicPattern || undefined };
            const { embed, count } = topicEmbed(guild, opts);
            const token = remember({ ...base, kind: 'topics', data: opts });
            return i.reply({ embeds: [embed], components: count ? buttons(token, `${count}개 적용하기`) : [], ephemeral: true });
        }
        if (sub === '서버이름') {
            const opts = { nameStyle: g('이름스타일') || 'star', name: i.options.getString('새이름') || undefined, prefix: i.options.getString('앞꾸밈') ?? undefined, suffix: i.options.getString('뒤꾸밈') ?? undefined };
            const p = (0, serverDecor_1.serverNamePreview)(guild, opts);
            const token = remember({ ...base, kind: 'server', data: opts });
            const embed = new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🏷️ 서버 이름 꾸미기 미리보기').setDescription(`${p.before}\n→ **${p.after}**`).setFooter({ text: '서버 이름은 되돌리기로 원래대로 돌릴 수 있어요.' });
            return i.reply({ embeds: [embed], components: p.changed ? buttons(token, '서버 이름 바꾸기') : [], ephemeral: true });
        }
        if (sub === '다시시도') {
            const r = (0, serverDecor_1.retryFailed)(guild);
            await i.reply({ content: `🔁 적용되지 않은 ${r.total}개를 다시 시도해요.`, ephemeral: true });
            follow(i, guild.id);
            return;
        }
        if (sub === '템플릿') {
            const opts = { channelStyle: g('채널스타일') || 'bar', categoryStyle: g('카테고리스타일') || 'line' };
            const token = remember({ ...base, kind: 'template', data: { opts } });
            const list = serverDecor_1.TEMPLATES.map(t => `**${t.label}** · ${t.description}`).join('\n');
            return i.reply({ embeds: [new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🧩 서버 템플릿').setDescription(`템플릿을 고르면 어떤 채널과 역할이 생기는지 먼저 보여 드려요.\n이미 있는 채널·역할은 그대로 두고 없는 것만 만들어요.\n\n${list}`)], components: [templateMenu(token)], ephemeral: true });
        }
        if (sub === '다시만들기') {
            const what = i.options.getString('종류', true);
            const struct = i.options.getString('구조') || 'current';
            const opts = { channelStyle: g('채널스타일') || 'bar', categoryStyle: g('카테고리스타일') || 'line', emojiTheme: i.options.getString('이모지테마') || 'auto', palette: g('색상') || 'lavender', nameStyle: g('이름스타일') || 'keep' };
            const text = what === 'roles' ? (struct === 'current' ? (0, serverDecor_1.roleListText)(guild) : (0, serverDecor_1.templateRoleText)(struct)) : struct === 'current' ? (0, serverDecor_1.channelStructureText)(guild) : (0, serverDecor_1.templateStructureText)(struct);
            const { embed } = rebuildEmbed(guild, what, { ...opts, text });
            const token = remember({ ...base, kind: `rebuild:${what}`, data: { opts, text } });
            const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:rebuild:${token}`).setLabel('목록 고치고 모두 지운 뒤 다시 만들기').setEmoji('⚠️').setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary));
            return i.reply({ embeds: [embed], components: [row], ephemeral: true });
        }
        if (sub === '채널전체삭제') {
            if (!(0, serverDecor_1.canWipe)(guild, i.user.id))
                throw new Error(serverDecor_1.WIPE_OWNER_ONLY);
            const here = (i.channel?.isThread() ? i.channel.parentId : null) ?? i.channelId;
            const data = { here, keep: [] };
            return i.reply({ ...wipeView(guild, remember({ ...base, kind: 'wipe', data }), data), ephemeral: true });
        }
        if (sub === '이모지묶음') {
            const packId = i.options.getString('묶음') || undefined, p = (0, expressionPack_1.packPlan)(guild, { packId }), n = p.upload.length;
            const mark = { new: '', have: ' `있음`', full: ' `자리 없음`' };
            const names = (kind) => clip(p.rows.filter(r => r.kind === kind).map(r => `${kind === 'emoji' ? `${r.label} \`:${r.name}:\`` : r.name}${mark[r.state]}`), 1000);
            const embed = new discord_js_1.EmbedBuilder().setColor(serverDecor_1.DECOR_COLOR).setTitle('🖼️ 이모지·스티커 묶음 미리보기').setDescription(`**${p.label}**\n${p.description}${p.short ? `\n\n⚠️ ${p.short} 다른 그림을 고르려면 대시보드에서 올려 주세요.` : ''}${p.problem ? `\n\n🔒 ${p.problem}` : ''}`)
                .addFields({ name: `이모지 (지금 ${p.slots.emoji.used}/${p.slots.emoji.max})`, value: names('emoji') }, { name: `스티커 (지금 ${p.slots.sticker.used}/${p.slots.sticker.max})`, value: names('sticker') })
                .addFields({ name: '📌 이용 조건', value: [...p.terms.lines.map((x, k) => `${k + 1}. ${x}`), `**올리기를 누르면 조건을 다시 보여 드려요. "${expressionPack_1.PACK_AGREE}"를 적어야 올라가요.**`].join('\n') })
                .setFooter({ text: '그림은 대시보드의 서버 꾸미기에서 볼 수 있어요. 골라서 올릴 수도 있어요.' });
            const token = remember({ ...base, kind: 'pack', data: { packId, agree: p.terms.v } });
            return i.reply({ embeds: [embed], components: n && !p.problem ? buttons(token, `${n}개 올리기`) : [], ephemeral: true });
        }
        if (sub === '되돌리기') {
            const what = i.options.getString('종류', true);
            const token = remember({ ...base, kind: `undo:${what}`, data: null });
            const text = what === 'pack' ? '묶음으로 올린 이모지와 스티커를 서버에서 지워요. 직접 올린 것은 그대로 둬요.' : what === 'template' ? '⚠️ 마지막 템플릿으로 **새로 만든 채널과 역할을 지워요.** 그 채널에 올라온 메시지도 함께 사라지고 되살릴 수 없어요.' : what === 'roles' ? '마지막 역할 정리 전의 이름과 색상으로 되돌려요.' : what === 'topics' ? '마지막 채널 설명 꾸미기 전의 설명으로 되돌려요.' : what === 'server' ? '서버 이름을 꾸미기 전 이름으로 되돌려요.' : '마지막 채널 이름 꾸미기 전의 이름으로 되돌려요.';
            return i.reply({ content: text, components: buttons(token, '되돌리기', what === 'template' || what === 'pack'), ephemeral: true });
        }
        return i.reply({ content: jobText(guild.id), ephemeral: true });
    }
    catch (error) {
        const content = (0, botPerms_1.whyFailed)(error, '꾸미기에 실패했어요.');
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
    if (i.isAutocomplete() && i.commandName === '꾸미기') {
        const f = i.options.getFocused(true), q = String(f.value).toLowerCase();
        let list = f.name === '프리셋'
            ? (i.guildId ? (0, serverDecor_1.listPresets)(i.guildId).filter(p => p.kind === presetKind[i.options.getSubcommand()]).map(p => ({ id: p.id, label: p.name })) : [])
            : AUTO[f.name] ?? [];
        const sub = i.options.getSubcommand();
        if (['템플릿', '다시만들기'].includes(sub))
            list = list.filter(x => !['keep', 'custom'].includes(x.id) && !(f.name === '이름스타일' && x.id === 'custom'));
        if (sub === '서버이름')
            list = list.filter(x => x.id !== 'keep');
        await i.respond(list.filter(x => (x.label + ' ' + x.id).toLowerCase().includes(q)).slice(0, 25).map(x => ({ name: x.label.slice(0, 100), value: x.id }))).catch(() => { });
        return true;
    }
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
            const input = { ...p.data.input, title: field(i, 'title'), intro: field(i, 'intro'), lines: field(i, 'lines'), footer: field(i, 'footer'), fields: field(i, 'fields') || p.data.input.fields };
            const embed = (0, serverDecor_1.decorEmbed)(input);
            p.data.input = input;
            p.kind = 'post';
            await i.reply({ content: `미리보기예요. <#${p.data.channelId}>에 이렇게 올라가요.`, embeds: [embed], components: buttons(token, '채널에 올리기'), ephemeral: true });
            return true;
        }
        if (action === 'retry' && i.isButton()) {
            pending.delete(token);
            const r = (0, serverDecor_1.retryFailed)(guild);
            await i.update({ content: `🔁 적용되지 않은 ${r.total}개를 다시 시도해요.`, embeds: [], components: [] });
            follow(i, guild.id);
            return true;
        }
        if (action === 'rebuild' && i.isButton()) {
            await i.showModal(rebuildModal(token, p.kind.split(':')[1], p.data.text));
            return true;
        }
        if (action === 'rebuildgo' && i.isModalSubmit()) {
            pending.delete(token);
            const what = p.kind.split(':')[1];
            const opts = { ...p.data.opts, text: field(i, 'text') ?? p.data.text, confirm: (field(i, 'confirm') || '').trim() };
            const r = what === 'roles' ? await (0, serverDecor_1.rebuildRoles)(guild, opts, i.user.id) : await (0, serverDecor_1.rebuildChannels)(guild, opts, i.user.id);
            await i.reply({ content: `⏳ ${r.total}개 작업을 시작했어요. 여기서 진행 상황을 보여 드릴게요.`, ephemeral: true });
            follow(i, guild.id);
            return true;
        }
        if (p.kind === 'pack') {
            if (action === 'go' && i.isButton()) {
                await i.showModal(packModal(token, (0, expressionPack_1.packPlan)(guild, p.data).terms.lines));
                return true;
            }
            if (action === 'packgo' && i.isModalSubmit()) {
                await i.deferReply({ ephemeral: true });
                const r = await (0, expressionPack_1.applyPack)(guild, { ...p.data, typed: field(i, 'typed') }, i.user.id);
                pending.delete(token);
                await i.editReply(`⏳ ${r.total}개 작업을 시작했어요. 여기서 진행 상황을 보여 드릴게요.`);
                follow(i, guild.id);
                return true;
            }
        }
        if (action.startsWith('wipe')) {
            if (p.kind !== 'wipe')
                throw new Error('알 수 없는 버튼이에요.');
            if (!(0, serverDecor_1.canWipe)(guild, i.user.id))
                throw new Error(serverDecor_1.WIPE_OWNER_ONLY);
            if (action === 'wipekeep' && i.isChannelSelectMenu()) {
                p.data.keep = [...i.values];
                await i.update(wipeView(guild, token, p.data));
                return true;
            }
            if (action === 'wipe' && i.isButton()) {
                await i.showModal(wipeModal(token));
                return true;
            }
            if (action === 'wipego' && i.isModalSubmit()) {
                const r = await (0, serverDecor_1.wipeChannels)(guild, { keepIds: [p.data.here, ...p.data.keep], confirm: field(i, 'confirm') }, i.user.id);
                pending.delete(token);
                await i.reply({ content: `⏳ 서버 백업(\`${r.backupId}\`)을 만들고 ${r.total}개 작업을 시작했어요. 여기서 진행 상황을 보여 드릴게요.`, ephemeral: true });
                follow(i, guild.id);
                return true;
            }
        }
        if (p.kind === 'template' && action.startsWith('fresh')) {
            if (!(0, serverDecor_1.canWipe)(guild, i.user.id))
                throw new Error(serverDecor_1.FRESH_OWNER_ONLY);
            if (!p.data.template)
                throw new Error('템플릿을 먼저 골라 주세요.');
            if (action === 'freshview' && i.isButton()) {
                await i.update(freshView(guild, token, p.data.template, p.data.opts));
                return true;
            }
            if (action === 'fresh' && i.isButton()) {
                await i.showModal(freshModal(token));
                return true;
            }
            if (action === 'freshgo' && i.isModalSubmit()) {
                await i.deferReply({ ephemeral: true });
                const r = await (0, serverDecor_1.freshStart)(guild, p.data.template, { ...p.data.opts, confirm: field(i, 'confirm') }, i.user.id);
                pending.delete(token);
                await i.editReply(`⏳ 서버 백업(\`${r.backupId}\`)을 만들고 ${r.total}개 작업을 시작했어요. 이 채널도 지워지니 진행 상황은 대시보드의 서버 꾸미기에서 봐 주세요.`);
                return true;
            }
        }
        if (action === 'tpl' && i.isStringSelectMenu()) {
            const id = i.values[0];
            p.data.template = id;
            const { embed, plan } = templateEmbed(guild, id, p.data.opts);
            const total = plan.create.roles + plan.create.categories + plan.create.channels;
            const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`decor:go:${token}`).setLabel(total ? `이 템플릿 적용하기 (${total}개 만들기)` : '이미 모두 있어요').setEmoji('✨').setStyle(discord_js_1.ButtonStyle.Success).setDisabled(!total), ...((0, serverDecor_1.canWipe)(guild, i.user.id) ? [new discord_js_1.ButtonBuilder().setCustomId(`decor:freshview:${token}`).setLabel('모두 지우고 새로 시작').setEmoji('🧨').setStyle(discord_js_1.ButtonStyle.Danger)] : []), new discord_js_1.ButtonBuilder().setCustomId(`decor:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary));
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
            else if (p.kind === 'topics')
                r = await (0, serverDecor_1.applyTopicDecor)(guild, p.data, i.user.id);
            else if (p.kind === 'server')
                r = await (0, serverDecor_1.applyServerName)(guild, p.data, i.user.id);
            else if (p.kind === 'undo:topics')
                r = await (0, serverDecor_1.undoTopicDecor)(guild);
            else if (p.kind === 'undo:pack')
                r = await (0, expressionPack_1.undoPack)(guild);
            else if (p.kind === 'undo:server')
                r = await (0, serverDecor_1.undoServerName)(guild);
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
        const content = (0, botPerms_1.whyFailed)(error, '꾸미기에 실패했어요.');
        if (i.replied || i.deferred)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
        return true;
    }
}
