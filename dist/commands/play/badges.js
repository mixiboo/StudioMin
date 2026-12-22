"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playViews_1 = require("../../services/playViews");
const playRun_1 = require("../../services/playRun");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('업적').setDescription('내가 얻은 뱃지와 곧 얻을 수 있는 뱃지를 봐요.').setDMPermission(false)
    .addUserOption(o => o.setName('멤버').setDescription('비우면 나'));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    const id = (0, common_1.human)(i, '멤버', false).id, mine = id === i.user.id;
    (0, playRun_1.progress)(i.guildId, id);
    const news = mine ? (0, playRun_1.takeNews)(i.guildId, id) : [];
    return i.reply({ ...(0, playViews_1.badgeMessage)(i.guild, id, mine), content: news.join('\n'), ephemeral: true });
});
exports.execute = execute;
