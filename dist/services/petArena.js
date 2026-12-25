"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.warFoe = exports.warOf = exports.teamReady = exports.WAR_REST = exports.WAR_TRIES = exports.WAR_HOURS = exports.RAID_HOURS = exports.RAID_COOLDOWN = exports.TEAM_EXP = exports.TEAM_POINTS = exports.TEAM_PAID = exports.TEAM_SIZE = exports.TEAM_ENERGY = exports.RAID_EGG = exports.LEVEL_GAP = exports.WAR_EXP = exports.RAID_EXP = exports.DUEL_EXP = exports.LOSS_CAP = exports.SAME_FOE = exports.PVP_PAID = exports.GAME_ENERGY = exports.RAID_ENERGY = exports.PVP_ENERGY = void 0;
exports.petExp = petExp;
exports.clubExp = clubExp;
exports.setGuard = setGuard;
exports.rollSeason = rollSeason;
exports.pickFoe = pickFoe;
exports.duel = duel;
exports.teamFight = teamFight;
exports.teamDuel = teamDuel;
exports.teamBoard = teamBoard;
exports.currentRaid = currentRaid;
exports.startRaid = startRaid;
exports.raidAttack = raidAttack;
exports.raidRanking = raidRanking;
exports.tickRaid = tickRaid;
exports.tickWars = tickWars;
exports.startWar = startWar;
exports.warAttack = warAttack;
exports.endWar = endWar;
exports.trophyBoard = trophyBoard;
exports.trophyRank = trophyRank;
exports.powerBoard = powerBoard;
exports.raidBoard = raidBoard;
exports.serverBoard = serverBoard;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const petCatalog_1 = require("./petCatalog");
const petBattle_1 = require("./petBattle");
const petData_1 = require("./petData");
const HOUR = 3600000;
exports.PVP_ENERGY = 2, exports.RAID_ENERGY = 2, exports.GAME_ENERGY = 1;
exports.PVP_PAID = 10, exports.SAME_FOE = 3, exports.LOSS_CAP = 5;
exports.DUEL_EXP = { win: 90, lose: 50 }, exports.RAID_EXP = { hit: 70, kill: 150, fail: 50 }, exports.WAR_EXP = { win: 120, lose: 60 };
exports.LEVEL_GAP = 3;
exports.RAID_EGG = 0.2;
exports.TEAM_ENERGY = 3, exports.TEAM_SIZE = 3, exports.TEAM_PAID = 5, exports.TEAM_POINTS = 30, exports.TEAM_EXP = { win: 120, lose: 70 };
exports.RAID_COOLDOWN = 5 * 60000, exports.RAID_HOURS = 23;
exports.WAR_HOURS = 24, exports.WAR_TRIES = 3, exports.WAR_REST = 6 * HOUR;
function today(p, now) { const date = (0, fun_1.kstDate)(now); if (p.day?.date !== date)
    p.day = { date, paid: 0, lost: 0, foes: {} }; return p.day; }
function pushLog(p, l) { p.log.unshift(l); if (p.log.length > 15)
    p.log.length = 15; }
function petExp(guildId, userId, base, now = Date.now()) { const b = (0, petData_1.peekPlayer)(guildId, userId).buffs.exp; return base * (1 + (b && b.until > now ? b.power : 0) + (0, petData_1.myEffects)(guildId, userId).train / 100); }
function clubExp(guildId, userId, n) { const c = (0, petBattle_1.clubOf)(guildId, userId); if (!c)
    return; c.exp += n; c.contrib[userId] = (c.contrib[userId] || 0) + n; }
function setGuard(guildId, userId, t) { if (!(0, petCatalog_1.isTactic)(t))
    throw new Error('전술을 다시 골라 주세요.'); (0, petData_1.player)(guildId, userId).guard = t; (0, petData_1.savePets)(); return t; }
function rollSeason(guildId, now = Date.now()) {
    const month = (0, fun_1.kstDate)(now).slice(0, 7), g = (0, petData_1.petGuild)(guildId);
    if (!g.season) {
        g.season = month;
        return null;
    }
    if (g.season === month)
        return null;
    const list = Object.entries(g.users).filter(([, p]) => p.season > 0).sort((a, b) => b[1].trophy - a[1].trophy), old = g.season;
    g.season = month;
    for (const [id, p] of list) {
        const t = (0, petCatalog_1.tierOf)(p.trophy);
        (0, fun_1.addPoints)(guildId, id, t.points, `펫 랭크 시즌 보상: ${t.name}`);
        if (t.box)
            (0, petData_1.giveItem)(guildId, id, t.box);
        p.trophy = Math.round(petCatalog_1.START_TROPHY + (p.trophy - petCatalog_1.START_TROPHY) / 2);
        p.season = 0;
    }
    for (const [id, p] of Object.entries(g.users))
        if (p.team?.season) {
            (0, petData_1.giveItem)(guildId, id, 'egg1');
            p.team.trophy = Math.round(petCatalog_1.START_TROPHY + (p.team.trophy - petCatalog_1.START_TROPHY) / 2);
            p.team.season = 0;
        }
    (0, petData_1.savePets)();
    if (list.length)
        (0, petData_1.notifyPets)(guildId, { title: `🏆 ${Number(old.slice(5))}월 펫 랭크 시즌이 끝났어요`, text: list.slice(0, 3).map(([id], i) => `${['🥇', '🥈', '🥉'][i]} <@${id}>`).join('\n') + `\n\n랭크전을 한 ${list.length}명에게 등급 보상을 드렸어요. 새 시즌이 시작됐어요!`, color: 0xf3cf8a });
    return list.length;
}
function pickFoe(guildId, userId, now = Date.now(), rng = Math.random) {
    const mine = (0, petData_1.peekPlayer)(guildId, userId), day = mine.day?.date === (0, fun_1.kstDate)(now) ? mine.day.foes : {};
    const list = (0, petData_1.fighters)(guildId, now).filter(u => u !== userId).map(u => ({ u, d: Math.abs((0, petData_1.peekPlayer)(guildId, u).trophy - mine.trophy) + (day[u] || 0) * 150 })).sort((a, b) => a.d - b.d).slice(0, 4);
    if (!list.length)
        throw new Error('아직 겨룰 상대가 없어요. 다른 멤버도 펫을 레벨 3까지 키우면 대결할 수 있어요.');
    return list[Math.floor(rng() * list.length)].u;
}
const ranked = (guildId, userId, pet, foeLevel, now) => (0, petBattle_1.fighterOf)(guildId, userId, pet, now, Math.min(pet.level, foeLevel + exports.LEVEL_GAP), petBattle_1.PVP_WEAR);
function duel(guildId, userId, foe, tactic, now = Date.now(), rng = Math.random) {
    if (!(0, petCatalog_1.isTactic)(tactic))
        throw new Error('전술을 골라 주세요.');
    const pet = (0, petData_1.readyPet)(guildId, userId, now);
    rollSeason(guildId, now);
    if (foe === userId)
        throw new Error('나와는 겨룰 수 없어요. 다른 멤버를 골라 주세요.');
    const target = foe || pickFoe(guildId, userId, now, rng), fp = (0, playPets_1.petOf)(guildId, target, now);
    if (!fp)
        throw new Error('그 멤버는 아직 펫을 키우지 않아요.');
    if (fp.level < 3)
        throw new Error('그 멤버의 펫은 아직 알이에요. 태어난 뒤에 겨뤄 주세요.');
    (0, petData_1.spendEnergy)(guildId, userId, exports.PVP_ENERGY, now);
    const a = (0, petData_1.player)(guildId, userId), b = (0, petData_1.player)(guildId, target), me = ranked(guildId, userId, pet, fp.level, now), you = ranked(guildId, target, fp, pet.level, now);
    const result = (0, petBattle_1.fight)(me, you, tactic, b.guard, rng), win = result.win, day = today(a, now), fday = today(b, now);
    day.foes[target] = (day.foes[target] || 0) + 1;
    let delta = 0, points = 0, note = '';
    if (day.foes[target] > exports.SAME_FOE)
        note = `오늘 이 상대와 ${exports.SAME_FOE}번 넘게 겨뤄서 연습 경기로 쳤어요. 경험치만 받아요.`;
    else {
        const expect = 1 / (1 + 10 ** ((b.trophy - a.trophy) / 400));
        delta = win ? Math.max(5, Math.round(32 * (1 - expect))) : -Math.min(a.trophy, Math.max(3, Math.round(24 * expect)));
        a.trophy += delta;
        a.season++;
        if (win) {
            const shield = b.buffs.shield && b.buffs.shield.until > now, loss = shield || fday.lost >= exports.LOSS_CAP ? 0 : Math.min(b.trophy, Math.ceil(delta / 2));
            if (loss) {
                b.trophy -= loss;
                fday.lost++;
            }
            pushLog(b, { at: now, kind: 'rank', foe: userId, foePet: pet.name, win: false, delta: -loss, attack: false });
            if (day.paid < exports.PVP_PAID) {
                day.paid++;
                points = (0, petData_1.petPoints)(guildId, userId, (0, petData_1.petSettings)(guildId).pvpPoints);
            }
        }
        else {
            b.trophy += 3;
            pushLog(b, { at: now, kind: 'rank', foe: userId, foePet: pet.name, win: true, delta: 3, attack: false });
        }
        clubExp(guildId, userId, win ? 5 : 2);
    }
    if (win) {
        a.wins++;
        a.streak++;
        a.best = Math.max(a.best, a.streak);
    }
    else {
        a.losses++;
        a.streak = 0;
    }
    pushLog(a, { at: now, kind: 'rank', foe: target, foePet: fp.name, win, delta, attack: true });
    (0, petData_1.savePets)();
    if (points)
        (0, fun_1.addPoints)(guildId, userId, points, '펫 랭크전 승리');
    const care = (0, playPets_1.trainPet)(guildId, userId, petExp(guildId, userId, win ? exports.DUEL_EXP.win : exports.DUEL_EXP.lose, now), 3, now);
    return { foe: target, me, you, result, tactics: [tactic, b.guard], delta, points, care, trophy: a.trophy, note };
}
const teamRecord = (p) => p.team ?? (p.team = { trophy: petCatalog_1.START_TROPHY, wins: 0, losses: 0, season: 0 });
const teamReady = (guildId, userId, now = Date.now()) => { const t = (0, playPets_1.teamOf)(guildId, userId, now); return t.length === exports.TEAM_SIZE && t.every(p => p.level >= petCatalog_1.MIN_BATTLE_LEVEL); };
exports.teamReady = teamReady;
function teamFight(me, you, ta, tb, rng = Math.random) {
    const rounds = [], hp = [me.map(f => f.hp), you.map(f => f.hp)];
    let i = 0, j = 0, edge = null;
    while (i < me.length && j < you.length) {
        const r = (0, petBattle_1.fight)({ ...me[i], hp: hp[0][i] }, { ...you[j], hp: hp[1][j] }, ta, tb, rng);
        edge = r.edge;
        hp[0][i] = r.hp[0];
        hp[1][j] = r.hp[1];
        rounds.push({ me: i, you: j, win: r.win, hp: r.hp });
        if (r.win)
            j++;
        else
            i++;
    }
    return { win: j >= you.length, rounds, edge };
}
function wildTeam(mine, rng) {
    const all = Object.keys(playPets_1.SPECIES);
    return mine.map(p => { const id = all[Math.floor(rng() * all.length)], level = Math.max(petCatalog_1.MIN_BATTLE_LEVEL, p.level + Math.floor(rng() * 4) - 2), s = (0, petBattle_1.baseStats)(id, level); return { ...s, hp: Math.round(s.hp), atk: Math.round(s.atk), def: Math.round(s.def), spd: Math.round(s.spd), name: `야생 ${playPets_1.SPECIES[id].name}`, emoji: (0, playPets_1.petEmoji)(id, level), level, skill: petCatalog_1.TRAITS[id].skill }; });
}
function teamDuel(guildId, userId, wild, tactic, now = Date.now(), rng = Math.random) {
    if (!(0, petCatalog_1.isTactic)(tactic))
        throw new Error('전술을 골라 주세요.');
    const mine = (0, playPets_1.teamOf)(guildId, userId, now);
    if (mine.length < exports.TEAM_SIZE)
        throw new Error(`팀 대결에는 펫이 ${exports.TEAM_SIZE}마리 필요해요. 알을 열어 새 펫을 만나고 '내 펫들·도감'에서 팀에 넣어 주세요.`);
    const egg = mine.find(p => p.level < petCatalog_1.MIN_BATTLE_LEVEL);
    if (egg)
        throw new Error(`${(0, playData_1.josa)(egg.name, '은', '는')} 아직 알이에요. 팀에 넣어 두면 대표 펫이 받는 경험치의 절반을 받아서 곧 태어나요.`);
    const list = wild ? [] : (0, petData_1.fighters)(guildId, now).filter(u => u !== userId && (0, exports.teamReady)(guildId, u, now)).map(u => ({ u, d: Math.abs(((0, petData_1.peekPlayer)(guildId, u).team?.trophy ?? petCatalog_1.START_TROPHY) - ((0, petData_1.peekPlayer)(guildId, userId).team?.trophy ?? petCatalog_1.START_TROPHY)) })).sort((a, b) => a.d - b.d).slice(0, 4);
    rollSeason(guildId, now);
    (0, petData_1.spendEnergy)(guildId, userId, exports.TEAM_ENERGY, now);
    const foe = list.length ? list[Math.floor(rng() * list.length)].u : null, a = (0, petData_1.player)(guildId, userId), rec = teamRecord(a);
    let me, you, guard;
    if (foe) {
        const theirs = (0, playPets_1.teamOf)(guildId, foe, now), top = (l) => Math.max(...l.map(p => p.level)), cap = (u, l, max) => l.map(p => (0, petBattle_1.fighterOf)(guildId, u, p, now, Math.min(p.level, max + exports.LEVEL_GAP), petBattle_1.PVP_WEAR));
        me = cap(userId, mine, top(theirs));
        you = cap(foe, theirs, top(mine));
        guard = (0, petData_1.player)(guildId, foe).guard;
    }
    else {
        me = mine.map(p => (0, petBattle_1.fighterOf)(guildId, userId, p, now));
        you = wildTeam(mine, rng);
        guard = Object.keys(petCatalog_1.TACTICS)[Math.floor(rng() * 3)];
    }
    const r = teamFight(me, you, tactic, guard, rng), date = (0, fun_1.kstDate)(now);
    let delta = 0, points = 0, note = '';
    if (rec.day?.date !== date)
        rec.day = { date, paid: 0, foes: {} };
    if (!foe)
        note = '야생 팀과의 대결은 트로피가 바뀌지 않아요.';
    else {
        const b = teamRecord((0, petData_1.player)(guildId, foe)), n = rec.day.foes[foe] = (rec.day.foes[foe] || 0) + 1;
        if (n > exports.SAME_FOE)
            note = `오늘 이 상대와 ${exports.SAME_FOE}번 넘게 겨뤄서 연습 경기로 쳤어요.`;
        else {
            const expect = 1 / (1 + 10 ** ((b.trophy - rec.trophy) / 400));
            delta = r.win ? Math.max(5, Math.round(32 * (1 - expect))) : -Math.min(rec.trophy, Math.max(3, Math.round(24 * expect)));
            rec.trophy += delta;
            rec.season++;
            if (r.win)
                rec.wins++;
            else
                rec.losses++;
            if (r.win && rec.day.paid < exports.TEAM_PAID) {
                rec.day.paid++;
                points = (0, petData_1.petPoints)(guildId, userId, exports.TEAM_POINTS);
            }
        }
    }
    clubExp(guildId, userId, r.win ? 5 : 2);
    (0, petData_1.savePets)();
    if (points)
        (0, fun_1.addPoints)(guildId, userId, points, '펫 팀 대결 승리');
    return { foe, me, you, rounds: r.rounds, edge: r.edge, win: r.win, delta, points, trophy: rec.trophy, note, care: (0, playPets_1.trainPet)(guildId, userId, petExp(guildId, userId, r.win ? exports.TEAM_EXP.win : exports.TEAM_EXP.lose, now), 3, now) };
}
function teamBoard(guildId, limit = 10) {
    return Object.entries((0, petData_1.peekPets)(guildId).users).filter(([u, p]) => p.team && p.team.wins + p.team.losses > 0 && (0, playPets_1.teamOf)(guildId, u).length).map(([id, p]) => ({ id, trophy: p.team.trophy, wins: p.team.wins, losses: p.team.losses, pets: (0, playPets_1.teamOf)(guildId, id).map(x => x.emoji).join('') })).sort((a, b) => b.trophy - a.trophy).slice(0, limit);
}
function currentRaid(guildId, now = Date.now()) { const r = (0, petData_1.peekPets)(guildId).raid; return r && r.endsAt > now && r.hp > 0 ? r : null; }
function startRaid(guildId, now = Date.now(), bossId) {
    if (currentRaid(guildId, now))
        throw new Error('이미 레이드가 진행 중이에요.');
    const all = (0, petData_1.fighters)(guildId, now);
    if (!all.length)
        throw new Error('레이드를 하려면 레벨 3 이상인 펫이 한 마리는 있어야 해요.');
    const g = (0, petData_1.petGuild)(guildId), active = all.filter(u => now - ((0, playData_1.peekGuild)(guildId)?.users[u].pet?.at ?? 0) < 3 * 24 * HOUR), team = (active.length ? active : all).slice(0, 50).map(u => (0, petBattle_1.myFighter)(guildId, u, now));
    const level = g.raidLevel ?? (g.raidLevel = 1), scale = g.raidScale ?? (g.raidScale = 1), id = g.nextId++;
    const boss = bossId ? (0, petCatalog_1.bossOf)(bossId) : petCatalog_1.BOSSES[id % petCatalog_1.BOSSES.length], avg = (k) => team.reduce((s, f) => s + f[k], 0) / team.length;
    const def = Math.round(avg('def') * boss.def), per = team.reduce((s, f) => s + f.atk * 10 * 1.1 * 100 / (100 + def * 2), 0);
    const max = Math.max(500, Math.round(per * 4 * scale / 10) * 10);
    g.raid = { id, boss: boss.id, level, hp: max, max, atk: Math.round(avg('atk') * boss.atk), def, startedAt: now, endsAt: now + exports.RAID_HOURS * HOUR, hits: {} };
    (0, petData_1.savePets)();
    (0, petData_1.notifyPets)(guildId, { title: `${boss.emoji} 레이드 보스 '${boss.name}' 등장! (레벨 ${level})`, text: `${boss.desc}\n체력 **${max.toLocaleString()}** · ${exports.RAID_HOURS}시간 안에 다 함께 쓰러뜨려 주세요!\n패널의 **레이드** 버튼으로 바로 도전할 수 있어요.`, color: 0xe07a7a });
    return g.raid;
}
function raidAttack(guildId, userId, tactic, now = Date.now(), rng = Math.random) {
    var _a;
    if (!(0, petCatalog_1.isTactic)(tactic))
        throw new Error('전술을 골라 주세요.');
    const pet = (0, petData_1.readyPet)(guildId, userId, now), r = currentRaid(guildId, now);
    if (!r)
        throw new Error('지금은 레이드 보스가 없어요. 다음 보스를 기다려 주세요.');
    const wait = (r.hits[userId]?.at ?? 0) + exports.RAID_COOLDOWN - now;
    if (wait > 0)
        throw new Error(`${(0, playData_1.josa)(pet.name, '이', '가')} 숨을 고르고 있어요. ${Math.ceil(wait / 60000)}분 뒤에 다시 도전할 수 있어요.`);
    (0, petData_1.spendEnergy)(guildId, userId, exports.RAID_ENERGY, now);
    const weak = (0, petCatalog_1.bossOf)(r.boss).weak === tactic, f = (0, petBattle_1.raidFight)((0, petBattle_1.fighterOf)(guildId, userId, pet, now), r, weak, rng), dmg = Math.min(r.hp, f.dmg), h = (_a = r.hits)[userId] ?? (_a[userId] = { dmg: 0, n: 0, at: 0 }), p = (0, petData_1.player)(guildId, userId);
    if (!h.n)
        p.raids++;
    h.dmg += dmg;
    h.n++;
    h.at = now;
    r.hp -= dmg;
    r.last = userId;
    p.raidDamage += dmg;
    clubExp(guildId, userId, 5);
    const killed = r.hp <= 0, care = (0, playPets_1.trainPet)(guildId, userId, petExp(guildId, userId, exports.RAID_EXP.hit, now), 4, now);
    if (killed)
        finishRaid(guildId, true, now);
    else
        (0, petData_1.savePets)();
    return { fight: f, dmg, raid: r, killed, weak, care, readyAt: now + exports.RAID_COOLDOWN };
}
function raidRanking(r) { return Object.entries(r.hits).map(([id, h]) => ({ id, dmg: h.dmg, n: h.n })).sort((a, b) => b.dmg - a.dmg); }
function finishRaid(guildId, killed, now) {
    const g = (0, petData_1.petGuild)(guildId), r = g.raid;
    if (!r)
        return;
    const list = raidRanking(r), boss = (0, petCatalog_1.bossOf)(r.boss), total = Math.max(1, list.reduce((s, x) => s + x.dmg, 0));
    g.raid = null;
    g.raidLog.unshift({ boss: r.boss, level: r.level, at: now, killed, people: list.length, top: list[0]?.id });
    if (g.raidLog.length > 20)
        g.raidLog.length = 20;
    if (killed) {
        g.raidLevel = r.level + 1;
        g.raidScale = Math.min(5, (g.raidScale ?? 1) * 1.12);
    }
    else {
        g.raidLevel = Math.max(1, r.level - 1);
        g.raidScale = Math.max(0.1, (g.raidScale ?? 1) * 0.65);
    }
    for (const [i, x] of list.entries())
        if (killed) {
            (0, petData_1.giveItem)(guildId, x.id, i === 0 ? 'box2' : 'box1');
            if (i === 0 || Math.random() < exports.RAID_EGG)
                (0, petData_1.giveItem)(guildId, x.id, 'egg1');
        }
    (0, petData_1.savePets)();
    for (const x of list) {
        (0, fun_1.addPoints)(guildId, x.id, (0, petData_1.petPoints)(guildId, x.id, killed ? 80 + Math.round(320 * x.dmg / total) + (x.id === r.last ? 50 : 0) : 30), `펫 레이드 ${killed ? '성공' : '참가'}: ${boss.name}`);
        if ((0, playPets_1.petOf)(guildId, x.id, now))
            (0, playPets_1.trainPet)(guildId, x.id, petExp(guildId, x.id, killed ? exports.RAID_EXP.kill : exports.RAID_EXP.fail, now), 0, now);
    }
    if (!list.length)
        return (0, petData_1.notifyPets)(guildId, { title: `${boss.emoji} '${boss.name}' 보스가 돌아갔어요`, text: '아무도 도전하지 않았어요. 다음 보스는 조금 더 약해져서 와요.' });
    (0, petData_1.notifyPets)(guildId, killed
        ? { title: `🎉 '${boss.name}' 레이드 성공!`, text: `${list.slice(0, 5).map((x, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} <@${x.id}> · 피해 **${x.dmg.toLocaleString()}**`).join('\n')}\n\n참가한 ${list.length}명 모두 포인트, 경험치, ${petCatalog_1.ITEMS.box1.name}를 받았어요. 1등은 ${petCatalog_1.ITEMS.box2.name}예요!`, color: 0x8fd19e }
        : { title: `💨 '${boss.name}' 보스가 달아났어요`, text: `체력이 ${Math.ceil(r.hp / r.max * 100)}% 남았어요. 참가한 ${list.length}명에게 위로 보상을 드렸어요. 다음 보스는 조금 더 약해져서 와요.` });
}
function tickRaid(guildId, now = Date.now()) {
    const g = (0, petData_1.peekPets)(guildId), s = (0, petData_1.petSettings)(guildId);
    if (g.raid && g.raid.endsAt <= now)
        finishRaid(guildId, false, now);
    if (!s.raidAuto || !s.channelId || (0, fun_1.kstHour)(now) < s.raidHour || g.raidDay === (0, fun_1.kstDate)(now) || currentRaid(guildId, now) || !(0, petData_1.fighters)(guildId, now).length)
        return;
    (0, petData_1.petGuild)(guildId).raidDay = (0, fun_1.kstDate)(now);
    startRaid(guildId, now);
}
const warOf = (guildId) => (0, petData_1.wars)().find(w => w.a === guildId || w.b === guildId) ?? null;
exports.warOf = warOf;
const warFoe = (w, guildId) => w.a === guildId ? w.b : w.a;
exports.warFoe = warFoe;
const serverPower = (guildId, now) => { const l = (0, petData_1.fighters)(guildId, now).map(u => (0, petBattle_1.powerOf)((0, petBattle_1.myFighter)(guildId, u, now))).sort((a, b) => b - a).slice(0, 10); return l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); };
function tickWars(isOnline, guildIds, nameOf, now = Date.now()) {
    for (const w of [...(0, petData_1.wars)()])
        if (w.endsAt <= now)
            endWar(w, nameOf, now);
    const idle = guildIds.filter(g => (0, petData_1.petSettings)(g).war && isOnline(g) && !(0, exports.warOf)(g) && now - ((0, petData_1.peekPets)(g).warEndedAt || 0) >= exports.WAR_REST && (0, petData_1.fighters)(g, now).length).map(g => ({ g, p: serverPower(g, now) })).sort((a, b) => a.p - b.p);
    for (let i = 0; i + 1 < idle.length; i += 2)
        startWar(idle[i].g, idle[i + 1].g, nameOf, now);
}
function startWar(a, b, nameOf, now = Date.now()) {
    const limit = Math.max(3, Math.min(30, Math.min((0, petData_1.fighters)(a, now).length, (0, petData_1.fighters)(b, now).length) * exports.WAR_TRIES));
    const w = { id: (0, petData_1.newWarId)(), a, b, startedAt: now, endsAt: now + exports.WAR_HOURS * HOUR, limit, score: { [a]: 0, [b]: 0 }, count: { [a]: 0, [b]: 0 }, attacks: {} };
    (0, petData_1.wars)().push(w);
    (0, petData_1.savePets)();
    for (const g of [a, b])
        (0, petData_1.notifyPets)(g, { title: '🌍 서버 대항전 시작!', text: `상대는 **${nameOf((0, exports.warFoe)(w, g))}** 서버예요.\n24시간 동안 한 사람이 ${exports.WAR_TRIES}번씩, 서버마다 먼저 한 **${limit}번**의 대결이 점수가 돼요. 이기면 1점이에요!`, color: 0x7fa8e8 });
    return w;
}
function warAttack(guildId, userId, tactic, now = Date.now(), rng = Math.random) {
    if (!(0, petCatalog_1.isTactic)(tactic))
        throw new Error('전술을 골라 주세요.');
    const w = (0, exports.warOf)(guildId);
    if (!w || w.endsAt <= now)
        throw new Error('지금은 진행 중인 서버 대항전이 없어요.');
    const pet = (0, petData_1.readyPet)(guildId, userId, now), foeGuild = (0, exports.warFoe)(w, guildId), key = `${guildId}:${userId}`, at = w.attacks[key] ?? { n: 0, wins: 0 };
    if (at.n >= exports.WAR_TRIES)
        throw new Error(`이번 대항전에서 ${exports.WAR_TRIES}번을 모두 겨뤘어요. 결과를 기다려 주세요!`);
    if (w.count[guildId] >= w.limit)
        throw new Error('우리 서버의 대결 횟수를 모두 썼어요. 결과를 기다려 주세요!');
    const war = (g, u, p) => (0, petBattle_1.fighterOf)(g, u, p, now, p.level, petBattle_1.PVP_WEAR), me = war(guildId, userId, pet), mine = (0, petBattle_1.powerOf)(me);
    const list = (0, petData_1.fighters)(foeGuild, now).filter(u => u !== userId).map(u => ({ u, d: Math.abs((0, petBattle_1.powerOf)(war(foeGuild, u, (0, playPets_1.petOf)(foeGuild, u, now))) - mine) })).sort((a, b) => a.d - b.d).slice(0, 5);
    if (!list.length)
        throw new Error('상대 서버에 지금 겨룰 수 있는 펫이 없어요.');
    const target = list[Math.floor(rng() * list.length)].u, you = war(foeGuild, target, (0, playPets_1.petOf)(foeGuild, target, now)), guard = (0, petData_1.peekPlayer)(foeGuild, target).guard, result = (0, petBattle_1.fight)(me, you, tactic, guard, rng);
    at.n++;
    if (result.win) {
        at.wins++;
        w.score[guildId]++;
    }
    w.attacks[key] = at;
    w.count[guildId]++;
    pushLog((0, petData_1.player)(guildId, userId), { at: now, kind: 'war', foe: '', foePet: you.name, win: result.win, delta: 0, attack: true });
    clubExp(guildId, userId, 5);
    (0, petData_1.savePets)();
    const care = (0, playPets_1.trainPet)(guildId, userId, petExp(guildId, userId, result.win ? exports.WAR_EXP.win : exports.WAR_EXP.lose, now), 3, now);
    return { foeGuild, me, you, result, tactics: [tactic, guard], war: w, left: exports.WAR_TRIES - at.n, care };
}
function endWar(w, nameOf, now = Date.now(), forfeit) {
    (0, petData_1.setWars)((0, petData_1.wars)().filter(x => x !== w));
    const [sa, sb] = [w.score[w.a], w.score[w.b]], winner = forfeit ? (0, exports.warFoe)(w, forfeit) : sa === sb ? null : sa > sb ? w.a : w.b;
    const mine = (g) => Object.entries(w.attacks).filter(([k]) => k.startsWith(g + ':')).map(([k, v]) => ({ id: k.slice(g.length + 1), ...v }));
    for (const g of [w.a, w.b]) {
        const r = (0, petData_1.petGuild)(g);
        r.warEndedAt = now;
        if (winner === null) {
            r.war.draws++;
            r.war.points += 1;
        }
        else if (winner === g) {
            r.war.wins++;
            r.war.points += 3;
            for (const x of mine(g))
                (0, petData_1.giveItem)(g, x.id, 'box1');
        }
        else
            r.war.losses++;
    }
    (0, petData_1.savePets)();
    for (const g of [w.a, w.b]) {
        const l = mine(g), pts = winner === null ? 100 : winner === g ? 200 : 60, foe = (0, exports.warFoe)(w, g);
        if (forfeit !== g)
            for (const x of l)
                (0, fun_1.addPoints)(g, x.id, (0, petData_1.petPoints)(g, x.id, pts), '펫 서버 대항전');
        const mvp = [...l].sort((a, b) => b.wins - a.wins)[0];
        (0, petData_1.notifyPets)(g, { title: winner === null ? '🤝 서버 대항전 무승부!' : winner === g ? '🏆 서버 대항전 승리!' : '🌍 서버 대항전이 끝났어요', text: `우리 서버 **${w.score[g]}** : **${w.score[foe]}** ${nameOf(foe)}${forfeit ? `\n${forfeit === g ? '우리' : '상대'} 서버가 참가를 꺼서 바로 끝났어요.` : ''}${forfeit !== g && l.length ? `\n참가한 ${l.length}명이 ${pts}포인트${winner === g ? `와 ${petCatalog_1.ITEMS.box1.name}를` : '를'} 받았어요.` : ''}${mvp?.wins ? `\n가장 많이 이긴 사람은 <@${mvp.id}>님(${mvp.wins}승)이에요!` : ''}`, color: 0x7fa8e8 });
    }
}
function trophyBoard(guildId, limit = 10, now = Date.now()) {
    const have = new Set((0, petData_1.fighters)(guildId, now));
    return Object.entries((0, petData_1.peekPets)(guildId).users).filter(([id, p]) => have.has(id) && p.wins + p.losses > 0).sort((a, b) => b[1].trophy - a[1].trophy || b[1].wins - a[1].wins).slice(0, limit)
        .map(([id, p]) => { const pet = (0, playPets_1.petOf)(guildId, id, now), t = (0, petCatalog_1.tierOf)(p.trophy); return { id, pet: pet.name, emoji: pet.emoji, level: pet.level, trophy: p.trophy, wins: p.wins, losses: p.losses, tier: t.name, tierEmoji: t.emoji }; });
}
function trophyRank(guildId, userId) { const i = trophyBoard(guildId, Infinity).findIndex(x => x.id === userId); return i < 0 ? null : i + 1; }
function powerBoard(guildId, limit = 10, now = Date.now()) {
    return (0, petData_1.fighters)(guildId, now).map(id => { const f = (0, petBattle_1.myFighter)(guildId, id, now); return { id, pet: f.name, emoji: f.emoji, level: f.level, power: (0, petBattle_1.powerOf)(f) }; }).sort((a, b) => b.power - a.power).slice(0, limit);
}
function raidBoard(guildId, limit = 10) { return Object.entries((0, petData_1.peekPets)(guildId).users).filter(([, p]) => p.raidDamage > 0).sort((a, b) => b[1].raidDamage - a[1].raidDamage).slice(0, limit).map(([id, p]) => ({ id, damage: p.raidDamage, raids: p.raids })); }
function serverBoard(guildIds, nameOf, limit = 10) {
    return guildIds.filter(g => (0, petData_1.petSettings)(g).war).map(g => ({ id: g, name: nameOf(g), ...(0, petData_1.peekPets)(g).war })).filter(x => x.wins + x.losses + x.draws > 0).sort((a, b) => b.points - a.points || b.wins - a.wins).slice(0, limit);
}
