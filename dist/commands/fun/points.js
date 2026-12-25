"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const funViews_1 = require("../../services/funViews");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('포인트')
    .setDescription('포인트를 보고, 순위를 보고, 다른 멤버에게 보내요.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 포인트(또는 다른 멤버)를 봐요.').addUserOption(o => o.setName('멤버').setDescription('비우면 나')))
    .addSubcommand(s => s.setName('순위').setDescription('포인트 순위 10명을 봐요.'))
    .addSubcommand(s => s.setName('보내기').setDescription('내 포인트를 다른 멤버에게 선물해요.')
    .addUserOption(o => o.setName('멤버').setDescription('받을 멤버').setRequired(true))
    .addIntegerOption(o => o.setName('포인트').setDescription('보낼 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('지급').setDescription('[관리] 멤버에게 포인트를 주거나 빼요(빼려면 음수).')
    .addUserOption(o => o.setName('멤버').setDescription('대상').setRequired(true))
    .addIntegerOption(o => o.setName('포인트').setDescription('줄 포인트, 빼려면 -100처럼').setRequired(true))
    .addStringOption(o => o.setName('사유').setDescription('기록에 남길 사유').setMaxLength(50)))
    .addSubcommand(s => s.setName('패널').setDescription('[관리] 이 채널에 출석하기·내 포인트·상점 버튼 패널을 올려요.'))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 출석·게임 보상 포인트를 정해요.')
    .addIntegerOption(o => o.setName('출석').setDescription('출석 포인트 (기본 100)').setMinValue(0).setMaxValue(100000))
    .addIntegerOption(o => o.setName('연속보너스').setDescription('연속 출석 하루마다 더 줄 포인트 (기본 10)').setMinValue(0).setMaxValue(100000))
    .addIntegerOption(o => o.setName('보너스최대').setDescription('연속 보너스 최대치 (기본 100)').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('게임보상').setDescription('미니게임 승리 포인트 (기본 30)').setMinValue(0).setMaxValue(100000))
    .addIntegerOption(o => o.setName('게임횟수').setDescription('하루에 게임 보상 받는 횟수, 0은 제한 없음 (기본 10)').setMinValue(0).setMaxValue(1000)));
const isManager = (i) => !!i.memberPermissions?.has(discord_js_1.PermissionFlagsBits.ManageGuild);
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 쓸 수 있어요.');
        if (sub === '보기') {
            const u = i.options.getUser('멤버') ?? i.user, m = await i.guild.members.fetch(u.id).catch(() => null);
            return i.reply({ embeds: [(0, funViews_1.profileEmbed)(i.guild, u.id, m?.displayName ?? u.username, (m ?? u).displayAvatarURL())], ephemeral: true });
        }
        if (sub === '순위')
            return i.reply({ embeds: [(0, funViews_1.boardEmbed)(i.guild)], allowedMentions: { parse: [] } });
        if (sub === '보내기') {
            const to = i.options.getUser('멤버', true), n = i.options.getInteger('포인트', true);
            if (to.bot)
                throw new Error('봇에게는 보낼 수 없어요.');
            const r = (0, fun_1.transferPoints)(i.guildId, i.user.id, to.id, n);
            return i.reply({ content: `🎁 <@${i.user.id}>님이 <@${to.id}>님에게 **${n.toLocaleString()}포인트**를 선물했어요! (내 남은 포인트 ${r.from.toLocaleString()})`, allowedMentions: { users: [to.id] } });
        }
        if (!isManager(i))
            throw new Error('이 기능은 서버 관리 권한이 있는 사람만 쓸 수 있어요.');
        if (sub === '지급') {
            const to = i.options.getUser('멤버', true), n = i.options.getInteger('포인트', true);
            const left = (0, fun_1.addPoints)(i.guildId, to.id, n, `관리자 지급: ${i.options.getString('사유') || (n >= 0 ? '지급' : '회수')} (${i.user.username})`);
            return i.reply({ content: `✅ <@${to.id}>님에게 ${n >= 0 ? `${n.toLocaleString()}포인트를 줬어요` : `${(-n).toLocaleString()}포인트를 뺐어요`}. 지금 ${left.toLocaleString()}포인트예요.`, ephemeral: true, allowedMentions: { parse: [] } });
        }
        if (sub === '패널') {
            if (!i.channel || !('send' in i.channel))
                throw new Error('채팅 채널에서 써 주세요.');
            await i.channel.send((0, funViews_1.panelMessage)(i.guild));
            return i.reply({ content: '📅 출석 패널을 올렸어요.', ephemeral: true });
        }
        const map = [['출석', 'checkinPoints'], ['연속보너스', 'streakBonus'], ['보너스최대', 'streakBonusMax'], ['게임보상', 'gameReward'], ['게임횟수', 'gameDailyLimit']];
        const patch = {};
        for (const [opt, key] of map) {
            const v = i.options.getInteger(opt);
            if (v !== null)
                patch[key] = v;
        }
        const s = Object.keys(patch).length ? (0, fun_1.setFunSettings)(i.guildId, patch) : (0, fun_1.funSettings)(i.guildId);
        return i.reply({ content: `${Object.keys(patch).length ? '✅ 저장했어요.' : '지금 설정이에요.'}\n출석 ${s.checkinPoints} · 연속 보너스 +${s.streakBonus}/일 (최대 ${s.streakBonusMax}) · 게임 승리 ${s.gameReward} · 하루 게임 보상 ${s.gameDailyLimit || '제한 없음'}${s.gameDailyLimit ? '번' : ''}`, ephemeral: true });
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요.');
        if (i.replied || i.deferred)
            return i.followUp({ content, ephemeral: true });
        return i.reply({ content, ephemeral: true });
    }
}
