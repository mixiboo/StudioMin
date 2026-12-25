"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playData_1 = require("../../services/playData");
const playBonds_1 = require("../../services/playBonds");
const playViews_1 = require("../../services/playViews");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('단짝').setDescription('커플이나 친구를 맺고 기념일을 챙겨요.').setDMPermission(false)
    .addSubcommand(s => s.setName('신청').setDescription('커플이나 친구를 맺자고 신청해요.')
    .addStringOption(o => o.setName('종류').setDescription('어떤 사이로 맺을까요?').setRequired(true).addChoices({ name: '💕 커플', value: 'couple' }, { name: '🤝 친구', value: 'friend' }))
    .addUserOption(o => o.setName('멤버').setDescription('상대').setRequired(true)))
    .addSubcommand(s => s.setName('목록').setDescription('내 단짝과 며칠째인지, 받은 신청을 봐요.'))
    .addSubcommand(s => s.setName('기념일').setDescription('처음 만난 날을 바꿔요.')
    .addUserOption(o => o.setName('멤버').setDescription('상대').setRequired(true))
    .addStringOption(o => o.setName('날짜').setDescription('예: 2026-03-14').setRequired(true).setMinLength(10).setMaxLength(10)))
    .addSubcommand(s => s.setName('끊기').setDescription('맺은 사이를 정리해요.').addUserOption(o => o.setName('멤버').setDescription('상대').setRequired(true)))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 기념일을 축하할 채널과 시각을 정해요.')
    .addChannelOption(o => o.setName('채널').setDescription('축하 메시지를 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addIntegerOption(o => o.setName('시각').setDescription('한국 시간 0~23시 (기본 9시)').setMinValue(0).setMaxValue(23))
    .addBooleanOption(o => o.setName('채널끄기').setDescription('채널에 축하 메시지를 올리지 않아요'))
    .addBooleanOption(o => o.setName('dm알림').setDescription('채널이 없을 때 두 사람에게 DM으로 축하해요 (기본 꺼짐)')));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    const sub = i.options.getSubcommand(), g = i.guildId, me = i.user.id;
    if (sub === '목록')
        return i.reply({ ...(0, playViews_1.bondListMessage)(i.guild, me), ephemeral: true });
    if (sub === '신청') {
        const to = (0, common_1.human)(i);
        return i.reply((0, playViews_1.requestMessage)(i.guild, (0, playBonds_1.requestBond)(g, i.options.getString('종류', true), me, to.id)));
    }
    if (sub === '설정') {
        (0, common_1.needManager)(i);
        const patch = {}, ch = i.options.getChannel('채널'), h = i.options.getInteger('시각');
        if (ch)
            patch.bondChannelId = ch.id;
        if (h !== null)
            patch.bondHour = h;
        if (i.options.getBoolean('채널끄기'))
            patch.bondChannelId = null;
        const dm = i.options.getBoolean('dm알림');
        if (dm !== null)
            patch.bondDm = dm;
        const s = Object.keys(patch).length ? (0, playData_1.setPlaySettings)(g, patch) : (0, playData_1.playSettings)(g);
        return i.reply({ content: s.bondChannelId || s.bondDm ? `💕 기념일은 ${s.bondHour}시에 ${s.bondChannelId ? `<#${s.bondChannelId}>에서` : '두 사람에게 DM으로'} 축하해요.` : '💕 기념일 축하가 꺼져 있어요. 채널을 고르거나 dm알림을 켜 주세요.', ephemeral: true });
    }
    const to = i.options.getUser('멤버', true), b = (0, playBonds_1.bondBetween)(g, me, to.id);
    if (!b)
        throw new Error('그 멤버와는 아직 맺은 사이가 아니에요.');
    if (sub === '기념일') {
        const r = (0, playBonds_1.setBondDate)(g, b.id, me, i.options.getString('날짜', true));
        return i.reply({ content: `📅 <@${to.id}>님과의 첫날을 **${r.since}**로 바꿨어요.`, ephemeral: true });
    }
    return i.reply({ content: `<@${to.id}>님과 ${playBonds_1.BOND_NAMES[b.type]} 사이를 정리할까요? 함께한 날짜와 같이 모은 기록이 사라져요.`, components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`play:bond:break:${g}:${b.id}`).setLabel('정리하기').setStyle(discord_js_1.ButtonStyle.Danger))], ephemeral: true });
});
exports.execute = execute;
