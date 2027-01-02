"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const ttsSettings_1 = require("../services/ttsSettings");
const voiceEffects_1 = require("../services/voiceEffects");
const ttsPanel_1 = require("../services/ttsPanel");
const discord_js_1 = require("discord.js");
const discord_js_2 = require("discord.js");
const tts_1 = require("../services/tts");
const NUMBERS = [['speed', '속도', '0.5~2배'], ['pitch', '피치', '음높이 -50~50Hz'], ['volume', '음량', '음량 0~100%'],
    ['shift', '변조', '목소리를 굵게(-12) 또는 가늘게(12)'], ['effectAmount', '효과세기', '효과를 얼마나 세게 넣을지 0~100%'], ['bass', '저음', '낮은 소리 줄이기(-12) 또는 키우기(12)'], ['treble', '고음', '높은 소리 줄이기(-12) 또는 키우기(12)'], ['readMax', '읽을길이', '내 글을 몇 자까지 읽을지 20~300']];
exports.data = new discord_js_2.SlashCommandBuilder().setName('음성').setDescription('무료 한국어 TTS를 음성 채널에서 사용합니다.').setDMPermission(false)
    .addSubcommand(s => s.setName('패널').setDescription('TTS 전용 채널을 지정하고 패널을 자동 생성합니다. 채널 관리 권한 필요')
    .addChannelOption(o => o.setName('채널').setDescription('TTS 전용 채팅 채널').addChannelTypes(discord_js_2.ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('패널해제').setDescription('전용 채널과 자동 읽기 패널 설정을 해제합니다.'))
    .addSubcommand(s => {
    s.setName('개인설정').setDescription('내 목소리의 속도, 변조, 효과, 말끝 등을 저장합니다.');
    for (const [key, name, desc] of NUMBERS)
        s.addNumberOption(o => o.setName(name).setDescription(desc).setMinValue(ttsSettings_1.LIMITS[key].lo).setMaxValue(ttsSettings_1.LIMITS[key].hi));
    return s.addStringOption(o => o.setName('효과').setDescription('목소리에 넣을 소리 효과').addChoices(...voiceEffects_1.EFFECTS.map(x => ({ name: x.label, value: x.id }))))
        .addStringOption(o => o.setName('말끝').setDescription(`글 끝에 붙여 읽을 말(${ttsSettings_1.ENDING_MAX}자까지). '없음'이라고 적으면 지워요`).setMaxLength(ttsSettings_1.ENDING_MAX))
        .addStringOption(o => o.setName('목소리섞기').setDescription('글마다 다른 목소리로 읽기').addChoices(...ttsSettings_1.SHUFFLES.map(x => ({ name: x.label, value: x.id }))));
})
    .addSubcommand(s => s.setName('입장').setDescription('내 음성 채널로 봇을 부릅니다.'))
    .addSubcommand(s => s.setName('읽기').setDescription('입력한 글을 읽습니다. 최대 300자입니다.')
    .addStringOption(o => o.setName('내용').setDescription('음성으로 읽을 글').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('자동읽기').setDescription('이 채팅방의 글을 읽습니다. 같은 음성 채널 참여자만 읽습니다.')
    .addBooleanOption(o => o.setName('사용').setDescription('켜기 또는 끄기').setRequired(true)))
    .addSubcommand(s => s.setName('목소리').setDescription('내 목소리 프리셋을 골라 저장합니다.')
    .addStringOption(o => o.setName('이름').setDescription('목소리').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('건너뛰기').setDescription('현재 음성을 건너뜁니다.'))
    .addSubcommand(s => s.setName('중지').setDescription('현재 음성과 대기열을 모두 비웁니다.'))
    .addSubcommand(s => s.setName('상태').setDescription('현재 연결과 대기열을 확인합니다.'))
    .addSubcommand(s => s.setName('퇴장').setDescription('봇을 음성 채널에서 내보냅니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        let session = tts_1.sessions.get(i.guild.id);
        if (sub === '패널' || sub === '패널해제') {
            const target = sub === '패널' ? await i.guild.channels.fetch(i.options.getChannel('채널', true).id) : await i.guild.channels.fetch((0, ttsSettings_1.panelConfig)(i.guild.id)?.channelId || i.channelId);
            const member = await i.guild.members.fetch(i.user.id);
            if (!(target instanceof discord_js_1.TextChannel) || !target.permissionsFor(member).has(discord_js_2.PermissionFlagsBits.ManageChannels))
                throw new Error('대상 채널의 채널 관리 권한이 필요합니다.');
            if (sub === '패널')
                await (0, ttsPanel_1.configurePanel)(i.guild, target);
            else
                await (0, ttsPanel_1.disablePanel)(i.guild.id);
            return i.editReply(sub === '패널' ? '✅ TTS 전용 채널과 패널을 설정했습니다. 자동 읽기는 같은 음성방 참여자에게 적용됩니다.' : '✅ 패널 설정을 해제했습니다.');
        }
        if (sub === '개인설정') {
            const patch = {};
            for (const [key, name] of NUMBERS) {
                const n = i.options.getNumber(name);
                if (n !== null)
                    patch[key] = key === 'speed' ? Math.round(n * 100) / 100 : Math.round(n);
            }
            const effect = i.options.getString('효과'), shuffle = i.options.getString('목소리섞기'), ending = i.options.getString('말끝');
            if (effect)
                patch.effect = effect;
            if (shuffle)
                patch.shuffle = shuffle;
            if (ending !== null)
                patch.ending = ending.trim() === '없음' ? '' : ending;
            const p = (0, ttsSettings_1.setPersonal)(i.guild.id, i.user.id, patch);
            return i.editReply('✅ 내 설정: ' + [p.preset, p.speed + '배', p.pitch + 'Hz', p.volume + '%', ...(0, ttsSettings_1.detailTexts)(p)].join(' · '));
        }
        if (sub === '목소리') {
            const p = (0, ttsSettings_1.setPersonal)(i.guild.id, i.user.id, { preset: i.options.getString('이름', true) });
            return i.editReply({ content: `✅ 내 목소리: ${p.preset}\n봇과 같은 음성 채널에 있으면 아래 버튼으로 들어 볼 수 있어요.`, components: (0, ttsPanel_1.sampleRow)(i.guild.id) });
        }
        if (sub === '상태') {
            return i.editReply(session ? `연결: <#${session.voiceChannelId}>\n대기: ${session.queue.length}개\n목소리: ${(0, ttsSettings_1.personal)(i.guild.id, i.user.id).preset}\n자동 읽기: ${session.textChannelId ? `<#${session.textChannelId}>` : '꺼짐'}` : '음성 채널에 연결되어 있지 않습니다.');
        }
        const member = await i.guild.members.fetch(i.user.id);
        const channel = member.voice.channel;
        if (!channel || channel.type !== discord_js_2.ChannelType.GuildVoice)
            throw new Error('먼저 일반 음성 채널에 입장해주세요.');
        if (session && session.voiceChannelId !== channel.id)
            throw new Error('봇과 같은 음성 채널에서 사용해주세요.');
        if (sub === '입장') {
            const me = await i.guild.members.fetchMe();
            if (!channel.permissionsFor(me).has([discord_js_2.PermissionFlagsBits.ViewChannel, discord_js_2.PermissionFlagsBits.Connect, discord_js_2.PermissionFlagsBits.Speak]))
                throw new Error('봇에 채널 보기·연결·말하기 권한을 주세요.');
            session = await (0, tts_1.joinTts)(i.guild, channel.id);
            return i.editReply('✅ 입장했습니다. /음성 읽기로 글을 읽어보세요. 사람이 모두 나가면 자동으로 퇴장합니다.');
        }
        if (!session)
            throw new Error('먼저 /음성 입장을 사용해주세요.');
        if (sub === '읽기') {
            session.enqueue(i.options.getString('내용', true), i.channelId, i.user.id);
            return i.editReply('✅ 읽기 대기열에 추가했습니다.');
        }
        if (sub === '자동읽기') {
            const on = i.options.getBoolean('사용', true);
            if (on && (!i.channel || !('permissionsFor' in i.channel) || !i.channel.permissionsFor(member)?.has(discord_js_2.PermissionFlagsBits.ManageChannels)))
                throw new Error('자동 읽기를 켜려면 이 채팅방의 채널 관리 권한이 필요합니다.');
            if (on) {
                const me = await i.guild.members.fetchMe();
                if (!i.channel || !('permissionsFor' in i.channel) || !i.channel.permissionsFor(me)?.has([discord_js_2.PermissionFlagsBits.ViewChannel, discord_js_2.PermissionFlagsBits.SendMessages]))
                    throw new Error('봇에 이 채팅방의 보기·메시지 보내기 권한을 주세요.');
                if (!i.channel.isTextBased() || !('send' in i.channel))
                    throw new Error('채팅방에서 사용해주세요.');
                await i.channel.send({ content: '🔊 이 채팅방의 자동 음성 읽기가 켜졌습니다. 봇과 같은 음성 채널에 있는 사람이 보낸 글을 Microsoft의 무료 읽기 서비스로 전송해 음성으로 읽습니다. /음성 자동읽기 사용:끄기로 해제할 수 있습니다.', allowedMentions: { parse: [] } });
            }
            session.textChannelId = on ? i.channelId : undefined;
            const cfg = (0, ttsSettings_1.panelConfig)(i.guild.id);
            if (cfg)
                (0, ttsSettings_1.setPanel)(i.guild.id, { ...cfg, automatic: on });
            (0, ttsPanel_1.schedulePanel)(i.guild.id);
            return i.editReply(on ? '✅ 자동 읽기를 켰습니다.' : '✅ 자동 읽기를 껐습니다.');
        }
        if (sub === '퇴장') {
            session.destroy();
            return i.editReply('✅ 음성 채널에서 퇴장했습니다.');
        }
        session.stop(sub === '중지');
        return i.editReply(sub === '중지' ? '✅ 음성과 대기열을 비웠습니다.' : '✅ 현재 음성을 건너뛰었습니다.');
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '음성 명령어 처리에 실패했습니다.'));
    }
}
