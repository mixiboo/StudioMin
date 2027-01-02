"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TABLE = void 0;
exports.openGames = openGames;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const funGames_1 = require("../../services/funGames");
const funViews_1 = require("../../services/funViews");
const levels_1 = require("../../services/levels");
const playBonds_1 = require("../../services/playBonds");
const playConfess_1 = require("../../services/playConfess");
const playActivity_1 = require("../../services/playActivity");
const playData_1 = require("../../services/playData");
const playRun_1 = require("../../services/playRun");
const playViews_1 = require("../../services/playViews");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const n = (x) => x.toLocaleString('ko-KR'), md = (b) => `${Number(b.slice(0, 2))}월 ${Number(b.slice(3))}일`;
const medal = (k) => ['🥇', '🥈', '🥉'][k] ?? `**${k + 1}.**`;
function openGames(guildId, channelId) {
    if ((0, fun_1.gameAllowed)(guildId, channelId))
        return;
    (0, fun_1.setFunSettings)(guildId, { gameChannels: [...(0, fun_1.funSettings)(guildId).gameChannels, channelId] });
    return `<#${channelId}> 채널을 게임 채널에도 더했어요.`;
}
const game = (i) => ({ id: i.channelId, guildId: i.guildId, send: (o) => i.channel.send(o) });
const began = (name, fn) => (i) => (0, kit_1.answer)(i, async () => { if (!i.channel)
    throw new Error('서버 채팅 채널에서만 할 수 있어요.'); await fn(i); return `${name} 시작했어요. 채팅으로 함께해 주세요.`; });
const pickMate = (type) => (i) => (0, kit_1.answer)(i, () => ({ content: type === 'couple' ? '커플을 맺고 싶은 분을 골라 주세요. 이 채널에 신청 글이 올라가요.' : '친구를 맺고 싶은 분을 골라 주세요. 이 채널에 신청 글이 올라가요.', components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.UserSelectMenuBuilder().setCustomId((0, kit_1.panelId)('friends', `ask:${type}`)).setPlaceholder('멤버 고르기'))] }));
exports.TABLE = {
    birthdays: {
        view: g => {
            const list = (0, fun_1.upcomingBirthdays)(g.id, 60), s = (0, fun_1.funSettings)(g.id);
            return { embeds: [(0, kit_1.card)('pink', '🎂 다가오는 생일', [list.slice(0, 15).map(x => `${x.inDays ? `**${x.inDays}일 뒤**` : '🎉 **오늘**'} · <@${x.id}> ${md(x.birthday)}`).join('\n') || '두 달 안에 생일인 분이 아직 없어요.', list.length > 15 ? `-# 그 뒤로 ${list.length - 15}명이 더 있어요.` : '', `생일을 등록하면 여기에 나오고${s.birthdayChannelId ? `, 그날 <#${s.birthdayChannelId}>에서 축하해 드려요` : ' 모두가 볼 수 있어요'}.`].filter(Boolean).join('\n\n'))],
                components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('birthdays', 'add', '내 생일 등록하기', '🎂', 'blue'), (0, kit_1.pbtn)('birthdays', 'off', '내 생일 지우기', '🧹'))], 'birthdays', g.id) };
        },
        press: {
            add: i => { const b = (0, fun_1.funUser)(i.guildId, i.user.id).birthday; return i.showModal((0, kit_1.modal)((0, kit_1.panelId)('birthdays', 'save'), '내 생일 등록하기', [{ id: 'm', label: '월', max: 3, ph: '예: 3', value: b ? String(Number(b.slice(0, 2))) : undefined }, { id: 'd', label: '일', max: 3, ph: '예: 14', value: b ? String(Number(b.slice(3))) : undefined }])); },
            save: i => (0, kit_1.answer)(i, () => {
                const num = (k) => { const t = String(i.fields.getTextInputValue(k)).trim().replace(/[월일]$/, ''); return /^\d{1,2}$/.test(t) ? Number(t) : NaN; }, m = num('m'), d = num('d');
                if (!m || !d)
                    throw new Error('월과 일을 3, 14처럼 숫자로 적어 주세요.');
                const b = (0, fun_1.setBirthday)(i.guildId, i.user.id, m, d), s = (0, fun_1.funSettings)(i.guildId);
                return `생일을 **${md(b)}**로 등록했어요.${s.birthdayChannelId ? ` 그날 ${s.birthdayHour}시에 <#${s.birthdayChannelId}>에서 축하해 드릴게요.` : ''}`;
            }),
            off: i => (0, kit_1.answer)(i, () => (0, fun_1.clearBirthday)(i.guildId, i.user.id) ? '생일을 지웠어요. 목록에서도 빠져요.' : '등록한 생일이 없어요.'),
        },
        home: { label: '생일 축하 글을 올릴 채널', get: id => (0, fun_1.funSettings)(id).birthdayChannelId, set: (id, ch) => (0, fun_1.setFunSettings)(id, { birthdayChannelId: ch || null }) },
    },
    confess: {
        view: g => { return { embeds: (0, playConfess_1.confessPanel)(g).embeds, components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('confess', 'write', '고민 쓰기', '✏️', 'blue'))], 'confess', g.id, '대시보드에서 쓰기', '🌐') }; },
        press: { write: i => i.showModal((0, playViews_1.confessModal)()) },
        home: { label: '고민이 올라갈 채널', get: id => (0, playData_1.playSettings)(id).confessChannelId, set: (id, ch) => (0, playData_1.setPlaySettings)(id, { confessChannelId: ch || null }) },
        placed: (g, ch) => { if ((0, playData_1.playSettings)(g.id).confessChannelId)
            return; (0, playData_1.setPlaySettings)(g.id, { confessChannelId: ch }); return `고민도 <#${ch}> 채널에 올라가게 정했어요.`; },
    },
    friends: {
        view: g => ({ embeds: [(0, kit_1.card)('pink', '💕 커플·친구', '마음이 맞는 분과 커플이나 친구를 맺어 보세요.\n며칠째인지 세어 드리고 기념일도 챙겨 드려요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('friends', 'couple', '커플 신청하기', '💕', 'blue'), (0, kit_1.pbtn)('friends', 'friend', '친구 신청하기', '🤝', 'blue'), (0, kit_1.pbtn)('friends', 'list', '내 단짝 보기', '📖'))], 'friends', g.id) }),
        press: {
            couple: pickMate('couple'), friend: pickMate('friend'), list: i => (0, kit_1.answer)(i, () => (0, playViews_1.bondListMessage)(i.guild, i.user.id)),
            ask: (i, [type]) => (0, kit_1.answer)(i, async () => {
                const to = String(i.values?.[0] ?? ''), m = await i.guild.members.fetch(to).catch(() => null);
                if (!m || m.user.bot)
                    throw new Error('이 서버에 있는 멤버를 골라 주세요.');
                await i.channel.send((0, playViews_1.requestMessage)(i.guild, (0, playBonds_1.requestBond)(i.guildId, type === 'couple' ? 'couple' : 'friend', i.user.id, to)));
                return { content: '신청했어요. 상대가 버튼을 누르면 맺어져요.', components: [] };
            }),
        },
        home: { label: '기념일 축하 글을 올릴 채널', get: id => (0, playData_1.playSettings)(id).bondChannelId, set: (id, ch) => (0, playData_1.setPlaySettings)(id, { bondChannelId: ch || null }) },
    },
    points: { view: g => { const m = (0, funViews_1.panelMessage)(g); return { embeds: m.embeds, components: m.components }; } },
    shop: {
        view: g => {
            const list = (0, fun_1.shopItems)(g.id);
            return { embeds: [(0, kit_1.card)('info', '🛍️ 포인트 상점', `${list.slice(0, 15).map(it => `**${it.name}** · ${n(it.price)}포인트 · ${it.kind === 'role' ? `<@&${it.roleId}> 역할` : '칭호'}${it.stock !== null ? ` · ${Math.max(0, it.stock - it.sold)}개 남음` : ''}`).join('\n') || '아직 물건이 없어요. 곧 채워 둘게요.'}${list.length > 15 ? `\n-# ${list.length - 15}개가 더 있어요.` : ''}`)],
                components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('shop', 'open', '상점에서 사기', '🛍️', 'blue'), (0, kit_1.pbtn)('shop', 'title', '칭호 바꾸기', '🏷️'), (0, kit_1.pbtn)('shop', 'me', '내 포인트', '💰'))], 'shop', g.id) };
        },
        press: { open: i => (0, kit_1.answer)(i, () => (0, funViews_1.shopView)(i.guild, i.user.id)), title: i => (0, kit_1.answer)(i, () => (0, funViews_1.titleView)(i.guildId, i.user.id)), me: i => (0, kit_1.answer)(i, () => (0, funViews_1.profileEmbed)(i.guild, i.user.id, i.member.displayName, i.member.displayAvatarURL?.())) },
    },
    games: {
        view: g => ({ embeds: [(0, kit_1.card)('info', '🎮 미니게임', `버튼을 누르면 이 채널에서 바로 시작해요. 이기면 **${n((0, fun_1.funSettings)(g.id).gameReward)}포인트**를 받아요.\n\n✊ 가위바위보는 봇과 해요.\n⚾ 숫자야구는 혼자서 맞혀요.\n🔤 끝말잇기와 🔡 초성 퀴즈는 다 같이 해요.`)],
            components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('games', 'rps', '가위바위보', '✊', 'blue'), (0, kit_1.pbtn)('games', 'ball', '숫자야구', '⚾', 'blue'), (0, kit_1.pbtn)('games', 'word', '끝말잇기', '🔤', 'blue'), (0, kit_1.pbtn)('games', 'cho', '초성 퀴즈', '🔡', 'blue')), (0, kit_1.row)((0, kit_1.pbtn)('games', 'board', '전적 보기', '🏆'), (0, kit_1.pbtn)('games', 'stop', '하던 게임 그만하기', '✋'))], 'games', g.id) }),
        press: {
            rps: i => (0, kit_1.answer)(i, () => (0, funGames_1.rpsStart)(i.guildId, i.channelId, i.user.id), { public: true }),
            ball: began('숫자야구를', i => (0, funGames_1.startBaseball)(game(i), i.user.id)), word: began('끝말잇기를', i => (0, funGames_1.startWordChain)(game(i), i.user.id)), cho: began('초성 퀴즈를', i => (0, funGames_1.startChosung)(game(i), i.user.id)),
            stop: i => (0, kit_1.answer)(i, () => (0, funGames_1.stopGame)(i.channelId, i.user.id, (0, opsShared_1.isStaff)((0, kit_1.actorOf)(i).member, 'fun'))),
            board: i => (0, kit_1.answer)(i, () => { const u = (0, fun_1.funUser)(i.guildId, i.user.id); return (0, kit_1.card)('info', '🏆 미니게임 전적', fun_1.GAME_KINDS.map(k => `${fun_1.GAME_NAMES[k]} **${u.wins[k] || 0}승**`).join(' · '), [['많이 이긴 사람', (0, fun_1.gameBoard)(i.guildId, 5).map((x, k) => `${medal(k)} <@${x.id}> ${x.wins}승`).join('\n') || '아직 없어요.']]); }),
        },
        placed: (g, ch) => openGames(g.id, ch),
    },
    missions: {
        view: g => { const s = (0, playData_1.playSettings)(g.id); return { embeds: [(0, kit_1.card)('info', '🎯 주간 미션', `채팅, 음성방, 게임으로 미션을 깨면 포인트를 받아요. 모두 끝내면 **${n(s.missionBonus)}포인트**를 더 드려요.\n월요일 0시에 새 미션으로 바뀌어요.`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('missions', 'me', '내 미션 보기', '🎯', 'blue'))], 'missions', g.id) }; },
        press: { me: i => (0, kit_1.answer)(i, () => { (0, playRun_1.progress)(i.guildId, i.user.id); return { content: (0, playRun_1.takeNews)(i.guildId, i.user.id).join('\n'), embeds: [(0, playViews_1.missionEmbed)(i.guildId, i.user.id)], components: (0, dashboardLink_1.withDashboard)([], 'missions', i.guildId) }; }) },
        home: { label: '미션과 뱃지 소식을 올릴 채널', get: id => (0, playData_1.playSettings)(id).noticeChannelId, set: (id, ch) => (0, playData_1.setPlaySettings)(id, { noticeChannelId: ch || null }) },
    },
    badges: {
        view: g => ({ embeds: [(0, kit_1.card)('info', '🏅 뱃지', '서버에서 놀다 보면 뱃지가 하나씩 모여요. 지금 몇 개 모았는지, 다음에 무엇을 얻을 수 있는지 확인해 보세요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('badges', 'me', '내 뱃지 보기', '🏅', 'blue'))], 'badges', g.id) }),
        press: { me: i => (0, kit_1.answer)(i, () => { (0, playRun_1.progress)(i.guildId, i.user.id); return { ...(0, playViews_1.badgeMessage)(i.guild, i.user.id, true), content: (0, playRun_1.takeNews)(i.guildId, i.user.id).join('\n') }; }) },
    },
    profile: {
        view: g => ({ embeds: [(0, kit_1.card)('info', '🪪 프로필 카드', '레벨, 뱃지, 펫을 한 장에 담은 내 카드를 만들어 보세요. 배경과 한마디도 바꿀 수 있어요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('profile', 'me', '내 카드 보기', '🪪', 'blue'), (0, kit_1.pbtn)('profile', 'edit', '카드 꾸미기', '🎨'), (0, kit_1.pbtn)('profile', 'show', '채널에 자랑하기', '📣'))], 'profile', g.id) }),
        press: { me: i => (0, kit_1.answer)(i, () => (0, playViews_1.cardMessage)(i.guild, i.user.id)), edit: i => (0, kit_1.answer)(i, () => (0, playViews_1.cardEditor)(i.guildId, i.user.id)), show: i => (0, kit_1.answer)(i, () => (0, playViews_1.cardMessage)(i.guild, i.user.id), { public: true }) },
    },
    activity: {
        every: 10,
        view: g => ({ embeds: [(0, kit_1.card)('blue', '🎧 이번 주 음성방 순위', (0, playActivity_1.activityBoard)(g.id).slice(0, 5).map((x, k) => `${medal(k)} <@${x.id}> · **${(0, playActivity_1.minutesText)(x.minutes)}**`).join('\n') || '이번 주에는 아직 기록이 없어요. 음성방에서 함께 놀아 보세요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('activity', 'me', '내 활동 보기', '📊', 'blue'), (0, kit_1.pbtn)('activity', 'board', '순위 더 보기', '🏆'))], 'activity', g.id) }),
        press: { me: i => (0, kit_1.answer)(i, () => (0, playViews_1.activityMessage)(i.guild, i.user.id)), board: i => (0, kit_1.answer)(i, () => (0, playViews_1.activityBoardEmbed)(i.guild)) },
    },
    levels: {
        every: 10,
        view: g => ({ embeds: [(0, kit_1.card)('info', '⭐ 레벨', `채팅하고 음성방에서 놀면 경험치가 쌓여요.\n\n${(0, levels_1.leaderboard)(g.id, 5).map((x, k) => `${medal(k)} <@${x.id}> · 레벨 **${x.level}**`).join('\n') || '아직 경험치를 얻은 분이 없어요.'}`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('levels', 'me', '내 레벨 보기', '⭐', 'blue'), (0, kit_1.pbtn)('levels', 'board', '순위 더 보기', '🏆'))], 'levels', g.id) }),
        press: {
            me: i => (0, kit_1.answer)(i, () => { const xp = (0, levels_1.userXp)(i.guildId, i.user.id), l = (0, levels_1.levelInfo)(xp), r = (0, levels_1.rankOf)(i.guildId, i.user.id); return (0, kit_1.card)('info', `⭐ 레벨 ${l.level}`, `다음 레벨까지 **${n(l.needed - l.current)}** 경험치가 남았어요.${xp ? `\n지금 **${r.rank}위**예요. (${r.total}명 중)` : ''}\n모은 경험치는 **${n(xp)}**이에요.`); }),
            board: i => (0, kit_1.answer)(i, () => (0, kit_1.card)('info', '🏆 레벨 순위', (0, levels_1.leaderboard)(i.guildId, 10).map((x, k) => `${medal(k)} <@${x.id}> · 레벨 **${x.level}** · ${n(x.xp)} 경험치`).join('\n') || '아직 없어요.')),
        },
    },
};
