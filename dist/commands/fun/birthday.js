"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('생일')
    .setDescription('생일을 등록하면 그날 축하 메시지와 생일 역할을 받아요.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('등록').setDescription('내 생일을 등록해요.')
    .addIntegerOption(o => o.setName('월').setDescription('월').setRequired(true).setMinValue(1).setMaxValue(12))
    .addIntegerOption(o => o.setName('일').setDescription('일').setRequired(true).setMinValue(1).setMaxValue(31)))
    .addSubcommand(s => s.setName('삭제').setDescription('등록한 내 생일을 지워요.'))
    .addSubcommand(s => s.setName('목록').setDescription('다가오는 생일을 봐요.'))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 축하 채널·역할·메시지·선물 포인트를 정해요.')
    .addChannelOption(o => o.setName('채널').setDescription('축하 메시지를 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addRoleOption(o => o.setName('역할').setDescription('생일 당일에만 줄 역할'))
    .addStringOption(o => o.setName('메시지').setDescription('{멤버}는 멘션, {이름}은 닉네임으로 바뀌어요').setMaxLength(500))
    .addIntegerOption(o => o.setName('포인트').setDescription('생일 선물 포인트 (기본 200)').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('시각').setDescription('축하할 시각, 한국 시간 0~23시 (기본 9시)').setMinValue(0).setMaxValue(23))
    .addBooleanOption(o => o.setName('역할끄기').setDescription('생일 역할을 주지 않아요')));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 쓸 수 있어요.');
        if (sub === '등록') {
            const b = (0, fun_1.setBirthday)(i.guildId, i.user.id, i.options.getInteger('월', true), i.options.getInteger('일', true));
            const s = (0, fun_1.funSettings)(i.guildId);
            return i.reply({ content: `🎂 생일을 **${Number(b.slice(0, 2))}월 ${Number(b.slice(3))}일**로 등록했어요.` + (s.birthdayChannelId ? ` 그날 ${s.birthdayHour}시에 <#${s.birthdayChannelId}>에서 축하해 드릴게요!` : ' (아직 축하 채널이 정해지지 않았어요. 관리자가 /생일 설정 으로 정할 수 있어요.)'), ephemeral: true });
        }
        if (sub === '삭제')
            return i.reply({ content: (0, fun_1.clearBirthday)(i.guildId, i.user.id) ? '생일을 지웠어요.' : '등록한 생일이 없어요.', ephemeral: true });
        if (sub === '목록') {
            const list = (0, fun_1.upcomingBirthdays)(i.guildId, 60).slice(0, 20);
            return i.reply({ content: list.length ? '🎂 **다가오는 생일** (60일 안)\n' + list.map(x => `• <@${x.id}> ${Number(x.birthday.slice(0, 2))}월 ${Number(x.birthday.slice(3))}일 · ${x.inDays ? `${x.inDays}일 뒤` : '**오늘!**'}`).join('\n') : '60일 안에 생일인 사람이 없어요.', components: (0, dashboardLink_1.withDashboard)([], 'birthdays', i.guildId, '대시보드 생일', '🎂'), ephemeral: true, allowedMentions: { parse: [] } });
        }
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('생일 설정은 서버 관리 권한이 있는 사람만 바꿀 수 있어요.');
        const patch = {};
        const ch = i.options.getChannel('채널'), role = i.options.getRole('역할');
        if (ch)
            patch.birthdayChannelId = ch.id;
        if (role) {
            if (role.managed || role.id === i.guildId)
                throw new Error('봇 역할이나 @everyone은 고를 수 없어요.');
            patch.birthdayRoleId = role.id;
        }
        if (i.options.getBoolean('역할끄기'))
            patch.birthdayRoleId = null;
        if (i.options.getString('메시지'))
            patch.birthdayMessage = i.options.getString('메시지');
        if (i.options.getInteger('포인트') !== null)
            patch.birthdayPoints = i.options.getInteger('포인트');
        if (i.options.getInteger('시각') !== null)
            patch.birthdayHour = i.options.getInteger('시각');
        const s = (0, fun_1.setFunSettings)(i.guildId, patch);
        return i.reply({ content: `✅ 생일 설정\n채널: ${s.birthdayChannelId ? `<#${s.birthdayChannelId}>` : '없음(축하 메시지 안 보냄)'} · 역할: ${s.birthdayRoleId ? `<@&${s.birthdayRoleId}>` : '없음'} · 선물 ${s.birthdayPoints}포인트 · 매일 ${s.birthdayHour}시\n메시지: ${s.birthdayMessage}`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요.');
        if (i.replied || i.deferred)
            return i.followUp({ content, ephemeral: true });
        return i.reply({ content, ephemeral: true });
    }
}
