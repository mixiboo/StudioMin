import { EmbedBuilder, escapeMarkdown, type Client, type Guild, type Message } from 'discord.js';
import { kstHour, onFun } from './fun';
import { flushPlay, josa, playGuildIds, playSettings, type BondRequest, type BondType, type MissionKind } from './playData';
import { addChat, addVoiceMinute, voicePeople } from './playActivity';
import { checkBadges, TIER_POINTS, type BadgeDef } from './playBadges';
import { BOND_EMOJI, BOND_NAMES, dueAnniversaries, markNoticed, requestBond } from './playBonds';
import { trackMission, type MissionDone } from './playMissions';
import { adoptPet, feedPet, growByActivity, playWithPet, type Food } from './playPets';
import { isFeatureBlocked } from './maintenance';
import { agreed } from './consent';
import { withDashboard } from '../utils/dashboardLink';
import { requestMessage } from './playViews';

// 함께 놀기 기능을 이어 주는 곳: 채팅·음성·출석·게임이 일어나면 활동 기록, 주간 미션, 뱃지를 차례로 확인해요.

let bot: Client | null = null;
const news = new Map<string, string[]>();
const newsKey = (g: string, u: string) => `${g}:${u}`;
/** 그사이 얻은 뱃지·미션 소식을 한 번만 꺼내요. 출석·펫·미션 화면 답장에 붙여요. */
export function takeNews(guildId: string, userId: string) { const k = newsKey(guildId, userId), l = news.get(k) || []; news.delete(k); return l; }
/** 다른 기능(펫 레벨업 보상)에서 소식 한 줄을 더해요. */
export function addNews(guildId: string, userId: string, line: string) { const k = newsKey(guildId, userId); if (news.size > 5000) news.clear(); news.set(k, [...(news.get(k) || []), line].slice(-6)); }
export function newsText(guildId: string, userId: string) { const l = takeNews(guildId, userId); return l.length ? '\n\n' + l.join('\n') : ''; }

function report(guildId: string, userId: string, missions: MissionDone[], badges: BadgeDef[]) {
    if (!missions.length && !badges.length) return;
    const lines = [...missions.map(m => `🎯 **${m.title}** 미션 완료! +${m.reward.toLocaleString()}포인트`), ...badges.map(b => `${b.emoji} **${b.name}** 뱃지를 얻었어요! +${TIER_POINTS[b.tier]}포인트`)];
    const k = newsKey(guildId, userId); if (news.size > 5000) news.clear();
    const brief = lines.length > 6 ? [...lines.slice(0, 5), `그 밖에 ${lines.length - 5}개를 더 얻었어요!`] : lines;
    news.set(k, [...(news.get(k) || []), ...brief].slice(-6));
    const id = playSettings(guildId).noticeChannelId, ch = id ? bot?.guilds.cache.get(guildId)?.channels.cache.get(id) : null;
    if (!ch?.isTextBased() || !('send' in ch)) return;
    const shown = lines.length > 8 ? [...lines.slice(0, 8), `그 밖에 ${lines.length - 8}개 더`] : lines;
    void ch.send({ embeds: [new EmbedBuilder().setColor(0xf3cf8a).setDescription(`<@${userId}>님\n${shown.join('\n')}`)], components: withDashboard([], badges.length ? 'badges' : 'missions', guildId, '대시보드에서 보기', '🏅'), allowedMentions: { parse: [] } })
        .catch(e => console.error('뱃지·미션 소식을 올리지 못했어요:', e?.message ?? e));
}
/** 미션 진행도를 올리고 뱃지를 확인해요. */
export function progress(guildId: string, userId: string, kind?: MissionKind, n = 1, badges = true) {
    const done = kind ? trackMission(guildId, userId, kind, n) : [];
    report(guildId, userId, done, badges || done.length ? checkBadges(guildId, userId) : []);
}
const blocked = () => isFeatureBlocked('member', 'play');
onFun((event, guildId, userId) => {
    if (blocked()) return;
    const r = growByActivity(guildId, userId, event === 'checkin' ? 'checkin' : 'win');
    if (r && event === 'checkin') addNews(guildId, userId, `🐾 ${escapeMarkdown(r.pet.name)}도 경험치 **+${r.exp}**${r.leveled ? ` · 레벨 ${r.pet.level} 달성!` : ''}`);
    progress(guildId, userId, event === 'checkin' ? 'checkin' : event === 'win' ? 'win' : undefined);
});

// ── 명령어·버튼·대시보드가 같이 쓰는 동작 ──
export function doAdopt(guildId: string, userId: string, species: string, name: string) { const p = adoptPet(guildId, userId, species, name); progress(guildId, userId); return p; }
export function doFeed(guildId: string, userId: string, ownerId: string, food: Food) {
    const r = feedPet(guildId, userId, ownerId, food);
    progress(guildId, userId, ownerId === userId ? 'feed' : 'help');
    if (ownerId !== userId) progress(guildId, ownerId); // 친구 덕분에 레벨이 올랐을 수 있어요.
    return r;
}
export function doPlayPet(guildId: string, userId: string) { const r = playWithPet(guildId, userId); progress(guildId, userId, 'petplay'); return r; }
/** 대시보드에서 보낸 신청은 상대에게 DM으로 알려 줘요. DM을 막아 두었으면 대시보드와 /단짝 목록 에서 볼 수 있어요. */
export async function requestByDm(guild: Guild, type: BondType, from: string, to: string) {
    const m = await guild.members.fetch(to).catch(() => null);
    if (!m || m.user.bot) throw new Error('서버에서 그 멤버를 찾지 못했어요.');
    const r: BondRequest = requestBond(guild.id, type, from, to);
    const sent = await m.send(requestMessage(guild, r, true)).then(() => true, () => false);
    return `${m.displayName}님에게 ${BOND_NAMES[type]} 신청을 보냈어요.` + (sent ? '' : ' DM이 막혀 있어서, 상대가 대시보드나 /단짝 목록 에서 볼 수 있어요.');
}

// ── 이벤트 ──
const lastChat = new Map<string, { at: number; n: number; pet: number }>();
export function handlePlayMessage(m: Message, now = Date.now()) {
    if (!m.guildId || m.author.bot || m.webhookId || m.system) return;
    addChat(m.guildId, m.author.id, now);
    const k = newsKey(m.guildId, m.author.id), c = lastChat.get(k) || { at: 0, n: 0, pet: 0 };
    if (now - c.at < 5000) return;
    if (lastChat.size > 5000) lastChat.clear();
    c.at = now; c.n++; lastChat.set(k, c);
    // 펫 경험치는 1분에 한 번만 줘요.
    if (now - c.pet >= 60_000) { c.pet = now; growByActivity(m.guildId, m.author.id, 'chat', now); }
    progress(m.guildId, m.author.id, 'chat', 1, c.n % 20 === 1);
}
export function tickPlayVoice(client: Client, may: (userId: string) => boolean = () => true) {
    for (const p of voicePeople(client)) { if (!may(p.userId)) continue; addVoiceMinute(p.guildId, p.userId); if (p.together) growByActivity(p.guildId, p.userId, 'voice'); progress(p.guildId, p.userId, p.together ? 'voice' : undefined); }
}
export async function runAnniversaries(guild: Guild, now = Date.now()) {
    const s = playSettings(guild.id); let n = 0;
    if (kstHour(now) < s.bondHour) return 0;
    const ch = s.bondChannelId ? guild.channels.cache.get(s.bondChannelId) : null, room = ch?.isTextBased() && 'send' in ch ? ch : null;
    // 저절로 보내는 DM은 관리자가 켰을 때만 보내요. 둘 다 꺼져 있으면 알린 것으로 적지 않아서, 그날 안에 켜면 축하해 줘요.
    if (!room && !s.bondDm) return 0;
    for (const { bond, name } of dueAnniversaries(guild.id, now)) {
        markNoticed(guild.id, bond.id, now);
        const [a, b] = await Promise.all([bond.a, bond.b].map(u => guild.members.fetch(u).catch(() => null)));
        if (!a || !b) continue;
        const text = `${BOND_EMOJI[bond.type]} 오늘은 <@${a.id}>님과 <@${b.id}>님이 ${josa(BOND_NAMES[bond.type], '이', '가')} 된 지 **${name}**이에요! 축하해요!`;
        const msg = { embeds: [new EmbedBuilder().setColor(0xf7a8c8).setTitle(`${BOND_EMOJI[bond.type]} ${name} 축하해요`).setDescription(text)], components: withDashboard([], 'friends', guild.id, '단짝 보기', '💕') };
        if (room) await room.send({ content: `<@${a.id}> <@${b.id}>`, ...msg, allowedMentions: { users: [a.id, b.id] } }).then(() => n++, e => console.error('기념일 알림 실패:', e?.message ?? e));
        else for (const m of [a, b]) await m.send(msg).then(() => n++, () => {});
    }
    return n;
}

export function startPlay(client: Client) {
    bot = client;
    setInterval(() => { if (blocked()) return; try { tickPlayVoice(client, agreed); } catch (e) { console.error('음성 활동 처리 실패:', (e as Error)?.message ?? e); } }, 60_000).unref();
    setInterval(() => { try { flushPlay(); } catch { console.error('함께 놀기 저장 실패'); } }, 30_000).unref();
    const day = async () => { if (blocked()) return; for (const id of playGuildIds()) { const g = client.guilds.cache.get(id); if (g) await runAnniversaries(g).catch(() => console.error('기념일 알림 처리 실패')); } };
    void day(); setInterval(() => { void day(); }, 600_000).unref();
}
