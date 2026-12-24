import type { Client, Guild, GuildMember, TextChannel } from 'discord.js';
import { funUser } from '../services/fun';
import { SPECIES, dexOf, petOf, petsOf, switchPet, teamOf, toggleTeam, type CareResult } from '../services/playPets';
import { josa } from '../services/playData';
import { careText } from '../services/playViews';
import { progress, takeNews } from '../services/playRun';
import { BOSSES, BOXES, DEX_REWARDS, EGG_PITY, GEAR, GUILD_BONUS, GUILD_COST, GUILD_EMOJIS, ITEMS, RARITY, SLOTS, TACTICS, TIERS, TRAITS, bossOf, gearStatText, nextTier, tierOf } from '../services/petCatalog';
import { clubOf, myFighter, powerOf, verb, type Fighter, type FightResult } from '../services/petBattle';
import { buyPetItem, energyOf, giftEgg, claimDex, enhanceGear, enhanceInfo, peekPets, peekPlayer, petSettings, priceOf, setPetSettings, toggleGear, useItem } from '../services/petData';
import { GAME_ENERGY, PVP_ENERGY, RAID_COOLDOWN, RAID_ENERGY, WAR_TRIES, currentRaid, duel, powerBoard, raidAttack, raidBoard, raidRanking, serverBoard, setGuard, TEAM_ENERGY, teamBoard, teamDuel, teamReady, startRaid, trophyBoard, trophyRank, warAttack, warFoe, warOf } from '../services/petArena';
import { answerRequest, clubBoard, clubView, createClub, donate, joinClub, kickMember, leaveClub, passLeader, setClubOpen } from '../services/petClubs';
import { PET_GAMES, playPetGame, startPetGame, type GameView } from '../services/petGames';
import { createPetChannel, serverNameOf, setPetChannel, setWarJoin, touchPanel } from '../services/petRun';
import { channel, people } from './apiPlay';

// 웹 대시보드 '펫 키우기' 화면의 대결·레이드·상점·길드 탭. 디스코드 패널(petViews.ts)과 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const ID = /^\d{5,25}$/;
const bare = (s: string) => s.replace(/\*\*|\\(?=[^\w\s])/g, '');
const uid = (v: unknown) => { const s = String(v || ''); if (!ID.test(s)) throw new Error('멤버를 골라 주세요.'); return s; };
/** 뱃지를 확인하고, 그사이 생긴 소식을 문구 뒤에 붙여요. */
const done = (c: Ctx, lines: string[], extra: object = {}) => { progress(c.guild.id, c.userId); touchPanel(c.guild.id); return { message: bare([...lines, ...takeNews(c.guild.id, c.userId)].filter(Boolean).join('\n')), ...extra }; };
const care = (r: CareResult) => careText(r, '').trim();
const fightView = (me: Fighter, you: Fighter, r: FightResult) => ({ win: r.win, edge: r.edge, hp: r.hp, max: r.max, me: { name: me.name, emoji: me.emoji, level: me.level }, you: { name: you.name, emoji: you.emoji, level: you.level }, turns: r.turns.map(t => ({ by: t.by, dmg: t.dmg, hp: t.hp, text: verb(t, (t.by ? you : me).skill) })) });
const gameView = (c: Ctx, v: GameView) => ({ game: { token: v.token, kind: v.kind, title: v.title, text: v.done && v.care ? bare([v.text, care(v.care), ...(progress(c.guild.id, c.userId), takeNews(c.guild.id, c.userId))].join('\n')) : v.text, cols: v.cols, buttons: v.buttons, done: v.done } });

async function info(c: Ctx) {
    const gift = giftEgg(c.guild.id, c.userId); claimDex(c.guild.id, c.userId);
    const g = c.guild.id, u = c.userId, p = peekPlayer(g, u), now = Date.now(), pet = petOf(g, u), f = pet ? myFighter(g, u) : null, s = petSettings(g), raid = currentRaid(g), war = warOf(g), club = clubOf(g, u), t = tierOf(p.trophy), n = nextTier(p.trophy);
    const boards = { trophy: trophyBoard(g, 15), power: powerBoard(g, 15), raid: raidBoard(g), club: clubBoard(g, 50), server: serverBoard([...c.client.guilds.cache.keys()], serverNameOf) };
    const hits = raid ? raidRanking(raid) : [], last = peekPets(g).raidLog.slice(0, 5), mgr = clubOf(g, u)?.leader === u, b = raid && bossOf(raid.boss);
    const owned = petsOf(g, u), team = teamOf(g, u), dex = new Set(dexOf(g, u)), tb = teamBoard(g, 10);
    return {
        gift, pets: owned.map((x, i) => ({ species: x.species, name: x.name, emoji: x.emoji, level: x.level, stars: x.stars, rarity: x.rarity, speciesName: x.speciesName, type: TRAITS[x.species].type, lead: !i, team: team.some(t => t.species === x.species) })),
        dex: { rarities: RARITY, list: Object.entries(SPECIES).map(([id, x]) => (dex.has(id) ? { rarity: x.rarity, name: x.name, emoji: x.adult } : { rarity: x.rarity })), have: dex.size, pity: p.pity ?? 0, pityMax: EGG_PITY, rewards: DEX_REWARDS.map((d, i) => ({ ...d, paid: i < (p.dexPaid ?? 0) })) },
        eggs: ['egg1', 'egg2'].map(id => ({ id, name: ITEMS[id].name, emoji: ITEMS[id].emoji, desc: ITEMS[id].desc, n: p.items[id] || 0, price: ITEMS[id].price === null ? null : priceOf(g, ITEMS[id].price!) })),
        team: { ready: teamReady(g, u), trophy: p.team?.trophy ?? 1000, wins: p.team?.wins ?? 0, losses: p.team?.losses ?? 0, board: tb },
        points: funUser(g, u).points, energy: energyOf(g, u), costs: { team: TEAM_ENERGY, pvp: PVP_ENERGY, raid: RAID_ENERGY, game: GAME_ENERGY }, tactics: Object.entries(TACTICS).map(([id, x]) => ({ id, name: x.name, emoji: x.emoji, beats: TACTICS[x.beats].name })),
        stats: f && { hp: f.hp, atk: f.atk, def: f.def, spd: f.spd, crit: Math.round(f.crit * 100), power: powerOf(f), type: TRAITS[pet!.species].type, skill: f.skill },
        me: { trophy: p.trophy, wins: p.wins, losses: p.losses, streak: p.streak, best: p.best, guard: p.guard, rank: trophyRank(g, u), tier: t, next: n && { name: n.name, need: n.min - p.trophy }, log: p.log.slice(0, 8) },
        buffs: Object.entries(p.buffs).filter(([, x]) => x!.until > now).map(([kind, x]) => ({ kind, until: x!.until, power: x!.power })),
        shop: Object.entries(ITEMS).filter(([, x]) => x.price !== null).map(([id, x]) => ({ id, name: x.name, emoji: x.emoji, desc: x.desc, price: priceOf(g, x.price!), have: p.items[id] || 0 })),
        gearShop: Object.entries(GEAR).filter(([, x]) => x.price !== null).map(([id, x]) => ({ id, name: x.name, emoji: SLOTS[x.slot].emoji, rarity: RARITY[x.rarity].name, r: x.rarity, level: x.level, stat: gearStatText(x), price: priceOf(g, x.price!), have: id in p.gear })),
        items: Object.entries(p.items).filter(([id, x]) => x > 0 && ITEMS[id]).map(([id, x]) => ({ id, n: x, name: ITEMS[id].name, emoji: ITEMS[id].emoji, desc: ITEMS[id].desc, odds: ITEMS[id].box ? BOXES[ITEMS[id].box!].filter(([k]) => GEAR[k]).reduce((o, [k, w]) => { const r = RARITY[GEAR[k].rarity].name; o[r] = (o[r] || 0) + w; return o; }, {} as Record<string, number>) : null })),
        gear: Object.keys(p.gear).filter(id => GEAR[id]).map(id => ({ id, slot: GEAR[id].slot, emoji: SLOTS[GEAR[id].slot].emoji, slotName: SLOTS[GEAR[id].slot].name, rarity: RARITY[GEAR[id].rarity].name, r: GEAR[id].rarity, level: GEAR[id].level, stat: gearStatText(GEAR[id], p.gear[id]), on: p.equip[GEAR[id].slot] === id, ...enhanceInfo(g, u, id) })),
        games: Object.entries(PET_GAMES).map(([id, x]) => ({ id, ...x })),
        raid: raid && b && { name: b.name, emoji: b.emoji, desc: b.desc, level: raid.level, hp: raid.hp, max: raid.max, endsAt: raid.endsAt, rank: hits.slice(0, 10), people: hits.length, readyAt: (raid.hits[u]?.at ?? 0) + RAID_COOLDOWN },
        raidLog: last.map(x => ({ name: bossOf(x.boss).name, emoji: bossOf(x.boss).emoji, level: x.level, at: x.at, killed: x.killed, people: x.people, top: x.top })),
        // 상대 서버는 이름과 점수만 보여 주고, 누가 겨뤘는지는 내려 주지 않아요.
        war: { on: s.war, record: peekPets(g).war, tries: WAR_TRIES, now: war && { foe: serverNameOf(warFoe(war, g)), mine: war.score[g], theirs: war.score[warFoe(war, g)], myCount: war.count[g], foeCount: war.count[warFoe(war, g)], limit: war.limit, endsAt: war.endsAt, left: WAR_TRIES - (war.attacks[`${g}:${u}`]?.n || 0) } },
        club: club && { ...clubView(club), bonus: Math.round(clubView(club).level * GUILD_BONUS * 100), mine: mgr, members: [...club.members].sort((a, z) => (club.contrib[z] || 0) - (club.contrib[a] || 0)).map(id => ({ id, exp: club.contrib[id] || 0 })), requests: mgr ? club.requests : [] },
        clubCost: GUILD_COST, clubEmojis: GUILD_EMOJIS, boards, tiers: TIERS, channelId: s.channelId, raidAuto: s.raidAuto, raidHour: s.raidHour,
        people: await people(c.guild, [u, ...tb.map(x => x.id), ...boards.trophy.map(x => x.id), ...boards.power.map(x => x.id), ...boards.raid.map(x => x.id), ...hits.slice(0, 10).map(x => x.id), ...last.flatMap(x => x.top ? [x.top] : []), ...p.log.map(x => x.foe), ...(club?.members ?? []), ...(mgr ? club!.requests : [])]),
    };
}

export const petActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'pet.me.info': info,
    'pet.me.duel': c => { const r = duel(c.guild.id, c.userId, c.b.userId ? uid(c.b.userId) : null, c.b.tactic); return done(c, [r.result.win ? '🎉 이겼어요!' : '😢 졌어요.', r.note || `🏆 트로피 ${r.delta > 0 ? '+' : ''}${r.delta}`, r.points ? `💰 +${r.points}포인트` : '', care(r.care)], { fight: fightView(r.me, r.you, r.result), foe: r.foe }); },
    'pet.me.lead': c => { const p = switchPet(c.guild.id, c.userId, String(c.b.species || '')); touchPanel(c.guild.id); return { message: `🐾 대표 펫이 바뀌었어요: ${p.name} (레벨 ${p.level})` }; },
    'pet.me.team.set': c => { const r = toggleTeam(c.guild.id, c.userId, String(c.b.species || '')); return { message: `🤝 ${josa(r.name, '이', '가')} ${r.on ? '팀에 들어왔어요.' : '팀에서 빠졌어요.'}` }; },
    'pet.me.team.fight': c => {
        const r = teamDuel(c.guild.id, c.userId, c.b.wild === true, c.b.tactic), side = (l: Fighter[]) => l.map(f => ({ name: f.name, emoji: f.emoji, level: f.level }));
        return done(c, [r.win ? '🎉 우리 팀이 이겼어요!' : '😢 우리 팀이 졌어요.', r.note || `🏆 팀 트로피 ${r.delta > 0 ? '+' : ''}${r.delta}`, r.points ? `💰 +${r.points}포인트` : '', care(r.care)], { teamFight: { win: r.win, me: side(r.me), you: side(r.you), rounds: r.rounds, edge: r.edge } });
    },
    'pet.me.guard': c => ({ message: `이제 도전받으면 ${TACTICS[setGuard(c.guild.id, c.userId, c.b.tactic)].name} 전술로 막아요.` }),
    'pet.me.raid': c => { const r = raidAttack(c.guild.id, c.userId, c.b.tactic); return done(c, [r.killed ? '🎉 보스를 쓰러뜨렸어요!' : `피해 ${r.dmg.toLocaleString()}!`, r.weak ? '🎯 약점을 찔렀어요! 피해 +30%' : '', `${r.fight.turns}번 공격했고 ${r.fight.fainted ? '펫이 지쳐서 물러났어요.' : '끝까지 버텼어요.'}`, care(r.care)]); },
    'pet.me.war': c => { const r = warAttack(c.guild.id, c.userId, c.b.tactic); return done(c, [r.result.win ? '🎉 이겼어요! 우리 서버 +1점' : '😢 졌어요.', care(r.care)], { fight: fightView(r.me, r.you, r.result) }); },
    'pet.me.game.start': c => gameView(c, startPetGame(c.guild.id, c.userId, c.b.kind)),
    'pet.me.game.play': c => gameView(c, playPetGame(c.guild.id, c.userId, String(c.b.token || ''), String(c.b.v ?? ''))),
    'pet.me.buy': c => { const r = buyPetItem(c.guild.id, c.userId, String(c.b.id || ''), c.b.n ?? 1); return done(c, [`🛒 ${r.name}${r.count > 1 ? ` ${r.count}개` : ''} 구매 완료! (-${r.cost.toLocaleString()}포인트)`]); },
    'pet.me.use': c => done(c, [useItem(c.guild.id, c.userId, String(c.b.id || ''))]),
    'pet.me.equip': c => { const r = toggleGear(c.guild.id, c.userId, String(c.b.id || '')); return done(c, [r.on ? `${r.name} 장비를 끼웠어요.` : `${r.name} 장비를 뺐어요.`]); },
    'pet.me.enhance': c => { const r = enhanceGear(c.guild.id, c.userId, String(c.b.id || '')); return done(c, [r.ok ? `✨ 강화 성공! ${r.name} +${r.plus}` : `💨 강화에 실패했어요. ${r.name} +${r.plus} 그대로예요.`]); },
    'pet.me.club.create': c => { const x = createClub(c.guild.id, c.userId, c.b.name, c.b.emoji); return done(c, [`${x.emoji} ${x.name} 길드를 만들었어요!`]); },
    'pet.me.club.join': c => { const r = joinClub(c.guild.id, c.userId, String(c.b.id || '')); return done(c, [r.joined ? `${r.club.name} 길드에 들어갔어요!` : `${r.club.name} 길드에 신청했어요. 길드장이 받아 주면 들어가요.`]); },
    'pet.me.club.answer': c => { answerRequest(c.guild.id, c.userId, uid(c.b.userId), c.b.yes === true); return { message: c.b.yes === true ? '길드에 받았어요.' : '신청을 거절했어요.' }; },
    'pet.me.club.leave': c => { const r = leaveClub(c.guild.id, c.userId); return done(c, [`${r.name} 길드에서 나왔어요.${r.gone ? ' 남은 사람이 없어서 길드는 사라졌어요.' : ''}`]); },
    'pet.me.club.kick': c => { kickMember(c.guild.id, c.userId, uid(c.b.userId)); return { message: '길드에서 내보냈어요.' }; },
    'pet.me.club.pass': c => { passLeader(c.guild.id, c.userId, uid(c.b.userId)); return { message: '길드장을 넘겼어요.' }; },
    'pet.me.club.open': c => ({ message: setClubOpen(c.guild.id, c.userId, c.b.open === true).open ? '이제 누구나 바로 들어올 수 있어요.' : '이제 길드장이 받아 줘야 들어와요.' }),
    'pet.me.club.donate': c => { const r = donate(c.guild.id, c.userId, Number(c.b.amount)); return done(c, [`💰 길드 경험치 +${r.exp}${r.up ? ` · 길드 레벨 ${r.level} 달성!` : ''}`]); },
    // 아래는 매니저 이상
    'pet.admin.info': c => ({ settings: petSettings(c.guild.id), bosses: BOSSES.map(b => ({ id: b.id, name: b.name, emoji: b.emoji })) }),
    'pet.settings': c => {
        const patch: Record<string, unknown> = {}; for (const k of ['raidAuto', 'raidHour', 'pvpPoints', 'priceRate']) if (c.b[k] !== undefined) patch[k] = c.b[k];
        setPetSettings(c.guild.id, patch); if (c.b.war !== undefined && (c.b.war === true) !== petSettings(c.guild.id).war) setWarJoin(c.guild.id, c.b.war === true);
        touchPanel(c.guild.id);
    },
    'pet.panel': async c => { const id = c.b.channelId ? await setPetChannel(c.guild, c.guild.channels.cache.get(channel(c.guild, c.b.channelId)) as TextChannel) : await createPetChannel(c.guild); return { message: `#${c.guild.channels.cache.get(id)?.name ?? '펫'} 채널에 패널을 올렸어요.` }; },
    'pet.raid.start': c => { const r = startRaid(c.guild.id, Date.now(), c.b.boss ? String(c.b.boss) : undefined); touchPanel(c.guild.id); return { message: `${bossOf(r.boss).name} 보스를 불렀어요.` }; },
};
export const petUserActions = Object.keys(petActions).filter(a => a.startsWith('pet.me.'));
