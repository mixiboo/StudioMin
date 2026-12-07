"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const levels_1 = require("../../services/levels");
const moderation_1 = require("../../services/moderation");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('유저정보')
    .setDescription('멤버의 계정 생성일, 서버 참여일, 역할, 레벨을 보여줍니다.')
    .setDMPermission(false)
    .addUserOption(o => o.setName('유저').setDescription('확인할 멤버 (비우면 나)'));
const ts = (ms) => ms ? `<t:${Math.floor(ms / 1000)}:D> (<t:${Math.floor(ms / 1000)}:R>)` : '알 수 없음';
async function execute(i) {
    if (!i.guild)
        return i.reply({ content: '서버에서만 사용할 수 있습니다.', ephemeral: true });
    const user = await (i.options.getUser('유저') || i.user).fetch().catch(() => i.options.getUser('유저') || i.user);
    const member = await i.guild.members.fetch(user.id).catch(() => null);
    const e = new discord_js_1.EmbedBuilder().setColor(member?.displayColor || 0x5865F2).setAuthor({ name: `${user.displayName || user.username} (@${user.username})`, iconURL: user.displayAvatarURL() })
        .setThumbnail(member?.displayAvatarURL({ size: 256 }) || user.displayAvatarURL({ size: 256 }))
        .addFields({ name: '계정 생성', value: ts(user.createdTimestamp), inline: true });
    if (member) {
        const roles = member.roles.cache.filter(r => r.id !== i.guild.id).sort((a, b) => b.position - a.position);
        const roleText = roles.size ? roles.first(20).map(r => `<@&${r.id}>`).join(' ') + (roles.size > 20 ? ` 외 ${roles.size - 20}개` : '') : '없음';
        const xp = (0, levels_1.userXp)(i.guild.id, user.id);
        e.addFields({ name: '서버 참여', value: ts(member.joinedTimestamp), inline: true }, { name: '부스트', value: member.premiumSinceTimestamp ? ts(member.premiumSinceTimestamp) : '안 함', inline: true }, { name: '레벨', value: `${(0, levels_1.levelInfo)(xp).level} (${xp.toLocaleString('ko-KR')} XP)`, inline: true }, { name: '경고', value: `${(0, moderation_1.warningsOf)(i.guild.id, user.id).length}회`, inline: true }, { name: '상태', value: member.isCommunicationDisabled() ? `타임아웃 중 · ${ts(member.communicationDisabledUntilTimestamp)}에 풀림` : member.voice.channelId ? `음성 <#${member.voice.channelId}>` : '-', inline: true }, { name: `역할 ${roles.size}개`, value: roleText.slice(0, 1024) });
    }
    else
        e.setFooter({ text: '이 서버의 멤버가 아니에요.' });
    if (user.bannerURL())
        e.setImage(user.bannerURL({ size: 512 }));
    e.addFields({ name: 'ID', value: user.id + (user.bot ? ' · 봇' : '') });
    return i.reply({ embeds: [e], allowedMentions: { parse: [] } });
}
