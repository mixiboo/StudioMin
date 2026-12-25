"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const forms_1 = require("../../services/forms");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('지원서')
    .setDescription('관리자 모집이나 이벤트 신청을 버튼과 질문 창으로 받습니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => {
    s.setName('만들기').setDescription('지원서를 만들고 채널에 올립니다.')
        .addStringOption(o => o.setName('제목').setDescription('예: 관리자 모집').setRequired(true).setMaxLength(45))
        .addStringOption(o => o.setName('질문1').setDescription('첫 번째 질문').setRequired(true).setMaxLength(45))
        .addChannelOption(o => o.setName('채널').setDescription('신청 버튼을 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true));
    for (const n of [2, 3, 4, 5])
        s.addStringOption(o => o.setName(`질문${n}`).setDescription(`${n}번째 질문(선택)`).setMaxLength(45));
    return s.addStringOption(o => o.setName('설명').setDescription('안내 글. 줄바꿈은 \\n 으로 씁니다.').setMaxLength(1000))
        .addChannelOption(o => o.setName('검토채널').setDescription('비우면 관리진 전용 채널을 만들어요').addChannelTypes(discord_js_1.ChannelType.GuildText))
        .addRoleOption(o => o.setName('합격역할').setDescription('합격하면 줄 역할'))
        .addIntegerOption(o => o.setName('인원').setDescription('합격 인원이 차면 닫아요 (0이면 제한 없음)').setMinValue(0).setMaxValue(1000));
})
    .addSubcommand(s => s.setName('목록').setDescription('지원서와 기다리는 신청 수를 봅니다.'))
    .addSubcommand(s => s.setName('열고닫기').setDescription('신청 받기를 멈추거나 다시 엽니다.')
    .addIntegerOption(o => o.setName('번호').setDescription('목록에서 확인한 번호').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('다시올리기').setDescription('신청 버튼을 채널에 다시 올립니다.')
    .addIntegerOption(o => o.setName('번호').setDescription('목록에서 확인한 번호').setRequired(true).setMinValue(1))
    .addChannelOption(o => o.setName('채널').setDescription('올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement).setRequired(true)));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const g = i.guild, o = i.options, sub = o.getSubcommand(), components = (0, dashboardLink_1.dashboardRows)([['forms', '대시보드에서 관리', '🌐']], g.id);
        if (sub === '만들기') {
            const questions = [1, 2, 3, 4, 5].map(n => o.getString(`질문${n}`)).filter((q) => !!q?.trim()).map(label => ({ label, long: true, required: true }));
            const { form, made } = await (0, forms_1.saveForm)(g, { title: o.getString('제목', true), description: o.getString('설명') ?? '', questions, reviewChannelId: o.getChannel('검토채널')?.id, roleId: o.getRole('합격역할')?.id, maxAccept: o.getInteger('인원') ?? 0 }, { id: i.user.id, member: i.member });
            await (0, forms_1.postForm)(g, form.id, o.getChannel('채널', true).id);
            return i.editReply({ content: `✅ **${(0, discord_js_1.escapeMarkdown)(form.title)}** 지원서를 <#${(0, forms_1.formOf)(g.id, form.id)?.channelId}>에 올렸어요. 들어온 신청은 <#${form.reviewChannelId}>에서 처리해요.${made ? ' (새로 만든 관리진 전용 채널이에요.)' : ''}`, components });
        }
        const forms = (0, forms_1.listForms)(g.id);
        if (sub === '목록') {
            const subs = (0, forms_1.listSubs)(g.id);
            return i.editReply({ content: forms.map((f, n) => `${n + 1}. **${(0, discord_js_1.escapeMarkdown)(f.title)}** · ${f.open ? '받는 중' : '닫힘'} · 기다리는 신청 ${subs.filter(s => s.formId === f.id && s.status === 'pending').length}건${f.channelId ? ` · <#${f.channelId}>` : ''}`).join('\n') || '지원서가 없어요. /지원서 만들기로 만들 수 있어요.', components });
        }
        const f = forms[o.getInteger('번호', true) - 1];
        if (!f)
            throw new Error('그 번호의 지원서가 없어요. /지원서 목록에서 번호를 확인해주세요.');
        if (sub === '열고닫기') {
            await (0, forms_1.setFormOpen)(g, f.id, !f.open);
            return i.editReply(f.open ? `⏸ **${(0, discord_js_1.escapeMarkdown)(f.title)}** 신청을 닫았어요.` : `▶️ **${(0, discord_js_1.escapeMarkdown)(f.title)}** 신청을 다시 받아요.`);
        }
        await (0, forms_1.postForm)(g, f.id, o.getChannel('채널', true).id);
        return i.editReply(`✅ **${(0, discord_js_1.escapeMarkdown)(f.title)}** 신청 버튼을 다시 올렸어요.`);
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '지원서 처리에 실패했습니다.'));
    }
}
