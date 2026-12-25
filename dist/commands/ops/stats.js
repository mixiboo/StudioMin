"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const serverStats_1 = require("../../services/serverStats");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('서버통계')
    .setDescription('채팅량, 가입·퇴장, 활발한 시간대를 봅니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addIntegerOption(o => o.setName('기간').setDescription('며칠 동안 볼지 (기본 7일)').addChoices({ name: '7일', value: 7 }, { name: '14일', value: 14 }, { name: '30일', value: 30 }, { name: '90일', value: 90 }));
const n = (v) => v.toLocaleString('ko-KR');
const diff = (a, b) => b ? ` (${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)}%)` : '';
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const days = i.options.getInteger('기간') ?? 7, r = (0, serverStats_1.statsReport)(i.guild.id, days);
        if (!r.enabled)
            throw new Error('서버 통계가 꺼져 있어요. 대시보드의 서버 통계 화면에서 켤 수 있어요.');
        if (!r.since)
            return i.editReply('아직 모은 기록이 없어요. 지금부터 세고 있으니 내일 다시 봐 주세요.');
        const last = r.days.slice(-14), max = Math.max(1, ...last.map(d => d.messages));
        const e = new discord_js_1.EmbedBuilder().setColor(0x97C9F0).setTitle(`📊 서버 통계 · 최근 ${days}일`).addFields({ name: '채팅', value: `${n(r.total.messages)}회${diff(r.total.messages, r.previous?.messages)}`, inline: true }, { name: '가입 / 퇴장', value: `+${n(r.total.joins)} / -${n(r.total.leaves)}`, inline: true }, { name: '음성', value: `${n(Math.round(r.total.voice / 60))}시간${diff(r.total.voice, r.previous?.voice)}`, inline: true }, { name: `하루 채팅량 (최근 ${last.length}일)`, value: '```\n' + last.map(d => `${d.day.slice(5)} ${'█'.repeat(Math.round(d.messages / max * 14)).padEnd(14, '░')} ${n(d.messages)}`).join('\n') + '\n```' }, { name: '가장 활발한 시간', value: r.peakHour === null ? '아직 없어요' : `${r.peakHour}시 ~ ${r.peakHour + 1}시`, inline: true }, { name: '활발한 채널', value: r.channels.slice(0, 5).map(c => `<#${c.id}> ${n(c.count)}회`).join('\n') || '아직 없어요', inline: true }).setFooter({ text: `${r.since}부터 센 기록이에요. 메시지 내용은 저장하지 않아요.` });
        return i.editReply({ embeds: [e], components: (0, dashboardLink_1.dashboardRows)([['serverstats', '그래프로 보기', '📈']], i.guild.id) });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '통계를 불러오지 못했습니다.'));
    }
}
