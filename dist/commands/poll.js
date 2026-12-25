"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const polls_1 = require("../services/polls");
const duration_1 = require("../utils/duration");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('투표')
    .setDescription('버튼으로 참여하는 투표를 만들고, 마감되면 자동으로 집계합니다.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('만들기').setDescription('새 투표를 만듭니다.')
    .addStringOption(o => o.setName('질문').setDescription('투표 질문').setRequired(true).setMaxLength(200))
    .addStringOption(o => o.setName('선택지').setDescription('쉼표(,)로 구분해서 2~10개. 예: 치킨, 피자, 떡볶이').setRequired(true).setMaxLength(500))
    .addStringOption(o => o.setName('시간').setDescription('마감까지 시간. 예: 30분, 1시간, 2일 (기본 1일, 최대 7일)').setMaxLength(20))
    .addBooleanOption(o => o.setName('중복').setDescription('여러 개 선택 허용 (기본: 하나만)')))
    .addSubcommand(s => s.setName('종료').setDescription('진행 중인 투표를 지금 마감합니다. 만든 사람이나 메시지 관리 권한 필요')
    .addStringOption(o => o.setName('메시지id').setDescription('투표 메시지 ID (비우면 이 채널의 가장 최근 투표)').setMaxLength(25)))
    .addSubcommand(s => s.setName('목록').setDescription('이 서버에서 진행 중인 투표를 봅니다.'))
    .addSubcommand(s => s.setName('삭제').setDescription('끝난 투표 기록을 지웁니다(끝난 투표는 7일 뒤 자동 삭제). 만든 사람이나 메시지 관리 권한 필요')
    .addStringOption(o => o.setName('메시지id').setDescription('끝난 투표 메시지 ID').setRequired(true).setMaxLength(25)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.guild || !i.channel || !('send' in i.channel))
            throw new Error('서버 채팅 채널에서만 사용할 수 있습니다.');
        if (sub === '만들기') {
            const options = [...new Set(i.options.getString('선택지', true).split(',').map(s => s.trim()).filter(Boolean))];
            if (options.length < 2 || options.length > 10)
                throw new Error('선택지는 쉼표로 구분해서 서로 다른 2~10개를 입력해주세요.');
            if (options.some(o => o.length > 70))
                throw new Error('선택지는 하나당 70자까지 쓸 수 있어요.');
            const duration = i.options.getString('시간') ? (0, duration_1.parseDuration)(i.options.getString('시간', true)) : 86400000;
            if (!Number.isFinite(duration) || duration < 60000 || duration > 7 * 86400000)
                throw new Error('시간은 1분부터 7일까지, 예: 30분, 1시간, 2일 처럼 입력해주세요.');
            const me = await i.guild.members.fetchMe();
            if (!('permissionsFor' in i.channel) || !i.channel.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
                throw new Error('봇에 이 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
            const poll = { guildId: i.guild.id, channelId: i.channelId, question: i.options.getString('질문', true), options, votes: {}, multi: i.options.getBoolean('중복') ?? false, endsAt: Date.now() + duration, hostId: i.user.id };
            await i.reply({ content: '📊 투표를 만들었어요.', ephemeral: true });
            const msg = await i.channel.send({ content: `<@${i.user.id}> 님의 투표`, embeds: [(0, polls_1.pollEmbed)(poll)], components: (0, polls_1.pollButtons)(poll), allowedMentions: { parse: [] } });
            try {
                (0, polls_1.createPoll)(msg.id, poll);
            }
            catch (e) {
                await msg.delete().catch(() => { });
                throw e;
            }
            return;
        }
        await i.deferReply({ ephemeral: true });
        if (sub === '목록') {
            const list = (0, polls_1.activePolls)(i.guild.id), ended = (0, polls_1.endedPolls)(i.guild.id).slice(0, 10);
            const text = (list.length ? list.map(([id, p]) => `• ${(0, discord_js_1.escapeMarkdown)(p.question)} · <#${p.channelId}> · <t:${Math.floor(p.endsAt / 1000)}:R> 마감 · ID \`${id}\``).join('\n') : '진행 중인 투표가 없어요.')
                + (ended.length ? '\n\n**끝난 투표** (7일 뒤 자동 삭제)\n' + ended.map(([id, p]) => `• ${(0, discord_js_1.escapeMarkdown)(p.question)} · <t:${Math.floor((p.endedAt || 0) / 1000)}:R> 끝남 · ID \`${id}\``).join('\n') : '');
            return i.editReply(text.slice(0, 2000));
        }
        if (sub === '삭제') {
            const id = i.options.getString('메시지id', true).trim(), p = (0, polls_1.getPoll)(id);
            if (!p || p.guildId !== i.guild.id)
                throw new Error('투표를 찾지 못했어요. `/투표 목록`에서 ID를 확인해주세요.');
            if (!(0, polls_1.canManagePoll)(p, i.user.id, i.memberPermissions))
                throw new Error('투표를 만든 사람이나 메시지 관리 권한이 있는 사람만 지울 수 있어요.');
            (0, polls_1.deletePoll)(id);
            return i.editReply('🗑️ 투표 기록을 지웠어요. 디스코드 메시지는 그대로 남아요.');
        }
        let id = i.options.getString('메시지id')?.trim();
        if (!id)
            id = (0, polls_1.activePolls)(i.guild.id).filter(([, p]) => p.channelId === i.channelId).sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }))[0]?.[0];
        const p = id ? (0, polls_1.getPoll)(id) : undefined;
        if (!id || !p || p.endedAt || p.guildId !== i.guild.id)
            throw new Error('진행 중인 투표를 찾지 못했어요. `/투표 목록`에서 ID를 확인해주세요.');
        if (!(0, polls_1.canManagePoll)(p, i.user.id, i.memberPermissions))
            throw new Error('투표를 만든 사람이나 메시지 관리 권한이 있는 사람만 마감할 수 있어요.');
        const ended = await (0, polls_1.endPoll)(id, i.client);
        return i.editReply(ended?.notice ? `✅ 투표를 마감했어요. (${ended.notice})` : '✅ 투표를 마감하고 결과를 올렸어요.');
    }
    catch (error) {
        const content = (0, botPerms_1.whyFailed)(error, '투표 처리에 실패했습니다.');
        if (i.deferred || i.replied)
            return i.editReply(content).catch(() => { });
        return i.reply({ content, ephemeral: true });
    }
}
