import { isFeatureBlocked } from './maintenance';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, EmbedBuilder, type Client } from 'discord.js';
import { guildTotals, levelInfo, rankBy } from './levels';
import { withDashboard } from '../utils/dashboardLink';

// 실시간 랭킹: 정한 채널에 랭킹 메시지 하나를 두고 몇 분마다 고쳐서 최신으로 유지합니다.

type Entry = { channelId: string; messageId?: string };
type Data = { guilds: Record<string, Entry> };
const file = () => path.resolve(process.env.LIVE_RANKING_FILE || 'data/live-ranking.json');
let data: Data | undefined;
function load(): Data {
    if (data) return data;
    const f = file();
    data = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { guilds: {} };
    if (!data || typeof data.guilds !== 'object') throw new Error('실시간 랭킹 파일 형식이 잘못되었습니다.');
    return data;
}
function save() { const f = file(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(load(), null, 2)); fs.renameSync(f + '.tmp', f); }

export const REFRESH_MS = 5 * 60_000;
export function liveRanking(guildId: string): Entry | undefined { return load().guilds[guildId]; }
export function setLiveRanking(guildId: string, entry: Entry | undefined) {
    const d = load(), old = d.guilds[guildId];
    if (entry) d.guilds[guildId] = entry; else delete d.guilds[guildId];
    try { save(); } catch (e) { if (old) d.guilds[guildId] = old; else delete d.guilds[guildId]; throw e; }
}

export function formatMinutes(min: number) {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h.toLocaleString('ko-KR')}시간 ${m}분` : `${h.toLocaleString('ko-KR')}시간`) : `${m}분`;
}

export function rankingEmbed(guildId: string, guildName: string, now = Date.now()) {
    const medal = ['🥇', '🥈', '🥉'];
    const list = (rows: { id: string; value: number }[], fmt: (v: number) => string) =>
        rows.length ? rows.map((r, n) => `${medal[n] || `\`${n + 1}.\``} <@${r.id}> · **${fmt(r.value)}**`).join('\n') : '아직 기록이 없어요.';
    const t = guildTotals(guildId);
    return new EmbedBuilder().setColor(0x8B7CF8).setTitle(`📊 ${guildName} 실시간 랭킹`)
        .setDescription(`서버 전체 · 음성 **${formatMinutes(t.voiceMinutes)}** · 채팅 **${t.messages.toLocaleString('ko-KR')}회**`)
        .addFields(
            { name: '🎙️ 음성 채널 총 시간', value: list(rankBy(guildId, 'voiceMinutes'), formatMinutes), inline: false },
            { name: '💬 채팅 총 횟수', value: list(rankBy(guildId, 'messages'), v => `${v.toLocaleString('ko-KR')}회`), inline: false },
            { name: '🏆 레벨', value: list(rankBy(guildId, 'xp'), v => `레벨 ${levelInfo(v).level} · ${v.toLocaleString('ko-KR')} XP`), inline: false },
        )
        .setFooter({ text: '5분마다 자동으로 새로 고쳐져요 · 마지막 갱신' }).setTimestamp(now);
}

/** 랭킹 메시지를 고치고, 지워졌으면 새로 올립니다. */
export async function refreshRanking(client: Client, guildId: string) {
    const entry = liveRanking(guildId);
    if (!entry) return;
    const guild = client.guilds.cache.get(guildId);
    const channel = await client.channels.fetch(entry.channelId).catch(() => null);
    if (!guild || !channel || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) return;
    const payload = { embeds: [rankingEmbed(guildId, guild.name)], components: withDashboard([], 'ranking', guildId, '대시보드에서 전체 순위 보기', '🏆'), allowedMentions: { parse: [] as [] } };
    if (entry.messageId) {
        const msg = await channel.messages.fetch(entry.messageId).catch((e: { code?: number }) => e?.code === 10008 ? null : undefined);
        if (msg === undefined) return; // 잠깐의 조회 오류면 다음에 다시 시도
        if (msg && msg.author.id === client.user?.id) { await msg.edit(payload); return; }
    }
    const sent = await channel.send(payload);
    setLiveRanking(guildId, { channelId: channel.id, messageId: sent.id });
}

export function startLiveRanking(client: Client) {
    const tick = () => {
        for (const id of Object.keys(load().guilds)) {
            if (isFeatureBlocked('member', 'levels', { guildId: id, part: 'ranking' })) continue;
            void refreshRanking(client, id).catch(() => console.error('실시간 랭킹 갱신 실패: 채널 권한을 확인해주세요.'));
        }
    };
    const timer = setInterval(tick, REFRESH_MS); timer.unref();
    setTimeout(tick, 10_000).unref();
    return timer;
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => dropKey(load().guilds, id) && (save(), true));
