"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('자동관리')
    .setDescription('욕설·초대 링크·링크 도배·채팅 도배를 자동으로 지우고 경고합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('사용').setDescription('자동 관리를 켜거나 끕니다. 기본값은 꺼짐입니다.')
    .addBooleanOption(o => o.setName('켜기').setDescription('켜기 또는 끄기').setRequired(true)))
    .addSubcommand(s => s.setName('설정').setDescription('거를 항목과 경고 누적 시 타임아웃을 정합니다.')
    .addBooleanOption(o => o.setName('욕설').setDescription('욕설 메시지 지우기'))
    .addBooleanOption(o => o.setName('링크').setDescription('다른 서버 초대 링크와 링크 도배(30초에 4개 이상) 지우기'))
    .addBooleanOption(o => o.setName('도배').setDescription('5초에 6개 이상, 같은 내용 3번 반복 지우기'))
    .addIntegerOption(o => o.setName('경고한도').setDescription('경고 몇 회마다 타임아웃할지 (1~20)').setMinValue(1).setMaxValue(20))
    .addIntegerOption(o => o.setName('타임아웃분').setDescription('자동 타임아웃 시간(분, 1~40320)').setMinValue(1).setMaxValue(40320)))
    .addSubcommand(s => s.setName('예외역할').setDescription('이 역할을 가진 멤버는 자동 관리에서 뺍니다. 다시 실행하면 해제됩니다.')
    .addRoleOption(o => o.setName('역할').setDescription('예외 역할').setRequired(true)))
    .addSubcommand(s => s.setName('상태').setDescription('자동 관리 설정을 확인합니다.'));
const onOff = (v) => v ? '켜짐' : '꺼짐';
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guildId)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        if (sub === '사용')
            (0, moderation_1.setAutoMod)(i.guildId, { enabled: i.options.getBoolean('켜기', true) });
        else if (sub === '설정') {
            const cur = (0, moderation_1.autoModSettings)(i.guildId);
            (0, moderation_1.setAutoMod)(i.guildId, {
                profanity: i.options.getBoolean('욕설') ?? cur.profanity, links: i.options.getBoolean('링크') ?? cur.links, spam: i.options.getBoolean('도배') ?? cur.spam,
                warnLimit: i.options.getInteger('경고한도') ?? cur.warnLimit, timeoutMinutes: i.options.getInteger('타임아웃분') ?? cur.timeoutMinutes,
            });
        }
        else if (sub === '예외역할') {
            const role = i.options.getRole('역할', true), cur = (0, moderation_1.autoModSettings)(i.guildId).exemptRoleIds;
            (0, moderation_1.setAutoMod)(i.guildId, { exemptRoleIds: cur.includes(role.id) ? cur.filter(r => r !== role.id) : [...cur, role.id] });
        }
        const s = (0, moderation_1.autoModSettings)(i.guildId);
        return i.editReply({
            content: `🛡️ 자동 관리: **${onOff(s.enabled)}**\n욕설 ${onOff(s.profanity)} · 링크 ${onOff(s.links)} · 도배 ${onOff(s.spam)}\n경고 ${s.warnLimit}회마다 ${s.timeoutMinutes}분 타임아웃\n예외 역할: ${s.exemptRoleIds.length ? s.exemptRoleIds.map(r => `<@&${r}>`).join(', ') : '없음'}\n메시지 관리 권한이 있는 멤버는 검사하지 않아요. 기록은 \`/로그-설정\`의 로그 채널에 남아요.`,
            allowedMentions: { parse: [] },
        });
    }
    catch (error) {
        return i.editReply(error instanceof Error ? error.message : '자동 관리 설정에 실패했습니다.');
    }
}
