import { ActionRowBuilder, UserSelectMenuBuilder } from 'discord.js';
import { clearBirthday, funSettings, funUser, gameAllowed, gameBoard, GAME_KINDS, GAME_NAMES, setBirthday, setFunSettings, shopItems, upcomingBirthdays } from '../../services/fun';
import { rpsStart, startBaseball, startChosung, startWordChain, stopGame } from '../../services/funGames';
import { panelMessage, profileEmbed, shopView, titleView } from '../../services/funViews';
import { leaderboard, levelInfo, rankOf, userXp } from '../../services/levels';
import { requestBond } from '../../services/playBonds';
import { confessPanel } from '../../services/playConfess';
import { activityBoard, minutesText } from '../../services/playActivity';
import { playSettings, setPlaySettings } from '../../services/playData';
import { progress, takeNews } from '../../services/playRun';
import { activityBoardEmbed, activityMessage, badgeMessage, bondListMessage, cardEditor, cardMessage, confessModal, missionEmbed, requestMessage } from '../../services/playViews';
import { isStaff } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { actorOf, answer, card, modal, panelId, pbtn, row, type PanelBody } from '../kit';

// src/features 밖에 있는 기능(생일, 고민함, 출석, 상점, 미니게임, 미션, 뱃지, 프로필, 커플·친구, 활동, 레벨)의 참여 패널이에요.
// 누른 답은 나만 보이게 보내요. 다 같이 하는 것(게임, 단짝 신청)만 채널에 올려요. 패널 글 자체는 바꾸지 않아요.

const n = (x: number) => x.toLocaleString('ko-KR'), md = (b: string) => `${Number(b.slice(0, 2))}월 ${Number(b.slice(3))}일`;
const medal = (k: number) => ['🥇', '🥈', '🥉'][k] ?? `**${k + 1}.**`;
/** 게임 채널을 정해 둔 서버에서는 패널을 올린 채널도 게임 채널에 더해요. 안 그러면 버튼을 눌러도 시작되지 않아요. */
export function openGames(guildId: string, channelId: string) {
    if (gameAllowed(guildId, channelId)) return;
    setFunSettings(guildId, { gameChannels: [...funSettings(guildId).gameChannels, channelId] }); return `<#${channelId}> 채널을 게임 채널에도 더했어요.`;
}
const game = (i: any) => ({ id: i.channelId as string, guildId: i.guildId as string, send: (o: any) => i.channel.send(o) });
const began = (name: string, fn: (i: any) => unknown) => (i: any) => answer(i, async () => { if (!i.channel) throw new Error('서버 채팅 채널에서만 할 수 있어요.'); await fn(i); return `${name} 시작했어요. 채팅으로 함께해 주세요.`; });
const pickMate = (type: 'couple' | 'friend') => (i: any) => answer(i, () => ({ content: type === 'couple' ? '커플을 맺고 싶은 분을 골라 주세요. 이 채널에 신청 글이 올라가요.' : '친구를 맺고 싶은 분을 골라 주세요. 이 채널에 신청 글이 올라가요.', components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(new UserSelectMenuBuilder().setCustomId(panelId('friends', `ask:${type}`)).setPlaceholder('멤버 고르기'))] }));

export const TABLE: Record<string, PanelBody> = {
    birthdays: {
        view: g => {
            const list = upcomingBirthdays(g.id, 60), s = funSettings(g.id);
            return { embeds: [card('pink', '🎂 다가오는 생일', [list.slice(0, 15).map(x => `${x.inDays ? `**${x.inDays}일 뒤**` : '🎉 **오늘**'} · <@${x.id}> ${md(x.birthday)}`).join('\n') || '두 달 안에 생일인 분이 아직 없어요.', list.length > 15 ? `-# 그 뒤로 ${list.length - 15}명이 더 있어요.` : '', `생일을 등록하면 여기에 나오고${s.birthdayChannelId ? `, 그날 <#${s.birthdayChannelId}>에서 축하해 드려요` : ' 모두가 볼 수 있어요'}.`].filter(Boolean).join('\n\n'))],
                components: withDashboard([row(pbtn('birthdays', 'add', '내 생일 등록하기', '🎂', 'blue'), pbtn('birthdays', 'off', '내 생일 지우기', '🧹'))], 'birthdays', g.id) };
        },
        press: {
            add: i => { const b = funUser(i.guildId, i.user.id).birthday; return i.showModal(modal(panelId('birthdays', 'save'), '내 생일 등록하기', [{ id: 'm', label: '월', max: 3, ph: '예: 3', value: b ? String(Number(b.slice(0, 2))) : undefined }, { id: 'd', label: '일', max: 3, ph: '예: 14', value: b ? String(Number(b.slice(3))) : undefined }])); },
            save: i => answer(i, () => {
                const num = (k: string) => { const t = String(i.fields.getTextInputValue(k)).trim().replace(/[월일]$/, ''); return /^\d{1,2}$/.test(t) ? Number(t) : NaN; }, m = num('m'), d = num('d'); if (!m || !d) throw new Error('월과 일을 3, 14처럼 숫자로 적어 주세요.');
                const b = setBirthday(i.guildId, i.user.id, m, d), s = funSettings(i.guildId); return `생일을 **${md(b)}**로 등록했어요.${s.birthdayChannelId ? ` 그날 ${s.birthdayHour}시에 <#${s.birthdayChannelId}>에서 축하해 드릴게요.` : ''}`;
            }),
            off: i => answer(i, () => clearBirthday(i.guildId, i.user.id) ? '생일을 지웠어요. 목록에서도 빠져요.' : '등록한 생일이 없어요.'),
        },
        home: { label: '생일 축하 글을 올릴 채널', get: id => funSettings(id).birthdayChannelId, set: (id, ch) => setFunSettings(id, { birthdayChannelId: ch || null }) },
    },
    confess: {
        view: g => { return { embeds: confessPanel(g).embeds, components: withDashboard([row(pbtn('confess', 'write', '고민 쓰기', '✏️', 'blue'))], 'confess', g.id, '대시보드에서 쓰기', '🌐') }; },
        press: { write: i => i.showModal(confessModal()) },
        home: { label: '고민이 올라갈 채널', get: id => playSettings(id).confessChannelId, set: (id, ch) => setPlaySettings(id, { confessChannelId: ch || null }) },
        // 고민이 올라갈 곳이 없으면 버튼을 눌러도 쓸 수 없어서, 처음 올린 채널로 함께 정해요.
        placed: (g, ch) => { if (playSettings(g.id).confessChannelId) return; setPlaySettings(g.id, { confessChannelId: ch }); return `고민도 <#${ch}> 채널에 올라가게 정했어요.`; },
    },
    friends: {
        view: g => ({ embeds: [card('pink', '💕 커플·친구', '마음이 맞는 분과 커플이나 친구를 맺어 보세요.\n며칠째인지 세어 드리고 기념일도 챙겨 드려요.')], components: withDashboard([row(pbtn('friends', 'couple', '커플 신청하기', '💕', 'blue'), pbtn('friends', 'friend', '친구 신청하기', '🤝', 'blue'), pbtn('friends', 'list', '내 단짝 보기', '📖'))], 'friends', g.id) }),
        press: {
            couple: pickMate('couple'), friend: pickMate('friend'), list: i => answer(i, () => bondListMessage(i.guild, i.user.id)),
            ask: (i, [type]) => answer(i, async () => {
                const to = String(i.values?.[0] ?? ''), m = await i.guild.members.fetch(to).catch(() => null); if (!m || m.user.bot) throw new Error('이 서버에 있는 멤버를 골라 주세요.');
                await i.channel.send(requestMessage(i.guild, requestBond(i.guildId, type === 'couple' ? 'couple' : 'friend', i.user.id, to))); return { content: '신청했어요. 상대가 버튼을 누르면 맺어져요.', components: [] };
            }),
        },
        home: { label: '기념일 축하 글을 올릴 채널', get: id => playSettings(id).bondChannelId, set: (id, ch) => setPlaySettings(id, { bondChannelId: ch || null }) },
    },
    points: { view: g => { const m = panelMessage(g); return { embeds: m.embeds, components: m.components }; } },
    shop: {
        view: g => {
            const list = shopItems(g.id);
            return { embeds: [card('info', '🛍️ 포인트 상점', `${list.slice(0, 15).map(it => `**${it.name}** · ${n(it.price)}포인트 · ${it.kind === 'role' ? `<@&${it.roleId}> 역할` : '칭호'}${it.stock !== null ? ` · ${Math.max(0, it.stock - it.sold)}개 남음` : ''}`).join('\n') || '아직 물건이 없어요. 곧 채워 둘게요.'}${list.length > 15 ? `\n-# ${list.length - 15}개가 더 있어요.` : ''}`)],
                components: withDashboard([row(pbtn('shop', 'open', '상점에서 사기', '🛍️', 'blue'), pbtn('shop', 'title', '칭호 바꾸기', '🏷️'), pbtn('shop', 'me', '내 포인트', '💰'))], 'shop', g.id) };
        },
        press: { open: i => answer(i, () => shopView(i.guild, i.user.id)), title: i => answer(i, () => titleView(i.guildId, i.user.id)), me: i => answer(i, () => profileEmbed(i.guild, i.user.id, i.member.displayName, i.member.displayAvatarURL?.())) },
    },
    games: {
        view: g => ({ embeds: [card('info', '🎮 미니게임', `버튼을 누르면 이 채널에서 바로 시작해요. 이기면 **${n(funSettings(g.id).gameReward)}포인트**를 받아요.\n\n✊ 가위바위보는 봇과 해요.\n⚾ 숫자야구는 혼자서 맞혀요.\n🔤 끝말잇기와 🔡 초성 퀴즈는 다 같이 해요.`)],
            components: withDashboard([row(pbtn('games', 'rps', '가위바위보', '✊', 'blue'), pbtn('games', 'ball', '숫자야구', '⚾', 'blue'), pbtn('games', 'word', '끝말잇기', '🔤', 'blue'), pbtn('games', 'cho', '초성 퀴즈', '🔡', 'blue')), row(pbtn('games', 'board', '전적 보기', '🏆'), pbtn('games', 'stop', '하던 게임 그만하기', '✋'))], 'games', g.id) }),
        press: {
            rps: i => answer(i, () => rpsStart(i.guildId, i.channelId, i.user.id), { public: true }),
            ball: began('숫자야구를', i => startBaseball(game(i), i.user.id)), word: began('끝말잇기를', i => startWordChain(game(i), i.user.id)), cho: began('초성 퀴즈를', i => startChosung(game(i), i.user.id)),
            stop: i => answer(i, () => stopGame(i.channelId, i.user.id, isStaff(actorOf(i).member, 'fun'))),
            board: i => answer(i, () => { const u = funUser(i.guildId, i.user.id); return card('info', '🏆 미니게임 전적', GAME_KINDS.map(k => `${GAME_NAMES[k]} **${u.wins[k] || 0}승**`).join(' · '), [['많이 이긴 사람', gameBoard(i.guildId, 5).map((x, k) => `${medal(k)} <@${x.id}> ${x.wins}승`).join('\n') || '아직 없어요.']]); }),
        },
        placed: (g, ch) => openGames(g.id, ch),
    },
    missions: {
        view: g => { const s = playSettings(g.id); return { embeds: [card('info', '🎯 주간 미션', `채팅, 음성방, 게임으로 미션을 깨면 포인트를 받아요. 모두 끝내면 **${n(s.missionBonus)}포인트**를 더 드려요.\n월요일 0시에 새 미션으로 바뀌어요.`)], components: withDashboard([row(pbtn('missions', 'me', '내 미션 보기', '🎯', 'blue'))], 'missions', g.id) }; },
        press: { me: i => answer(i, () => { progress(i.guildId, i.user.id); return { content: takeNews(i.guildId, i.user.id).join('\n'), embeds: [missionEmbed(i.guildId, i.user.id)], components: withDashboard([], 'missions', i.guildId) }; }) },
        home: { label: '미션과 뱃지 소식을 올릴 채널', get: id => playSettings(id).noticeChannelId, set: (id, ch) => setPlaySettings(id, { noticeChannelId: ch || null }) },
    },
    badges: {
        view: g => ({ embeds: [card('info', '🏅 뱃지', '서버에서 놀다 보면 뱃지가 하나씩 모여요. 지금 몇 개 모았는지, 다음에 무엇을 얻을 수 있는지 확인해 보세요.')], components: withDashboard([row(pbtn('badges', 'me', '내 뱃지 보기', '🏅', 'blue'))], 'badges', g.id) }),
        press: { me: i => answer(i, () => { progress(i.guildId, i.user.id); return { ...badgeMessage(i.guild, i.user.id, true), content: takeNews(i.guildId, i.user.id).join('\n') }; }) },
    },
    profile: {
        view: g => ({ embeds: [card('info', '🪪 프로필 카드', '레벨, 뱃지, 펫을 한 장에 담은 내 카드를 만들어 보세요. 배경과 한마디도 바꿀 수 있어요.')], components: withDashboard([row(pbtn('profile', 'me', '내 카드 보기', '🪪', 'blue'), pbtn('profile', 'edit', '카드 꾸미기', '🎨'), pbtn('profile', 'show', '채널에 자랑하기', '📣'))], 'profile', g.id) }),
        press: { me: i => answer(i, () => cardMessage(i.guild, i.user.id)), edit: i => answer(i, () => cardEditor(i.guildId, i.user.id)), show: i => answer(i, () => cardMessage(i.guild, i.user.id), { public: true }) },
    },
    activity: {
        every: 10,
        view: g => ({ embeds: [card('blue', '🎧 이번 주 음성방 순위', activityBoard(g.id).slice(0, 5).map((x, k) => `${medal(k)} <@${x.id}> · **${minutesText(x.minutes)}**`).join('\n') || '이번 주에는 아직 기록이 없어요. 음성방에서 함께 놀아 보세요.')], components: withDashboard([row(pbtn('activity', 'me', '내 활동 보기', '📊', 'blue'), pbtn('activity', 'board', '순위 더 보기', '🏆'))], 'activity', g.id) }),
        press: { me: i => answer(i, () => activityMessage(i.guild, i.user.id)), board: i => answer(i, () => activityBoardEmbed(i.guild)) },
    },
    levels: {
        every: 10,
        view: g => ({ embeds: [card('info', '⭐ 레벨', `채팅하고 음성방에서 놀면 경험치가 쌓여요.\n\n${leaderboard(g.id, 5).map((x, k) => `${medal(k)} <@${x.id}> · 레벨 **${x.level}**`).join('\n') || '아직 경험치를 얻은 분이 없어요.'}`)], components: withDashboard([row(pbtn('levels', 'me', '내 레벨 보기', '⭐', 'blue'), pbtn('levels', 'board', '순위 더 보기', '🏆'))], 'levels', g.id) }),
        press: {
            me: i => answer(i, () => { const xp = userXp(i.guildId, i.user.id), l = levelInfo(xp), r = rankOf(i.guildId, i.user.id); return card('info', `⭐ 레벨 ${l.level}`, `다음 레벨까지 **${n(l.needed - l.current)}** 경험치가 남았어요.${xp ? `\n지금 **${r.rank}위**예요. (${r.total}명 중)` : ''}\n모은 경험치는 **${n(xp)}**이에요.`); }),
            board: i => answer(i, () => card('info', '🏆 레벨 순위', leaderboard(i.guildId, 10).map((x, k) => `${medal(k)} <@${x.id}> · 레벨 **${x.level}** · ${n(x.xp)} 경험치`).join('\n') || '아직 없어요.')),
        },
    },
};
