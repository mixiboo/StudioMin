"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const funGames_1 = require("../../services/funGames");
const funWords_1 = require("../../services/funWords");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('퀴즈')
    .setDescription('[관리] 서버 퀴즈 이벤트: 문제를 내면 가장 먼저 맞힌 사람이 포인트를 받아요.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageMessages)
    .addSubcommand(s => s.setName('출제').setDescription('이 채널에 퀴즈를 내요. 문제를 비우면 등록한 문제 중 하나를 골라요.')
    .addStringOption(o => o.setName('번호').setDescription('등록한 문제').setAutocomplete(true))
    .addStringOption(o => o.setName('문제').setDescription('바로 낼 문제').setMaxLength(300))
    .addStringOption(o => o.setName('정답').setDescription('바로 낼 문제의 정답, 여러 개는 쉼표로').setMaxLength(300))
    .addIntegerOption(o => o.setName('보상').setDescription('맞힌 사람이 받을 포인트').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('제한시간').setDescription('초 (기본 60)').setMinValue(10).setMaxValue(600)))
    .addSubcommand(s => s.setName('등록').setDescription('나중에 낼 문제를 등록해요.')
    .addStringOption(o => o.setName('문제').setDescription('문제').setRequired(true).setMaxLength(300))
    .addStringOption(o => o.setName('정답').setDescription('정답, 여러 개는 쉼표로 (띄어쓰기·대소문자는 무시해요)').setRequired(true).setMaxLength(300))
    .addIntegerOption(o => o.setName('보상').setDescription('비우면 기본 보상').setMinValue(0).setMaxValue(1000000))
    .addStringOption(o => o.setName('힌트').setDescription('시간이 반쯤 지나면 보여 줄 힌트').setMaxLength(100)))
    .addSubcommand(s => s.setName('목록').setDescription('등록한 문제를 봐요.'))
    .addSubcommand(s => s.setName('삭제').setDescription('등록한 문제를 지워요.').addStringOption(o => o.setName('번호').setDescription('지울 문제').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('종료').setDescription('이 채널에서 진행 중인 퀴즈를 끝내요.'))
    .addSubcommand(s => s.setName('설정').setDescription('기본 보상과 제한 시간을 정해요.')
    .addIntegerOption(o => o.setName('보상').setDescription('기본 보상 (처음 100)').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('제한시간').setDescription('기본 제한 시간 초 (처음 60)').setMinValue(10).setMaxValue(600)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.inCachedGuild() || !i.channel || !('send' in i.channel))
            throw new Error('서버 채팅 채널에서만 쓸 수 있어요.');
        const s = (0, fun_1.funSettings)(i.guildId);
        if (sub === '출제') {
            const text = i.options.getString('문제'), ans = i.options.getString('정답'), id = i.options.getString('번호');
            let q;
            if (text || ans) {
                if (!text || !ans)
                    throw new Error('바로 내려면 문제와 정답을 둘 다 써 주세요.');
                q = { question: text, answers: ans.split(',').map(a => a.trim()).filter(Boolean), reward: null };
                if (!q.answers.length)
                    throw new Error('정답을 써 주세요.');
            }
            else {
                const list = (0, fun_1.quizList)(i.guildId);
                const found = id ? list.find(x => x.id === id) : list.length ? (0, funWords_1.pick)(list) : undefined;
                if (!found)
                    throw new Error(id ? '그 문제를 찾지 못했어요.' : '등록한 문제가 없어요. /퀴즈 등록 으로 먼저 등록하거나 문제와 정답을 바로 써 주세요.');
                q = found;
            }
            await i.reply({ content: '❓ 퀴즈를 냈어요.', ephemeral: true });
            const ch = { id: i.channelId, guildId: i.guildId, send: (o) => i.channel.send(o) };
            return (0, funGames_1.startQuiz)(ch, i.user.id, q, i.options.getInteger('보상') ?? q.reward ?? s.quizReward, i.options.getInteger('제한시간') ?? s.quizSeconds);
        }
        if (sub === '등록') {
            const it = (0, fun_1.addQuiz)(i.guildId, { question: i.options.getString('문제', true), answers: i.options.getString('정답', true), reward: i.options.getInteger('보상'), hint: i.options.getString('힌트') });
            return i.reply({ content: `✅ 문제를 등록했어요. (${it.id}) /퀴즈 출제 로 낼 수 있어요.`, ephemeral: true });
        }
        if (sub === '목록') {
            const list = (0, fun_1.quizList)(i.guildId);
            return i.reply({ content: (list.length ? list.map(q => `\`${q.id}\` ${(0, discord_js_1.escapeMarkdown)(q.question).slice(0, 80)} → ||${(0, discord_js_1.escapeMarkdown)(q.answers.join(', '))}|| · ${q.reward ?? s.quizReward}포인트`).join('\n') : '등록한 문제가 없어요.').slice(0, 2000), ephemeral: true });
        }
        if (sub === '삭제') {
            const it = (0, fun_1.removeQuiz)(i.guildId, i.options.getString('번호', true));
            return i.reply({ content: `🗑️ "${(0, discord_js_1.escapeMarkdown)(it.question.slice(0, 50))}" 문제를 지웠어요.`, ephemeral: true });
        }
        if (sub === '종료')
            return i.reply({ content: await (0, funGames_1.stopGame)(i.channelId, i.user.id, true), ephemeral: true });
        const patch = {};
        if (i.options.getInteger('보상') !== null)
            patch.quizReward = i.options.getInteger('보상');
        if (i.options.getInteger('제한시간') !== null)
            patch.quizSeconds = i.options.getInteger('제한시간');
        const n = (0, fun_1.setFunSettings)(i.guildId, patch);
        return i.reply({ content: `✅ 퀴즈 기본 보상 ${n.quizReward}포인트, 제한 시간 ${n.quizSeconds}초예요.`, ephemeral: true });
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요.');
        if (i.replied || i.deferred)
            return i.followUp({ content, ephemeral: true });
        return i.reply({ content, ephemeral: true });
    }
}
