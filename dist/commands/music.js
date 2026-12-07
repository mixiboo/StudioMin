"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const tts_1 = require("../services/tts");
const player_1 = require("../services/music/player");
const panel_1 = require("../services/music/panel");
const spotify_1 = require("../services/music/spotify");
const types_1 = require("../services/music/types");
exports.data = new discord_js_1.SlashCommandBuilder().setName('음악').setDescription('유튜브·스포티파이 음악을 음성 채널에서 재생합니다.').setDMPermission(false)
    .addSubcommand(s => s.setName('재생').setDescription('유튜브 링크·재생목록, 스포티파이 링크 또는 검색어로 곡을 추가합니다.')
    .addStringOption(o => o.setName('검색어').setDescription('곡 제목, 유튜브 링크 또는 스포티파이 곡·앨범·재생목록 링크').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('일시정지').setDescription('음악을 일시정지합니다.'))
    .addSubcommand(s => s.setName('재개').setDescription('일시정지한 음악을 이어서 재생합니다.'))
    .addSubcommand(s => s.setName('건너뛰기').setDescription('지금 곡을 건너뜁니다.'))
    .addSubcommand(s => s.setName('정지').setDescription('음악을 멈추고 대기열을 비웁니다. 봇은 음성 채널에 남습니다.'))
    .addSubcommand(s => s.setName('대기열').setDescription('대기 중인 곡 목록을 봅니다.')
    .addIntegerOption(o => o.setName('페이지').setDescription('페이지 번호').setMinValue(1)))
    .addSubcommand(s => s.setName('삭제').setDescription('대기열에서 곡 하나를 뺍니다.')
    .addIntegerOption(o => o.setName('번호').setDescription('대기열 번호').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('비우기').setDescription('지금 곡은 두고 대기열만 모두 비웁니다.'))
    .addSubcommand(s => s.setName('반복').setDescription('반복 재생 방식을 정합니다.')
    .addStringOption(o => o.setName('방식').setDescription('반복 방식').setRequired(true).addChoices({ name: '끄기', value: '끄기' }, { name: '한 곡 반복', value: '한곡' }, { name: '대기열 전체 반복', value: '전체' })))
    .addSubcommand(s => s.setName('볼륨').setDescription('음악 음량을 바꿉니다. TTS 음량과는 따로 적용됩니다.')
    .addIntegerOption(o => o.setName('값').setDescription('음량 0~100%').setRequired(true).setMinValue(0).setMaxValue(100)))
    .addSubcommand(s => s.setName('섞기').setDescription('대기열 순서를 무작위로 섞습니다.'))
    .addSubcommand(s => s.setName('지금재생').setDescription('지금 재생 중인 곡을 보여줍니다.'))
    .addSubcommand(s => s.setName('패널').setDescription('이 채널에 음악 조작 버튼 패널을 띄웁니다.'))
    .addSubcommand(s => s.setName('진단').setDescription('음악 재생 환경과 최근 오류를 확인합니다.'));
const PUBLIC = new Set(['재생', '건너뛰기', '정지', '반복', '볼륨', '섞기', '비우기', '삭제', '일시정지', '재개']);
async function execute(i) {
    const sub = i.options.getSubcommand();
    await i.deferReply({ ephemeral: !PUBLIC.has(sub) });
    try {
        if (!i.guild)
            throw new types_1.MusicError('서버에서만 사용할 수 있습니다.');
        if (sub === '진단') {
            const version = await player_1.source.version();
            const err = player_1.lastError ? `\n최근 오류(<t:${Math.floor(player_1.lastError.at / 1000)}:R>): ${player_1.lastError.message}${player_1.lastError.detail ? `\n\`\`\`${player_1.lastError.detail.slice(-400).replace(/`/g, "'")}\`\`\`` : ''}` : '\n최근 오류: 없음';
            return i.editReply({ content: `재생 엔진: ${player_1.source.name} ${version}\n스포티파이: ${process.env.SPOTIFY_CLIENT_ID ? '공식 API 키 사용(실패 시 공개 페이지)' : '키 없음 · 공개 페이지에서 곡 정보 읽기'}${err}`.slice(0, 1990) });
        }
        if (sub === '재생')
            return await play(i);
        if (sub === '패널') {
            await (0, panel_1.showMusicPanel)(i.guild.id, i.channelId);
            return i.editReply('✅ 이 채널에 음악 패널을 띄웠습니다.');
        }
        if (sub === '지금재생' || sub === '대기열') {
            const p = player_1.players.get(i.guild.id);
            if (!p)
                return i.editReply('재생 중인 음악이 없습니다.');
            if (sub === '지금재생')
                return i.editReply({ content: `${(0, panel_1.nowPlayingText)(p)}\n음량 ${p.volume}% · 반복 ${p.loop} · 대기 ${p.queue.length}곡`, allowedMentions: { parse: [] } });
            return i.editReply({ content: `**대기열** (반복: ${p.loop})\n${(0, panel_1.queueText)(p, i.options.getInteger('페이지') ?? 1)}`.slice(0, 1990), allowedMentions: { parse: [] } });
        }
        const p = await (0, panel_1.requirePlayer)(i);
        let reply;
        switch (sub) {
            case '일시정지':
                if (!p.pause())
                    throw new types_1.MusicError('지금은 일시정지할 수 있는 곡이 없습니다.');
                reply = '⏸️ 일시정지했습니다.';
                break;
            case '재개':
                if (!p.resume())
                    throw new types_1.MusicError('일시정지한 곡이 없습니다.');
                reply = '▶️ 이어서 재생합니다.';
                break;
            case '건너뛰기': {
                const title = p.current?.title;
                if (!p.skip())
                    throw new types_1.MusicError('건너뛸 곡이 없습니다.');
                reply = `⏭️ 건너뛰었습니다${title ? `: ${title.slice(0, 80)}` : '.'}`;
                break;
            }
            case '정지':
                p.stop();
                reply = '⏹️ 음악을 멈추고 대기열을 비웠습니다. 봇을 내보내려면 /음성 퇴장을 사용하세요.';
                break;
            case '삭제': {
                const t = p.remove(i.options.getInteger('번호', true));
                reply = `🗑️ 대기열에서 뺐습니다: ${t.title.slice(0, 80)}`;
                break;
            }
            case '비우기':
                reply = `🧹 대기열 ${p.clear()}곡을 비웠습니다.`;
                break;
            case '반복': {
                const mode = i.options.getString('방식', true);
                p.setLoop(mode);
                reply = `🔁 반복: ${mode === '한곡' ? '한 곡 반복' : mode === '전체' ? '대기열 전체 반복' : '끄기'}`;
                break;
            }
            case '볼륨': {
                const v = i.options.getInteger('값', true);
                p.setVolume(v);
                reply = `🔊 음악 음량을 ${v}%로 바꿨습니다.${p.current ? ' 잠깐 끊긴 뒤 같은 위치부터 이어집니다.' : ''}`;
                break;
            }
            case '섞기':
                if (!p.shuffle())
                    throw new types_1.MusicError('섞을 대기열이 없습니다.');
                reply = `🔀 대기열 ${p.queue.length}곡을 섞었습니다.`;
                break;
            default: throw new types_1.MusicError('지원하지 않는 명령입니다.');
        }
        return i.editReply({ content: reply, allowedMentions: { parse: [] } });
    }
    catch (error) {
        if (!(error instanceof types_1.MusicError) && !(error instanceof Error && /연결|채널|권한|대기열/.test(error.message)))
            console.error('음악 명령어 오류:', error);
        return i.editReply({ content: `❌ ${error instanceof Error ? error.message : '음악 명령어 처리에 실패했습니다.'}`, allowedMentions: { parse: [] } });
    }
}
async function play(i) {
    const guild = i.guild;
    const input = i.options.getString('검색어', true).trim();
    const member = await guild.members.fetch(i.user.id);
    const channel = member.voice.channel;
    if (!channel || channel.type !== discord_js_1.ChannelType.GuildVoice)
        throw new types_1.MusicError('먼저 일반 음성 채널에 들어가주세요.');
    let session = tts_1.sessions.get(guild.id);
    if (session && session.voiceChannelId !== channel.id)
        throw new types_1.MusicError('봇이 다른 음성 채널에서 사용 중입니다. 그 채널에서 사용하거나 /음성 퇴장 후 다시 시도해주세요.');
    if (!session) {
        const me = await guild.members.fetchMe();
        if (!channel.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.Connect, discord_js_1.PermissionFlagsBits.Speak]))
            throw new types_1.MusicError('봇에 이 음성 채널의 보기·연결·말하기 권한을 주세요.');
        session = await (0, tts_1.joinTts)(guild, channel.id);
    }
    const player = (0, player_1.getPlayer)(session);
    player.textChannelId = i.channelId;
    await i.editReply(`🔎 찾는 중: ${input.slice(0, 100)}`);
    const result = (0, spotify_1.isSpotifyLink)(input) ? await (0, spotify_1.resolveSpotify)(input, i.user.id) : await player_1.source.resolve(input, i.user.id);
    const wasIdle = !player.current && player.status === '대기';
    const added = player.add(result.tracks);
    const first = result.tracks[0];
    const head = added > 1
        ? `📃 ${result.playlistTitle ? `**${result.playlistTitle.slice(0, 80)}** ` : ''}${added}곡을 대기열에 추가했습니다.${added < result.tracks.length ? ` (대기열이 가득 차 ${result.tracks.length - added}곡은 빠졌습니다)` : ''}`
        : `${wasIdle ? '▶️ 재생합니다' : `➕ 대기열 ${player.queue.length}번에 추가했습니다`}: ${(0, panel_1.trackLink)(first)}`;
    const note = result.tracks.some(t => t.origin === 'spotify') ? '\n스포티파이 곡은 같은 제목을 유튜브에서 찾아 재생합니다.' : '';
    await i.editReply({ content: head + note, allowedMentions: { parse: [] } });
    if (i.channel?.type === discord_js_1.ChannelType.GuildText)
        await (0, panel_1.showMusicPanel)(guild.id, i.channelId).catch(() => { });
}
