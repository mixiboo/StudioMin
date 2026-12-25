"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const funViews_1 = require("../../services/funViews");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('상점')
    .setDescription('포인트로 역할이나 칭호를 사요.')
    .setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('상점 물건을 보고 사요.'))
    .addSubcommand(s => s.setName('칭호').setDescription('가진 칭호 중에서 달 칭호를 골라요.'))
    .addSubcommand(s => s.setName('추가').setDescription('[관리] 상점에 물건을 올려요. 역할을 고르면 역할, 아니면 칭호를 팔아요.')
    .addStringOption(o => o.setName('이름').setDescription('물건 이름').setRequired(true).setMaxLength(50))
    .addIntegerOption(o => o.setName('가격').setDescription('포인트').setRequired(true).setMinValue(0))
    .addRoleOption(o => o.setName('역할').setDescription('사면 줄 역할(비우면 칭호)'))
    .addStringOption(o => o.setName('칭호').setDescription('사면 달아 줄 칭호(비우면 이름과 같아요)').setMaxLength(30))
    .addStringOption(o => o.setName('설명').setDescription('한 줄 설명').setMaxLength(100))
    .addIntegerOption(o => o.setName('수량').setDescription('팔 수 있는 개수(비우면 무제한)').setMinValue(1)))
    .addSubcommand(s => s.setName('삭제').setDescription('[관리] 상점 물건을 내려요.')
    .addStringOption(o => o.setName('물건').setDescription('내릴 물건').setRequired(true).setAutocomplete(true)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    try {
        if (!i.inCachedGuild())
            throw new Error('서버에서만 쓸 수 있어요.');
        if (sub === '보기')
            return i.reply({ ...(0, funViews_1.shopView)(i.guild, i.user.id), ephemeral: true });
        if (sub === '칭호')
            return i.reply({ ...(0, funViews_1.titleView)(i.guildId, i.user.id), ephemeral: true });
        if (!i.memberPermissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
            throw new Error('상점 관리는 서버 관리 권한이 있는 사람만 할 수 있어요.');
        if (sub === '추가') {
            const role = i.options.getRole('역할');
            if (role && (role.managed || role.id === i.guildId))
                throw new Error('봇 역할이나 @everyone은 팔 수 없어요.');
            const it = (0, fun_1.addShopItem)(i.guildId, { name: i.options.getString('이름', true), price: i.options.getInteger('가격', true), roleId: role?.id, title: i.options.getString('칭호'), desc: i.options.getString('설명'), stock: i.options.getInteger('수량') });
            return i.reply({ content: `🛍️ **${(0, discord_js_1.escapeMarkdown)(it.name)}**을(를) ${it.price.toLocaleString()}포인트에 올렸어요.`, ephemeral: true });
        }
        const it = (0, fun_1.removeShopItem)(i.guildId, i.options.getString('물건', true));
        return i.reply({ content: `🗑️ **${(0, discord_js_1.escapeMarkdown)(it.name)}**을(를) 상점에서 내렸어요. 이미 산 사람의 역할·칭호는 그대로예요.`, ephemeral: true });
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요.');
        if (i.replied || i.deferred)
            return i.followUp({ content, ephemeral: true });
        return i.reply({ content, ephemeral: true });
    }
}
