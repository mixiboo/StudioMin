import fs from 'node:fs';
import path from 'node:path';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, escapeMarkdown, type Client, type Interaction } from 'discord.js';
import { sessions } from '../tts';
import { formatTime, musicEvents, players, type MusicPlayer } from './player';
import { MusicError } from './types';
import { startYtdlpAutoUpdate } from './ytdlp';
import { withDashboard } from '../../utils/dashboardLink';

// 서버마다 음악 패널 메시지 하나를 유지합니다. 채널과 메시지는 파일에 남겨서 재시작해도 같은 패널을 고쳐 씁니다.
const panels = new Map<string, { channelId: string; messageId?: string }>();
const panelFile = () => path.resolve(process.env.MUSIC_PANEL_FILE || 'data/music-panels.json');
function savePanels() {
    try {
        fs.mkdirSync(path.dirname(panelFile()), { recursive: true });
        fs.writeFileSync(panelFile() + '.tmp', JSON.stringify(Object.fromEntries(panels), null, 2)); fs.renameSync(panelFile() + '.tmp', panelFile());
    } catch (e) { console.error('음악 패널 저장 실패:', e); }
}
function loadPanels() {
    try {
        const d = JSON.parse(fs.readFileSync(panelFile(), 'utf8'));
        for (const [id, v] of Object.entries(d ?? {})) if (v && typeof (v as any).channelId === 'string') panels.set(id, v as { channelId: string; messageId?: string });
    } catch { /* 처음이면 없음 */ }
}
const timers = new Map<string, NodeJS.Timeout>();
const lastNotice = new Map<string, { text: string; at: number }>();
let client: Client | undefined;

function button(id: string, label: string, style = ButtonStyle.Secondary) {
    return new ButtonBuilder().setCustomId('music:' + id).setLabel(label).setStyle(style);
}

export function trackLink(t: { title: string; url?: string }, max = 80) {
    const title = escapeMarkdown(t.title.slice(0, max)).replace(/[[\]]/g, '');
    return t.url ? `[${title}](${t.url})` : title;
}

export function queueText(p: MusicPlayer, page = 1, size = 10): string {
    if (!p.queue.length) return '대기 중인 곡이 없습니다.';
    const pages = Math.max(1, Math.ceil(p.queue.length / size));
    page = Math.max(1, Math.min(pages, page));
    const start = (page - 1) * size;
    const lines = p.queue.slice(start, start + size).map((t, n) => `${start + n + 1}. ${trackLink(t, 60)} · ${formatTime(t.duration)} · <@${t.requestedBy}>`);
    return lines.join('\n') + (pages > 1 ? `\n페이지 ${page}/${pages} · 총 ${p.queue.length}곡` : '');
}

export function nowPlayingText(p?: MusicPlayer): string {
    if (!p?.current) return p?.status === '불러오는 중' ? '⏳ 다음 곡을 불러오는 중입니다.' : '재생 중인 곡이 없습니다.';
    const t = p.current;
    const state = p.status === '불러오는 중' ? '⏳ 불러오는 중' : p.paused ? '⏸️ 일시정지' : p.session.speaking ? '🗣️ TTS 읽는 동안 잠시 멈춤' : '▶️ 재생 중';
    return `${trackLink(t)}\n${state} · ${formatTime(p.position)} / ${formatTime(t.duration)} · 신청 <@${t.requestedBy}>`;
}

export function musicPanelPayload(guildId: string) {
    const p = players.get(guildId);
    const s = sessions.get(guildId);
    const e = new EmbedBuilder().setColor(0x1DB954).setTitle('🎵 스튜디오 민 · 음악')
        .addFields(
            { name: '지금 재생', value: nowPlayingText(p) },
            { name: '연결', value: s ? `<#${s.voiceChannelId}>` : '연결 안 됨', inline: true },
            { name: '음량', value: `${p?.volume ?? '-'}%`, inline: true },
            { name: '반복', value: p?.loop ?? '끄기', inline: true },
            { name: `📚 대기열 ${p?.queue.length ?? 0}곡`, value: p ? queueText(p, 1, 5) : '대기 중인 곡이 없습니다.' },
        )
        .setFooter({ text: '/음악 재생 검색어 · 유튜브/스포티파이 링크 지원 · TTS가 읽을 때는 음악이 잠깐 멈춥니다' });
    return {
        embeds: [e],
        components: withDashboard([
            new ActionRowBuilder<ButtonBuilder>().addComponents(button('pause', '일시정지 / 재개', ButtonStyle.Primary), button('skip', '건너뛰기'), button('stop', '정지', ButtonStyle.Danger), button('loop', '반복 전환')),
            new ActionRowBuilder<ButtonBuilder>().addComponents(button('voldown', '음량 -10'), button('volup', '음량 +10'), button('shuffle', '섞기'), button('queue', '대기열 보기'), button('refresh', '새로고침')),
        ], 'music', guildId, '대시보드에서 음악 관리'),
        allowedMentions: { parse: [] as [] },
    };
}

async function refresh(guildId: string) {
    const panel = panels.get(guildId);
    if (!panel || !client) return;
    const channel = await client.channels.fetch(panel.channelId).catch(() => null);
    if (!channel || channel.type !== ChannelType.GuildText) { panels.delete(guildId); savePanels(); return; }
    if (panel.messageId) {
        const old = await channel.messages.fetch(panel.messageId).catch(() => null);
        if (old) { await old.edit(musicPanelPayload(guildId)); return; }
    }
    const msg = await channel.send(musicPanelPayload(guildId));
    panel.messageId = msg.id;
    savePanels();
}

export function scheduleMusicPanel(guildId: string) {
    if (timers.has(guildId) || !panels.has(guildId)) return;
    const timer = setTimeout(() => { timers.delete(guildId); void refresh(guildId).catch(() => console.error('음악 패널 갱신 실패: 채널 권한을 확인해주세요.')); }, 2000);
    timer.unref();
    timers.set(guildId, timer);
}

/** 이 채널에 음악 패널을 띄웁니다. 다른 채널에 있던 패널은 더 이상 갱신하지 않습니다. */
export async function showMusicPanel(guildId: string, channelId: string) {
    const old = panels.get(guildId);
    if (old?.channelId === channelId && old.messageId) { scheduleMusicPanel(guildId); return; }
    panels.set(guildId, { channelId });
    await refresh(guildId);
}

export function startMusic(c: Client) {
    client = c;
    musicEvents.on('changed', scheduleMusicPanel);
    loadPanels();
    for (const id of panels.keys()) scheduleMusicPanel(id);
    musicEvents.on('notice', (guildId: string, text: string) => {
        const p = players.get(guildId);
        if (!p?.textChannelId || !client) return;
        const prev = lastNotice.get(guildId);
        if (prev && prev.text === text && Date.now() - prev.at < 15_000) return;
        lastNotice.set(guildId, { text, at: Date.now() });
        void client.channels.fetch(p.textChannelId).then(async ch => {
            if (ch?.isTextBased() && 'send' in ch) await ch.send({ content: text.slice(0, 1900), allowedMentions: { parse: [] } });
        }).catch(() => {});
    });
    startYtdlpAutoUpdate();
}

/** 명령어·버튼 공통: 봇과 같은 음성 채널에 있는지 확인하고 재생기를 돌려줍니다. */
export async function requirePlayer(i: Interaction): Promise<MusicPlayer> {
    if (!i.guild) throw new MusicError('서버에서만 사용할 수 있습니다.');
    const p = players.get(i.guild.id);
    if (!p) throw new MusicError('재생 중인 음악이 없습니다. /음악 재생으로 먼저 곡을 넣어주세요.');
    const member = await i.guild.members.fetch(i.user.id);
    if (member.voice.channelId !== p.session.voiceChannelId) throw new MusicError('봇과 같은 음성 채널에 들어가서 사용해주세요.');
    return p;
}

export async function handleMusicInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || !i.customId.startsWith('music:')) return false;
    try {
        const action = i.customId.slice(6);
        if (action === 'refresh') { if (i.guild) scheduleMusicPanel(i.guild.id); await i.deferUpdate(); return true; }
        const p = await requirePlayer(i);
        if (action === 'queue') {
            await i.reply({ content: `**지금 재생**\n${nowPlayingText(p)}\n\n**대기열**\n${queueText(p, 1, 15)}`.slice(0, 1990), ephemeral: true, allowedMentions: { parse: [] } });
            return true;
        }
        if (action === 'pause') { if (!(p.paused ? p.resume() : p.pause())) throw new MusicError('지금은 일시정지할 수 있는 곡이 없습니다.'); }
        else if (action === 'skip') { if (!p.skip()) throw new MusicError('건너뛸 곡이 없습니다.'); }
        else if (action === 'stop') p.stop();
        else if (action === 'loop') p.cycleLoop();
        else if (action === 'shuffle') { if (!p.shuffle()) throw new MusicError('섞을 대기열이 없습니다.'); }
        else if (action === 'volup' || action === 'voldown') p.setVolume(p.volume + (action === 'volup' ? 10 : -10));
        else throw new MusicError('지원하지 않는 버튼입니다.');
        await i.deferUpdate();
        scheduleMusicPanel(p.guildId);
    } catch (error) {
        const content = error instanceof MusicError ? error.message : '버튼 처리에 실패했습니다.';
        if (!(error instanceof MusicError)) console.error('음악 버튼 오류:', error);
        if (i.deferred || i.replied) await i.followUp({ content, ephemeral: true }).catch(() => {});
        else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
