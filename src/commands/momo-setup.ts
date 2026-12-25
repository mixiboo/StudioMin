import { whyFailed } from '../utils/botPerms';
import crypto from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, type Interaction } from 'discord.js';
import { dashboardRows } from '../utils/dashboardLink';
import { MOMO_COLOR, applyMomoSetup, momoSetupPlan, planEmbed, resultText } from '../services/momoSetup';

// /민쭌봇채널 세팅: 만들 채널을 먼저 보여 주고, 적용하기를 누르면 카테고리·채널·패널을 한 번에 만들어요.

export const data = new SlashCommandBuilder()
    .setName('민쭌봇채널')
    .setDescription('민쭌봇 전용 카테고리와 채널을 만들고 패널을 자동으로 설치해요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('세팅').setDescription('만들어질 채널을 먼저 보여 드리고, 적용하기를 누르면 만들어요.')
        .addRoleOption(o => o.setName('게임모집역할').setDescription('게임 모집 패널이 부를 역할 (비우면 🎮 게임모집 역할을 찾거나 새로 만들어요)'))
        .addBooleanOption(o => o.setName('읽기전용').setDescription('패널 채널에서 멤버가 글을 못 쓰게 할까요? (기본: 예)')));

const pending = new Map<string, { guildId: string; userId: string; roleId?: string; readOnly: boolean; exp: number }>();

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.inCachedGuild()) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const role = i.options.getRole('게임모집역할');
    if (role && (role.id === i.guildId || role.managed)) return i.reply({ content: '그 역할은 게임 모집 대상으로 쓸 수 없어요.', ephemeral: true });
    const plan = momoSetupPlan(i.guild, role?.id);
    const token = crypto.randomBytes(6).toString('hex');
    for (const [k, v] of pending) if (v.exp < Date.now()) pending.delete(k);
    pending.set(token, { guildId: i.guildId, userId: i.user.id, roleId: role?.id, readOnly: i.options.getBoolean('읽기전용') ?? true, exp: Date.now() + 10 * 60_000 });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`momosetup:apply:${token}`).setLabel('적용하기').setEmoji('✨').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`momosetup:cancel:${token}`).setLabel('취소').setStyle(ButtonStyle.Secondary),
    );
    return i.reply({ embeds: [planEmbed(plan)], components: [row], ephemeral: true });
}

export async function handleMomoSetupInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || !i.customId.startsWith('momosetup:')) return false;
    const [, action, token = ''] = i.customId.split(':');
    const p = pending.get(token);
    try {
        if (!p || p.exp < Date.now() || !i.inCachedGuild() || p.guildId !== i.guildId) throw new Error('시간이 지나서 버튼이 만료됐어요. /민쭌봇채널 세팅을 다시 써 주세요.');
        if (p.userId !== i.user.id) throw new Error('명령어를 쓴 사람만 누를 수 있어요.');
        if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild)) throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        pending.delete(token);
        if (action === 'cancel') { await i.update({ content: '취소했어요.', embeds: [], components: [] }); return true; }
        await i.update({ content: '⏳ 채널을 만들고 패널을 설치하고 있어요...', embeds: [], components: [] });
        const r = await applyMomoSetup(i.client, i.guild, { recruitRoleId: p.roleId, readOnly: p.readOnly }, i.user.id);
        const e = new EmbedBuilder().setColor(MOMO_COLOR).setTitle(r.ok ? '✨ 민쭌봇 채널 세팅 완료' : '⚠️ 일부는 설치하지 못했어요')
            .setDescription(resultText(r).slice(0, 4000))
            .setFooter({ text: '다시 세팅해도 이미 있는 채널과 패널은 겹치지 않아요.' });
        await i.editReply({ content: '', embeds: [e], components: dashboardRows([['momosetup', '대시보드에서 보기', '🌐'], ['decor', '서버 꾸미기', '✨'], ['mtemplates', '관리 템플릿', '🎨']], i.guildId) });
    } catch (error) {
        const content = `❌ ${whyFailed(error, '민쭌봇 채널 세팅에 실패했어요.')}`;
        if (i.deferred || i.replied) await i.editReply({ content, embeds: [], components: [] }).catch(() => {});
        else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
