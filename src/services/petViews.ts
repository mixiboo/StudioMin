import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder, escapeMarkdown, type Guild, type Interaction, type RepliableInteraction, type TextChannel } from 'discord.js';
import { funUser } from './fun';
import { josa, playSettings } from './playData';
import { FOODS, SPECIES, STARTERS, firstCareExp, dexOf, petBoard, petOf, petsOf, renamePet, switchPet, teamOf, toggleTeam, type Food } from './playPets';
import { careText } from './playViews';
import { doAdopt, doFeed, doPlayPet, newsText, progress } from './playRun';
import { BOXES, DEX_REWARDS, EGG_PITY, GEAR, GEAR_SETS, GUILD_COST, GUILD_MAX, ITEMS, RARITY, SLOTS, TACTICS, TIERS, TRAITS, bossOf, gearSetText, gearStatText, guildLevel, nextTier, tierOf, type Slot, type Tactic } from './petCatalog';
import { clubOf, myFighter, powerOf, verb, wornSet, type Fighter, type FightResult } from './petBattle';
import { buyPetItem, energyOf, giftEgg, claimDex, enhanceGear, enhanceInfo, peekPets, peekPlayer, petSettings, priceOf, shopEntry, toggleGear, useItem } from './petData';
import { GAME_ENERGY, PVP_ENERGY, PVP_PAID, RAID_ENERGY, SAME_FOE, WAR_TRIES, currentRaid, duel, powerBoard, raidAttack, raidBoard, raidRanking, serverBoard, teamBoard, teamDuel, teamReady, TEAM_ENERGY, TEAM_EXP, TEAM_PAID, setGuard, trophyBoard, trophyRank, warAttack, warFoe, warOf } from './petArena';
import { answerRequest, clubBoard, clubView, createClub, donate, joinClub, kickMember, leaveClub, passLeader, setClubOpen } from './petClubs';
import { PET_GAMES, playPetGame, startPetGame, type GameView } from './petGames';
import { shareHouse, touchPanel } from './petRun';
import { ADV_ENERGY, BOSS_ENERGY, adventure, advBoard, advOf, canTrip, cancelTrip, checkRegion, claimTrips, clearedCount, craft, craftInfo, hereOf, isCleared, isOpen, sendTrip, setTripDm, stageFoe, starsIn, stageLevel, todayRegion, topStage, tripBonus, tripOf, tripSlots, type AdvResult } from './petAdventure';
import { MATS, RECIPES, REGIONS, REGION_IDS, STAGES, STAR_GIFTS, TRIPS } from './petWorld';
import { NOTE_MAX, houseBoard, houseDay, houseNews, houseOf, openHouse } from './petHouse';
import { actHouse, houseNames, houseScreen } from './petHouseViews';
import { renderRoom, type RoomInput } from './petRoom';
import { withDashboard } from '../utils/dashboardLink';

// 펫 키우기 전용 채널 패널과 pet:* 버튼 처리. 패널 버튼을 누르면 나만 보이는 화면이 열리고, 그 안에서 계속 이동해요.

const COLOR = 0x9b7fd4;
export type Rows = ActionRowBuilder<any>[];
export interface PetScreen { content?: string; embeds: EmbedBuilder[]; components: Rows; /** 있으면 showScreen이 방 그림을 그려서 붙여요. */ room?: RoomInput }
export const btn = (id: string, label: string, emoji?: string, style = ButtonStyle.Secondary, off = false) => { const b = new ButtonBuilder().setCustomId('pet:' + id).setLabel(label).setStyle(style).setDisabled(off); return emoji ? b.setEmoji(emoji) : b; };
export const row = (...b: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(b);
export const menu = (id: string, placeholder: string, options: { label: string; value: string; description?: string; emoji?: string; default?: boolean }[]) => new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId('pet:' + id).setPlaceholder(placeholder).addOptions(options.slice(0, 25)));
export const gauge = (n: number, max = 100) => { const f = Math.max(0, Math.min(10, Math.round(n / Math.max(1, max) * 10))); return '▰'.repeat(f) + '▱'.repeat(10 - f); };
export const md = (s: string) => escapeMarkdown(s);
export const num = (n: number) => n.toLocaleString('ko-KR');
export const when = (t: number) => `<t:${Math.floor(t / 1000)}:R>`;
export const medal = (i: number) => ['🥇', '🥈', '🥉'][i] || `**${i + 1}.**`;
/** 이름을 물어본 시각과, 서버에 없던 멤버 */
const asked = new Map<string, number>(), gone = new Set<string>();
/** 봇이 다시 켜진 뒤 아직 이름을 모르는 멤버를 불러와요. 화면이 늦지 않게 1초까지만 기다리고, 한 번 물어본 멤버는 10분 동안 다시 묻지 않아요. */
export async function learnNames(guild: Guild, ids: string[], now = Date.now()) {
    const key = (id: string) => `${guild.id}:${id}`, want = [...new Set(ids)].filter(id => /^\d{5,25}$/.test(id) && !guild.members.cache.has(id) && now - (asked.get(key(id)) ?? 0) > 600_000).slice(0, 100); if (!want.length) return;
    for (const id of want) asked.set(key(id), now);
    let timer: NodeJS.Timeout | undefined; const found = guild.members.fetch({ user: want }).then(() => { for (const id of want) if (!guild.members.cache.has(id)) gone.add(key(id)); }, () => {});
    await Promise.race([found, new Promise(r => { timer = setTimeout(r, 1000); })]); clearTimeout(timer);
}
/** 서버를 나간 멤버인지. 물어봤는데 없었던 멤버만 그렇게 봐요. */
export const hasLeft = (g: Guild, id: string) => gone.has(`${g.id}:${id}`) && !g.members.cache.has(id);
export const nameIn = (g: Guild, id: string) => g.members.cache.get(id)?.displayName || g.client.users.cache.get(id)?.username || '알 수 없는 멤버';
const serverName = (g: Guild, id: string) => g.client.guilds.cache.get(id)?.name || '다른 서버';
const signed = (n: number) => n > 0 ? `+${n}` : String(n);

export const PAGES = { home: ['내 펫·밥 주기', '🐾'], house: ['펫 집', '🏠'], dex: ['내 펫들·도감', '📖'], adv: ['모험', '🗺️'], trip: ['탐험 보내기', '🧭'], craft: ['만들기', '🔨'], games: ['미니게임', '🎮'], team: ['팀 대결', '🤝'], arena: ['유저 대결', '⚔️'], war: ['서버 대항전', '🌍'], raid: ['레이드', '🐲'], shop: ['상점', '🛍️'], bag: ['가방·장비', '🎒'], club: ['길드', '🏰'], rank: ['랭크', '🏆'] } as const;
export type PageId = keyof typeof PAGES;
const nav = (now: PageId) => menu('nav', '다른 메뉴로 가기', Object.entries(PAGES).map(([value, [label, emoji]]) => ({ value, label, emoji, default: value === now })));
export const screen = (guild: Guild, page: PageId, embeds: EmbedBuilder[], rows: Rows, content = ''): PetScreen => ({ content, embeds, components: [...(rows.length < 4 ? withDashboard(rows, 'pet', guild.id, '대시보드', '🌐') : rows), nav(page)] });

// ── 채널 패널(모두에게 보여요) ──
export function panelMessage(guild: Guild, now = Date.now()): PetScreen {
    const g = guild.id, raid = currentRaid(g, now), war = warOf(g), top = trophyBoard(g, 3), pets = petBoard(g, 3), homes = houseBoard(g, 3).filter(x => x.hearts), s = petSettings(g);
    const e = new EmbedBuilder().setColor(COLOR).setTitle('🐾 펫 키우기').setDescription('알을 데려와 밥을 주고, 미니게임으로 키워서 모험, 대결, 레이드에 나가 보세요!\n버튼을 누르면 **나만 보이는 화면**이 열려요.\n🎉 데려온 날은 경험치 **2배**, 매일 첫 돌봄은 **+100**! 채팅하고 음성방에서 놀아도 펫이 자라요.');
    if (raid) { const b = bossOf(raid.boss); e.addFields({ name: `${b.emoji} 레이드 진행 중: ${b.name} (레벨 ${raid.level})`, value: `${gauge(raid.hp, raid.max)} ${num(raid.hp)}/${num(raid.max)}\n${Object.keys(raid.hits).length}명 참가 · ${when(raid.endsAt)} 끝나요` }); }
    else e.addFields({ name: '🐲 레이드', value: s.raidAuto ? `매일 ${s.raidHour}시에 보스가 나타나요.` : '관리자가 보스를 부르면 시작해요.' });
    if (s.war) e.addFields({ name: '🌍 서버 대항전', value: war ? `우리 **${war.score[g]}** : **${war.score[warFoe(war, g)]}** ${md(serverName(guild, warFoe(war, g)))}\n${when(war.endsAt)} 끝나요` : '상대 서버를 찾고 있어요.' });
    e.addFields({ name: '🏆 랭크 1~3위', value: top.map((x, i) => `${medal(i)} ${x.emoji} **${md(x.pet)}** ${x.tierEmoji} ${x.trophy}`).join('\n') || '아직 기록이 없어요.', inline: true }, { name: '⭐ 레벨 1~3위', value: pets.map((x, i) => `${medal(i)} ${x.emoji} **${md(x.name)}** 레벨 ${x.level}`).join('\n') || '아직 펫이 없어요.', inline: true });
    if (homes.length) e.addFields({ name: '🏠 펫 집 1~3위', value: homes.map((x, i) => `${medal(i)} ${x.emoji} **${md(x.pet)}** 네 집 💗 ${num(x.hearts)}`).join('\n'), inline: true });
    const open = (p: PageId, label: string, style = ButtonStyle.Secondary) => btn(`open:${p}`, label, PAGES[p][1], style);
    return { content: '', embeds: [e], components: withDashboard([
        row(open('home', '내 펫·밥 주기', ButtonStyle.Primary), open('games', '미니게임', ButtonStyle.Success), open('rank', '랭크')),
        row(open('arena', '유저 대결', ButtonStyle.Danger), open('raid', '레이드', ButtonStyle.Danger), open('war', '서버 대항전', ButtonStyle.Danger)),
        row(open('shop', '상점'), open('bag', '가방·장비'), open('club', '길드'), open('dex', '펫들·도감'), open('team', '팀 대결')),
        row(open('house', '펫 집', ButtonStyle.Success), open('adv', '모험', ButtonStyle.Primary), open('trip', '탐험 보내기'), open('craft', '만들기')),
    ] as Rows, 'pet', g, '대시보드', '🌐') };
}

// ── 내 화면들 ──
function buffLine(g: string, u: string, now = Date.now()) { const b = Object.entries(peekPlayer(g, u).buffs).filter(([, x]) => x!.until > now); const n: Record<string, string> = { atk: '🔥 공격', def: '🧱 방어', hp: '💗 체력', crit: '🍀 치명타', exp: '📚 경험치', shield: '🔰 보호막' }; return b.map(([k, x]) => `${n[k]}${k === 'shield' ? '' : ` +${Math.round(x!.power * 100)}%`} (${when(x!.until)} 끝)`).join('\n'); }
function energyLine(g: string, u: string) { const e = energyOf(g, u); return `⚡ 기력 **${e.value}/${e.max}**${e.nextAt ? ` (다음 1은 ${when(e.nextAt)})` : ''}`; }
const statLine = (f: Fighter) => `체력 **${num(f.hp)}** · 공격 **${f.atk}** · 방어 **${f.def}** · 속도 **${f.spd}** · 치명타 **${Math.round(f.crit * 100)}%**`;
/** 펫이 없으면 입양 화면을 보여 줘요. */
export function adoptScreen(guild: Guild, page: PageId): PetScreen {
    return screen(guild, page, [new EmbedBuilder().setColor(COLOR).setTitle('🥚 어떤 펫을 데려올까요?').setDescription('무료로 한 마리를 데려와요. 알로 시작해서 레벨 3에 태어나고, 그때부터 대결에 나갈 수 있어요.\n🎉 데려온 날은 경험치가 **2배**예요. 한 번만 놀아 줘도 알이 깨져요!\n\n' + STARTERS.map(([k, s]) => `${s.adult} **${s.name}** · ${TRAITS[k].type} · 필살기 '${TRAITS[k].skill}'`).join('\n'))],
        [menu('adopt', '펫 고르기', STARTERS.map(([value, s]) => ({ value, label: s.name, emoji: s.adult, description: `${TRAITS[value].type} · 필살기 '${TRAITS[value].skill}'` })))]);
}
export function homeScreen(guild: Guild, uid: string, content = ''): PetScreen {
    const g = guild.id, p = petOf(g, uid); if (!p) return adoptScreen(guild, 'home');
    const f = myFighter(g, uid)!, me = peekPlayer(g, uid), t = tierOf(me.trophy), club = clubOf(g, uid), s = playSettings(g), wait = p.playAt - Date.now(), buffs = buffLine(g, uid), news = houseNews(g, uid), fresh = [news.hearts ? `하트 ${num(news.hearts)}개` : '', news.notes ? `방명록 ${news.notes}개` : '', news.gifts.length ? `선물 ${news.gifts.length}개` : ''].filter(Boolean).join(' · ');
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`${p.crown ? p.crown + ' ' : ''}${p.emoji} ${md(p.name)} · 레벨 ${p.level}`).setDescription(`${p.stageName} ${p.speciesName} (${TRAITS[p.species].type}) · **${p.mood}**\n${energyLine(g, uid)} · 💰 **${num(funUser(g, uid).points)}**포인트`)
        .addFields({ name: '⭐ 경험치', value: `${gauge(p.current, p.needed)} ${p.current}/${p.needed}` }, { name: '🥣 배부름', value: `${gauge(p.full)} ${p.full}%`, inline: true }, { name: '💛 기분', value: `${gauge(p.happy)} ${p.happy}%`, inline: true },
            { name: `💪 전투력 ${num(powerOf(f))}`, value: statLine(f) }, { name: '🏆 랭크', value: `${t.emoji} ${t.name} ${me.trophy} · ${me.wins}승 ${me.losses}패`, inline: true }, { name: '🏰 길드', value: club ? `${club.emoji} ${md(club.name)} 레벨 ${guildLevel(club.exp).level}` : '없어요', inline: true });
    if (buffs) e.addFields({ name: '✨ 켜진 부스터', value: buffs });
    if (fresh) e.addFields({ name: '🏠 펫 집에 새 소식이 있어요', value: fresh });
    e.setFooter({ text: `하루 첫 돌봄은 경험치 +${firstCareExp(g, uid)} · 채팅, 음성방, 출석, 게임을 해도 펫이 자라요 · 배부름이 15% 아래면 공격이 약해져요` });
    return screen(guild, 'home', [e], [
        row(...(Object.keys(FOODS) as Food[]).map(k => btn(`feed:${k}`, `${FOODS[k].name} ${num(s[FOODS[k].price])}P`, FOODS[k].emoji, ButtonStyle.Success, p.full >= 95)), btn('play', wait > 0 ? '쉬는 중' : '놀아주기', '🧶', ButtonStyle.Primary, wait > 0), btn('rename', '이름', '✏️')),
        row(btn('go:games', '미니게임으로 레벨업', '🎮'), btn('go:arena', '대결', '⚔️'), btn('go:raid', '레이드', '🐲'), btn('go:adv', '모험', '🗺️'), btn('go:dex', '펫들·도감', '📖')),
        row(btn('go:house', fresh ? '펫 집 (새 소식)' : '펫 집 꾸미기', '🏠', fresh ? ButtonStyle.Success : ButtonStyle.Secondary)),
    ], content);
}
const tacticHelp = '⚔️ 돌격은 💨 기습을, 💨 기습은 🛡️ 방어를, 🛡️ 방어는 ⚔️ 돌격을 이겨요. 이기면 피해가 20% 늘어요. 펫의 컨디션은 대결마다 조금씩 달라요.';
const tacticRow = (id: (t: Tactic) => string, off = false) => row(...(Object.keys(TACTICS) as Tactic[]).map(t => btn(id(t), TACTICS[t].name, TACTICS[t].emoji, ButtonStyle.Danger, off)));
function fightEmbed(title: string, me: Fighter, you: Fighter, r: FightResult, ts: [Tactic, Tactic], tail: string) {
    const f = [me, you], lines = r.turns.map(t => `${f[t.by].emoji} **${md(f[t.by].name)}** ${verb(t, f[t.by].skill)}${t.dmg ? ` **${t.dmg}**` : ''}`);
    const log = lines.length > 9 ? [...lines.slice(0, 3), `… ${lines.length - 8}번 더 주고받고 …`, ...lines.slice(-5)] : lines;
    return new EmbedBuilder().setColor(r.win ? 0x8fd19e : 0xe07a7a).setTitle(title)
        .setDescription(`${me.emoji} **${md(me.name)}** ${TACTICS[ts[0]].emoji}${r.edge === 0 ? ' 전술 우위!' : ''}\n${gauge(r.hp[0], r.max[0])} ${num(r.hp[0])}/${num(r.max[0])}\n${you.emoji} **${md(you.name)}** ${TACTICS[ts[1]].emoji}${r.edge === 1 ? ' 전술 우위!' : ''}\n${gauge(r.hp[1], r.max[1])} ${num(r.hp[1])}/${num(r.max[1])}\n\n${log.join('\n')}\n\n${tail}`.slice(0, 4000));
}
export function arenaScreen(guild: Guild, uid: string, foe = 'r', first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id, p = petOf(g, uid); if (!p) return adoptScreen(guild, 'arena');
    const me = peekPlayer(g, uid), t = tierOf(me.trophy), n = nextTier(me.trophy), rank = trophyRank(g, uid);
    const e = new EmbedBuilder().setColor(COLOR).setTitle('⚔️ 유저 대결 (랭크전)').setDescription(`${t.emoji} **${t.name}** · 트로피 **${me.trophy}**${rank ? ` · 서버 ${rank}위` : ''}${n ? `\n${n.name}까지 ${n.min - me.trophy}` : ''}\n${me.wins}승 ${me.losses}패 · 지금 ${me.streak}연승 (최고 ${me.best})\n${energyLine(g, uid)}\n\n상대: **${foe === 'r' ? '비슷한 실력의 멤버를 자동으로' : `<@${foe}>`}**\n전술을 누르면 바로 싸워요(기력 ${PVP_ENERGY}). ${tacticHelp}`)
        .setFooter({ text: `상대가 자리에 없어도 겨룰 수 있어요 · 승리 포인트는 하루 ${PVP_PAID}번, 같은 상대는 하루 ${SAME_FOE}번까지 랭크에 반영돼요` });
    if (me.log.length) e.addFields({ name: '최근 대결', value: me.log.slice(0, 5).map(l => `${l.win ? '✅' : '❌'} ${l.kind === 'war' ? '🌍 대항전' : l.attack ? '⚔️ 도전' : '🛡️ 방어'} · ${md(l.foePet)}${l.foe ? ` (<@${l.foe}>)` : ''}${l.kind === 'rank' ? ` ${signed(l.delta)}` : ''} ${when(l.at)}`).join('\n') });
    const egg = p.level < 3; if (egg) e.addFields({ name: '🥚 아직 알이에요', value: '레벨 3이 되면 대결할 수 있어요. 미니게임이 가장 빨라요!' });
    return screen(guild, 'arena', first ? [first, e] : [e], [tacticRow(k => `duel:${k}:${foe}`, egg),
        new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(new UserSelectMenuBuilder().setCustomId('pet:foe').setPlaceholder('도전할 멤버를 직접 고르기')),
        menu('guard', '도전받았을 때 쓸 방어 전술', (Object.keys(TACTICS) as Tactic[]).map(k => ({ value: k, label: `방어 전술: ${TACTICS[k].name}`, emoji: TACTICS[k].emoji, default: me.guard === k })))], content);
}
export function raidScreen(guild: Guild, uid: string, first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id, r = currentRaid(g), s = petSettings(g), last = peekPets(g).raidLog[0], e = new EmbedBuilder().setColor(0xe07a7a);
    if (!r) {
        e.setTitle('🐲 레이드').setDescription(`지금은 보스가 없어요.\n${s.raidAuto && s.channelId ? `매일 **${s.raidHour}시**에 나타나요.` : '관리자가 /펫관리 레이드 나 대시보드에서 부를 수 있어요.'}`);
        if (last) e.addFields({ name: '지난 레이드', value: `${bossOf(last.boss).emoji} ${bossOf(last.boss).name} 레벨 ${last.level} · ${last.killed ? '성공' : '실패'} · ${last.people}명 참가${last.top ? ` · 1등 <@${last.top}>` : ''}` });
        return screen(guild, 'raid', first ? [first, e] : [e], [row(btn('go:raid', '새로 고침', '🔄'))], content);
    }
    const b = bossOf(r.boss), l = raidRanking(r), mine = r.hits[uid], i = l.findIndex(x => x.id === uid);
    e.setTitle(`${b.emoji} ${b.name} (레벨 ${r.level})`).setDescription(`${b.desc}\n**체력** ${gauge(r.hp, r.max)} ${num(r.hp)}/${num(r.max)}\n${when(r.endsAt)} 돌아가요 · ${l.length}명 참가\n${energyLine(g, uid)}\n\n전술을 누르면 도전해요(기력 ${RAID_ENERGY}, 5분마다). 보스마다 약한 전술이 하나 있고, 맞히면 피해가 30% 늘어요. 설명이 힌트예요!`)
        .setFooter({ text: '쓰러뜨리면 참가한 모두가 포인트·경험치·은빛 상자를 받고, 1등은 황금 상자를 받아요.' });
    if (l.length) e.addFields({ name: '피해 순위', value: l.slice(0, 5).map((x, n) => `${medal(n)} <@${x.id}> ${num(x.dmg)} (${x.n}번)`).join('\n') + (mine && i >= 5 ? `\n나: ${i + 1}위 ${num(mine.dmg)}` : '') });
    return screen(guild, 'raid', first ? [first, e] : [e], [tacticRow(t => `raid:${t}`), row(btn('go:raid', '새로 고침', '🔄'))], content);
}
export function warScreen(guild: Guild, uid: string, first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id, s = petSettings(g), w = warOf(g), rec = peekPets(g).war, e = new EmbedBuilder().setColor(0x7fa8e8).setTitle('🌍 서버 대항전'), record = `우리 서버 기록: ${rec.wins}승 ${rec.draws}무 ${rec.losses}패`;
    if (!s.war) e.setDescription('우리 서버는 아직 대항전에 참가하지 않아요.\n관리자가 **/펫관리 대항전** 이나 대시보드에서 켜면, 똑같이 켠 다른 서버와 자동으로 만나요.');
    else if (!w) e.setDescription(`상대 서버를 찾고 있어요. 참가를 켠 다른 서버가 있으면 자동으로 시작하고 채널에 알려 드려요.\n${record}`);
    else {
        const f = warFoe(w, g), mine = w.attacks[`${g}:${uid}`]?.n || 0, off = mine >= WAR_TRIES || w.count[g] >= w.limit;
        e.setDescription(`**${md(guild.name)}** 대 **${md(serverName(guild, f))}**\n# ${w.score[g]} : ${w.score[f]}\n우리 ${w.count[g]}/${w.limit}번 · 상대 ${w.count[f]}/${w.limit}번 대결했어요.\n${when(w.endsAt)} 끝나요 · 내 남은 기회 **${WAR_TRIES - mine}번** (기력은 안 써요)\n${record}\n\n전술을 누르면 상대 서버의 비슷한 펫과 겨뤄요. ${tacticHelp}`);
        return screen(guild, 'war', first ? [first, e] : [e], [tacticRow(t => `war:${t}`, off)], content);
    }
    return screen(guild, 'war', [e], [row(btn('go:war', '새로 고침', '🔄'))], content);
}
export function gamesScreen(guild: Guild, uid: string): PetScreen {
    if (!petOf(guild.id, uid)) return adoptScreen(guild, 'games');
    return screen(guild, 'games', [new EmbedBuilder().setColor(0x8fd19e).setTitle('🎮 훈련 미니게임').setDescription(`한 판에 기력 ${GAME_ENERGY}을 쓰고 경험치를 12~45 받아요. 만점이면 가끔 부스터도 나와요!\n${energyLine(guild.id, uid)}\n\n${Object.values(PET_GAMES).map(x => `${x.emoji} **${x.name}** ${x.desc}`).join('\n')}`)],
        [row(...Object.entries(PET_GAMES).map(([k, x]) => btn(`game:${k}`, x.name, x.emoji, ButtonStyle.Success)))]);
}
function gameScreen(guild: Guild, uid: string, v: GameView): PetScreen {
    const e = new EmbedBuilder().setColor(0x8fd19e).setTitle(v.title).setDescription(v.done ? `${v.text}\n${v.care ? careText(v.care, '') : ''}${newsText(guild.id, uid)}\n\n${energyLine(guild.id, uid)}` : v.text);
    if (v.done) return screen(guild, 'games', [e], [row(btn(`game:${v.kind}`, '한 판 더', PET_GAMES[v.kind].emoji, ButtonStyle.Success), btn('go:games', '다른 게임', '🎮'), btn('go:home', '내 펫', '🐾'))]);
    const rows: Rows = []; for (let i = 0; i < v.buttons.length; i += v.cols) rows.push(row(...v.buttons.slice(i, i + v.cols).map(b => btn(`g:${v.token}:${b.v}`, b.label, undefined, b.style === 'main' ? ButtonStyle.Primary : ButtonStyle.Secondary, b.off))));
    return { content: '', embeds: [e], components: rows };
}
export function shopScreen(guild: Guild, uid: string, sel?: string, content = ''): PetScreen {
    const g = guild.id, pts = funUser(g, uid).points, own = peekPlayer(g, uid), items = Object.entries(ITEMS).filter(([, x]) => x.price !== null), gear = Object.entries(GEAR).filter(([, x]) => x.price !== null);
    const e = new EmbedBuilder().setColor(0xf3cf8a).setTitle('🛍️ 펫 상점'), rows: Rows = [
        menu('sitem', '부스터·아이템 고르기', items.map(([value, x]) => ({ value, label: `${x.name} · ${num(priceOf(g, x.price!))}P`, emoji: x.emoji, description: `${x.desc} (${own.items[value] || 0}개 있어요)`.slice(0, 100), default: value === sel }))),
        menu('sgear', '장비 고르기', gear.map(([value, x]) => ({ value, label: `${x.name} · ${num(priceOf(g, x.price!))}P`, emoji: SLOTS[x.slot].emoji, description: `${RARITY[x.rarity].name} · 레벨 ${x.level} · ${gearStatText(x)}${value in own.gear ? ' · 가지고 있어요' : ''}`.slice(0, 100), default: value === sel }))),
    ];
    if (sel) {
        const s = shopEntry(sel), price = priceOf(g, s.price ?? 0), has = s.kind === 'gear' && sel in own.gear;
        e.setDescription(`${s.kind === 'item' ? `${ITEMS[sel].emoji} **${s.name}**\n${ITEMS[sel].desc}` : `${RARITY[GEAR[sel].rarity].emoji} **${s.name}** (${RARITY[GEAR[sel].rarity].name} ${SLOTS[GEAR[sel].slot].name})\n${gearStatText(GEAR[sel])} · 레벨 ${GEAR[sel].level}부터`}\n\n값 **${num(price)}**포인트 · 지금 **${num(pts)}**포인트가 있어요.`);
        rows.push(row(...(s.kind === 'item' ? [1, 5] : [1]).map(n => btn(`buy:${sel}:${n}`, has ? '이미 있어요' : `${n > 1 ? `${n}개 ` : ''}사기 (${num(price * n)}P)`, '🛒', ButtonStyle.Success, has || pts < price * n)), btn('go:bag', '가방 보기', '🎒')));
    } else { e.setDescription(`지금 **${num(pts)}**포인트가 있어요. 사고 싶은 것을 골라 주세요.\n\n⚡ 부스터는 가방에서 쓰면 1시간 동안 켜져요.\n🟡 전설 장비는 상점에 없어요. 황금 상자에서 나오거나 모험 재료로 만들 수 있어요.`); rows.push(row(btn('go:bag', '가방 보기', '🎒'))); }
    return screen(guild, 'shop', [e], rows, content);
}
export function bagScreen(guild: Guild, uid: string, sel?: string, content = ''): PetScreen {
    const g = guild.id, p = peekPlayer(g, uid), items = Object.entries(p.items).filter(([id, n]) => n > 0 && ITEMS[id]), on = new Set(Object.values(p.equip)), buffs = buffLine(g, uid), set = wornSet(p.equip, petOf(g, uid)?.level ?? 0);
    // 고르기 목록은 25개까지라서, 낀 장비와 레벨 높은 장비를 먼저 보여 줘요.
    const gear = Object.entries(p.gear).filter(([id]) => GEAR[id]).sort(([a], [b]) => Number(on.has(b)) - Number(on.has(a)) || GEAR[b].level - GEAR[a].level);
    const e = new EmbedBuilder().setColor(0xf3cf8a).setTitle('🎒 가방·장비').addFields({ name: '낀 장비', value: (Object.keys(SLOTS) as Slot[]).map(s => { const id = p.equip[s]; return `${SLOTS[s].emoji} ${SLOTS[s].name}: ${id ? `${RARITY[GEAR[id].rarity].emoji} **${GEAR[id].name} +${p.gear[id]}** (${gearStatText(GEAR[id], p.gear[id])})` : '없어요'}`; }).join('\n') + (set ? `\n✨ **${GEAR_SETS[set].name}** 효과: ${gearSetText(set)}` : '') },
        { name: '아이템', value: items.map(([id, n]) => `${ITEMS[id].emoji} ${ITEMS[id].name} ${n}개`).join(' · ') || '비어 있어요. 상점에서 사거나 미니게임과 레이드에서 얻어요.' });
    if (buffs) e.addFields({ name: '✨ 켜진 부스터', value: buffs });
    const rows: Rows = [];
    if (items.length) rows.push(menu('use', '아이템 쓰기', items.map(([value, n]) => ({ value, label: `${ITEMS[value].name} (${n}개)`, emoji: ITEMS[value].emoji, description: ITEMS[value].desc.slice(0, 100) }))));
    if (gear.length) rows.push(menu('gear', '장비 고르기 (끼우기·빼기·강화)', gear.map(([value, plus]) => ({ value, label: `${GEAR[value].name} +${plus}${on.has(value) ? ' (끼는 중)' : ''}`, emoji: RARITY[GEAR[value].rarity].emoji, description: gearStatText(GEAR[value], plus).slice(0, 100), default: value === sel }))));
    if (sel && sel in p.gear) {
        const i = enhanceInfo(g, uid, sel);
        e.addFields({ name: `🔨 ${i.name} +${i.plus}`, value: i.max ? '끝까지 강화했어요!' : `다음 단계: ${gearStatText(GEAR[sel], i.plus + 1)}\n성공 확률 **${Math.round(i.rate * 100)}%** · **${num(i.cost)}**포인트 · 실패해도 단계는 내려가지 않아요.` });
        rows.push(row(btn(`equip:${sel}`, on.has(sel) ? '빼기' : '끼우기', '🦺', ButtonStyle.Primary), btn(`enh:${sel}`, i.max ? '강화 끝' : `강화 (${num(i.cost)}P)`, '🔨', ButtonStyle.Success, i.max || funUser(g, uid).points < i.cost), btn('go:shop', '상점', '🛍️')));
    } else rows.push(row(btn('go:shop', '상점 가기', '🛍️')));
    const total = (b: 'silver' | 'gold') => BOXES[b].reduce((a, [, w]) => a + w, 0), pct = (b: 'silver' | 'gold', r: number) => Math.round(BOXES[b].filter(([id]) => GEAR[id]?.rarity === r).reduce((a, [, w]) => a + w, 0) / total(b) * 100);
    if (items.some(([id]) => ITEMS[id].box)) e.setFooter({ text: `상자 확률 · 은빛: 일반 ${pct('silver', 0)}% 희귀 ${pct('silver', 1)}% 영웅 ${pct('silver', 2)}% · 황금: 희귀 ${pct('gold', 1)}% 영웅 ${pct('gold', 2)}% 전설 ${pct('gold', 3)}% · 나머지는 아이템` });
    return screen(guild, 'bag', [e], rows, content);
}
export function clubScreen(guild: Guild, uid: string, sel?: string, content = ''): PetScreen {
    const g = guild.id, c = clubOf(g, uid), e = new EmbedBuilder().setColor(0xb58fe0);
    if (!c) {
        const l = clubBoard(g, 25); e.setTitle('🏰 펫 길드').setDescription(`길드에 들어가면 길드 레벨마다 펫의 공격·방어·체력이 1%씩 올라요(최대 10%).\n대결, 레이드, 미니게임을 하거나 포인트를 기부하면 길드가 자라요.\n\n${l.slice(0, 10).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.name)}** 레벨 ${x.level} · ${x.count}/${x.max}명 · ${x.open ? '바로 가입' : '승인 필요'}`).join('\n') || '아직 길드가 없어요. 첫 길드를 만들어 보세요!'}`);
        const rows: Rows = []; if (l.length) rows.push(menu('cjoin', '들어갈 길드 고르기', l.map(x => ({ value: x.id, label: x.name, emoji: x.emoji, description: `레벨 ${x.level} · ${x.count}/${x.max}명 · ${x.open ? '바로 가입' : '승인 필요'}` }))));
        rows.push(row(btn('cnew', `길드 만들기 (${num(GUILD_COST)}P)`, '🏰', ButtonStyle.Primary)));
        return screen(guild, 'club', [e], rows, content);
    }
    const v = clubView(c), boss = c.leader === uid, members = [...c.members].sort((a, b) => (c.contrib[b] || 0) - (c.contrib[a] || 0));
    e.setTitle(`${c.emoji} ${md(c.name)} · 레벨 ${v.level}`).setDescription(`${v.needed ? `${gauge(v.current, v.needed)} ${num(v.current)}/${num(v.needed)}` : '최고 레벨이에요!'}\n길드원 펫 능력치 **+${v.level}%** · ${v.count}/${GUILD_MAX}명 · ${c.open ? '바로 가입' : '승인 필요'}\n지금 **${num(funUser(g, uid).points)}**포인트가 있어요. 10포인트를 기부하면 길드 경험치가 1 올라요.`)
        .addFields({ name: '길드원 (기여도)', value: members.map(u => `${u === c.leader ? '👑' : '·'} <@${u}> ${num(c.contrib[u] || 0)}`).join('\n').slice(0, 1024) });
    const rows: Rows = [row(btn('cgive:100', '100P 기부', '💰', ButtonStyle.Success), btn('cgive:1000', '1,000P 기부', '💰', ButtonStyle.Success), ...(boss ? [btn('copen', c.open ? '승인받게 바꾸기' : '바로 가입으로', '🚪')] : []), btn(sel === 'leave' ? 'cleave' : 'cask', sel === 'leave' ? '정말 나가기' : '나가기', '👋', sel === 'leave' ? ButtonStyle.Danger : ButtonStyle.Secondary))];
    if (boss && c.requests.length) rows.push(menu('creq', `가입 신청 ${c.requests.length}개 받기`, c.requests.flatMap(u => [{ value: `y:${u}`, label: `${nameIn(guild, u)}님 받기`.slice(0, 100), emoji: '✅' }, { value: `n:${u}`, label: `${nameIn(guild, u)}님 거절`.slice(0, 100), emoji: '❌' }])));
    const others = members.filter(u => u !== uid);
    if (boss && others.length) { if (sel && others.includes(sel)) rows.push(row(btn(`cpass:${sel}`, `${nameIn(guild, sel).slice(0, 30)}님께 길드장 넘기기`, '👑'), btn(`ckick:${sel}`, '내보내기', '🚫', ButtonStyle.Danger))); else rows.push(menu('cmem', '길드원 관리', others.map(u => ({ value: u, label: nameIn(guild, u).slice(0, 100) })))); }
    return screen(guild, 'club', [e], rows, content);
}
const RANKS = { trophy: ['랭크전', '🏆'], level: ['레벨', '⭐'], adv: ['모험', '🗺️'], power: ['전투력', '💪'], raid: ['레이드', '🐲'], house: ['펫 집', '🏠'], club: ['길드', '🏰'], server: ['서버', '🌍'] } as const;
const RARITY_COLOR = [0xbdbdbd, 0x7fa8e8, 0xb58fe0, 0xf3cf8a];
export function dexScreen(guild: Guild, uid: string, sel?: string, content = ''): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'dex');
    if (giftEgg(g, uid)) content = [content, '🎁 첫 **펫 알**을 선물로 드렸어요! 아래 버튼으로 열어 보세요.'].filter(Boolean).join('\n');
    content += claimDex(g, uid);
    const pets = petsOf(g, uid), dex = new Set(dexOf(g, uid)), team = teamOf(g, uid).map(p => p.species), p = peekPlayer(g, uid), x = pets.find(q => q.species === sel), next = DEX_REWARDS[p.dexPaid ?? 0], all = Object.entries(SPECIES), away = !!x && !!tripOf(advOf(g, uid), x.species);
    const e = new EmbedBuilder().setColor(x ? RARITY_COLOR[x.rarity] : COLOR).setTitle(`📖 내 펫들·도감 ${dex.size}/${all.length}`)
        .setDescription(`${gauge(dex.size, all.length)}${next ? `\n${next.n}종을 모으면 **${num(next.points)}**포인트${next.egg ? `와 ${ITEMS[next.egg].name}을` : '를'} 드려요.` : '\n모든 도감 보상을 받았어요!'}\n${ITEMS.egg1.emoji} ${ITEMS.egg1.name} **${p.items.egg1 || 0}**개 · ${ITEMS.egg2.emoji} ${ITEMS.egg2.name} **${p.items.egg2 || 0}**개 · 💰 **${num(funUser(g, uid).points)}**포인트`);
    RARITY.forEach((r, i) => e.addFields({ name: `${r.emoji} ${r.name}`, value: all.filter(([, s]) => s.rarity === i).map(([id, s]) => (dex.has(id) ? `${s.adult} ${s.name}` : '❔')).join(' · ') }));
    if (x) e.addFields({ name: `${x.emoji} ${md(x.name)} · 레벨 ${x.level}`, value: `${RARITY[x.rarity].emoji} ${RARITY[x.rarity].name} ${x.speciesName} (${TRAITS[x.species].type}) · 필살기 '${TRAITS[x.species].skill}'\n별 ${'⭐'.repeat(x.stars) || '없음'} · 능력치 +${x.stars}%${x.species === pets[0].species ? '\n지금 **대표 펫**이에요.' : team.includes(x.species) ? '\n지금 **팀**에 있어요.' : away ? '\n🧭 지금 **탐험** 중이에요. 돌아온 뒤에 대표나 팀이 될 수 있어요.' : ''}` });
    e.setFooter({ text: `펫 알: 일반 70% 희귀 24% 영웅 5% 전설 1% · 반짝이는 알: 희귀 62% 영웅 30% 전설 8% · 전설 없이 ${EGG_PITY}개를 열면 다음은 꼭 전설이에요 (지금 ${p.pity ?? 0}개) · 희귀도가 달라도 세기는 비슷해요` });
    const rows: Rows = [], pick = (id: string, label: string, low: boolean) => { const l = pets.filter(q => (q.rarity === 0) === low); if (l.length) rows.push(menu(id, label, l.map(q => ({ value: q.species, label: `${q.name} · 레벨 ${q.level}${q.stars ? ` ⭐${q.stars}` : ''}`, emoji: q.emoji, description: `${RARITY[q.rarity].name} ${q.speciesName}${q.species === pets[0].species ? ' · 대표' : team.includes(q.species) ? ' · 팀' : ''}`, default: q.species === sel })))); };
    pick('dexa', '일반 펫 고르기', true); pick('dexb', '희귀·영웅·전설 펫 고르기', false);
    const lead = x?.species === pets[0].species, joined = !!x && team.includes(x.species), price = priceOf(g, ITEMS.egg1.price!);
    rows.push(row(...(x && !lead ? [btn(`lead:${x.species}`, '대표로 세우기', '🐾', ButtonStyle.Primary, away), btn(`tm:${x.species}`, joined ? '팀에서 빼기' : '팀에 넣기', '🤝', ButtonStyle.Secondary, away)] : []),
        ...(p.items.egg2 ? [btn('egg:egg2', '반짝이는 알 열기', '🌟', ButtonStyle.Success)] : []), p.items.egg1 ? btn('egg:egg1', '펫 알 열기', '🥚', ButtonStyle.Success) : btn('eggbuy', `알 사기 (${num(price)}P)`, '🛒', ButtonStyle.Secondary, funUser(g, uid).points < price)));
    return screen(guild, 'dex', [e], rows, content);
}
export function teamScreen(guild: Guild, uid: string, first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'team');
    const t = teamOf(g, uid), r = peekPlayer(g, uid).team, ready = teamReady(g, uid), board = teamBoard(g, 5);
    const e = new EmbedBuilder().setColor(0x8fd19e).setTitle('🤝 팀 대결 (3대3)').setDescription(`${[0, 1, 2].map(i => (t[i] ? `${i + 1}. ${t[i].emoji} **${md(t[i].name)}** 레벨 ${t[i].level}${i ? '' : ' (대표)'}` : `${i + 1}. 비어 있어요`)).join('\n')}\n\n🏆 팀 트로피 **${r?.trophy ?? 1000}** · ${r?.wins ?? 0}승 ${r?.losses ?? 0}패\n${energyLine(g, uid)}\n\n${ready ? `전술을 누르면 대결해요(기력 ${TEAM_ENERGY}). 이긴 펫은 남은 체력으로 다음 상대와 싸워요. 겨룰 팀이 없으면 야생 팀이 나와요.` : '레벨 3 이상인 펫 3마리가 필요해요. **내 펫들·도감**에서 팀에 넣어 주세요. 팀 펫은 대표 펫이 받는 경험치의 절반을 함께 받아요.'}`)
        .setFooter({ text: `이기면 경험치 ${TEAM_EXP.win}, 져도 ${TEAM_EXP.lose} · 승리 포인트는 하루 ${TEAM_PAID}번까지 · 레벨 차이는 3까지만 반영돼요` });
    if (board.length) e.addFields({ name: '팀 순위', value: board.map((x, i) => `${medal(i)} ${x.pets} **${x.trophy}** · <@${x.id}> (${x.wins}승 ${x.losses}패)`).join('\n') });
    return screen(guild, 'team', first ? [first, e] : [e], [tacticRow(k => `team:${k}:r`, !ready), row(btn('team:rush:w', '야생 팀과 연습 (돌격)', '🌿', ButtonStyle.Success, !ready), btn('go:dex', '팀 바꾸기', '📖'))], content);
}
// ── 모험·탐험·만들기 ──
const starText = (n: number) => '⭐'.repeat(n) + '▫️'.repeat(3 - n);
const matText = (m: Record<string, number>) => Object.entries(m).map(([id, n]) => `${MATS[id].emoji} ${MATS[id].name} ${n}개`).join(' · ');
const itemText = (ids: string[]) => ids.map(id => `${ITEMS[id].emoji} ${ITEMS[id].name}`).join(' · ');
const regionMenu = (id: string, place: string, g: string, u: string, sel: string | null, only = false) => { const a = advOf(g, u); return menu(id, place, REGION_IDS.filter(r => !only || isOpen(a, r)).map(r => ({ value: r, label: `${REGIONS[r].name}${isOpen(a, r) ? '' : ' (잠김)'}`, emoji: isOpen(a, r) ? REGIONS[r].emoji : '🔒', description: `레벨 ${REGIONS[r].from}~${REGIONS[r].to} · ⭐ ${starsIn(a, r)}/${STAGES * 3}`, default: r === sel }))); };
export function advScreen(guild: Guild, uid: string, region?: string, stage?: number, first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id, p = petOf(g, uid); if (!p) return adoptScreen(guild, 'adv');
    const a = advOf(g, uid), id = checkRegion(region ?? hereOf(a)), r = REGIONS[id], top = topStage(a, id), n = Math.max(1, Math.min(top || 1, stage ?? top)), f = stageFoe(id, n), my = myFighter(g, uid)!, list = a.stars[id] ?? [], sum = starsIn(a, id), gift = STAR_GIFTS[a.gifts[id] ?? 0], today = todayRegion(a);
    const team = teamOf(g, uid).filter(x => x.level >= 3), cost = f.boss ? BOSS_ENERGY : ADV_ENERGY, egg = p.level < 3;
    const e = new EmbedBuilder().setColor(0x8fd19e).setTitle(`🗺️ ${r.emoji} ${r.name} · ⭐ ${sum}/${STAGES * 3}`).setDescription(`${r.desc}\n${Array.from({ length: STAGES }, (_, i) => (i + 1 === n ? `**[${i + 1}]**` : list[i] ? `${i + 1}` : i + 1 <= top ? `${i + 1}` : '🔒') + (list[i] ? '⭐'.repeat(list[i]) : '')).join(' ')}\n${gift ? `별 ${gift.n}개를 모으면 ${itemText([gift.item])} 선물을 드려요.` : '이 지역의 별 선물을 모두 받았어요!'}\n🎯 오늘의 지역은 ${REGIONS[today].emoji} **${REGIONS[today].name}**, 재료를 2배로 받아요.\n${energyLine(g, uid)}`)
        .addFields({ name: `${f.boss ? '👑 보스' : `${n}단계`} · ${f.foe.emoji} ${f.foe.name} (레벨 ${f.foe.level})`, value: `${f.boss ? `${f.hint}\n함께 싸울 펫: ${team.map(x => `${x.emoji} ${md(x.name)}`).join(' · ') || '없어요'}${team.length < 3 ? '\n팀에 펫을 넣으면 세 마리까지 차례로 싸워요.' : ''}` : f.hint}\n상대 전투력 **${num(powerOf(f.foe))}** · 우리 펫 **${num(powerOf(my))}**${list[n - 1] ? `\n지금 기록 ${starText(list[n - 1])}` : ''}` })
        .setFooter({ text: `${f.boss ? `기력 ${BOSS_ENERGY}` : `기력 ${ADV_ENERGY}`} · 남은 체력이 많을수록 별을 더 받아요 · ⚔️ 돌격 > 💨 기습 > 🛡️ 방어 > ⚔️ 돌격` });
    if (egg) e.addFields({ name: '🥚 아직 알이에요', value: '레벨 3이 되면 모험을 떠날 수 있어요. 한 번만 놀아 줘도 금방 태어나요!' });
    return screen(guild, 'adv', first ? [first, e] : [e], [tacticRow(t => `adv:${t}:${id}-${n}`, egg || !top || energyOf(g, uid).value < cost),
        menu(`astg:${id}`, '다른 단계 고르기', Array.from({ length: Math.max(1, top) }, (_, i) => { const x = stageFoe(id, i + 1); return { value: String(i + 1), label: `${i + 1}단계 ${x.foe.name}${x.boss ? ' (보스)' : ''}`, emoji: x.foe.emoji, description: `레벨 ${stageLevel(id, i + 1)} · ${list[i] ? '⭐'.repeat(list[i]) : '아직 도전 전'}`, default: i + 1 === n }; })),
        regionMenu('areg', '다른 지역 가기', g, uid, id)], content);
}
function advEmbed(r: AdvResult, tail: string) {
    const x = REGIONS[r.region], title = r.win ? `🎉 ${x.name} ${r.stage}단계 성공! ${starText(r.stars)}` : `😢 ${r.foe.name}에게 졌어요`;
    const got = [r.points ? `💰 +${num(r.points)}포인트` : '', matText(r.mats) + (r.today && r.win ? ' (오늘의 지역 2배)' : ''), r.items.length ? `선물: ${itemText(r.items)}` : '', r.opened ? `🗺️ 새 지역 **${REGIONS[r.opened].emoji} ${REGIONS[r.opened].name}** 열림!` : ''].filter(Boolean).join('\n');
    const end = `${got}${got ? '\n' : ''}${r.win ? '' : '장비를 만들거나 강화하고, 상대가 쓰는 전술을 이기는 전술을 골라 보세요.\n'}${tail}`;
    if (r.single) return fightEmbed(title, r.me[0], r.foe, r.single, r.tactics, end);
    const last = r.rounds[r.rounds.length - 1], log = r.rounds.map((y, i) => `${i + 1}. ${r.me[y.me].emoji} **${md(r.me[y.me].name)}** ${y.hp[0] > 0 ? `남은 체력 ${num(y.hp[0])}` : '지쳐서 물러났어요'} · 보스 ${gauge(y.hp[1], r.foe.hp)}`).join('\n');
    return new EmbedBuilder().setColor(r.win ? 0x8fd19e : 0xe07a7a).setTitle(title).setDescription(`${r.foe.emoji} **${r.foe.name}** ${TACTICS[r.tactics[1]].emoji} 체력 ${num(last.hp[1])}/${num(r.foe.hp)}\n${r.edge === 0 ? '🎯 전술 우위!\n' : r.edge === 1 ? '⚠️ 보스가 전술에서 앞섰어요.\n' : ''}\n${log}\n\n${end}`.slice(0, 4000));
}
export function tripScreen(guild: Guild, uid: string, species?: string, region?: string, content = '', call?: string): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'trip');
    const a = advOf(g, uid), now = Date.now(), slots = tripSlots(a), free = canTrip(g, uid), all = petsOf(g, uid), x = free.find(p => p.species === species), id = region && isOpen(a, region) ? region : hereOf(a), r = REGIONS[id], back = a.trips.some(t => t.until <= now), full = a.trips.length >= slots;
    const e = new EmbedBuilder().setColor(0x7fa8e8).setTitle(`🧭 탐험 보내기 · ${a.trips.length}/${slots}`).setDescription(`쉬는 펫을 보내면 재료와 경험치를 가지고 돌아와요. 기력은 쓰지 않아요.\n${a.trips.map(t => { const p = all.find(y => y.species === t.species); return `${p?.emoji ?? '🐾'} **${md(p?.name ?? '펫')}** · ${REGIONS[t.region].emoji} ${REGIONS[t.region].name} · ${t.until <= now ? '**돌아왔어요!**' : `${when(t.until)} 돌아와요`}`; }).join('\n') || '지금 탐험 중인 펫이 없어요.'}`);
    e.addFields({ name: '가진 재료', value: matText(Object.fromEntries(Object.keys(MATS).filter(m => a.mats[m]).map(m => [m, a.mats[m]]))) || '아직 없어요. 모험이나 탐험에서 모아 보세요.' });
    if (x) { const b = tripBonus(x.species, id); e.addFields({ name: `${x.emoji} ${md(x.name)} → ${r.emoji} ${r.name}`, value: `재료 **+${Math.round(b * 100)}%**${r.home.includes(x.species) ? ' · 🏡 고향이라 길을 잘 알아요!' : ''}\n${Object.entries(TRIPS).map(([h, t]) => `${h}시간: ${MATS[id + '1'].emoji} 약 ${Math.round(t.mat * (1 + b))}개 · ${MATS[id + '2'].emoji} ${Math.round(Math.min(1, t.gem * (1 + b)) * 100)}% · 경험치 ${t.exp}`).join('\n')}` }); }
    else if (!full) e.addFields({ name: '보낼 펫 고르기', value: free.length ? '아래에서 펫을 골라 주세요. 고향 지역에 보내면 재료를 50% 더 찾아요.' : '보낼 수 있는 펫이 없어요. 레벨 3 이상이고, 대표도 팀도 아닌 쉬는 펫이 갈 수 있어요. 알을 열어 새 친구를 만나 보세요!' });
    e.setFooter({ text: `지역 1곳을 정복하면 2마리, 3곳을 정복하면 3마리까지 보낼 수 있어요 (지금 ${clearedCount(a)}곳) · 희귀한 펫일수록 재료를 더 찾아요` });
    const rows: Rows = [];
    if (!full && free.length) rows.push(menu(`tpet:${id}`, '탐험 보낼 펫 고르기', free.map(p => ({ value: p.species, label: `${p.name} · 레벨 ${p.level}`, emoji: p.emoji, description: `${RARITY[p.rarity].name} ${p.speciesName} · 고향 ${REGIONS[REGION_IDS.find(y => REGIONS[y].home.includes(p.species))!].name}`, default: p.species === species }))));
    if (!full && x) { rows.push(regionMenu(`treg:${x.species}`, '어디로 보낼까요?', g, uid, id, true)); rows.push(row(...Object.keys(TRIPS).map(h => btn(`tgo:${x.species}:${id}-${h}`, `${h}시간`, '🧭', ButtonStyle.Success)))); }
    else rows.push(row(btn('tback', '맞이하기', '🎉', ButtonStyle.Success, !back), btn('go:trip', '새로 고침', '🔄'), btn(`tdm:${a.dm ? 'n' : 'y'}`, a.dm ? 'DM 알림 끄기' : '돌아오면 DM 받기', '🔔'), ...(call ? [btn(`tcallgo:${call}`, '정말 불러들이기', '📣', ButtonStyle.Danger)] : [])));
    const away = a.trips.filter(t => t.until > now); if (away.length && !x) rows.push(menu('tcall', '도중에 불러들이기 (빈손으로 돌아와요)', away.map(t => { const p = all.find(y => y.species === t.species); return { value: t.species, label: `${p?.name ?? '펫'} · ${REGIONS[t.region].name}`, emoji: p?.emoji ?? '🐾', default: t.species === call }; })));
    return screen(guild, 'trip', [e], rows, content);
}
export function craftScreen(guild: Guild, uid: string, sel?: string, content = ''): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'craft');
    const a = advOf(g, uid), x = Object.keys(RECIPES).includes(sel ?? '') ? craftInfo(g, uid, sel!) : null, tab = x ? x.region ?? 'mix' : sel === 'mix' || REGION_IDS.includes(sel ?? '') ? sel! : hereOf(a), list = Object.keys(RECIPES).filter(k => (RECIPES[k].region ?? 'mix') === tab);
    const e = new EmbedBuilder().setColor(0xf3cf8a).setTitle(`🔨 만들기 · ${tab === 'mix' ? '🧪 섞어 만들기' : `${REGIONS[tab].emoji} ${REGIONS[tab].name}`}`).setDescription(`모험과 탐험에서 모은 재료로 장비와 아이템을 만들어요.\n가진 재료: ${matText(Object.fromEntries(Object.keys(MATS).filter(m => a.mats[m]).map(m => [m, a.mats[m]]))) || '아직 없어요'}`);
    for (const k of list) { const c = craftInfo(g, uid, k), gear = c.kind === 'gear' ? GEAR[c.id] : null; e.addFields({ name: `${gear ? RARITY[gear.rarity].emoji : ITEMS[c.id].emoji} ${c.name}${c.have ? ' (있어요)' : c.ok ? ' ✅' : ''}`, value: `${gear ? `${gearStatText(gear)} · 레벨 ${gear.level}부터` : ITEMS[c.id].desc}\n${c.cost.map(y => `${MATS[y.mat].emoji} ${MATS[y.mat].name} ${y.have}/${y.need}`).join(' · ')}${c.points ? ` · 💰 ${num(c.points)}포인트` : ''}` }); }
    if (GEAR_SETS[tab]) e.setFooter({ text: `세 개를 모두 끼면 ${GEAR_SETS[tab].name} 효과: ${gearSetText(tab)}` });
    return screen(guild, 'craft', [e], [menu('kreg', '지역 고르기', [...REGION_IDS.map(r => ({ value: r, label: REGIONS[r].name, emoji: REGIONS[r].emoji, default: r === tab })), { value: 'mix', label: '섞어 만들기 (알·상자)', emoji: '🧪', default: tab === 'mix' }]),
        menu('krec', '만들 것 고르기', list.map(k => { const c = craftInfo(g, uid, k); return { value: k, label: `${c.name}${c.have ? ' (있어요)' : ''}`, emoji: c.kind === 'gear' ? SLOTS[GEAR[c.id].slot].emoji : ITEMS[c.id].emoji, description: c.have ? '이미 가지고 있어요' : c.ok ? '지금 만들 수 있어요' : '재료나 포인트가 모자라요', default: k === sel }; })),
        row(btn(`kdo:${x?.recipe ?? 'none'}`, x ? (x.have ? '이미 있어요' : `${x.name} 만들기`) : '먼저 만들 것을 골라 주세요', '🔨', ButtonStyle.Success, !x?.ok), btn('go:bag', '가방 보기', '🎒'), btn('go:adv', '재료 모으러 가기', '🗺️'))], content);
}
export function rankScreen(guild: Guild, uid: string, kind: string = 'trophy'): PetScreen {
    const g = guild.id, k = (kind in RANKS ? kind : 'trophy') as keyof typeof RANKS;
    const lines = k === 'trophy' ? trophyBoard(g).map((x, i) => `${medal(i)} ${x.tierEmoji} **${x.trophy}** ${x.emoji} ${md(x.pet)} · <@${x.id}> (${x.wins}승 ${x.losses}패)`)
        : k === 'level' ? petBoard(g).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.name)}** 레벨 ${x.level} · <@${x.id}>`)
        : k === 'adv' ? advBoard(g).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.pet)}** ⭐ ${x.stars} · ${REGIONS[x.region].emoji} ${REGIONS[x.region].name} ${x.stage}단계 · <@${x.id}>`)
        : k === 'power' ? powerBoard(g).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.pet)}** 전투력 ${num(x.power)} · <@${x.id}>`)
        : k === 'raid' ? raidBoard(g).map((x, i) => `${medal(i)} <@${x.id}> 피해 **${num(x.damage)}** · ${x.raids}번 참가`)
        : k === 'house' ? houseBoard(g).filter(x => x.hearts || x.level > 1).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.pet)}** 네 집 💗 **${num(x.hearts)}** · 집 레벨 ${x.level} · <@${x.id}>`)
        : k === 'club' ? clubBoard(g).map((x, i) => `${medal(i)} ${x.emoji} **${md(x.name)}** 레벨 ${x.level} · ${x.count}명`)
        : serverBoard([...guild.client.guilds.cache.keys()], id => serverName(guild, id)).map((x, i) => `${medal(i)} **${md(x.name)}** ${x.points}점 · ${x.wins}승 ${x.draws}무 ${x.losses}패`);
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`${RANKS[k][1]} ${RANKS[k][0]} 순위`).setDescription(lines.join('\n') || '아직 기록이 없어요. 첫 번째가 되어 보세요!');
    if (k === 'trophy') { const r = trophyRank(g, uid); e.addFields({ name: '등급', value: TIERS.map(t => `${t.emoji} ${t.name} ${num(t.min)}~`).join(' · ') + '\n매달 1일에 등급마다 포인트와 상자를 드리고 새 시즌을 시작해요.' + (r ? `\n나는 지금 **${r}위**예요.` : '') }); }
    const b = Object.entries(RANKS).map(([id, [l, em]]) => btn(`rank:${id}`, l, em, id === k ? ButtonStyle.Primary : ButtonStyle.Secondary));
    return screen(guild, 'rank', [e], [row(...b.slice(0, 4)), row(...b.slice(4))]);
}
export function petScreen(guild: Guild, uid: string, page: string): PetScreen {
    switch (page as PageId) {
        case 'games': return gamesScreen(guild, uid); case 'arena': return arenaScreen(guild, uid); case 'war': return warScreen(guild, uid); case 'raid': return raidScreen(guild, uid);
        case 'house': return houseScreen(guild, uid); case 'dex': return dexScreen(guild, uid); case 'team': return teamScreen(guild, uid);
        case 'adv': return advScreen(guild, uid); case 'trip': return tripScreen(guild, uid); case 'craft': return craftScreen(guild, uid);
        case 'shop': return shopScreen(guild, uid); case 'bag': return bagScreen(guild, uid); case 'club': return clubScreen(guild, uid); case 'rank': return rankScreen(guild, uid); default: return homeScreen(guild, uid);
    }
}
const textModal = (id: string, title: string, label: string, max: number, value = '') => new ModalBuilder().setCustomId('pet:' + id).setTitle(title).addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents((() => { const t = new TextInputBuilder().setCustomId('name').setLabel(label).setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(max).setRequired(true); return value ? t.setValue(value) : t; })()));

/** 버튼 하나를 처리하고 다음에 보여 줄 화면을 돌려줘요. */
function act(guild: Guild, uid: string, a: string, b: string, c: string, value: string): PetScreen {
    const g = guild.id, after = () => { progress(g, uid); return newsText(g, uid); };
    switch (a) {
        case 'open': case 'go': return petScreen(guild, uid, b);
        case 'nav': return petScreen(guild, uid, value);
        case 'feed': { const f = b as Food, r = doFeed(g, uid, uid, f); return homeScreen(guild, uid, careText(r, `${FOODS[f].emoji} **${md(r.pet.name)}**에게 ${josa(FOODS[f].name, '을', '를')} 줬어요.`) + newsText(g, uid)); }
        case 'play': { const r = doPlayPet(g, uid); return homeScreen(guild, uid, careText(r, `🧶 **${md(josa(r.pet.name, '과', '와'))}** 신나게 놀았어요.`) + newsText(g, uid)); }
        case 'adoptdo': { const p = doAdopt(g, uid, b, value); return homeScreen(guild, uid, `🥚 **${md(p.name)}**의 알을 데려왔어요! 미니게임을 하거나 밥을 줘서 레벨 3을 만들어 보세요.` + newsText(g, uid)); }
        case 'renamedo': return homeScreen(guild, uid, `✏️ 이름을 **${md(renamePet(g, uid, value))}**(으)로 바꿨어요.`);
        case 'game': return gameScreen(guild, uid, startPetGame(g, uid, b));
        case 'g': { const v = playPetGame(g, uid, b, c); if (v.done) progress(g, uid); return gameScreen(guild, uid, v); }
        case 'foe': return arenaScreen(guild, uid, value);
        case 'guard': { const t = setGuard(g, uid, value); return arenaScreen(guild, uid, 'r', undefined, `${TACTICS[t].emoji} 이제 도전받으면 **${TACTICS[t].name}** 전술로 막아요.`); }
        case 'duel': {
            const r = duel(g, uid, c === 'r' ? null : c, b), up = tierOf(r.trophy).min > tierOf(r.trophy - r.delta).min;
            const tail = `${r.note || `🏆 트로피 **${signed(r.delta)}** (지금 ${r.trophy})`}${up ? `\n🎊 **${tierOf(r.trophy).name}** 등급으로 올라갔어요!` : ''}${r.points ? ` · 💰 +${r.points}포인트` : ''}\n${careText(r.care, '')}${after()}`;
            return arenaScreen(guild, uid, c, fightEmbed(r.result.win ? '🎉 이겼어요!' : '😢 졌어요', r.me, r.you, r.result, r.tactics, `상대: <@${r.foe}>\n${tail}`));
        }
        case 'war': { const r = warAttack(g, uid, b); return warScreen(guild, uid, fightEmbed(r.result.win ? '🎉 이겼어요! 우리 서버 +1점' : '😢 아쉽게 졌어요', r.me, r.you, r.result, r.tactics, `상대: ${md(serverName(guild, r.foeGuild))} 서버의 ${md(r.you.name)}\n${careText(r.care, '')}${after()}`)); }
        case 'raid': {
            const r = raidAttack(g, uid, b), x = bossOf(r.raid.boss);
            return raidScreen(guild, uid, new EmbedBuilder().setColor(0xf3cf8a).setTitle(r.killed ? `🎉 ${x.name} 보스를 쓰러뜨렸어요!` : `${x.emoji} 피해 ${num(r.dmg)}!`).setDescription(`${r.weak ? '🎯 약점을 찔렀어요! 피해 +30%\n' : ''}${r.fight.turns}번 공격 (필살기 ${r.fight.skills}번, 치명타 ${r.fight.crits}번)${r.fight.fainted ? '\n펫이 지쳐서 물러났어요. 방어력이나 체력을 올리면 더 오래 버텨요.' : '\n끝까지 버텼어요!'}\n${careText(r.care, '')}${after()}`));
        }
        case 'dexa': case 'dexb': return dexScreen(guild, uid, value);
        case 'lead': { const p = switchPet(g, uid, b); return dexScreen(guild, uid, b, `🐾 대표 펫이 바뀌었어요: **${md(p.name)}** (레벨 ${p.level})`); }
        case 'tm': { const r = toggleTeam(g, uid, b); return dexScreen(guild, uid, b, `🤝 **${md(josa(r.name, '이', '가'))}** ${r.on ? '팀에 들어왔어요.' : '팀에서 빠졌어요.'}`); }
        case 'egg': { const msg = useItem(g, uid, b === 'egg2' ? 'egg2' : 'egg1'); return dexScreen(guild, uid, undefined, msg + after()); }
        case 'eggbuy': buyPetItem(g, uid, 'egg1'); return dexScreen(guild, uid, undefined, '🥚 펫 알을 샀어요. 열어 보세요!');
        case 'team': {
            const r = teamDuel(g, uid, c === 'w', b), show = (l: Fighter[]) => l.map(f => `${f.emoji} ${md(f.name)}`).join(' · ');
            const log = r.rounds.map((x, i) => `${i + 1}. ${r.me[x.me].emoji} ${md(r.me[x.me].name)} ${x.win ? '**승**' : '패'} vs ${r.you[x.you].emoji} ${md(r.you[x.you].name)} (남은 체력 ${num(x.win ? x.hp[0] : x.hp[1])})`).join('\n');
            return teamScreen(guild, uid, new EmbedBuilder().setColor(r.win ? 0x8fd19e : 0xe07a7a).setTitle(r.win ? '🎉 우리 팀이 이겼어요!' : '😢 우리 팀이 졌어요').setDescription(`${show(r.me)}\nvs ${show(r.you)}${r.foe ? ` · <@${r.foe}>` : ''}\n${r.edge === 0 ? '🎯 전술 우위!\n' : r.edge === 1 ? '⚠️ 상대가 전술에서 앞섰어요.\n' : ''}\n${log}\n\n${r.note || `🏆 팀 트로피 **${signed(r.delta)}** (지금 ${r.trophy})`}${r.points ? ` · 💰 +${r.points}포인트` : ''}\n${careText(r.care, '')}${after()}`));
        }
        case 'adv': { const [region, n] = c.split('-'), r = adventure(g, uid, region, Number(n), b); return advScreen(guild, uid, r.win && r.opened ? r.opened : region, r.win && r.first && r.stage < STAGES ? undefined : r.opened ? undefined : r.stage, advEmbed(r, careText(r.care, '') + after())); }
        case 'areg': return advScreen(guild, uid, value);
        case 'astg': return advScreen(guild, uid, b, Number(value));
        case 'tpet': { const home = REGION_IDS.find(r => REGIONS[r].home.includes(value)); return tripScreen(guild, uid, value, home && isOpen(advOf(g, uid), home) ? home : b); }
        case 'treg': return tripScreen(guild, uid, b, value);
        case 'tgo': { const [region, h] = c.split('-'), t = sendTrip(g, uid, b, region, Number(h)); return tripScreen(guild, uid, undefined, region, `🧭 **${md(josa(t.name, '이', '가'))}** ${REGIONS[t.region].emoji} ${josa(REGIONS[t.region].name, '으로', '로')} 떠났어요. ${when(t.until)} 돌아와요!`); }
        case 'tback': { const l = claimTrips(g, uid); return tripScreen(guild, uid, undefined, undefined, (l.map(t => `${t.emoji} **${md(josa(t.name, '이', '가'))}** ${REGIONS[t.region].name}에서 돌아왔어요! ${matText(t.mats)} · 경험치 +${t.exp}${t.leveled ? ` · ⬆️ 레벨 ${t.level}` : ''}${t.event ? `\n-# ${t.event}${t.points ? ` +${t.points}포인트` : ''}${t.item ? ` ${itemText([t.item])}` : ''}` : ''}`).join('\n') || '아직 돌아온 펫이 없어요.') + after()); }
        case 'tcall': return tripScreen(guild, uid, undefined, undefined, '지금 불러들이면 재료와 경험치를 받지 못해요. 그래도 부르려면 빨간 버튼을 눌러 주세요.', value);
        case 'tcallgo': cancelTrip(g, uid, b); return tripScreen(guild, uid, undefined, undefined, '📣 펫을 불러들였어요. 이번에는 빈손으로 돌아왔어요.');
        case 'tdm': return tripScreen(guild, uid, undefined, undefined, setTripDm(g, uid, b === 'y') ? '🔔 펫이 돌아오면 DM으로 알려 드릴게요. DM을 막아 두면 보내지 못해요.' : '🔕 이제 DM을 보내지 않아요.');
        case 'kreg': case 'krec': return craftScreen(guild, uid, value);
        case 'kdo': { const r = craft(g, uid, b); return craftScreen(guild, uid, b, `🔨 **${md(josa(r.name, '을', '를'))}** 만들었어요!${r.worn ? ' 바로 끼웠어요.' : r.kind === 'gear' ? ' 가방에서 끼울 수 있어요.' : ' 가방에 넣었어요.'}`); }
        case 'sitem': case 'sgear': return shopScreen(guild, uid, value);
        case 'buy': { const r = buyPetItem(g, uid, b, Number(c)); return shopScreen(guild, uid, b, `🛒 **${r.name}**${r.count > 1 ? ` ${r.count}개` : ''} 구매 완료! (-${num(r.cost)}포인트)`); }
        case 'use': return bagScreen(guild, uid, undefined, useItem(g, uid, value));
        case 'gear': return bagScreen(guild, uid, value);
        case 'equip': { const r = toggleGear(g, uid, b); return bagScreen(guild, uid, b, r.on ? `🦺 **${r.name}** 장비를 끼웠어요.` : `**${r.name}** 장비를 뺐어요.`); }
        case 'enh': { const r = enhanceGear(g, uid, b); return bagScreen(guild, uid, b, r.ok ? `✨ 강화 성공! **${r.name} +${r.plus}**` : `💨 강화에 실패했어요. **${r.name} +${r.plus}** 그대로예요.`); }
        case 'cnewdo': { const x = createClub(g, uid, value); return clubScreen(guild, uid, undefined, `${x.emoji} **${md(x.name)}** 길드를 만들었어요!`); }
        case 'cjoin': { const r = joinClub(g, uid, value); return clubScreen(guild, uid, undefined, r.joined ? `${r.club.emoji} **${md(r.club.name)}** 길드에 들어갔어요!` : `**${md(r.club.name)}** 길드에 신청했어요. 길드장이 받아 주면 들어가요.`); }
        case 'cgive': { const r = donate(g, uid, Number(b)); return clubScreen(guild, uid, undefined, `💰 길드 경험치 +${r.exp}${r.up ? ` · 🎊 길드 레벨 ${r.level} 달성!` : ''}`); }
        case 'copen': return clubScreen(guild, uid, undefined, setClubOpen(g, uid, !clubOf(g, uid)?.open).open ? '🚪 이제 누구나 바로 들어올 수 있어요.' : '🚪 이제 길드장이 받아 줘야 들어와요.');
        case 'cask': return clubScreen(guild, uid, 'leave', '정말 나갈까요? 내 기여도가 사라져요. 한 번 더 누르면 나가요.');
        case 'cleave': { const r = leaveClub(g, uid); return clubScreen(guild, uid, undefined, `👋 **${md(r.name)}** 길드에서 나왔어요.${r.gone ? ' 남은 사람이 없어서 길드는 사라졌어요.' : ''}`); }
        case 'creq': { const [yn, u] = value.split(':'); answerRequest(g, uid, u, yn === 'y'); return clubScreen(guild, uid, undefined, yn === 'y' ? `✅ <@${u}>님이 길드에 들어왔어요!` : '신청을 거절했어요.'); }
        case 'cmem': return clubScreen(guild, uid, value);
        case 'ckick': kickMember(g, uid, b); return clubScreen(guild, uid, undefined, `<@${b}>님을 길드에서 내보냈어요.`);
        case 'cpass': passLeader(g, uid, b); return clubScreen(guild, uid, undefined, `👑 이제 <@${b}>님이 길드장이에요.`);
        case 'rank': return rankScreen(guild, uid, b);
    }
    const house = actHouse(guild, uid, a, b, c, value); if (house) return house;
    throw new Error('지금은 쓸 수 없는 버튼이에요. 패널에서 다시 열어 주세요.');
}
const VIEW_ONLY = new Set(['areg', 'astg', 'tpet', 'treg', 'tcall', 'kreg', 'krec', 'open', 'go', 'nav', 'foe', 'sitem', 'sgear', 'gear', 'cask', 'cmem', 'rank', 'dexa', 'dexb', 'hdeco', 'hwear', 'hspot', 'hwspot', 'hitem', 'hbook', 'hout', 'hvisit', 'hlist', 'hin', 'hrand', 'hdel', 'hgift', 'hgk', 'hgi']);
/** 화면을 보여 줘요. edit면 지금 화면을 바꾸고, 아니면 나만 보이는 새 화면을 열어요. 방 그림이 있으면 먼저 받아 두고 그린 다음에 보여 줘요. */
export async function showScreen(i: RepliableInteraction, s: PetScreen, edit: boolean) {
    const { room, ...out } = s, body = { ...out, allowedMentions: { parse: [] as never[] } }, ready = i.deferred || i.replied, change = edit && 'update' in i;
    if (!room && !ready) return change ? i.update({ ...body, attachments: [] }) : i.reply({ ...body, ephemeral: true });
    if (!ready) await (change ? i.deferUpdate() : i.deferReply({ ephemeral: true }));
    const img = room ? await renderRoom(room).catch(e => { console.error('펫 집 그림을 그리지 못했어요:', e?.message ?? e); return null; }) : null;
    if (img) body.embeds[body.embeds.length - 1].setImage('attachment://house.webp');
    return i.editReply({ ...body, attachments: [], files: img ? [new AttachmentBuilder(img, { name: 'house.webp' })] : [] });
}
export async function handlePetInteraction(i: Interaction): Promise<boolean> {
    if (!(i.isButton() || i.isStringSelectMenu() || i.isUserSelectMenu() || i.isModalSubmit()) || !i.customId.startsWith('pet:')) return false;
    const [, a, b = '', c = ''] = i.customId.split(':');
    try {
        if (!i.inCachedGuild()) { await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true }); return true; }
        if (i.isStringSelectMenu() && a === 'adopt') { await i.showModal(textModal(`adoptdo:${i.values[0]}`, `${SPECIES[i.values[0]]?.name ?? '펫'} 데려오기`, '펫 이름 (12자까지)', 12)); return true; }
        if (i.isButton() && a === 'rename') { await i.showModal(textModal('renamedo', '펫 이름 바꾸기', '새 이름 (12자까지)', 12, petOf(i.guildId, i.user.id)?.name)); return true; }
        if (i.isButton() && a === 'cnew') { await i.showModal(textModal('cnewdo', '길드 만들기', '길드 이름 (12자까지)', 12)); return true; }
        if (i.isButton() && a === 'hwrite') {
            const host = openHouse(i.guildId, b); if (houseOf(i.guildId, host).noBook) throw new Error('방명록을 닫아 둔 집이에요.');
            if (houseDay(i.guildId, i.user.id).notes.includes(host)) throw new Error('이 집 방명록은 하루에 한 번 쓸 수 있어요. 내일 또 남겨 주세요!');
            await i.showModal(textModal(`hnote:${host}`, '방명록 쓰기', `남길 말 (${NOTE_MAX}자까지)`, NOTE_MAX)); return true;
        }
        if (i.isUserSelectMenu() && i.users.first()?.bot) throw new Error('봇 말고 멤버를 골라 주세요.');
        const value = i.isModalSubmit() ? i.fields.getTextInputValue('name') : i.isButton() ? '' : i.values[0] ?? '';
        // 채널 패널에서 누르면 새 화면을 열고, 내 화면에서 누르면 그 자리에서 바꿔요.
        const mine = !!i.message?.flags.has('Ephemeral') && (!i.isModalSubmit() || i.isFromMessage());
        if (a === 'hshare') {
            // 그림을 그려 채널에 올리는 동안 시간이 걸릴 수 있어서 먼저 받아 둬요.
            await (mine && !i.isModalSubmit() ? i.deferUpdate() : i.deferReply({ ephemeral: true }));
            const at = await shareHouse(i.guild, i.user.id, i.channel?.isTextBased() && 'send' in i.channel ? i.channel as TextChannel : null);
            await showScreen(i, houseScreen(i.guild, i.user.id, `📣 <#${at}> 채널에 내 펫 집을 자랑했어요!`), mine); return true;
        }
        await learnNames(i.guild, houseNames(i.guild, i.user.id, a, b, value));
        const out = act(i.guild, i.user.id, a, b, c, value);
        if (!VIEW_ONLY.has(a)) touchPanel(i.guildId);
        await showScreen(i, out, mine);
    } catch (e) {
        const known = e instanceof Error && !('code' in e) && /[가-힣]/.test(e.message), content = known ? (e as Error).message : '처리하지 못했어요. 잠시 뒤에 다시 해 주세요.';
        if (!known) console.error('펫 버튼 처리 실패:', (e as Error)?.message ?? e);
        if (i.replied || i.deferred) await i.followUp({ content, ephemeral: true }).catch(() => {}); else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
