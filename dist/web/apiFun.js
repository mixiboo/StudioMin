"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.funActions = exports.funUserActions = void 0;
const discord_js_1 = require("discord.js");
const fun_1 = require("../services/fun");
const funGames_1 = require("../services/funGames");
const funWords_1 = require("../services/funWords");
const funViews_1 = require("../services/funViews");
const funBirthday_1 = require("../services/funBirthday");
const stamps_1 = require("../features/together/stamps");
const ID = /^\d{5,25}$/;
async function people(guild, ids) {
    const want = [...new Set(ids)].filter(i => ID.test(i) && !guild.members.cache.has(i)).slice(0, 100);
    if (want.length)
        await guild.members.fetch({ user: want }).catch(() => null);
    const out = {};
    for (const i of new Set(ids)) {
        const m = guild.members.cache.get(i);
        out[i] = { name: m?.displayName || guild.client.users.cache.get(i)?.username || '알 수 없는 멤버', avatar: m?.displayAvatarURL({ size: 64 }) };
    }
    return out;
}
function textChannel(guild, id) {
    const ch = guild.channels.cache.get(String(id || ''));
    if (!ch || (ch.type !== discord_js_1.ChannelType.GuildText && ch.type !== discord_js_1.ChannelType.GuildAnnouncement) || !('send' in ch))
        throw new Error('채팅 채널을 골라 주세요.');
    return { id: ch.id, guildId: guild.id, send: (o) => ch.send(o) };
}
async function meState(c) {
    const g = c.guild, s = (0, fun_1.funSettings)(g.id), u = (0, fun_1.funUser)(g.id, c.userId), board = (0, fun_1.pointBoard)(g.id, 20), games = (0, fun_1.gameBoard)(g.id, 10), bdays = (0, fun_1.upcomingBirthdays)(g.id, 60).slice(0, 30);
    const qlog = (0, fun_1.quizLog)(g.id).slice(0, 10), act = (0, funGames_1.activeGames)(g.id);
    const names = await people(g, [c.userId, ...board.map(x => x.id), ...games.map(x => x.id), ...bdays.map(x => x.id), ...qlog.map(x => x.winnerId || '').filter(Boolean), ...act.map(x => x.hostId)]);
    const today = (0, fun_1.kstDate)();
    return {
        settings: { checkinPoints: s.checkinPoints, streakBonus: s.streakBonus, streakBonusMax: s.streakBonusMax, gameReward: s.gameReward, gameDailyLimit: s.gameDailyLimit, gameChannels: s.gameChannels, quizReward: s.quizReward, birthdayChannelId: s.birthdayChannelId, birthdayHour: s.birthdayHour, birthdayPoints: s.birthdayPoints },
        me: { ...u, checkedIn: (0, fun_1.checkedInToday)(g.id, c.userId), rank: (0, fun_1.pointRank)(g.id, c.userId), today, days: stamps_1.store.get(g.id).days[c.userId]?.[today.slice(0, 7)] ?? [], rewardsToday: u.rewardDay === today ? u.rewardsToday || 0 : 0, hasRoles: (0, fun_1.shopItems)(g.id).filter(x => x.roleId && c.member?.roles.cache.has(x.roleId)).map(x => x.id) },
        board, games, birthdays: bdays, quizLog: qlog, active: act, people: names,
        shop: (0, fun_1.shopItems)(g.id).map(x => ({ ...x, roleName: x.roleId ? g.roles.cache.get(x.roleId)?.name ?? '(지워진 역할)' : null, roleColor: x.roleId ? g.roles.cache.get(x.roleId)?.hexColor ?? null : null, left: x.stock === null ? null : Math.max(0, x.stock - x.sold) })),
        gameNames: fun_1.GAME_NAMES, gameKinds: fun_1.GAME_KINDS, topics: funWords_1.CHOSUNG_TOPICS,
    };
}
async function adminState(c) {
    const g = c.guild, log = (0, fun_1.pointLog)(g.id, 40);
    return { settings: (0, fun_1.funSettings)(g.id), quizzes: (0, fun_1.quizList)(g.id), log, people: await people(g, log.map(x => x.userId)) };
}
exports.funUserActions = ['fun.me.info', 'fun.me.checkin', 'fun.me.buy', 'fun.me.title', 'fun.me.birthday', 'fun.me.give'];
exports.funActions = {
    'fun.me.info': meState,
    'fun.me.checkin': c => ({ message: (0, funViews_1.doCheckin)(c.guild.id, c.userId).replace(/\*\*|\\(?=[^\w\s])/g, '') }),
    'fun.me.buy': async (c) => {
        const m = c.member ?? await c.guild.members.fetch(c.userId).catch(() => null);
        if (!m)
            throw new Error('서버에서 내 정보를 찾지 못했어요.');
        return { message: (await (0, funViews_1.buyItem)(m, String(c.b.itemId || ''))).replace(/\*\*/g, '').replace(/\/상점 칭호 에서/, '여기 칭호 칸이나 /상점 칭호 에서') };
    },
    'fun.me.title': c => ({ title: (0, fun_1.setTitle)(c.guild.id, c.userId, c.b.title ? String(c.b.title) : null) }),
    'fun.me.birthday': c => {
        if (c.b.clear === true) {
            (0, fun_1.clearBirthday)(c.guild.id, c.userId);
            return { message: '생일을 지웠어요.' };
        }
        const b = (0, fun_1.setBirthday)(c.guild.id, c.userId, Number(c.b.month), Number(c.b.day));
        return { message: `생일을 ${Number(b.slice(0, 2))}월 ${Number(b.slice(3))}일로 등록했어요.` };
    },
    'fun.me.give': async (c) => {
        const to = String(c.b.userId || '');
        if (!ID.test(to))
            throw new Error('받을 멤버를 골라 주세요.');
        const m = await c.guild.members.fetch(to).catch(() => null);
        if (!m || m.user.bot)
            throw new Error('서버에서 그 멤버를 찾지 못했어요.');
        const r = (0, fun_1.transferPoints)(c.guild.id, c.userId, to, Number(c.b.amount));
        return { message: `${m.displayName}님에게 ${Number(c.b.amount).toLocaleString()}포인트를 보냈어요. 남은 포인트 ${r.from.toLocaleString()}` };
    },
    'fun.admin.info': adminState,
    'fun.settings': c => {
        const b = c.b || {}, patch = {};
        for (const k of ['checkinPoints', 'streakBonus', 'streakBonusMax', 'gameReward', 'gameDailyLimit', 'quizReward', 'quizSeconds', 'birthdayPoints', 'birthdayHour', 'birthdayMessage', 'gameChannels'])
            if (b[k] !== undefined)
                patch[k] = b[k];
        for (const k of ['birthdayChannelId', 'birthdayRoleId'])
            if (b[k] !== undefined) {
                const v = b[k] ? String(b[k]) : null;
                if (k === 'birthdayChannelId' && v)
                    textChannel(c.guild, v);
                if (k === 'birthdayRoleId' && v) {
                    const r = c.guild.roles.cache.get(v);
                    if (!r || r.managed || r.id === c.guild.id)
                        throw new Error('생일 역할을 다시 골라 주세요.');
                }
                patch[k] = v;
            }
        if (Array.isArray(patch.gameChannels))
            for (const id of patch.gameChannels)
                textChannel(c.guild, id);
        return (0, fun_1.setFunSettings)(c.guild.id, patch);
    },
    'fun.points.adjust': c => {
        const to = String(c.b.userId || '');
        if (!ID.test(to))
            throw new Error('멤버를 골라 주세요.');
        const n = Number(c.b.delta);
        if (!Number.isInteger(n) || n === 0)
            throw new Error('포인트는 0이 아닌 정수로 써 주세요.');
        const left = (0, fun_1.addPoints)(c.guild.id, to, n, `관리자 지급: ${String(c.b.reason || (n > 0 ? '지급' : '회수')).slice(0, 50)} (웹 대시보드)`);
        return { message: `${n > 0 ? '포인트를 줬어요' : '포인트를 뺐어요'}. 지금 ${left.toLocaleString()}포인트예요.` };
    },
    'fun.panel': async (c) => { const ch = textChannel(c.guild, c.b.channelId); await ch.send((0, funViews_1.panelMessage)(c.guild)); return { message: '출석 패널을 올렸어요.' }; },
    'fun.shop.add': c => {
        const roleId = c.b.roleId ? String(c.b.roleId) : null;
        if (roleId) {
            const r = c.guild.roles.cache.get(roleId), me = c.guild.members.me;
            if (!r || r.managed || r.id === c.guild.id)
                throw new Error('팔 역할을 다시 골라 주세요.');
            if (me && r.position >= me.roles.highest.position)
                throw new Error('봇 역할보다 높은 역할은 팔 수 없어요. 디스코드에서 봇 역할을 더 위로 올려 주세요.');
        }
        return (0, fun_1.addShopItem)(c.guild.id, { name: c.b.name, price: Number(c.b.price), roleId, title: c.b.title, desc: c.b.desc, stock: c.b.stock === '' || c.b.stock == null ? null : Number(c.b.stock) });
    },
    'fun.shop.remove': c => { (0, fun_1.removeShopItem)(c.guild.id, String(c.b.id || '')); },
    'fun.quiz.add': c => (0, fun_1.addQuiz)(c.guild.id, { question: c.b.question, answers: c.b.answers, reward: c.b.reward === '' || c.b.reward == null ? null : Number(c.b.reward), hint: c.b.hint }),
    'fun.quiz.remove': c => { (0, fun_1.removeQuiz)(c.guild.id, String(c.b.id || '')); },
    'fun.quiz.start': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId), s = (0, fun_1.funSettings)(c.guild.id), list = (0, fun_1.quizList)(c.guild.id);
        let q;
        if (c.b.question) {
            const answers = String(c.b.answers || '').split(',').map(a => a.trim()).filter(Boolean);
            if (!answers.length)
                throw new Error('정답을 써 주세요.');
            q = { question: String(c.b.question).slice(0, 300), answers, reward: null };
        }
        else {
            const found = c.b.id ? list.find(x => x.id === c.b.id) : list.length ? (0, funWords_1.pick)(list) : undefined;
            if (!found)
                throw new Error('낼 문제가 없어요. 문제를 먼저 등록해 주세요.');
            q = found;
        }
        const reward = c.b.reward !== undefined && c.b.reward !== '' ? Math.max(0, Math.min(1000000, Math.round(Number(c.b.reward)) || 0)) : q.reward ?? s.quizReward;
        await (0, funGames_1.startQuiz)(ch, c.userId, q, reward, s.quizSeconds);
        return { message: '퀴즈를 냈어요. 디스코드 채널에서 확인해 주세요.' };
    },
    'fun.game.start': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId);
        if (c.b.kind === 'word')
            await (0, funGames_1.startWordChain)(ch, c.userId);
        else if (c.b.kind === 'chosung')
            await (0, funGames_1.startChosung)(ch, c.userId, { topic: c.b.topic || null, rounds: Number(c.b.rounds) || 5 });
        else
            throw new Error('끝말잇기나 초성 퀴즈만 대시보드에서 시작할 수 있어요.');
        return { message: '게임을 시작했어요. 디스코드 채널에서 같이 해 보세요!' };
    },
    'fun.game.stop': async (c) => ({ message: await (0, funGames_1.stopGame)(String(c.b.channelId || ''), c.userId, true) }),
    'fun.birthday.run': async (c) => ({ message: `${await (0, funBirthday_1.runBirthdays)(c.guild, Date.now(), true)}명의 생일을 축하했어요.` }),
};
