"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.playActions = exports.playAdminActions = exports.playUserActions = void 0;
exports.people = people;
exports.channel = channel;
const discord_js_1 = require("discord.js");
const fun_1 = require("../services/fun");
const playData_1 = require("../services/playData");
const playPets_1 = require("../services/playPets");
const playBadges_1 = require("../services/playBadges");
const playCard_1 = require("../services/playCard");
const playBonds_1 = require("../services/playBonds");
const playMissions_1 = require("../services/playMissions");
const playActivity_1 = require("../services/playActivity");
const playConfess_1 = require("../services/playConfess");
const playViews_1 = require("../services/playViews");
const dashboardAccess_1 = require("../services/dashboardAccess");
const playRun_1 = require("../services/playRun");
const ID = /^\d{5,25}$/;
const bare = (s) => s.replace(/\*\*|\\(?=[^\w\s])/g, '');
async function people(guild, ids) {
    const all = [...new Set(ids)].filter(i => ID.test(i)), want = all.filter(i => !guild.members.cache.has(i)).slice(0, 100);
    if (want.length)
        await guild.members.fetch({ user: want }).catch(() => null);
    const out = {};
    for (const i of all) {
        const m = guild.members.cache.get(i);
        out[i] = { name: m?.displayName || guild.client.users.cache.get(i)?.username || '알 수 없는 멤버', avatar: m?.displayAvatarURL({ size: 64 }) };
    }
    return out;
}
function channel(guild, id) {
    const ch = guild.channels.cache.get(String(id || ''));
    if (!ch || (ch.type !== discord_js_1.ChannelType.GuildText && ch.type !== discord_js_1.ChannelType.GuildAnnouncement))
        throw new Error('채팅 채널을 골라 주세요.');
    return ch.id;
}
const withNews = (c, message) => ({ message: bare([message, ...(0, playRun_1.takeNews)(c.guild.id, c.userId)].join('\n')) });
async function info(c) {
    const g = c.guild.id, u = c.userId;
    (0, playRun_1.progress)(g, u);
    const s = (0, playData_1.playSettings)(g), pets = (0, playPets_1.petBoard)(g, 15), badges = (0, playBadges_1.badgeBoard)(g), act = (0, playActivity_1.activityBoard)(g), bonds = (0, playBonds_1.bondsOf)(g, u).map(b => (0, playBonds_1.bondView)(g, b, u)), rq = (0, playBonds_1.requestsFor)(g, u), see = (0, playConfess_1.canSeeConfess)(c.guild, u);
    return {
        news: (0, playRun_1.takeNews)(g, u).map(bare), points: (0, fun_1.funUser)(g, u).points,
        pet: (0, playPets_1.myPet)(g, u), pets, species: Object.fromEntries(playPets_1.STARTERS), foods: Object.entries(playPets_1.FOODS).map(([id, f]) => ({ id, name: f.name, emoji: f.emoji, full: f.full, happy: f.happy, exp: f.exp, price: (0, playPets_1.foodPrice)(g, u, id) })),
        badges: (0, playBadges_1.badgeList)(g, u), featured: (0, playBadges_1.featuredBadges)(g, u).map(b => b.id), maxFeatured: playBadges_1.MAX_FEATURED, badgeBoard: badges, badgeCats: playBadges_1.BADGE_CATS, tierNames: playBadges_1.TIER_NAMES, tierPoints: playBadges_1.TIER_POINTS,
        card: { ...(0, playCard_1.cardStyle)(g, u), bgs: playCard_1.CARD_BGS },
        bonds, requests: rq, bondNames: playBonds_1.BOND_NAMES, maxFriends: playBonds_1.MAX_FRIENDS, today: (0, fun_1.kstDate)(),
        missions: (0, playMissions_1.missionView)(g, u), activity: (0, playActivity_1.activityOf)(g, u), activityBoard: act,
        confess: { ready: !!s.confessChannelId, see, channelId: see ? s.confessChannelId : null, replies: s.confessReplies, note: playConfess_1.ANON_NOTE,
            posts: see ? ((0, playData_1.peekGuild)(g)?.confessions || []).filter(x => !x.deleted && x.channelId === s.confessChannelId).slice(-30).reverse().map(x => ({ id: x.id, text: x.text, at: x.at, replies: x.replies.length, mine: x.uid === u })) : [] },
        people: await people(c.guild, [u, ...pets.map(p => p.id), ...badges.map(x => x.id), ...act.map(x => x.id), ...bonds.map(b => b.partner), ...rq.received.map(r => r.from), ...rq.sent.map(r => r.to)]),
    };
}
async function adminInfo(c) {
    const seePosts = !c.member || (0, dashboardAccess_1.canManage)(c.member, 'confess');
    const g = c.guild.id, d = (0, playData_1.peekGuild)(g), blocked = new Set(d?.confessBlocked || []), posts = !seePosts ? [] : [...(d?.confessions || [])].slice(-60).reverse();
    return {
        settings: (0, playData_1.playSettings)(g), kinds: playData_1.MISSION_KINDS.map(k => ({ kind: k, emoji: playMissions_1.MISSION_INFO[k].emoji, unit: playMissions_1.MISSION_INFO[k].unit, max: playData_1.MISSION_MAX[k], label: playMissions_1.MISSION_INFO[k].title(1).replace(/1(분|번|일)( |$)/, '○$1 ') })),
        confessions: posts.map(x => ({ id: x.id, text: x.text, at: x.at, deleted: !!x.deleted, replies: x.replies.length, blocked: blocked.has(x.uid), viewed: x.viewed || [] })), blockedCount: blocked.size,
        people: await people(c.guild, posts.flatMap(x => (x.viewed || []).map(v => v.by))),
    };
}
exports.playUserActions = ['play.me.info', 'play.me.adopt', 'play.me.feed', 'play.me.play', 'play.me.rename', 'play.me.release', 'play.me.featured', 'play.me.card.info', 'play.me.bg', 'play.me.bio', 'play.me.find.info',
    'play.me.bond.request', 'play.me.bond.accept', 'play.me.bond.decline', 'play.me.bond.break', 'play.me.bond.date', 'confess.me.write', 'confess.me.reply', 'confess.me.delete'];
exports.playAdminActions = ['confess.author'];
exports.playActions = {
    'play.me.info': info,
    'play.me.adopt': c => { const p = (0, playRun_1.doAdopt)(c.guild.id, c.userId, String(c.b.species || ''), String(c.b.name || '')); return withNews(c, `🥚 ${p.name}의 알을 데려왔어요!`); },
    'play.me.feed': c => {
        const to = c.b.userId ? String(c.b.userId) : c.userId, food = String(c.b.food || '');
        if (!ID.test(to))
            throw new Error('멤버를 골라 주세요.');
        const r = (0, playRun_1.doFeed)(c.guild.id, c.userId, to, food);
        return withNews(c, (0, playViews_1.careText)(r, `${playPets_1.FOODS[food].emoji} ${r.pet.name}에게 ${playPets_1.FOODS[food].name} 주기 완료!`));
    },
    'play.me.play': c => { const r = (0, playRun_1.doPlayPet)(c.guild.id, c.userId); return withNews(c, (0, playViews_1.careText)(r, `🧶 ${r.pet.name}, 신나게 놀았어요.`)); },
    'play.me.rename': c => ({ message: `이제 '${(0, playPets_1.renamePet)(c.guild.id, c.userId, String(c.b.name || ''))}' 이름으로 불러요.` }),
    'play.me.release': c => { const p = (0, playPets_1.petOf)(c.guild.id, c.userId); if (!p || String(c.b.confirm || '').trim() !== p.name)
        throw new Error('펫 이름을 그대로 써 주세요.'); const bye = (0, playPets_1.releasePet)(c.guild.id, c.userId), next = (0, playPets_1.petOf)(c.guild.id, c.userId); return { message: `👋 ${bye}에게 작별 인사를 했어요.${next ? ` 이제 대표 펫은 ${(0, playData_1.josa)(next.name, '이에요', '예요')}.` : ''}` }; },
    'play.me.featured': c => ({ featured: (0, playBadges_1.setFeatured)(c.guild.id, c.userId, c.b.ids) }),
    'play.me.card.info': async (c) => {
        const bg = c.b.bg ? String(c.b.bg) : undefined, m = await (0, playViews_1.cardMessage)(c.guild, c.userId, { bg }), f = m.files[0];
        return { image: f ? 'data:image/png;base64,' + f.attachment.toString('base64') : null };
    },
    'play.me.bg': c => { const r = (0, playCard_1.chooseBg)(c.guild.id, c.userId, String(c.b.id || '')); return { message: `🎨 '${r.bg.name}' 배경을 ${r.bought ? '사서 ' : ''}카드에 넣었어요.` }; },
    'play.me.bio': c => ({ message: (0, playCard_1.setBio)(c.guild.id, c.userId, c.b.bio) ? '한마디를 저장했어요.' : '한마디를 지웠어요.' }),
    'play.me.find.info': async (c) => {
        const q = String(c.b.q || '').trim().slice(0, 32);
        if (!q)
            throw new Error('찾을 이름을 써 주세요.');
        const found = await c.guild.members.search({ query: q, limit: 20 }).catch(() => null);
        return { members: [...(found?.values() || [])].filter(m => !m.user.bot && m.id !== c.userId).slice(0, 10).map(m => ({ id: m.id, name: m.displayName, username: m.user.username })) };
    },
    'play.me.bond.request': async (c) => { const to = String(c.b.userId || ''); if (!ID.test(to))
        throw new Error('신청할 멤버를 골라 주세요.'); return { message: await (0, playRun_1.requestByDm)(c.guild, c.b.type, c.userId, to) }; },
    'play.me.bond.accept': c => { const b = (0, playBonds_1.acceptBond)(c.guild.id, String(c.b.id || ''), c.userId); (0, playRun_1.progress)(c.guild.id, b.a); (0, playRun_1.progress)(c.guild.id, b.b); return withNews(c, `축하해요! 오늘부터 ${playBonds_1.BOND_NAMES[b.type]}예요.`.replace('커플예요', '커플이에요')); },
    'play.me.bond.decline': c => { const r = (0, playBonds_1.declineBond)(c.guild.id, String(c.b.id || ''), c.userId); return { message: r.from === c.userId ? '신청을 취소했어요.' : '신청을 거절했어요.' }; },
    'play.me.bond.break': c => { (0, playBonds_1.breakBond)(c.guild.id, String(c.b.id || ''), c.userId); return { message: '사이를 정리했어요.' }; },
    'play.me.bond.date': c => ({ message: `첫날을 ${(0, playBonds_1.setBondDate)(c.guild.id, String(c.b.id || ''), c.userId, String(c.b.date || '')).since}로 바꿨어요.` }),
    'confess.me.write': async (c) => ({ message: bare((await (0, playConfess_1.postConfession)(c.guild, c.userId, c.b.text)).message) }),
    'confess.me.reply': async (c) => ({ message: bare((await (0, playConfess_1.replyConfession)(c.guild, c.userId, c.b.id, c.b.text)).message) }),
    'confess.me.delete': async (c) => ({ message: `익명 고민 #${await (0, playConfess_1.deleteConfession)(c.guild, c.b.id, c.userId, false)} 글을 지웠어요.` }),
    'play.admin.info': adminInfo,
    'play.settings': c => {
        const b = c.b || {}, patch = {};
        for (const k of ['foodBasic', 'foodSnack', 'foodFeast', 'missionMode', 'missionReward', 'missionBonus', 'customMissions', 'bondHour', 'bondDm'])
            if (b[k] !== undefined)
                patch[k] = b[k];
        for (const k of ['noticeChannelId', 'bondChannelId'])
            if (b[k] !== undefined)
                patch[k] = b[k] ? channel(c.guild, b[k]) : null;
        (0, playData_1.setPlaySettings)(c.guild.id, patch);
    },
    'confess.settings': c => {
        const b = c.b || {}, patch = {};
        if (b.confessChannelId !== undefined)
            patch.confessChannelId = b.confessChannelId ? channel(c.guild, b.confessChannelId) : null;
        for (const k of ['confessFilter', 'confessReplies'])
            if (b[k] !== undefined)
                patch[k] = b[k] === true;
        (0, playData_1.setPlaySettings)(c.guild.id, patch);
    },
    'confess.panel': async (c) => { await (0, playConfess_1.sendConfessPanel)(c.guild); return { message: '고민 쓰기 버튼을 올렸어요.' }; },
    'confess.delete': async (c) => ({ message: `익명 고민 #${await (0, playConfess_1.deleteConfession)(c.guild, c.b.id, c.userId, true)} 글을 지웠어요.` }),
    'confess.block': c => ({ message: c.b.on === true ? `#${(0, playConfess_1.blockConfessor)(c.guild.id, c.b.id, true)} 글쓴이를 막았어요.` : `#${(0, playConfess_1.blockConfessor)(c.guild.id, c.b.id, false)} 글쓴이를 풀었어요.` }),
    'confess.author': async (c) => {
        const r = (0, playConfess_1.confessAuthor)(c.guild.id, c.b.id, c.userId), p = await people(c.guild, [r.uid, ...r.replies.map(x => x.uid).filter(x => /^\d+$/.test(x))]);
        return { id: (0, playConfess_1.findConfession)(c.guild.id, c.b.id).id, author: { id: r.uid, ...p[r.uid] }, replies: r.replies.map(x => ({ name: x.name, id: x.uid, who: p[x.uid]?.name })) };
    },
};
