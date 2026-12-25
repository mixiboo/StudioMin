"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleMomoSetupInteraction = handleMomoSetupInteraction;
const botPerms_1 = require("../utils/botPerms");
const node_crypto_1 = __importDefault(require("node:crypto"));
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../utils/dashboardLink");
const momoSetup_1 = require("../services/momoSetup");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('민쭌봇채널')
    .setDescription('민쭌봇 전용 카테고리와 채널을 만들고 패널을 자동으로 설치해요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('세팅').setDescription('만들어질 채널을 먼저 보여 드리고, 적용하기를 누르면 만들어요.')
    .addRoleOption(o => o.setName('게임모집역할').setDescription('게임 모집 패널이 부를 역할 (비우면 🎮 게임모집 역할을 찾거나 새로 만들어요)'))
    .addBooleanOption(o => o.setName('읽기전용').setDescription('패널 채널에서 멤버가 글을 못 쓰게 할까요? (기본: 예)')));
const pending = new Map();
async function execute(i) {
    if (!i.inCachedGuild())
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const role = i.options.getRole('게임모집역할');
    if (role && (role.id === i.guildId || role.managed))
        return i.reply({ content: '그 역할은 게임 모집 대상으로 쓸 수 없어요.', ephemeral: true });
    const plan = (0, momoSetup_1.momoSetupPlan)(i.guild, role?.id);
    const token = node_crypto_1.default.randomBytes(6).toString('hex');
    for (const [k, v] of pending)
        if (v.exp < Date.now())
            pending.delete(k);
    pending.set(token, { guildId: i.guildId, userId: i.user.id, roleId: role?.id, readOnly: i.options.getBoolean('읽기전용') ?? true, exp: Date.now() + 10 * 60000 });
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`momosetup:apply:${token}`).setLabel('적용하기').setEmoji('✨').setStyle(discord_js_1.ButtonStyle.Primary), new discord_js_1.ButtonBuilder().setCustomId(`momosetup:cancel:${token}`).setLabel('취소').setStyle(discord_js_1.ButtonStyle.Secondary));
    return i.reply({ embeds: [(0, momoSetup_1.planEmbed)(plan)], components: [row], ephemeral: true });
}
async function handleMomoSetupInteraction(i) {
    if (!i.isButton() || !i.customId.startsWith('momosetup:'))
        return false;
    const [, action, token = ''] = i.customId.split(':');
    const p = pending.get(token);
    try {
        if (!p || p.exp < Date.now() || !i.inCachedGuild() || p.guildId !== i.guildId)
            throw new Error('시간이 지나서 버튼이 만료됐어요. /민쭌봇채널 세팅을 다시 써 주세요.');
        if (p.userId !== i.user.id)
            throw new Error('명령어를 쓴 사람만 누를 수 있어요.');
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        pending.delete(token);
        if (action === 'cancel') {
            await i.update({ content: '취소했어요.', embeds: [], components: [] });
            return true;
        }
        await i.update({ content: '⏳ 채널을 만들고 패널을 설치하고 있어요...', embeds: [], components: [] });
        const r = await (0, momoSetup_1.applyMomoSetup)(i.client, i.guild, { recruitRoleId: p.roleId, readOnly: p.readOnly }, i.user.id);
        const e = new discord_js_1.EmbedBuilder().setColor(momoSetup_1.MOMO_COLOR).setTitle(r.ok ? '✨ 민쭌봇 채널 세팅 완료' : '⚠️ 일부는 설치하지 못했어요')
            .setDescription((0, momoSetup_1.resultText)(r).slice(0, 4000))
            .setFooter({ text: '다시 세팅해도 이미 있는 채널과 패널은 겹치지 않아요.' });
        await i.editReply({ content: '', embeds: [e], components: (0, dashboardLink_1.dashboardRows)([['momosetup', '대시보드에서 보기', '🌐'], ['decor', '서버 꾸미기', '✨'], ['mtemplates', '관리 템플릿', '🎨']], i.guildId) });
    }
    catch (error) {
        const content = `❌ ${(0, botPerms_1.whyFailed)(error, '민쭌봇 채널 세팅에 실패했어요.')}`;
        if (i.deferred || i.replied)
            await i.editReply({ content, embeds: [], components: [] }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
