import crypto from 'node:crypto';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, type Interaction,
} from 'discord.js';
import { ITEMS, ROLE_SETS, THEMES, applyTemplate, lastSummary, preview, undoTemplate, type ItemId } from '../services/manageTemplates';

// /관리템플릿: 환영·퇴장·규칙·반응 역할을 테마 하나로 한 번에, 또는 하나씩 적용해요. 먼저 미리 보여 드려요.

const COLOR = 0xB9A3E3;
const text = [ChannelType.GuildText, ChannelType.GuildAnnouncement] as const;

export const data = new SlashCommandBuilder()
    .setName('관리템플릿')
    .setDescription('환영·퇴장 메시지, 규칙, 반응 역할을 예쁜 템플릿으로 한 번에 설정해요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('적용').setDescription('템플릿을 미리 보고 버튼으로 적용해요. 항목을 고르면 그것만 적용해요.')
        .addStringOption(o => o.setName('테마').setDescription('분위기').setRequired(true).addChoices(...THEMES.map(t => ({ name: `${t.label} ─ ${t.description}`.slice(0, 100), value: t.id }))))
        .addStringOption(o => o.setName('항목').setDescription('적용할 것 (기본: 전체 한 번에)').addChoices({ name: '전체 한 번에', value: 'all' }, ...ITEMS.map(i => ({ name: `${i.emoji} ${i.label}만`, value: i.id }))))
        .addChannelOption(o => o.setName('환영채널').setDescription('환영 메시지 채널 (비우면 지금 설정, 없으면 이 채널)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('퇴장채널').setDescription('퇴장 메시지 채널 (비우면 지금 설정, 없으면 환영 채널)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('규칙채널').setDescription('규칙 안내를 올릴 채널 (비우면 이 채널)').addChannelTypes(...text))
        .addChannelOption(o => o.setName('역할채널').setDescription('반응 역할 패널을 올릴 채널 (비우면 이 채널)').addChannelTypes(...text))
        .addStringOption(o => o.setName('역할세트').setDescription('반응 역할 종류 (기본: 알림 받기)').addChoices(...ROLE_SETS.map(s => ({ name: `${s.label} ─ ${s.description}`.slice(0, 100), value: s.id })))))
    .addSubcommand(s => s.setName('목록').setDescription('테마와 반응 역할 세트를 봐요.'))
    .addSubcommand(s => s.setName('되돌리기').setDescription('마지막 관리 템플릿 적용을 되돌려요. 올린 메시지와 새로 만든 역할을 지워요.'));

type Pending = { guildId: string; userId: string; opts: any; exp: number };
const pending = new Map<string, Pending>();
function remember(p: Omit<Pending, 'exp'>) {
    const now = Date.now();
    for (const [k, v] of pending) if (v.exp < now) pending.delete(k);
    const token = crypto.randomBytes(6).toString('hex');
    pending.set(token, { ...p, exp: now + 15 * 60_000 });
    return token;
}

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inCachedGuild()) return interaction.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === '목록') {
        const e = new EmbedBuilder().setColor(COLOR).setTitle('🗂️ 관리 템플릿 목록')
            .addFields(
                { name: '테마', value: THEMES.map(t => `**${t.label}** ─ ${t.description}`).join('\n') },
                { name: '반응 역할 세트', value: ROLE_SETS.map(s => `**${s.label}** ─ ${s.roles.map(r => `${r.emoji} ${r.name}`).join(' ')}`).join('\n') },
                { name: '항목', value: ITEMS.map(i => `${i.emoji} ${i.label}`).join(' · ') + '\n`/관리템플릿 적용`에서 항목을 고르면 하나만, 비우면 전체를 한 번에 적용해요.' },
            );
        const last = lastSummary(guild.id);
        if (last) e.setFooter({ text: `마지막 적용: ${last.theme} · ${last.items.map(x => ITEMS.find(i => i.id === x)?.label).join(', ')}` });
        return interaction.reply({ embeds: [e], ephemeral: true });
    }

    if (sub === '되돌리기') {
        await interaction.deferReply({ ephemeral: true });
        try {
            const r = await undoTemplate(guild);
            return interaction.editReply({ content: `↩️ 되돌렸어요.\n${r.done.map(x => `• ${x}`).join('\n') || '바뀐 것이 없었어요.'}` });
        } catch (e: any) { return interaction.editReply({ content: `⚠️ ${e.message}` }); }
    }

    // 적용: 미리보기 → 버튼
    const item = interaction.options.getString('항목') || 'all';
    const here = interaction.channelId;
    const ch = (n: string) => interaction.options.getChannel(n)?.id ?? null;
    const opts = {
        theme: interaction.options.getString('테마', true),
        items: item === 'all' ? ITEMS.map(i => i.id) : [item as ItemId],
        roleSet: interaction.options.getString('역할세트') ?? undefined,
        channels: { welcome: ch('환영채널'), leave: ch('퇴장채널'), rules: ch('규칙채널') ?? here, roles: ch('역할채널') ?? here } as Record<string, string | null>,
    };
    await interaction.deferReply({ ephemeral: true });
    try {
        const p = await preview(guild, opts, { mention: interaction.user.toString(), username: interaction.user.username, avatar: interaction.user.displayAvatarURL() });
        // 환영 채널이 아직 없으면 이 채널을 써요.
        for (const it of p.items) if (!it.channelId && (it.id === 'welcome' || it.id === 'leave')) { opts.channels[it.id] = opts.channels.welcome ?? here; it.channelId = opts.channels[it.id]; }
        const token = remember({ guildId: guild.id, userId: interaction.user.id, opts });
        const lines = p.items.map(it => {
            let s = `• ${ITEMS.find(i => i.id === it.id)!.emoji} **${it.label}** → <#${it.channelId}>`;
            if (it.roles) s += `\n　역할: ${it.roles.map(r => `${r.emoji} ${r.name}${r.problem ? ' ⚠️' : r.existingId ? '' : ' (새로)'}`).join(' ')}`;
            return s;
        });
        const head = new EmbedBuilder().setColor(COLOR).setTitle(`${p.theme.label} 템플릿 미리보기`)
            .setDescription(`${lines.join('\n')}\n\n아래처럼 바뀌어요. 환영·퇴장은 내 이름으로 예시를 보여 드려요.\n적용한 뒤에도 \`/관리템플릿 되돌리기\`로 돌릴 수 있어요.`);
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`mtpl:go:${token}`).setLabel(p.items.length > 1 ? `${p.items.length}개 한 번에 적용` : '적용하기').setEmoji('✨').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`mtpl:cancel:${token}`).setLabel('취소').setStyle(ButtonStyle.Secondary),
        );
        return interaction.editReply({ embeds: [head, ...p.items.map(it => EmbedBuilder.from(it.embed))].slice(0, 10), components: [row] });
    } catch (e: any) { return interaction.editReply({ content: `⚠️ ${e.message}` }); }
}

export async function handleManageTemplateInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || !i.customId.startsWith('mtpl:')) return false;
    const [, action, token = ''] = i.customId.split(':');
    const p = pending.get(token);
    try {
        if (!p || p.exp < Date.now() || !i.inCachedGuild() || p.guildId !== i.guildId) throw new Error('시간이 지나서 버튼이 만료됐어요. 명령어를 다시 써 주세요.');
        if (p.userId !== i.user.id) throw new Error('명령어를 쓴 사람만 누를 수 있어요.');
        if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild)) throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        pending.delete(token);
        if (action === 'cancel') { await i.update({ content: '취소했어요.', embeds: [], components: [] }); return true; }
        await i.update({ content: '⏳ 적용하고 있어요…', embeds: [], components: [] });
        const r = await applyTemplate(i.guild, p.opts, i.user.id);
        const msg = `✨ **${r.theme}** 템플릿을 적용했어요.\n${r.done.map(x => `• ${x}`).join('\n')}${r.warnings.length ? `\n\n⚠️ 확인해 주세요\n${r.warnings.map(x => `• ${x}`).join('\n')}` : ''}`;
        await i.editReply({ content: msg.slice(0, 1900) });
    } catch (e: any) {
        const content = `⚠️ ${e.message}`;
        if (i.replied || i.deferred) await i.editReply({ content, embeds: [], components: [] }).catch(() => {});
        else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
