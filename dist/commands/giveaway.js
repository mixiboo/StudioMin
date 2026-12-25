"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const ms_1 = __importDefault(require("ms"));
const giveaway_utils_1 = require("../giveaway-utils");
exports.data = new discord_js_1.SlashCommandBuilder().setName('추첨').setDescription('추첨 이벤트를 관리합니다.').setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('시작').setDescription('새로운 추첨을 시작합니다.').addStringOption(o => o.setName('기간').setDescription('예: 1d 12h 30m').setRequired(true)).addIntegerOption(o => o.setName('당첨자수').setDescription('당첨자 수').setRequired(true).setMinValue(1)).addStringOption(o => o.setName('경품').setDescription('추첨 경품').setRequired(true)).addChannelOption(o => o.setName('채널').setDescription('추첨 채널').addChannelTypes(discord_js_1.ChannelType.GuildText).setRequired(false)))
    .addSubcommand(s => s.setName('재추첨').setDescription('당첨자를 다시 뽑습니다.').addStringOption(o => o.setName('메시지-id').setDescription('추첨 메시지 ID').setRequired(true)))
    .addSubcommand(s => s.setName('종료').setDescription('추첨을 조기 종료합니다.').addStringOption(o => o.setName('메시지-id').setDescription('추첨 메시지 ID').setRequired(true)))
    .addSubcommand(s => s.setName('삭제').setDescription('끝난 추첨 기록을 지웁니다(끝난 추첨은 7일 뒤 자동 삭제).').addStringOption(o => o.setName('메시지-id').setDescription('추첨 메시지 ID').setRequired(true)));
async function execute(i) { const sub = i.options.getSubcommand(); if (sub === '시작')
    return start(i); if (sub === '재추첨')
    return reroll(i); if (sub === '삭제')
    return remove(i); return end(i); }
async function start(i) { let duration = 0; const s = i.options.getString('기간', true); try {
    for (const p of s.trim().split(/\s+/)) {
        const n = ms_1.default(p);
        if (typeof n !== 'number' || n <= 0)
            throw 0;
        duration += n;
    }
}
catch {
    return i.reply({ content: '⚠️ 올바르지 않은 기간 형식입니다. 예: 1d 12h 30m', ephemeral: true });
} const winners = i.options.getInteger('당첨자수', true), prize = i.options.getString('경품', true), channel = i.options.getChannel('채널') || i.channel; if (!channel?.isTextBased())
    return i.reply({ content: '텍스트 채널이 필요합니다.', ephemeral: true }); const end = Date.now() + duration; const msg = await channel.send({ embeds: [new discord_js_1.EmbedBuilder().setTitle('🎉 추첨 이벤트 🎉').setDescription(`**경품:** ${prize}`).addFields({ name: '당첨자 수', value: `${winners}명`, inline: true }, { name: '종료 시간', value: `<t:${Math.floor(end / 1000)}:R>`, inline: true }).setColor(0x00FF00).setFooter({ text: '🎉 반응을 눌러 참여하세요!' }).setTimestamp()] }); await msg.react('🎉'); const data = { messageId: msg.id, channelId: channel.id, guildId: i.guildId, prize, winnerCount: winners, endTime: end, hostId: i.user.id, isActive: true }; const all = (0, giveaway_utils_1.loadGiveaways)(); all.push(data); (0, giveaway_utils_1.saveGiveaways)(all); (0, giveaway_utils_1.scheduleGiveaway)(i.client, msg.id, end); return i.reply({ content: `✅ 추첨이 시작되었습니다!\n메시지: ${msg.url}`, ephemeral: true }); }
async function reroll(i) { const id = i.options.getString('메시지-id', true), all = (0, giveaway_utils_1.loadGiveaways)(), g = all.find(x => x.messageId === id); if (!g)
    return i.reply({ content: '⚠️ 해당 추첨을 찾을 수 없습니다.', ephemeral: true }); if (g.isActive)
    return i.reply({ content: '⚠️ 아직 종료되지 않은 추첨입니다.', ephemeral: true }); const ch = await i.client.channels.fetch(g.channelId); const msg = await ch.messages.fetch(g.messageId); const r = msg.reactions.cache.get('🎉'); if (!r)
    return i.reply({ content: '⚠️ 반응을 찾을 수 없습니다.', ephemeral: true }); const existing = g.winners || [], users = await r.users.fetch(), p = users.filter(u => !u.bot && !existing.includes(u.id)).map(u => u.id); if (!p.length)
    return i.reply({ content: '⚠️ 재추첨할 참가자가 없습니다.', ephemeral: true }); const w = p[Math.floor(Math.random() * p.length)]; await ch.send({ content: `🎉 재추첨 결과! 축하합니다 <@${w}> 님!\n**${g.prize}**에 당첨되셨습니다!`, reply: { messageReference: msg.id } }); g.winners = [...existing, w]; (0, giveaway_utils_1.saveGiveaways)(all); return i.reply({ content: '✅ 재추첨이 완료되었습니다.', ephemeral: true }); }
async function end(i) { const id = i.options.getString('메시지-id', true), g = (0, giveaway_utils_1.loadGiveaways)().find(x => x.messageId === id); if (!g)
    return i.reply({ content: '⚠️ 해당 추첨을 찾을 수 없습니다.', ephemeral: true }); if (!g.isActive)
    return i.reply({ content: '⚠️ 이미 종료된 추첨입니다.', ephemeral: true }); await i.deferReply({ ephemeral: true }); try {
    const r = await (0, giveaway_utils_1.endGiveaway)(i.client, id);
    return i.editReply(r.ended ? (r.notice ? `✅ 추첨이 종료되었습니다. (${r.notice})` : '✅ 추첨이 종료되었습니다.') : `⚠️ ${r.notice || '추첨을 끝내지 못했어요.'}`);
}
catch (e) {
    return i.editReply(`⚠️ ${(0, botPerms_1.whyFailed)(e, '추첨을 끝내지 못했어요. 잠시 뒤 다시 해주세요.')}`);
} }
async function remove(i) { const id = i.options.getString('메시지-id', true).trim(); try {
    if (!(0, giveaway_utils_1.deleteGiveaway)(id, i.guildId))
        return i.reply({ content: '⚠️ 해당 추첨을 찾을 수 없습니다.', ephemeral: true });
    return i.reply({ content: '🗑️ 추첨 기록을 지웠어요. 디스코드 메시지는 그대로 남아요.', ephemeral: true });
}
catch (e) {
    return i.reply({ content: `⚠️ ${(0, botPerms_1.whyFailed)(e)}`, ephemeral: true });
} }
