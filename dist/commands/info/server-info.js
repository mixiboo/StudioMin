"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('서버정보')
    .setDescription('서버의 멤버 수, 채널, 역할, 부스트 정보를 보여줍니다.')
    .setDMPermission(false);
const verification = { [discord_js_1.GuildVerificationLevel.None]: '없음', [discord_js_1.GuildVerificationLevel.Low]: '낮음', [discord_js_1.GuildVerificationLevel.Medium]: '보통', [discord_js_1.GuildVerificationLevel.High]: '높음', [discord_js_1.GuildVerificationLevel.VeryHigh]: '매우 높음' };
async function execute(i) {
    if (!i.guild)
        return i.reply({ content: '서버에서만 사용할 수 있습니다.', ephemeral: true });
    const g = await i.guild.fetch();
    const ch = g.channels.cache;
    const count = (...types) => ch.filter(c => types.includes(c.type)).size;
    const bots = g.members.cache.filter(m => m.user.bot).size;
    const created = Math.floor(g.createdTimestamp / 1000);
    const e = new discord_js_1.EmbedBuilder().setColor(0x5865F2).setTitle(g.name).setThumbnail(g.iconURL({ size: 256 }))
        .addFields({ name: '주인', value: `<@${g.ownerId}>`, inline: true }, { name: '만든 날', value: `<t:${created}:D> (<t:${created}:R>)`, inline: true }, { name: '멤버', value: `${g.memberCount.toLocaleString('ko-KR')}명` + (g.members.cache.size >= g.memberCount ? ` (봇 ${bots})` : ''), inline: true }, { name: '채널', value: `채팅 ${count(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement, discord_js_1.ChannelType.GuildForum)} · 음성 ${count(discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice)} · 카테고리 ${count(discord_js_1.ChannelType.GuildCategory)}`, inline: true }, { name: '역할', value: `${g.roles.cache.size - 1}개`, inline: true }, { name: '이모지·스티커', value: `${g.emojis.cache.size} · ${g.stickers.cache.size}`, inline: true }, { name: '부스트', value: `레벨 ${g.premiumTier} · ${g.premiumSubscriptionCount || 0}회`, inline: true }, { name: '보안 수준', value: verification[g.verificationLevel] || '-', inline: true }, { name: 'ID', value: g.id, inline: true });
    if (g.description)
        e.setDescription(g.description);
    if (g.bannerURL())
        e.setImage(g.bannerURL({ size: 512 }));
    return i.reply({ embeds: [e], allowedMentions: { parse: [] } });
}
