import { ChannelType, type Client, type Guild, type GuildMember } from 'discord.js';
import { funUser, kstDate } from '../services/fun';
import { MISSION_KINDS, MISSION_MAX, josa, peekGuild, playSettings, setPlaySettings } from '../services/playData';
import { FOODS, STARTERS, foodPrice, myPet, petBoard, petOf, releasePet, renamePet, type Food } from '../services/playPets';
import { BADGE_CATS, MAX_FEATURED, TIER_NAMES, TIER_POINTS, badgeBoard, badgeList, featuredBadges, setFeatured } from '../services/playBadges';
import { CARD_BGS, cardStyle, chooseBg, setBio } from '../services/playCard';
import { BOND_NAMES, MAX_FRIENDS, acceptBond, bondView, bondsOf, breakBond, declineBond, requestsFor, setBondDate } from '../services/playBonds';
import { MISSION_INFO, missionView } from '../services/playMissions';
import { activityBoard, activityOf } from '../services/playActivity';
import { ANON_NOTE, blockConfessor, canSeeConfess, confessAuthor, deleteConfession, findConfession, postConfession, replyConfession, sendConfessPanel } from '../services/playConfess';
import { cardMessage, careText } from '../services/playViews';
import { canManage } from '../services/dashboardAccess';
import { doAdopt, doFeed, doPlayPet, progress, requestByDm, takeNews } from '../services/playRun';

// 웹 대시보드 '펫 키우기', '업적·뱃지', '프로필 카드', '커플·친구', '주간 미션', '익명 고민함', '음성방 활동' 화면. 디스코드 명령어와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const ID = /^\d{5,25}$/;
const bare = (s: string) => s.replace(/\*\*|\\(?=[^\w\s])/g, '');

export async function people(guild: Guild, ids: string[]) {
    const all = [...new Set(ids)].filter(i => ID.test(i)), want = all.filter(i => !guild.members.cache.has(i)).slice(0, 100);
    if (want.length) await guild.members.fetch({ user: want }).catch(() => null);
    const out: Record<string, { name: string; avatar?: string }> = {};
    for (const i of all) { const m = guild.members.cache.get(i); out[i] = { name: m?.displayName || guild.client.users.cache.get(i)?.username || '알 수 없는 멤버', avatar: m?.displayAvatarURL({ size: 64 }) }; }
    return out;
}
export function channel(guild: Guild, id: unknown) {
    const ch = guild.channels.cache.get(String(id || ''));
    if (!ch || (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement)) throw new Error('채팅 채널을 골라 주세요.');
    return ch.id;
}
/** 지금까지의 소식(미션·뱃지)을 답장 문구 뒤에 붙여요. */
const withNews = (c: Ctx, message: string) => ({ message: bare([message, ...takeNews(c.guild.id, c.userId)].join('\n')) });

async function info(c: Ctx) {
    const g = c.guild.id, u = c.userId; progress(g, u);
    const s = playSettings(g), pets = petBoard(g, 15), badges = badgeBoard(g), act = activityBoard(g), bonds = bondsOf(g, u).map(b => bondView(g, b, u)), rq = requestsFor(g, u), see = canSeeConfess(c.guild, u);
    return {
        news: takeNews(g, u).map(bare), points: funUser(g, u).points,
        pet: myPet(g, u), pets, species: Object.fromEntries(STARTERS), foods: Object.entries(FOODS).map(([id, f]) => ({ id, name: f.name, emoji: f.emoji, full: f.full, happy: f.happy, exp: f.exp, price: foodPrice(g, u, id as Food) })),
        badges: badgeList(g, u), featured: featuredBadges(g, u).map(b => b.id), maxFeatured: MAX_FEATURED, badgeBoard: badges, badgeCats: BADGE_CATS, tierNames: TIER_NAMES, tierPoints: TIER_POINTS,
        card: { ...cardStyle(g, u), bgs: CARD_BGS },
        bonds, requests: rq, bondNames: BOND_NAMES, maxFriends: MAX_FRIENDS, today: kstDate(),
        missions: missionView(g, u), activity: activityOf(g, u), activityBoard: act,
        // 글쓴이는 어떤 등급에게도 여기서 내려 주지 않아요. 내 글인지만 알려 줘요.
        confess: { ready: !!s.confessChannelId, see, channelId: see ? s.confessChannelId : null, replies: s.confessReplies, note: ANON_NOTE,
            posts: see ? (peekGuild(g)?.confessions || []).filter(x => !x.deleted && x.channelId === s.confessChannelId).slice(-30).reverse().map(x => ({ id: x.id, text: x.text, at: x.at, replies: x.replies.length, mine: x.uid === u })) : [] },
        people: await people(c.guild, [u, ...pets.map(p => p.id), ...badges.map(x => x.id), ...act.map(x => x.id), ...bonds.map(b => b.partner), ...rq.received.map(r => r.from), ...rq.sent.map(r => r.to)]),
    };
}
async function adminInfo(c: Ctx) {
    // 고민함 글은 고민함을 맡은 사람에게만 보여요(이 화면은 펫·미션 담당도 같이 써요).
    const seePosts = !c.member || canManage(c.member, 'confess');
    const g = c.guild.id, d = peekGuild(g), blocked = new Set(d?.confessBlocked || []), posts = !seePosts ? [] : [...(d?.confessions || [])].slice(-60).reverse();
    return {
        settings: playSettings(g), kinds: MISSION_KINDS.map(k => ({ kind: k, emoji: MISSION_INFO[k].emoji, unit: MISSION_INFO[k].unit, max: MISSION_MAX[k], label: MISSION_INFO[k].title(1).replace(/1(분|번|일)( |$)/, '○$1 ') })),
        confessions: posts.map(x => ({ id: x.id, text: x.text, at: x.at, deleted: !!x.deleted, replies: x.replies.length, blocked: blocked.has(x.uid), viewed: x.viewed || [] })), blockedCount: blocked.size,
        people: await people(c.guild, posts.flatMap(x => (x.viewed || []).map(v => v.by))),
    };
}

export const playUserActions = ['play.me.info', 'play.me.adopt', 'play.me.feed', 'play.me.play', 'play.me.rename', 'play.me.release', 'play.me.featured', 'play.me.card.info', 'play.me.bg', 'play.me.bio', 'play.me.find.info',
    'play.me.bond.request', 'play.me.bond.accept', 'play.me.bond.decline', 'play.me.bond.break', 'play.me.bond.date', 'confess.me.write', 'confess.me.reply', 'confess.me.delete'];
/** 어드민(서버 주인·관리자 권한)만 */
export const playAdminActions = ['confess.author'];

export const playActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'play.me.info': info,
    'play.me.adopt': c => { const p = doAdopt(c.guild.id, c.userId, String(c.b.species || ''), String(c.b.name || '')); return withNews(c, `🥚 ${p.name}의 알을 데려왔어요!`); },
    'play.me.feed': c => {
        const to = c.b.userId ? String(c.b.userId) : c.userId, food = String(c.b.food || '') as Food; if (!ID.test(to)) throw new Error('멤버를 골라 주세요.');
        const r = doFeed(c.guild.id, c.userId, to, food); return withNews(c, careText(r, `${FOODS[food].emoji} ${r.pet.name}에게 ${FOODS[food].name} 주기 완료!`));
    },
    'play.me.play': c => { const r = doPlayPet(c.guild.id, c.userId); return withNews(c, careText(r, `🧶 ${r.pet.name}, 신나게 놀았어요.`)); },
    'play.me.rename': c => ({ message: `이제 '${renamePet(c.guild.id, c.userId, String(c.b.name || ''))}' 이름으로 불러요.` }),
    'play.me.release': c => { const p = petOf(c.guild.id, c.userId); if (!p || String(c.b.confirm || '').trim() !== p.name) throw new Error('펫 이름을 그대로 써 주세요.'); const bye = releasePet(c.guild.id, c.userId), next = petOf(c.guild.id, c.userId); return { message: `👋 ${bye}에게 작별 인사를 했어요.${next ? ` 이제 대표 펫은 ${josa(next.name, '이에요', '예요')}.` : ''}` }; },
    'play.me.featured': c => ({ featured: setFeatured(c.guild.id, c.userId, c.b.ids) }),
    'play.me.card.info': async c => {
        const bg = c.b.bg ? String(c.b.bg) : undefined, m = await cardMessage(c.guild, c.userId, { bg }), f = m.files[0];
        return { image: f ? 'data:image/png;base64,' + (f.attachment as Buffer).toString('base64') : null };
    },
    'play.me.bg': c => { const r = chooseBg(c.guild.id, c.userId, String(c.b.id || '')); return { message: `🎨 '${r.bg.name}' 배경을 ${r.bought ? '사서 ' : ''}카드에 넣었어요.` }; },
    'play.me.bio': c => ({ message: setBio(c.guild.id, c.userId, c.b.bio) ? '한마디를 저장했어요.' : '한마디를 지웠어요.' }),
    // 신청 보낼 멤버 찾기(이름으로만, 최대 10명)
    'play.me.find.info': async c => {
        const q = String(c.b.q || '').trim().slice(0, 32); if (!q) throw new Error('찾을 이름을 써 주세요.');
        const found = await c.guild.members.search({ query: q, limit: 20 }).catch(() => null);
        return { members: [...(found?.values() || [])].filter(m => !m.user.bot && m.id !== c.userId).slice(0, 10).map(m => ({ id: m.id, name: m.displayName, username: m.user.username })) };
    },
    'play.me.bond.request': async c => { const to = String(c.b.userId || ''); if (!ID.test(to)) throw new Error('신청할 멤버를 골라 주세요.'); return { message: await requestByDm(c.guild, c.b.type, c.userId, to) }; },
    'play.me.bond.accept': c => { const b = acceptBond(c.guild.id, String(c.b.id || ''), c.userId); progress(c.guild.id, b.a); progress(c.guild.id, b.b); return withNews(c, `축하해요! 오늘부터 ${BOND_NAMES[b.type]}예요.`.replace('커플예요', '커플이에요')); },
    'play.me.bond.decline': c => { const r = declineBond(c.guild.id, String(c.b.id || ''), c.userId); return { message: r.from === c.userId ? '신청을 취소했어요.' : '신청을 거절했어요.' }; },
    'play.me.bond.break': c => { breakBond(c.guild.id, String(c.b.id || ''), c.userId); return { message: '사이를 정리했어요.' }; },
    'play.me.bond.date': c => ({ message: `첫날을 ${setBondDate(c.guild.id, String(c.b.id || ''), c.userId, String(c.b.date || '')).since}로 바꿨어요.` }),
    'confess.me.write': async c => ({ message: bare((await postConfession(c.guild, c.userId, c.b.text)).message) }),
    'confess.me.reply': async c => ({ message: bare((await replyConfession(c.guild, c.userId, c.b.id, c.b.text)).message) }),
    'confess.me.delete': async c => ({ message: `익명 고민 #${await deleteConfession(c.guild, c.b.id, c.userId, false)} 글을 지웠어요.` }),
    // 아래는 매니저 이상
    'play.admin.info': adminInfo,
    'play.settings': c => {
        const b = c.b || {}, patch: Record<string, unknown> = {};
        for (const k of ['foodBasic', 'foodSnack', 'foodFeast', 'missionMode', 'missionReward', 'missionBonus', 'customMissions', 'bondHour', 'bondDm']) if (b[k] !== undefined) patch[k] = b[k];
        for (const k of ['noticeChannelId', 'bondChannelId']) if (b[k] !== undefined) patch[k] = b[k] ? channel(c.guild, b[k]) : null;
        setPlaySettings(c.guild.id, patch);
    },
    'confess.settings': c => {
        const b = c.b || {}, patch: Record<string, unknown> = {};
        if (b.confessChannelId !== undefined) patch.confessChannelId = b.confessChannelId ? channel(c.guild, b.confessChannelId) : null;
        for (const k of ['confessFilter', 'confessReplies']) if (b[k] !== undefined) patch[k] = b[k] === true;
        setPlaySettings(c.guild.id, patch);
    },
    'confess.panel': async c => { await sendConfessPanel(c.guild); return { message: '고민 쓰기 버튼을 올렸어요.' }; },
    'confess.delete': async c => ({ message: `익명 고민 #${await deleteConfession(c.guild, c.b.id, c.userId, true)} 글을 지웠어요.` }),
    'confess.block': c => ({ message: c.b.on === true ? `#${blockConfessor(c.guild.id, c.b.id, true)} 글쓴이를 막았어요.` : `#${blockConfessor(c.guild.id, c.b.id, false)} 글쓴이를 풀었어요.` }),
    'confess.author': async c => {
        const r = confessAuthor(c.guild.id, c.b.id, c.userId), p = await people(c.guild, [r.uid, ...r.replies.map(x => x.uid).filter(x => /^\d+$/.test(x))]);
        return { id: findConfession(c.guild.id, c.b.id).id, author: { id: r.uid, ...p[r.uid] }, replies: r.replies.map(x => ({ name: x.name, id: x.uid, who: p[x.uid]?.name })) };
    },
};
