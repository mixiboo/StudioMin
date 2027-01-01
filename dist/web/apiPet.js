"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.petUserActions = exports.petDevActions = exports.petActions = void 0;
const fun_1 = require("../services/fun");
const playPets_1 = require("../services/playPets");
const playData_1 = require("../services/playData");
const playViews_1 = require("../services/playViews");
const playRun_1 = require("../services/playRun");
const petCatalog_1 = require("../services/petCatalog");
const petBattle_1 = require("../services/petBattle");
const petData_1 = require("../services/petData");
const petArena_1 = require("../services/petArena");
const petClubs_1 = require("../services/petClubs");
const petGames_1 = require("../services/petGames");
const petAdventure_1 = require("../services/petAdventure");
const petWorld_1 = require("../services/petWorld");
const petRun_1 = require("../services/petRun");
const petEasy_1 = require("../services/petEasy");
const petEasyViews_1 = require("../services/petEasyViews");
const petEffects_1 = require("../services/petEffects");
const petDev_1 = require("../services/petDev");
const petHouse_1 = require("../services/petHouse");
const apiPlay_1 = require("./apiPlay");
const apiPetHouse_1 = require("./apiPetHouse");
const apiPetShared_1 = require("./apiPetShared");
const care = (r) => (0, playViews_1.careText)(r, '').trim();
const fightView = (me, you, r) => ({ win: r.win, edge: r.edge, hp: r.hp, max: r.max, me: { name: me.name, emoji: me.emoji, level: me.level }, you: { name: you.name, emoji: you.emoji, level: you.level }, turns: r.turns.map(t => ({ by: t.by, dmg: t.dmg, hp: t.hp, text: (0, petBattle_1.verb)(t, (t.by ? you : me).skill) })) });
const gameView = (c, v) => ({ game: { token: v.token, kind: v.kind, title: v.title, text: v.done && v.care ? (0, apiPetShared_1.bare)([v.text, care(v.care), ...((0, playRun_1.progress)(c.guild.id, c.userId), (0, playRun_1.takeNews)(c.guild.id, c.userId))].join('\n')) : v.text, cols: v.cols, buttons: v.buttons, done: v.done } });
const mats = (m) => Object.entries(m).map(([id, n]) => `${petWorld_1.MATS[id].emoji} ${petWorld_1.MATS[id].name} ${n}개`).join(' · ');
function advInfo(g, u) {
    const a = (0, petAdventure_1.advOf)(g, u), owned = (0, playPets_1.petsOf)(g, u), who = (s) => owned.find(p => p.species === s), set = (0, petBattle_1.wornSet)((0, petData_1.peekPlayer)(g, u).equip, owned[0]?.level ?? 0);
    return {
        here: (0, petAdventure_1.hereOf)(a), today: (0, petAdventure_1.todayRegion)(a), cleared: (0, petAdventure_1.clearedCount)(a), costs: { stage: petAdventure_1.ADV_ENERGY, boss: petAdventure_1.BOSS_ENERGY }, team: (0, playPets_1.teamOf)(g, u).filter(p => p.level >= 3).map(p => ({ emoji: p.emoji, name: p.name })),
        regions: petWorld_1.REGION_IDS.map(id => {
            const r = petWorld_1.REGIONS[id], gift = petWorld_1.STAR_GIFTS[a.gifts[id] ?? 0];
            return { id, name: r.name, emoji: r.emoji, desc: r.desc, from: r.from, to: r.to, open: (0, petAdventure_1.isOpen)(a, id), cleared: (0, petAdventure_1.isCleared)(a, id), top: (0, petAdventure_1.topStage)(a, id), stars: a.stars[id] ?? [], sum: (0, petAdventure_1.starsIn)(a, id), max: petWorld_1.STAGES * 3, gift: gift ? { n: gift.n, name: petCatalog_1.ITEMS[gift.item].name, emoji: petCatalog_1.ITEMS[gift.item].emoji } : null, home: r.home.map(s => playPets_1.SPECIES[s].adult),
                stages: Array.from({ length: petWorld_1.STAGES }, (_, i) => { const x = (0, petAdventure_1.stageFoe)(id, i + 1); return { name: x.foe.name, emoji: x.foe.emoji, level: x.foe.level, power: (0, petBattle_1.powerOf)(x.foe), hint: x.hint, boss: x.boss }; }) };
        }),
        mats: Object.entries(petWorld_1.MATS).map(([id, m]) => ({ id, ...m, n: a.mats[id] || 0 })), trips: a.trips.map(t => ({ species: t.species, region: t.region, hours: t.hours, at: t.at, until: t.until, name: who(t.species)?.name ?? '펫', emoji: who(t.species)?.emoji ?? '🐾' })), slots: (0, petAdventure_1.tripSlots)(a), dm: a.dm === true,
        free: (0, petAdventure_1.canTrip)(g, u).map(p => ({ species: p.species, name: p.name, emoji: p.emoji, level: p.level, bonus: Object.fromEntries(petWorld_1.REGION_IDS.map(r => [r, (0, petAdventure_1.tripBonus)(p.species, r)])), home: petWorld_1.REGION_IDS.find(r => petWorld_1.REGIONS[r].home.includes(p.species)) })), hours: Object.entries(petWorld_1.TRIPS).map(([h, t]) => ({ h: Number(h), ...t })),
        recipes: Object.keys(petWorld_1.RECIPES).map(id => { const x = (0, petAdventure_1.craftInfo)(g, u, id), gear = x.kind === 'gear' ? petCatalog_1.GEAR[x.id] : null; return { id, region: x.region, name: x.name, kind: x.kind, have: x.have, ok: x.ok, points: x.points, cost: x.cost, emoji: gear ? petCatalog_1.SLOTS[gear.slot].emoji : petCatalog_1.ITEMS[x.id].emoji, desc: gear ? (0, petCatalog_1.gearStatText)(gear) : petCatalog_1.ITEMS[x.id].desc, rarity: gear ? petCatalog_1.RARITY[gear.rarity].name : null, level: gear?.level ?? 0 }; }),
        sets: Object.fromEntries(Object.entries(petCatalog_1.GEAR_SETS).map(([id, s]) => [id, { name: s.name, text: (0, petCatalog_1.gearSetText)(id), on: id === set }])), board: (0, petAdventure_1.advBoard)(g, 10),
    };
}
const advView = (r) => ({ region: r.region, opened: r.opened, first: r.first, ...(r.single ? { fight: fightView(r.me[0], r.foe, r.single) } : { bossFight: { win: r.win, edge: r.edge, foe: { name: r.foe.name, emoji: r.foe.emoji, level: r.foe.level, max: r.foe.hp }, rounds: r.rounds.map(x => ({ name: r.me[x.me].name, emoji: r.me[x.me].emoji, hp: x.hp[0], max: r.me[x.me].hp, boss: x.hp[1] })) } }) });
function easyView(g, u) {
    const x = (0, petEasy_1.easyInfo)(g, u), k = x.pick;
    return { plan: (0, petEasy_1.carePlan)(g, u), step: (0, petEasy_1.nextStep)(g, u), runs: x.runs, max: petEasy_1.EASY_MAX, power: x.power, effects: (0, petEffects_1.activeEffects)(x.effects), regen: Math.round((0, petData_1.energyRegen)(g, u) / 60000),
        pick: k && { region: petWorld_1.REGIONS[k.region].name, regionEmoji: petWorld_1.REGIONS[k.region].emoji, stage: k.stage, boss: k.boss, name: k.name, emoji: k.emoji, level: k.level, power: k.power, chance: Math.round(k.chance * 100), text: (0, petEasy_1.chanceText)(k.chance), cost: k.cost, fresh: k.fresh } };
}
async function info(c) {
    const gift = (0, petData_1.giftEgg)(c.guild.id, c.userId);
    (0, petData_1.claimDex)(c.guild.id, c.userId);
    const g = c.guild.id, u = c.userId, p = (0, petData_1.peekPlayer)(g, u), now = Date.now(), pet = (0, playPets_1.petOf)(g, u), f = pet ? (0, petBattle_1.myFighter)(g, u) : null, s = (0, petData_1.petSettings)(g), raid = (0, petArena_1.currentRaid)(g), war = (0, petArena_1.warOf)(g), club = (0, petBattle_1.clubOf)(g, u), t = (0, petCatalog_1.tierOf)(p.trophy), n = (0, petCatalog_1.nextTier)(p.trophy);
    const boards = { trophy: (0, petArena_1.trophyBoard)(g, 15), power: (0, petArena_1.powerBoard)(g, 15), raid: (0, petArena_1.raidBoard)(g), club: (0, petClubs_1.clubBoard)(g, 50), server: (0, petArena_1.serverBoard)([...c.client.guilds.cache.keys()], petRun_1.serverNameOf) };
    const hits = raid ? (0, petArena_1.raidRanking)(raid) : [], last = (0, petData_1.peekPets)(g).raidLog.slice(0, 5), mgr = (0, petBattle_1.clubOf)(g, u)?.leader === u, b = raid && (0, petCatalog_1.bossOf)(raid.boss);
    const owned = (0, playPets_1.petsOf)(g, u), team = (0, playPets_1.teamOf)(g, u), dex = new Set((0, playPets_1.dexOf)(g, u)), tb = (0, petArena_1.teamBoard)(g, 10), hn = (0, petHouse_1.houseNews)(g, u), homes = (0, petHouse_1.houseBoard)(g, 10).filter(x => x.hearts || x.level > 1);
    return {
        gift, pets: owned.map((x, i) => ({ species: x.species, name: x.name, emoji: x.emoji, level: x.level, stars: x.stars, rarity: x.rarity, speciesName: x.speciesName, type: petCatalog_1.TRAITS[x.species].type, lead: !i, team: team.some(t => t.species === x.species), away: !!(0, petAdventure_1.tripOf)((0, petAdventure_1.advOf)(g, u), x.species) })),
        dex: { rarities: petCatalog_1.RARITY, list: Object.entries(playPets_1.SPECIES).map(([id, x]) => ({ rarity: x.rarity, ...(x.season ? { season: playPets_1.SEASONS[x.season] } : {}), ...(dex.has(id) ? { name: x.name, emoji: x.adult } : {}) })), season: playPets_1.SEASONS[(0, playPets_1.seasonOf)()], have: dex.size, pity: p.pity ?? 0, pityMax: petCatalog_1.EGG_PITY, rewards: petCatalog_1.DEX_REWARDS.map((d, i) => ({ ...d, paid: i < (p.dexPaid ?? 0) })) },
        eggs: ['egg1', 'egg2'].map(id => ({ id, name: petCatalog_1.ITEMS[id].name, emoji: petCatalog_1.ITEMS[id].emoji, desc: petCatalog_1.ITEMS[id].desc, n: p.items[id] || 0, price: petCatalog_1.ITEMS[id].price === null ? null : (0, petData_1.priceOf)(g, petCatalog_1.ITEMS[id].price) })),
        adv: advInfo(g, u), easy: easyView(g, u),
        house: { news: hn.hearts + hn.notes + hn.gifts.length, board: homes },
        team: { ready: (0, petArena_1.teamReady)(g, u), trophy: p.team?.trophy ?? 1000, wins: p.team?.wins ?? 0, losses: p.team?.losses ?? 0, board: tb },
        points: (0, fun_1.funUser)(g, u).points, energy: (0, petData_1.energyOf)(g, u), costs: { team: petArena_1.TEAM_ENERGY, pvp: petArena_1.PVP_ENERGY, raid: petArena_1.RAID_ENERGY, game: petArena_1.GAME_ENERGY }, tactics: Object.entries(petCatalog_1.TACTICS).map(([id, x]) => ({ id, name: x.name, emoji: x.emoji, beats: petCatalog_1.TACTICS[x.beats].name })),
        stats: f && { hp: f.hp, atk: f.atk, def: f.def, spd: f.spd, crit: Math.round(f.crit * 100), power: (0, petBattle_1.powerOf)(f), type: petCatalog_1.TRAITS[pet.species].type, skill: f.skill },
        me: { trophy: p.trophy, wins: p.wins, losses: p.losses, streak: p.streak, best: p.best, guard: p.guard, rank: (0, petArena_1.trophyRank)(g, u), tier: t, next: n && { name: n.name, need: n.min - p.trophy }, log: p.log.slice(0, 8) },
        buffs: Object.entries(p.buffs).filter(([, x]) => x.until > now).map(([kind, x]) => ({ kind, until: x.until, power: x.power })),
        shop: Object.entries(petCatalog_1.ITEMS).filter(([, x]) => x.price !== null).map(([id, x]) => ({ id, name: x.name, emoji: x.emoji, desc: x.desc, price: (0, petData_1.priceOf)(g, x.price), have: p.items[id] || 0 })),
        gearShop: Object.entries(petCatalog_1.GEAR).filter(([, x]) => x.price !== null).map(([id, x]) => ({ id, name: x.name, emoji: petCatalog_1.SLOTS[x.slot].emoji, rarity: petCatalog_1.RARITY[x.rarity].name, r: x.rarity, level: x.level, stat: (0, petCatalog_1.gearStatText)(x), price: (0, petData_1.priceOf)(g, x.price), have: id in p.gear })),
        items: Object.entries(p.items).filter(([id, x]) => x > 0 && petCatalog_1.ITEMS[id]).map(([id, x]) => ({ id, n: x, name: petCatalog_1.ITEMS[id].name, emoji: petCatalog_1.ITEMS[id].emoji, desc: petCatalog_1.ITEMS[id].desc, odds: petCatalog_1.ITEMS[id].box ? petCatalog_1.BOXES[petCatalog_1.ITEMS[id].box].filter(([k]) => petCatalog_1.GEAR[k]).reduce((o, [k, w]) => { const r = petCatalog_1.RARITY[petCatalog_1.GEAR[k].rarity].name; o[r] = (o[r] || 0) + w; return o; }, {}) : null })),
        gear: Object.keys(p.gear).filter(id => petCatalog_1.GEAR[id]).map(id => ({ id, slot: petCatalog_1.GEAR[id].slot, emoji: petCatalog_1.SLOTS[petCatalog_1.GEAR[id].slot].emoji, slotName: petCatalog_1.SLOTS[petCatalog_1.GEAR[id].slot].name, rarity: petCatalog_1.RARITY[petCatalog_1.GEAR[id].rarity].name, r: petCatalog_1.GEAR[id].rarity, level: petCatalog_1.GEAR[id].level, stat: (0, petCatalog_1.gearStatText)(petCatalog_1.GEAR[id], p.gear[id]), on: p.equip[petCatalog_1.GEAR[id].slot] === id, ...(0, petData_1.enhanceInfo)(g, u, id) })),
        games: Object.entries(petGames_1.PET_GAMES).map(([id, x]) => ({ id, ...x })),
        raid: raid && b && { name: b.name, emoji: b.emoji, desc: b.desc, level: raid.level, hp: raid.hp, max: raid.max, endsAt: raid.endsAt, rank: hits.slice(0, 10), people: hits.length, readyAt: (raid.hits[u]?.at ?? 0) + petArena_1.RAID_COOLDOWN },
        raidLog: last.map(x => ({ name: (0, petCatalog_1.bossOf)(x.boss).name, emoji: (0, petCatalog_1.bossOf)(x.boss).emoji, level: x.level, at: x.at, killed: x.killed, people: x.people, top: x.top })),
        war: { on: s.war, record: (0, petData_1.peekPets)(g).war, tries: petArena_1.WAR_TRIES, now: war && { foe: (0, petRun_1.serverNameOf)((0, petArena_1.warFoe)(war, g)), mine: war.score[g], theirs: war.score[(0, petArena_1.warFoe)(war, g)], myCount: war.count[g], foeCount: war.count[(0, petArena_1.warFoe)(war, g)], limit: war.limit, endsAt: war.endsAt, left: petArena_1.WAR_TRIES - (war.attacks[`${g}:${u}`]?.n || 0) } },
        club: club && { ...(0, petClubs_1.clubView)(club), bonus: Math.round((0, petClubs_1.clubView)(club).level * petCatalog_1.GUILD_BONUS * 100), mine: mgr, members: [...club.members].sort((a, z) => (club.contrib[z] || 0) - (club.contrib[a] || 0)).map(id => ({ id, exp: club.contrib[id] || 0 })), requests: mgr ? club.requests : [] },
        clubCost: petCatalog_1.GUILD_COST, clubEmojis: petCatalog_1.GUILD_EMOJIS, boards, tiers: petCatalog_1.TIERS, channelId: s.channelId, raidAuto: s.raidAuto, raidHour: s.raidHour,
        people: await (0, apiPlay_1.people)(c.guild, [u, ...homes.map(x => x.id), ...tb.map(x => x.id), ...(0, petAdventure_1.advBoard)(g, 10).map(x => x.id), ...boards.trophy.map(x => x.id), ...boards.power.map(x => x.id), ...boards.raid.map(x => x.id), ...hits.slice(0, 10).map(x => x.id), ...last.flatMap(x => x.top ? [x.top] : []), ...p.log.map(x => x.foe), ...(club?.members ?? []), ...(mgr ? club.requests : [])]),
    };
}
exports.petActions = {
    ...apiPetHouse_1.houseActions,
    'pet.me.info': info,
    'pet.me.duel': c => { const r = (0, petArena_1.duel)(c.guild.id, c.userId, c.b.userId ? (0, apiPetShared_1.uid)(c.b.userId) : null, c.b.tactic); return (0, apiPetShared_1.done)(c, [r.result.win ? '🎉 이겼어요!' : '😢 졌어요.', r.note || `🏆 트로피 ${r.delta > 0 ? '+' : ''}${r.delta}`, r.points ? `💰 +${r.points}포인트` : '', care(r.care)], { fight: fightView(r.me, r.you, r.result), foe: r.foe }); },
    'pet.me.lead': c => { const p = (0, playPets_1.switchPet)(c.guild.id, c.userId, String(c.b.species || '')); (0, petRun_1.touchPanel)(c.guild.id); return { message: `🐾 대표 펫이 바뀌었어요: ${p.name} (레벨 ${p.level})` }; },
    'pet.me.team.set': c => { const r = (0, playPets_1.toggleTeam)(c.guild.id, c.userId, String(c.b.species || '')); return { message: `🤝 ${(0, playData_1.josa)(r.name, '이', '가')} ${r.on ? '팀에 들어왔어요.' : '팀에서 빠졌어요.'}` }; },
    'pet.me.team.fight': c => {
        const r = (0, petArena_1.teamDuel)(c.guild.id, c.userId, c.b.wild === true, c.b.tactic), side = (l) => l.map(f => ({ name: f.name, emoji: f.emoji, level: f.level }));
        return (0, apiPetShared_1.done)(c, [r.win ? '🎉 우리 팀이 이겼어요!' : '😢 우리 팀이 졌어요.', r.note || `🏆 팀 트로피 ${r.delta > 0 ? '+' : ''}${r.delta}`, r.points ? `💰 +${r.points}포인트` : '', care(r.care)], { teamFight: { win: r.win, me: side(r.me), you: side(r.you), rounds: r.rounds, edge: r.edge } });
    },
    'pet.me.adv.fight': c => {
        const r = (0, petAdventure_1.adventure)(c.guild.id, c.userId, c.b.region, Number(c.b.stage), c.b.tactic);
        return (0, apiPetShared_1.done)(c, [r.win ? `🎉 ${r.stage}단계 성공! ${'⭐'.repeat(r.stars)}` : `😢 ${r.foe.name}에게 졌어요. 장비를 만들거나 강화해 보세요.`, r.points ? `💰 +${r.points.toLocaleString()}포인트` : '', mats(r.mats) + (r.win && r.today ? ' (오늘의 지역 2배)' : ''), r.items.length ? `🎁 ${r.items.map(id => petCatalog_1.ITEMS[id].name).join(' · ')}` : '', r.opened ? `🗺️ 새 지역 ${petWorld_1.REGIONS[r.opened].name} 열림!` : '', care(r.care)], advView(r));
    },
    'pet.me.adv.send': c => { const t = (0, petAdventure_1.sendTrip)(c.guild.id, c.userId, c.b.species, c.b.region, Number(c.b.hours)); return (0, apiPetShared_1.done)(c, [`🧭 ${(0, playData_1.josa)(t.name, '이', '가')} ${(0, playData_1.josa)(petWorld_1.REGIONS[t.region].name, '으로', '로')} 떠났어요. ${t.hours}시간 뒤에 돌아와요!`]); },
    'pet.me.adv.back': c => { const l = (0, petAdventure_1.claimTrips)(c.guild.id, c.userId); return (0, apiPetShared_1.done)(c, !l.length ? ['아직 돌아온 펫이 없어요.'] : l.flatMap(t => [`${t.emoji} ${(0, playData_1.josa)(t.name, '이', '가')} 돌아왔어요! ${mats(t.mats)} · 경험치 +${t.exp}${t.leveled ? ` · 레벨 ${t.level}` : ''}`, t.event ? `${t.event}${t.points ? ` +${t.points}포인트` : ''}${t.item ? ` ${petCatalog_1.ITEMS[t.item].emoji} ${petCatalog_1.ITEMS[t.item].name}` : ''}` : ''])); },
    'pet.me.adv.call': c => { (0, petAdventure_1.cancelTrip)(c.guild.id, c.userId, String(c.b.species || '')); return { message: '펫을 불러들였어요. 이번에는 빈손으로 돌아왔어요.' }; },
    'pet.me.adv.dm': c => ({ message: (0, petAdventure_1.setTripDm)(c.guild.id, c.userId, c.b.on === true) ? '펫이 돌아오면 DM으로 알려 드릴게요.' : '이제 DM을 보내지 않아요.' }),
    'pet.me.craft': c => { const r = (0, petAdventure_1.craft)(c.guild.id, c.userId, String(c.b.id || '')); return (0, apiPetShared_1.done)(c, [`🔨 ${(0, playData_1.josa)(r.name, '을', '를')} 만들었어요!${r.worn ? ' 바로 끼웠어요.' : r.kind === 'gear' ? ' 가방에서 끼울 수 있어요.' : ' 가방에 넣었어요.'}`]); },
    'pet.me.care': c => (0, apiPetShared_1.done)(c, [(0, petEasyViews_1.careAllText)((0, petEasy_1.careAll)(c.guild.id, c.userId))]),
    'pet.me.easy.fight': c => {
        const r = (0, petEasy_1.easyBattle)(c.guild.id, c.userId, c.b.all === true ? petEasy_1.EASY_MAX : 1), last = r.fights[r.fights.length - 1];
        return (0, apiPetShared_1.done)(c, [r.fights.length > 1 ? `⚔️ ${r.fights.length}번 싸워서 ${r.wins}번 이겼어요!` : r.wins ? '🎉 이겼어요!' : '😢 졌어요.', `경험치 +${r.exp.toLocaleString()}${r.points ? ` · 💰 +${r.points.toLocaleString()}포인트` : ''}`], { easyRun: { wins: r.wins, stop: r.stop, text: (0, apiPetShared_1.bare)((0, petEasyViews_1.easyRunText)(r)), fights: r.fights.map(f => ({ win: f.win, stars: f.stars, emoji: f.foe.emoji, name: f.foe.name, region: petWorld_1.REGIONS[f.region].name, stage: f.stage })) }, easyFight: last.single ? fightView(last.me[0], last.foe, last.single) : null });
    },
    'pet.me.easy.duel': c => { const r = (0, petArena_1.duel)(c.guild.id, c.userId, null, (0, petEasy_1.anyTactic)()); return (0, apiPetShared_1.done)(c, [r.result.win ? '🎉 이겼어요!' : '😢 졌어요.', r.note || `🏆 트로피 ${r.delta > 0 ? '+' : ''}${r.delta}`, r.points ? `💰 +${r.points}포인트` : '', care(r.care)], { easyFight: fightView(r.me, r.you, r.result) }); },
    'pet.me.easy.equip': c => (0, apiPetShared_1.done)(c, [(0, petEasyViews_1.equipText)((0, petEasy_1.autoEquip)(c.guild.id, c.userId))]),
    'pet.me.easy.dress': c => (0, apiPetShared_1.done)(c, [(0, petEasyViews_1.dressText)((0, petEasy_1.autoDress)(c.guild.id, c.userId))]),
    'pet.me.guard': c => ({ message: `이제 도전받으면 ${petCatalog_1.TACTICS[(0, petArena_1.setGuard)(c.guild.id, c.userId, c.b.tactic)].name} 전술로 막아요.` }),
    'pet.me.raid': c => { const r = (0, petArena_1.raidAttack)(c.guild.id, c.userId, c.b.tactic); return (0, apiPetShared_1.done)(c, [r.killed ? '🎉 보스를 쓰러뜨렸어요!' : `피해 ${r.dmg.toLocaleString()}!`, r.weak ? '🎯 약점을 찔렀어요! 피해 +30%' : '', `${r.fight.turns}번 공격했고 ${r.fight.fainted ? '펫이 지쳐서 물러났어요.' : '끝까지 버텼어요.'}`, care(r.care)]); },
    'pet.me.war': c => { const r = (0, petArena_1.warAttack)(c.guild.id, c.userId, c.b.tactic); return (0, apiPetShared_1.done)(c, [r.result.win ? '🎉 이겼어요! 우리 서버 +1점' : '😢 졌어요.', care(r.care)], { fight: fightView(r.me, r.you, r.result) }); },
    'pet.me.game.start': c => gameView(c, (0, petGames_1.startPetGame)(c.guild.id, c.userId, c.b.kind)),
    'pet.me.game.play': c => gameView(c, (0, petGames_1.playPetGame)(c.guild.id, c.userId, String(c.b.token || ''), String(c.b.v ?? ''))),
    'pet.me.buy': c => { const r = (0, petData_1.buyPetItem)(c.guild.id, c.userId, String(c.b.id || ''), c.b.n ?? 1); return (0, apiPetShared_1.done)(c, [`🛒 ${r.name}${r.count > 1 ? ` ${r.count}개` : ''} 구매 완료! (-${r.cost.toLocaleString()}포인트)`]); },
    'pet.me.use': c => (0, apiPetShared_1.done)(c, [(0, petData_1.useItem)(c.guild.id, c.userId, String(c.b.id || ''))]),
    'pet.me.equip': c => { const r = (0, petData_1.toggleGear)(c.guild.id, c.userId, String(c.b.id || '')); return (0, apiPetShared_1.done)(c, [r.on ? `${r.name} 장비를 끼웠어요.` : `${r.name} 장비를 뺐어요.`]); },
    'pet.me.enhance': c => { const r = (0, petData_1.enhanceGear)(c.guild.id, c.userId, String(c.b.id || '')); return (0, apiPetShared_1.done)(c, [r.ok ? `✨ 강화 성공! ${r.name} +${r.plus}` : `💨 강화에 실패했어요. ${r.name} +${r.plus} 그대로예요.`]); },
    'pet.me.club.create': c => { const x = (0, petClubs_1.createClub)(c.guild.id, c.userId, c.b.name, c.b.emoji); return (0, apiPetShared_1.done)(c, [`${x.emoji} ${x.name} 길드를 만들었어요!`]); },
    'pet.me.club.join': c => { const r = (0, petClubs_1.joinClub)(c.guild.id, c.userId, String(c.b.id || '')); return (0, apiPetShared_1.done)(c, [r.joined ? `${r.club.name} 길드에 들어갔어요!` : `${r.club.name} 길드에 신청했어요. 길드장이 받아 주면 들어가요.`]); },
    'pet.me.club.answer': c => { (0, petClubs_1.answerRequest)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId), c.b.yes === true); return { message: c.b.yes === true ? '길드에 받았어요.' : '신청을 거절했어요.' }; },
    'pet.me.club.leave': c => { const r = (0, petClubs_1.leaveClub)(c.guild.id, c.userId); return (0, apiPetShared_1.done)(c, [`${r.name} 길드에서 나왔어요.${r.gone ? ' 남은 사람이 없어서 길드는 사라졌어요.' : ''}`]); },
    'pet.me.club.kick': c => { (0, petClubs_1.kickMember)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId)); return { message: '길드에서 내보냈어요.' }; },
    'pet.me.club.pass': c => { (0, petClubs_1.passLeader)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId)); return { message: '길드장을 넘겼어요.' }; },
    'pet.me.club.open': c => ({ message: (0, petClubs_1.setClubOpen)(c.guild.id, c.userId, c.b.open === true).open ? '이제 누구나 바로 들어올 수 있어요.' : '이제 길드장이 받아 줘야 들어와요.' }),
    'pet.me.club.donate': c => { const r = (0, petClubs_1.donate)(c.guild.id, c.userId, Number(c.b.amount)); return (0, apiPetShared_1.done)(c, [`💰 길드 경험치 +${r.exp}${r.up ? ` · 길드 레벨 ${r.level} 달성!` : ''}`]); },
    'pet.admin.info': c => ({ settings: (0, petData_1.petSettings)(c.guild.id), bosses: petCatalog_1.BOSSES.map(b => ({ id: b.id, name: b.name, emoji: b.emoji })) }),
    'pet.settings': c => {
        const patch = {};
        for (const k of ['raidAuto', 'raidHour', 'pvpPoints', 'priceRate'])
            if (c.b[k] !== undefined)
                patch[k] = c.b[k];
        (0, petData_1.setPetSettings)(c.guild.id, patch);
        if (c.b.war !== undefined && (c.b.war === true) !== (0, petData_1.petSettings)(c.guild.id).war)
            (0, petRun_1.setWarJoin)(c.guild.id, c.b.war === true);
        (0, petRun_1.touchPanel)(c.guild.id);
    },
    'pet.panel': async (c) => { const id = c.b.channelId ? await (0, petRun_1.setPetChannel)(c.guild, c.guild.channels.cache.get((0, apiPlay_1.channel)(c.guild, c.b.channelId))) : await (0, petRun_1.createPetChannel)(c.guild); return { message: `#${c.guild.channels.cache.get(id)?.name ?? '펫'} 채널에 패널을 올렸어요.` }; },
    'pet.raid.start': c => { const r = (0, petArena_1.startRaid)(c.guild.id, Date.now(), c.b.boss ? String(c.b.boss) : undefined); (0, petRun_1.touchPanel)(c.guild.id); return { message: `${(0, petCatalog_1.bossOf)(r.boss).name} 보스를 불렀어요.` }; },
};
exports.petDevActions = {
    'dev.pet.info': c => ({ now: (0, petDev_1.devView)(c.guild.id, c.userId), limits: petDev_1.DEV_LIMITS, names: petDev_1.DEV_NAMES, gifts: Object.entries(petDev_1.DEV_GIFTS).map(([id, [name, desc]]) => ({ id, name, desc })) }),
    'dev.pet.set': c => ({ message: `바꿨어요. ${(0, petDev_1.devSetPet)(c.guild.id, c.userId, c.b.values && typeof c.b.values === 'object' ? c.b.values : {}).join(' · ')}` }),
    'dev.pet.gift': c => ({ message: (0, petDev_1.devGift)(c.guild.id, c.userId, c.b.kind) }),
};
exports.petUserActions = Object.keys(exports.petActions).filter(a => a.startsWith('pet.me.'));
