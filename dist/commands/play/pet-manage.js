"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const petCatalog_1 = require("../../services/petCatalog");
const petData_1 = require("../../services/petData");
const petArena_1 = require("../../services/petArena");
const petRun_1 = require("../../services/petRun");
const dashboardLink_1 = require("../../utils/dashboardLink");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('펫관리').setDescription('[관리] 펫 키우기 채널, 레이드, 서버 대항전을 정해요.').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('패널').setDescription('펫 키우기 패널을 올려요. 채널을 비우면 전용 채널을 새로 만들어요.').addChannelOption(o => o.setName('채널').setDescription('패널을 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText)))
    .addSubcommand(s => s.setName('레이드').setDescription('레이드 보스를 지금 불러요.').addStringOption(o => o.setName('보스').setDescription('비우면 차례대로 나와요').addChoices(...petCatalog_1.BOSSES.map(b => ({ name: `${b.emoji} ${b.name}`, value: b.id })))))
    .addSubcommand(s => s.setName('대항전').setDescription('다른 서버와 겨루는 대항전 참가를 켜거나 꺼요.').addBooleanOption(o => o.setName('참가').setDescription('켜면 서버 이름과 펫 이름이 상대 서버에 보여요').setRequired(true)))
    .addSubcommand(s => s.setName('설정').setDescription('레이드 시각, 보상, 상점 값을 정해요.')
    .addBooleanOption(o => o.setName('자동레이드').setDescription('매일 보스가 나와요 (기본 켜짐)'))
    .addIntegerOption(o => o.setName('레이드시각').setDescription('한국 시간 0~23시 (기본 20)').setMinValue(0).setMaxValue(23))
    .addIntegerOption(o => o.setName('승리포인트').setDescription('랭크전 승리 보상 (기본 20, 하루 10번까지)').setMinValue(0).setMaxValue(10000))
    .addIntegerOption(o => o.setName('상점배율').setDescription('펫 상점 값 % (기본 100)').setMinValue(10).setMaxValue(1000)));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    (0, common_1.needManager)(i);
    const sub = i.options.getSubcommand(), g = i.guildId, components = (0, dashboardLink_1.withDashboard)([], 'pet', g, '펫 관리 화면', '🐾');
    if (sub === '패널') {
        await i.deferReply({ ephemeral: true });
        const ch = i.options.getChannel('채널');
        const id = ch ? await (0, petRun_1.setPetChannel)(i.guild, ch) : await (0, petRun_1.createPetChannel)(i.guild);
        return i.editReply({ content: `🐾 <#${id}> 채널에 펫 키우기 패널을 올렸어요. 레이드와 대항전 소식도 여기에 올라와요.`, components });
    }
    if (sub === '레이드') {
        const r = (0, petArena_1.startRaid)(g, Date.now(), i.options.getString('보스') ?? undefined), b = (0, petCatalog_1.bossOf)(r.boss);
        (0, petRun_1.touchPanel)(g);
        return i.reply({ content: `${b.emoji} **${b.name}** 레벨 ${r.level} 보스를 불렀어요. 체력은 ${r.max.toLocaleString()}이에요.${(0, petData_1.petSettings)(g).channelId ? '' : '\n펫 채널이 없어서 알림은 올라가지 않았어요. /펫관리 패널 로 만들어 주세요.'}`, ephemeral: true });
    }
    if (sub === '대항전') {
        const on = i.options.getBoolean('참가', true);
        (0, petRun_1.setWarJoin)(g, on);
        return i.reply({ content: on ? '🌍 서버 대항전에 참가해요. 참가를 켠 다른 서버가 있으면 자동으로 시작해요. 상대 서버에는 서버 이름과 펫 이름만 보여요.' : '🌍 서버 대항전 참가를 껐어요.', components, ephemeral: true });
    }
    const patch = {}, a = i.options.getBoolean('자동레이드'), h = i.options.getInteger('레이드시각'), p = i.options.getInteger('승리포인트'), r = i.options.getInteger('상점배율');
    if (a !== null)
        patch.raidAuto = a;
    if (h !== null)
        patch.raidHour = h;
    if (p !== null)
        patch.pvpPoints = p;
    if (r !== null)
        patch.priceRate = r;
    const s = Object.keys(patch).length ? (0, petData_1.setPetSettings)(g, patch) : (0, petData_1.petSettings)(g);
    (0, petRun_1.touchPanel)(g);
    return i.reply({ content: `⚙️ 펫 채널 ${s.channelId ? `<#${s.channelId}>` : '없음'} · 자동 레이드 ${s.raidAuto ? `매일 ${s.raidHour}시` : '꺼짐'} · 대항전 ${s.war ? '참가' : '안 함'} · 승리 ${s.pvpPoints}포인트 · 상점 값 ${s.priceRate}%`, components, ephemeral: true });
});
exports.execute = execute;
