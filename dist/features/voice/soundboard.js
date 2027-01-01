"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.soundboard = exports.speaker = exports.store = void 0;
exports.playSound = playSound;
const node_stream_1 = require("node:stream");
const voice_1 = require("@discordjs/voice");
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const soundFx_1 = require("../../services/soundFx");
const audio_1 = require("../../services/audio");
const speech_1 = require("../../services/speech");
const tts_1 = require("../../services/tts");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
exports.store = (0, kit_1.featureStore)('soundboard', {
    enabled: kit_1.F.toggle(true, '효과음 사용', { slash: '켜기' }),
    visit: kit_1.F.toggle(false, '봇이 음성방에 없어도 잠깐 들어와서 들려주기', { slash: '잠깐입장', hint: '다 들려주면 바로 나가요' }),
    volume: kit_1.F.int(60, 5, 100, '소리 크기', { unit: '%', slash: '크기' }),
    gap: kit_1.F.int(5, 1, 600, '한 사람이 다시 누를 때까지', { unit: '초', slash: '간격' }),
    roleId: kit_1.F.role('이 역할만 쓰기', { slash: '역할', hint: '비우면 모두 쓸 수 있어요' }),
}, () => ({}));
const last = new Map(), playing = new Set();
const said = new Map();
async function soundOf(fx) {
    if (!fx.say)
        return { pcm: (0, soundFx_1.soundPcm)(fx.id) };
    const had = said.get(fx.id);
    if (had)
        return { speech: had };
    let timer;
    const { text, voice, speed, pitch } = fx.say;
    try {
        const speech = await Promise.race([exports.speaker.say(text, voice, speed, pitch), new Promise((_, no) => { timer = setTimeout(() => no(new Error('늦음')), 10000); })]);
        said.set(fx.id, speech);
        return { speech };
    }
    catch (e) {
        console.warn('[효과음] 목소리 만들기 실패:', e?.message);
        throw new Error('지금은 이 소리를 만들지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
    }
    finally {
        clearTimeout(timer);
    }
}
exports.speaker = {
    say: (text, voice, speed, pitch) => (0, speech_1.synthesize)(text, voice, speed, pitch, false),
    async play(session, sound, volume) {
        if (session.connection.state.status !== voice_1.VoiceConnectionStatus.Ready)
            await (0, voice_1.entersState)(session.connection, voice_1.VoiceConnectionStatus.Ready, 15000);
        const player = (0, voice_1.createAudioPlayer)({ behaviors: { noSubscriber: voice_1.NoSubscriberBehavior.Stop } });
        player.on('error', e => console.warn('[효과음] 재생 오류:', e.message));
        if (session.speaking)
            throw new Error('지금 글을 읽고 있어요. 다 읽은 뒤에 눌러 주세요.');
        const sub = session.connection.subscribe(player), res = 'speech' in sound ? (0, audio_1.speechResource)(sound.speech) : (0, voice_1.createAudioResource)(node_stream_1.Readable.from([sound.pcm], { objectMode: false }), { inputType: voice_1.StreamType.Raw, inlineVolume: true });
        res.volume?.setVolume(volume / 100);
        try {
            player.play(res);
            await (0, voice_1.entersState)(player, voice_1.AudioPlayerStatus.Idle, 15000);
        }
        finally {
            player.stop(true);
            sub?.unsubscribe();
            if (!session.speaking && session.connection.state.status === voice_1.VoiceConnectionStatus.Ready)
                session.connection.subscribe(session.player);
        }
    },
};
async function playSound(m, id, now = Date.now()) {
    const guild = m.guild, s = exports.store.settings(guild.id), fx = soundFx_1.SOUNDS.find(x => x.id === id);
    if (!fx)
        throw new Error('없는 효과음이에요.');
    if (!s.enabled)
        throw new Error('이 서버는 효과음을 꺼 두었어요.');
    if (s.roleId && guild.roles.cache.has(s.roleId) && !m.roles.cache.has(s.roleId) && !(0, opsShared_1.isStaff)(m, 'tts'))
        throw new Error('이 서버는 정해진 역할만 효과음을 쓸 수 있어요.');
    const where = m.voice.channelId;
    if (!where)
        throw new Error('음성방에 들어간 다음 눌러 주세요.');
    const key = `${guild.id}:${m.id}`, left = Math.ceil(((last.get(key) ?? 0) + s.gap * 1000 - now) / 1000);
    if (left > 0)
        throw new Error(`${left}초 뒤에 다시 누를 수 있어요.`);
    if (playing.has(guild.id))
        throw new Error('다른 효과음이 나오고 있어요. 잠시 뒤에 눌러 주세요.');
    let session = tts_1.sessions.get(guild.id);
    if (session && session.voiceChannelId !== where)
        throw new Error('봇이 다른 음성방에 있어요. 같은 방에서 눌러 주세요.');
    if (session?.speaking || session?.queue.length)
        throw new Error('지금 글을 읽고 있어요. 다 읽은 뒤에 눌러 주세요.');
    playing.add(guild.id);
    last.set(key, now);
    if (last.size > 2000)
        for (const [k, t] of last)
            if (now - t > 600000)
                last.delete(k);
    let sound;
    try {
        sound = await soundOf(fx);
        session = tts_1.sessions.get(guild.id);
        if (session && session.voiceChannelId !== where)
            throw new Error('봇이 다른 음성방에 있어요. 같은 방에서 눌러 주세요.');
        if (!session) {
            const ch = guild.channels.cache.get(where), me = guild.members.me;
            if (!s.visit)
                throw new Error('봇이 음성방에 없어요. TTS 입장을 먼저 눌러 주세요.');
            if (!me || !ch?.permissionsFor(me)?.has(tts_1.SPEAK_PERMS))
                throw new Error('봇이 그 음성방에 들어가거나 말할 권한이 없어요.');
            session = await (0, tts_1.joinTts)(guild, where, true);
        }
    }
    catch (e) {
        playing.delete(guild.id);
        last.delete(key);
        throw e;
    }
    const on = session;
    void exports.speaker.play(on, sound, s.volume).catch(e => console.warn('[효과음] 들려주지 못함:', e?.message)).finally(() => { playing.delete(guild.id); if (on.visiting && !on.speaking && !on.queue.length)
        on.leave(); });
    return `${fx.emoji} ${fx.name}`;
}
const rows = () => [0, 5, 10, 15].map(k => (0, kit_1.row)(...soundFx_1.SOUNDS.slice(k, k + 5).map(x => (0, kit_1.btn)(`soundboard:play:${x.id}`, x.name, 'gray', { emoji: x.emoji }))));
const panel = (guildId) => ({ embeds: [(0, kit_1.card)('info', '🎛️ 효과음 버튼', '음성방에 들어간 다음 버튼을 눌러 보세요. 봇이 같은 방에 있으면 바로 들려줘요.')], components: (0, dashboardLink_1.withDashboard)(rows(), 'voiceplay', guildId) });
const data = new discord_js_1.SlashCommandBuilder().setName('효과음').setDescription('음성방에 쇠파이프나 승리 같은 짧은 효과음을 들려줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('재생').setDescription('효과음 하나를 들려줘요').addStringOption(o => o.setName('소리').setDescription('들려줄 소리').setRequired(true).addChoices(...soundFx_1.SOUNDS.map(x => ({ name: `${x.emoji} ${x.name}`, value: x.id })))))
    .addSubcommand(s => s.setName('버튼').setDescription('나만 보이는 효과음 버튼을 열어요'))
    .addSubcommand(s => s.setName('패널').setDescription('모두가 누를 효과음 버튼을 채널에 올려요 (관리진)').addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('크기와 쓸 사람을 정해요 (관리진)'), exports.store.fields));
async function post(guild, channelId, a) { const ch = (0, opsShared_1.textChannelOf)(guild, String(channelId ?? '')); if (!ch)
    throw new Error('버튼을 올릴 채널을 골라주세요.'); (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', ['tts']); await ch.send(panel(guild.id)); return ch; }
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i), guild = i.guild;
        if (sub === '재생')
            return `${await playSound(i.member, i.options.getString('소리', true))} 소리를 들려줄게요.`;
        if (sub === '버튼')
            return panel(guild.id);
        (0, kit_1.needStaff)(a, 'tts');
        return sub === '설정' ? (0, kit_1.settingsReply)(i, 'soundboard', exports.store) : `<#${(await post(guild, i.options.getChannel('채널')?.id ?? i.channelId, a)).id}> 채널에 효과음 버튼을 올렸어요.`;
    }),
};
const PANEL = { channelId: kit_1.F.channel('버튼을 올릴 채널', { must: true }) };
exports.soundboard = {
    id: 'soundboard', store: exports.store, commands: [command],
    interact: (i, [, id]) => (0, kit_1.answer)(i, async () => {
        if (!soundFx_1.SOUNDS.some(x => x.id === id)) {
            const ok = await i.message?.edit?.(panel(i.guild.id)).then(() => true, () => false);
            return ok ? '효과음이 새로 바뀌어서 버튼을 바꿔 두었어요. 다시 골라 주세요.' : '효과음이 새로 바뀌었어요. `/효과음 버튼`으로 새 버튼을 열어 주세요.';
        }
        return `${await playSound(i.member, id)} 소리를 들려줄게요.`;
    }),
    userActions: { play: async (c) => { const m = c.guild.members.cache.get(c.userId) ?? c.member; if (!m)
            throw new Error('서버에서 나를 찾지 못했어요.'); return { toast: `${await playSound(m, String(c.b.id ?? ''))} 소리를 들려줄게요.` }; } },
    actions: { panel: async (c) => { await post(c.guild, c.b.channelId, (0, kit_1.actorOf)(c)); } },
    sections: c => {
        const s = exports.store.settings(c.guild.id), staff = (0, opsShared_1.isStaff)(c.member, 'tts');
        return [
            { kind: 'intro', on: s.enabled, text: '음성방에 쇠파이프, 쿠웅, 승리 같은 짧은 소리를 들려줘요. TTS가 말하는 동안에는 나오지 않아요.', commands: ['/효과음 재생', '/효과음 버튼'], warn: staff ? (0, kit_1.missingPerms)(c.guild, 'Connect', 'Speak') : [] },
            { kind: 'list', title: '효과음', note: '음성방에 들어간 다음 눌러 보세요.', grid: true, empty: '', items: soundFx_1.SOUNDS.map(x => ({ title: `${x.emoji} ${x.name}`, buttons: [{ label: '들려주기', action: 'soundboard.play', data: { id: x.id } }] })) },
            ...(staff ? [(0, kit_1.formSection)('서버 설정', exports.store.fields, s, c.guild, { action: 'soundboard.save' }), { kind: 'form', title: '채널에 버튼 올리기', note: '멤버들이 채널에서 바로 누를 수 있어요.', fields: (0, kit_1.fieldViews)(PANEL, {}, c.guild), action: 'soundboard.panel', button: '올리기', ok: '버튼을 올렸어요', fresh: true }] : []),
        ];
    },
};
