"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playViews_1 = require("../../services/playViews");
const playRun_1 = require("../../services/playRun");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('프로필').setDescription('레벨·뱃지·펫을 한 장에 담은 프로필 카드를 봐요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('프로필 카드를 채널에 보여 줘요.').addUserOption(o => o.setName('멤버').setDescription('비우면 나')))
    .addSubcommand(s => s.setName('꾸미기').setDescription('내 카드의 배경, 대표 뱃지, 한마디를 바꿔요.'));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    if (i.options.getSubcommand() === '꾸미기')
        return i.reply({ ...(0, playViews_1.cardEditor)(i.guildId, i.user.id), ephemeral: true });
    const id = (0, common_1.human)(i, '멤버', false).id;
    await i.deferReply();
    (0, playRun_1.progress)(i.guildId, id);
    return i.editReply(await (0, playViews_1.cardMessage)(i.guild, id));
});
exports.execute = execute;
