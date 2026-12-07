"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const autoDelete_1 = require("../services/autoDelete");
exports.data = new discord_js_1.SlashCommandBuilder().setName('자동삭제').setDescription('채널별 메시지 자동 삭제 시간을 관리합니다.')
    .setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageMessages)
    .addSubcommand(s => s.setName('설정').setDescription('선택한 채널의 새 메시지를 일정 시간 뒤 삭제합니다.')
    .addChannelOption(o => o.setName('채널').setDescription('자동 삭제할 채팅 채널').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(true))
    .addIntegerOption(o => o.setName('시간').setDescription('1초~7일 범위의 시간').setMinValue(1).setMaxValue(604800).setRequired(true))
    .addStringOption(o => o.setName('단위').setDescription('초, 분, 시간 중 선택').setRequired(true).addChoices({ name: '초', value: '초' }, { name: '분', value: '분' }, { name: '시간', value: '시간' }))
    .addStringOption(o => o.setName('범위').setDescription('삭제할 메시지 종류').setRequired(true).addChoices({ name: '모든 메시지', value: 'all' }, { name: '봇 메시지만', value: 'bots' }, { name: '사람 메시지만', value: 'humans' })))
    .addSubcommand(s => s.setName('해제').setDescription('자동 삭제를 끄고 남은 예약을 취소합니다.')
    .addChannelOption(o => o.setName('채널').setDescription('해제할 채팅 채널').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('상태').setDescription('현재 서버의 채널별 자동 삭제 설정을 확인합니다.'));
async function execute(i) {
    if (!i.guild || !i.memberPermissions?.has(discord_js_1.PermissionFlagsBits.ManageMessages))
        return i.reply({ content: '서버의 메시지 관리 권한이 필요합니다.', ephemeral: true });
    const sub = i.options.getSubcommand();
    if (sub === '상태') {
        const rules = (0, autoDelete_1.rulesFor)(i.guildId);
        const lines = rules.map(([id, r]) => `<#${id}> · ${r.seconds % 3600 === 0 ? r.seconds / 3600 + '시간' : r.seconds % 60 === 0 ? r.seconds / 60 + '분' : r.seconds + '초'} · ${autoDelete_1.scopeLabels[r.scope || 'humans']}`);
        return i.reply({ content: (lines.length ? lines.join('\n') : '자동 삭제가 설정된 채널이 없습니다.').slice(0, 1900), ephemeral: true });
    }
    const channel = i.options.getChannel('채널', true);
    if (sub === '해제') {
        (0, autoDelete_1.setRule)(i.guildId, channel.id);
        return i.reply({ content: `<#${channel.id}>의 시간제 자동 삭제와 남은 예약을 해제했습니다. TTS 채팅 즉시 삭제 설정은 별도입니다.`, ephemeral: true });
    }
    const time = i.options.getInteger('시간', true), unit = i.options.getString('단위', true);
    const seconds = time * ({ 초: 1, 분: 60, 시간: 3600 }[unit] || 0);
    if (seconds < 1 || seconds > 604800)
        return i.reply({ content: '1초~7일(168시간) 범위로 입력해주세요.', ephemeral: true });
    await i.deferReply({ ephemeral: true });
    const target = await i.guild.channels.fetch(channel.id);
    const me = await i.guild.members.fetchMe();
    if (!target?.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.ReadMessageHistory, discord_js_1.PermissionFlagsBits.ManageMessages]))
        return i.editReply('봇에 해당 채널의 채널 보기·메시지 기록 보기·메시지 관리 권한이 필요합니다.');
    const scope = i.options.getString('범위', true);
    (0, autoDelete_1.setRule)(i.guildId, channel.id, seconds, scope);
    return i.editReply(`<#${channel.id}> · ${autoDelete_1.scopeLabels[scope]} · ${time}${unit} 뒤 자동 삭제합니다. 고정 메시지와 TTS 패널은 제외하며, 재시작 중 만료된 예약은 다시 켜지면 처리합니다. 기존 TTS 즉시 삭제가 켜져 있으면 먼저 삭제될 수 있습니다. 설정 변경 전의 예약은 취소됩니다.`);
}
