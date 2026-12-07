"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const ttsDictionary_1 = require("../services/ttsDictionary");
const tts_1 = require("../services/tts");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('읽기제외')
    .setDescription('특정 사용자의 글을 TTS가 읽지 않도록 합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('추가').setDescription('이 사용자의 글을 읽지 않습니다.')
    .addUserOption(o => o.setName('유저').setDescription('제외할 사용자').setRequired(true)))
    .addSubcommand(s => s.setName('해제').setDescription('읽기 제외를 풉니다.')
    .addUserOption(o => o.setName('유저').setDescription('해제할 사용자').setRequired(true)))
    .addSubcommand(s => s.setName('목록').setDescription('읽기 제외된 사용자를 확인합니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guildId)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        if (sub === '목록') {
            const list = (0, ttsDictionary_1.excludedUsers)(i.guildId);
            return i.editReply({ content: list.length ? `🔇 읽기 제외 ${list.length}명\n${list.slice(0, 50).map(id => `<@${id}>`).join(', ')}` : '읽기 제외된 사용자가 없어요.', allowedMentions: { parse: [] } });
        }
        const user = i.options.getUser('유저', true);
        (0, ttsDictionary_1.setExcluded)(i.guildId, user.id, sub === '추가');
        if (sub === '추가') {
            const s = tts_1.sessions.get(i.guildId);
            if (s) {
                for (let n = s.queue.length - 1; n >= 0; n--)
                    if (s.queue[n].userId === user.id)
                        s.queue.splice(n, 1);
                if (s.current?.userId === user.id)
                    s.stop(false);
            }
        }
        return i.editReply({ content: sub === '추가' ? `✅ <@${user.id}> 님의 글은 이제 읽지 않아요.` : `✅ <@${user.id}> 님의 글을 다시 읽어요.`, allowedMentions: { parse: [] } });
    }
    catch (error) {
        return i.editReply(error instanceof Error ? error.message : '읽기 제외 처리에 실패했습니다.');
    }
}
