"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const discord_js_2 = require("discord.js");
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
    .addSubcommand(s => s.setName('검열').setDescription('멘션 폭탄·모든 링크·대문자 도배 검열을 정합니다.')
    .addBooleanOption(o => o.setName('멘션폭탄').setDescription('한 메시지에 멘션이 너무 많으면 지우기'))
    .addIntegerOption(o => o.setName('멘션한도').setDescription('몇 명 이상 멘션하면 지울지 (2~50, 기본 5)').setMinValue(2).setMaxValue(50))
    .addBooleanOption(o => o.setName('모든링크').setDescription('허용 도메인 말고는 모든 링크 지우기'))
    .addBooleanOption(o => o.setName('글자도배').setDescription('대문자만 쓰거나 같은 글자를 15번 넘게 반복하면 지우기'))
    .addBooleanOption(o => o.setName('dm알림').setDescription('경고·제재를 받은 멤버에게 DM으로 알리기')))
    .addSubcommand(s => s.setName('허용도메인').setDescription('모든 링크를 막을 때 허용할 도메인입니다. 다시 실행하면 빠집니다.')
    .addStringOption(o => o.setName('도메인').setDescription('예: youtube.com').setRequired(true).setMaxLength(100)))
    .addSubcommand(s => s.setName('제외채널').setDescription('이 채널은 자동 관리 검사를 하지 않습니다. 다시 실행하면 해제됩니다.')
    .addChannelOption(o => o.setName('채널').setDescription('검사 제외 채널').addChannelTypes(discord_js_2.ChannelType.GuildText, discord_js_2.ChannelType.GuildAnnouncement, discord_js_2.ChannelType.GuildVoice).setRequired(true)))
    .addSubcommand(s => s.setName('제재추가').setDescription('경고가 몇 회 쌓이면 어떤 제재를 할지 단계를 추가합니다.')
    .addIntegerOption(o => o.setName('횟수').setDescription('경고 횟수 (1~50)').setRequired(true).setMinValue(1).setMaxValue(50))
    .addStringOption(o => o.setName('제재').setDescription('제재 종류').setRequired(true).addChoices({ name: '타임아웃', value: 'timeout' }, { name: '추방', value: 'kick' }, { name: '차단', value: 'ban' }))
    .addIntegerOption(o => o.setName('분').setDescription('타임아웃 시간(분, 1~40320). 타임아웃일 때만').setMinValue(1).setMaxValue(40320)))
    .addSubcommand(s => s.setName('제재삭제').setDescription('제재 단계를 뺍니다. 단계가 하나도 없으면 경고 한도마다 타임아웃해요.')
    .addIntegerOption(o => o.setName('횟수').setDescription('뺄 단계의 경고 횟수').setRequired(true).setMinValue(1).setMaxValue(50)))
    .addSubcommand(s => s.setName('경고만료').setDescription('경고가 며칠 지나면 제재 횟수에서 빠질지 정합니다.')
    .addIntegerOption(o => o.setName('일').setDescription('0이면 만료 없음 (0~365)').setRequired(true).setMinValue(0).setMaxValue(365)))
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
        else if (sub === '검열') {
            const cur = (0, moderation_1.autoModSettings)(i.guildId);
            (0, moderation_1.setAutoMod)(i.guildId, {
                mentions: i.options.getBoolean('멘션폭탄') ?? cur.mentions, mentionLimit: i.options.getInteger('멘션한도') ?? cur.mentionLimit,
                allLinks: i.options.getBoolean('모든링크') ?? cur.allLinks, caps: i.options.getBoolean('글자도배') ?? cur.caps, dmNotice: i.options.getBoolean('dm알림') ?? cur.dmNotice,
            });
        }
        else if (sub === '허용도메인') {
            const d = (0, moderation_1.normalizeDomain)(i.options.getString('도메인', true)), cur = (0, moderation_1.autoModSettings)(i.guildId).allowedDomains;
            (0, moderation_1.setAutoMod)(i.guildId, { allowedDomains: cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d] });
        }
        else if (sub === '제외채널') {
            const ch = i.options.getChannel('채널', true), cur = (0, moderation_1.autoModSettings)(i.guildId).ignoredChannelIds;
            (0, moderation_1.setAutoMod)(i.guildId, { ignoredChannelIds: cur.includes(ch.id) ? cur.filter(x => x !== ch.id) : [...cur, ch.id] });
        }
        else if (sub === '제재추가') {
            const action = i.options.getString('제재', true), count = i.options.getInteger('횟수', true);
            const minutes = i.options.getInteger('분') ?? (action === 'timeout' ? 60 : undefined);
            const cur = (0, moderation_1.autoModSettings)(i.guildId).punishments.filter(p => p.count !== count);
            (0, moderation_1.setAutoMod)(i.guildId, { punishments: [...cur, { count, action, minutes }] });
        }
        else if (sub === '제재삭제') {
            const count = i.options.getInteger('횟수', true), cur = (0, moderation_1.autoModSettings)(i.guildId).punishments;
            if (!cur.some(p => p.count === count))
                throw new Error(`경고 ${count}회 단계가 없어요.`);
            (0, moderation_1.setAutoMod)(i.guildId, { punishments: cur.filter(p => p.count !== count) });
        }
        else if (sub === '경고만료') {
            (0, moderation_1.setAutoMod)(i.guildId, { warnExpireDays: i.options.getInteger('일', true) });
        }
        else if (sub === '예외역할') {
            const role = i.options.getRole('역할', true), cur = (0, moderation_1.autoModSettings)(i.guildId).exemptRoleIds;
            (0, moderation_1.setAutoMod)(i.guildId, { exemptRoleIds: cur.includes(role.id) ? cur.filter(r => r !== role.id) : [...cur, role.id] });
        }
        const s = (0, moderation_1.autoModSettings)(i.guildId);
        return i.editReply({
            content: `🛡️ 자동 관리: **${onOff(s.enabled)}**\n욕설 ${onOff(s.profanity)} · 초대 링크·링크 도배 ${onOff(s.links)} · 도배 ${onOff(s.spam)}\n멘션 폭탄 ${onOff(s.mentions)}(${s.mentionLimit}명 이상) · 모든 링크 차단 ${onOff(s.allLinks)} · 글자 도배 ${onOff(s.caps)} · DM 알림 ${onOff(s.dmNotice)}`
                + `\n허용 도메인: ${s.allowedDomains.length ? s.allowedDomains.join(', ') : '없음'}\n검사 제외 채널: ${s.ignoredChannelIds.length ? s.ignoredChannelIds.map(c => `<#${c}>`).join(', ') : '없음'}`
                + `\n제재: ${s.punishments.length ? s.punishments.map(p => `${p.count}회 ${(0, moderation_1.punishText)(p)}`).join(' → ') : `경고 ${s.warnLimit}회마다 ${s.timeoutMinutes}분 타임아웃`}\n경고 만료: ${s.warnExpireDays ? `${s.warnExpireDays}일` : '없음'}`
                + `\n예외 역할: ${s.exemptRoleIds.length ? s.exemptRoleIds.map(r => `<@&${r}>`).join(', ') : '없음'}\n메시지 관리 권한이 있는 멤버는 검사하지 않아요. 기록은 \`/로그-설정\`의 로그 채널에 남아요.`,
            allowedMentions: { parse: [] },
        });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '자동 관리 설정에 실패했습니다.'));
    }
}
