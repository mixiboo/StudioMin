"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.bar = bar;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const levels_1 = require("../../services/levels");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('레벨')
    .setDescription('내 레벨이나 다른 멤버의 레벨을 확인합니다.')
    .setDMPermission(false)
    .addUserOption(o => o.setName('유저').setDescription('확인할 멤버'));
function bar(current, needed) { const n = Math.round(current / needed * 12); return '▰'.repeat(n) + '▱'.repeat(12 - n); }
async function execute(i) {
    if (!i.guildId)
        return i.reply({ content: '서버에서만 사용할 수 있습니다.', ephemeral: true });
    const user = i.options.getUser('유저') || i.user;
    const xp = (0, levels_1.userXp)(i.guildId, user.id), info = (0, levels_1.levelInfo)(xp), r = (0, levels_1.rankOf)(i.guildId, user.id);
    const e = new discord_js_1.EmbedBuilder().setColor(0x8B7CF8).setAuthor({ name: user.displayName || user.username, iconURL: user.displayAvatarURL() })
        .addFields({ name: '레벨', value: `**${info.level}**`, inline: true }, { name: '순위', value: xp ? `${r.rank}위 / ${r.total}명` : '-', inline: true }, { name: '총 경험치', value: `${xp.toLocaleString('ko-KR')}`, inline: true }, { name: '다음 레벨까지', value: `${bar(info.current, info.needed)} ${info.current}/${info.needed}` })
        .setFooter({ text: '채팅(1분에 한 번)과 음성 채널 참여(1분마다)로 경험치를 얻어요.' });
    return i.reply({ embeds: [e] });
}
