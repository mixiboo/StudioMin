"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playData_1 = require("../../services/playData");
const playConfess_1 = require("../../services/playConfess");
const playViews_1 = require("../../services/playViews");
const common_1 = require("./common");
const num = (d) => (o) => o.setName('번호').setDescription(d).setRequired(true).setMinValue(1);
exports.data = new discord_js_1.SlashCommandBuilder().setName('고민').setDescription('이름을 밝히지 않고 고민을 올려요.').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('익명으로 고민을 써요. 문제가 생기면 어드민만 글쓴이를 확인할 수 있어요.'))
    .addSubcommand(s => s.setName('삭제').setDescription('내가 쓴 글을 지워요. 관리자는 모든 글을 지울 수 있어요.').addIntegerOption(num('글 번호')))
    .addSubcommand(s => s.setName('작성자').setDescription('[어드민] 글쓴이를 확인해요. 확인한 기록이 남아요.').addIntegerOption(num('글 번호')))
    .addSubcommand(s => s.setName('차단').setDescription('[관리] 글쓴이를 모르는 채로 고민함을 못 쓰게 막아요.').addIntegerOption(num('글 번호')).addBooleanOption(o => o.setName('풀기').setDescription('차단을 풀어요')))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 고민함 채널과 규칙을 정해요.')
    .addChannelOption(o => o.setName('채널').setDescription('고민이 올라갈 채널').addChannelTypes(discord_js_1.ChannelType.GuildText))
    .addBooleanOption(o => o.setName('욕설거르기').setDescription('욕설이 든 글을 막아요 (기본 켜짐)'))
    .addBooleanOption(o => o.setName('익명답글').setDescription('익명으로 답하기 버튼을 써요 (기본 켜짐)'))
    .addBooleanOption(o => o.setName('패널').setDescription('고민함 채널에 고민 쓰기 버튼을 올려요')));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    const sub = i.options.getSubcommand(), g = i.guildId;
    if (sub === '쓰기') {
        if (!(0, playData_1.playSettings)(g).confessChannelId)
            throw new Error('아직 고민함 채널이 정해지지 않았어요. 관리자가 /고민 설정 이나 대시보드에서 정할 수 있어요.');
        return i.showModal((0, playViews_1.confessModal)());
    }
    if (sub === '삭제') {
        await i.deferReply({ ephemeral: true });
        const id = await (0, playConfess_1.deleteConfession)(i.guild, i.options.getInteger('번호', true), i.user.id, i.memberPermissions.has('ManageGuild'));
        return i.editReply(`🗑️ 익명 고민 #${id} 글을 지웠어요.`);
    }
    if (sub === '작성자') {
        (0, common_1.needAdmin)(i);
        const id = i.options.getInteger('번호', true), r = (0, playConfess_1.confessAuthor)(g, id, i.user.id);
        return i.reply({ content: `🔎 익명 고민 #${id}의 글쓴이는 <@${r.uid}>님이에요.${r.replies.length ? '\n답글: ' + r.replies.map(x => `${x.name} = ${/^\d+$/.test(x.uid) ? `<@${x.uid}>` : '정보를 지운 사람'}`).join(' · ').slice(0, 1700) : ''}\n확인한 기록이 남았어요.`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    (0, common_1.needManager)(i);
    if (sub === '차단') {
        const off = i.options.getBoolean('풀기') === true, id = (0, playConfess_1.blockConfessor)(g, i.options.getInteger('번호', true), !off);
        return i.reply({ content: off ? `#${id} 글쓴이가 다시 고민함을 쓸 수 있어요.` : `🚫 #${id} 글쓴이가 고민함을 못 쓰게 막았어요. 풀려면 같은 번호로 '풀기'를 골라 주세요.`, ephemeral: true });
    }
    const patch = {}, ch = i.options.getChannel('채널'), f = i.options.getBoolean('욕설거르기'), r = i.options.getBoolean('익명답글');
    if (ch)
        patch.confessChannelId = ch.id;
    if (f !== null)
        patch.confessFilter = f;
    if (r !== null)
        patch.confessReplies = r;
    const s = Object.keys(patch).length ? (0, playData_1.setPlaySettings)(g, patch) : (0, playData_1.playSettings)(g);
    await i.deferReply({ ephemeral: true });
    if (i.options.getBoolean('패널'))
        await (0, playConfess_1.sendConfessPanel)(i.guild);
    return i.editReply(`💌 고민함 채널: ${s.confessChannelId ? `<#${s.confessChannelId}>` : '없음'} · 욕설 거르기 ${s.confessFilter ? '켜짐' : '꺼짐'} · 익명 답글 ${s.confessReplies ? '켜짐' : '꺼짐'}`);
});
exports.execute = execute;
