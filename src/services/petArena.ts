import { addPoints, kstDate, kstHour } from './fun';
import { josa, peekGuild } from './playData';
import { SPECIES, petEmoji, petOf, teamOf, trainPet, type CareResult, type PetView } from './playPets';
import { bossOf, BOSSES, ITEMS, MIN_BATTLE_LEVEL, START_TROPHY, TACTICS, TRAITS, isTactic, tierOf, type Tactic } from './petCatalog';
import { PVP_WEAR, baseStats, fight, fighterOf, myFighter, powerOf, raidFight, clubOf, type Fighter, type FightResult, type RaidFight } from './petBattle';
import { fighters, giveItem, newWarId, notifyPets, peekPets, peekPlayer, petGuild, petSettings, petPoints, myEffects, player, readyPet, savePets, setWars, spendEnergy, wars, type BattleLog, type PetPlayer, type Raid, type TeamRecord, type War } from './petData';

// 유저 대결(랭크전), 서버 대항전, 레이드. 모두 petBattle.ts의 같은 전투 규칙을 써요.

const HOUR = 3_600_000;
export const PVP_ENERGY = 2, RAID_ENERGY = 2, GAME_ENERGY = 1;
export const PVP_PAID = 10, SAME_FOE = 3, LOSS_CAP = 5;
export const DUEL_EXP = { win: 90, lose: 50 }, RAID_EXP = { hit: 70, kill: 150, fail: 50 }, WAR_EXP = { win: 120, lose: 60 };
/** 랭크전에서는 레벨 차이를 이만큼까지만 능력치에 반영해요. */
export const LEVEL_GAP = 3;
/** 레이드에 성공했을 때 1등이 아니어도 펫 알을 받을 확률 */
export const RAID_EGG = 0.2;
export const TEAM_ENERGY = 3, TEAM_SIZE = 3, TEAM_PAID = 5, TEAM_POINTS = 30, TEAM_EXP = { win: 120, lose: 70 };
export const RAID_COOLDOWN = 5 * 60_000, RAID_HOURS = 23;
export const WAR_HOURS = 24, WAR_TRIES = 3, WAR_REST = 6 * HOUR;

function today(p: PetPlayer, now: number) { const date = kstDate(now); if (p.day?.date !== date) p.day = { date, paid: 0, lost: 0, foes: {} }; return p.day; }
function pushLog(p: PetPlayer, l: BattleLog) { p.log.unshift(l); if (p.log.length > 15) p.log.length = 15; }
/** 경험치 부스터가 켜져 있으면 2배로 주고, 훈련 가구가 있으면 더 줘요. */
export function petExp(guildId: string, userId: string, base: number, now = Date.now()) { const b = peekPlayer(guildId, userId).buffs.exp; return base * (1 + (b && b.until > now ? b.power : 0) + myEffects(guildId, userId).train / 100); }
export function clubExp(guildId: string, userId: string, n: number) { const c = clubOf(guildId, userId); if (!c) return; c.exp += n; c.contrib[userId] = (c.contrib[userId] || 0) + n; }
export function setGuard(guildId: string, userId: string, t: unknown) { if (!isTactic(t)) throw new Error('전술을 다시 골라 주세요.'); player(guildId, userId).guard = t; savePets(); return t; }

// ── 랭크 시즌: 매달 1일(한국 시간)에 보상을 주고 트로피를 반쯤 되돌려요 ──
export function rollSeason(guildId: string, now = Date.now()) {
    const month = kstDate(now).slice(0, 7), g = petGuild(guildId);
    if (!g.season) { g.season = month; return null; }
    if (g.season === month) return null;
    const list = Object.entries(g.users).filter(([, p]) => p.season > 0).sort((a, b) => b[1].trophy - a[1].trophy), old = g.season;
    g.season = month;
    for (const [id, p] of list) {
        const t = tierOf(p.trophy);
        addPoints(guildId, id, t.points, `펫 랭크 시즌 보상: ${t.name}`); if (t.box) giveItem(guildId, id, t.box);
        p.trophy = Math.round(START_TROPHY + (p.trophy - START_TROPHY) / 2); p.season = 0;
    }
    // 팀 대결도 함께 새로 시작하고, 이번 시즌에 한 번이라도 한 사람은 알을 받아요.
    for (const [id, p] of Object.entries(g.users)) if (p.team?.season) { giveItem(guildId, id, 'egg1'); p.team.trophy = Math.round(START_TROPHY + (p.team.trophy - START_TROPHY) / 2); p.team.season = 0; }
    savePets();
    if (list.length) notifyPets(guildId, { title: `🏆 ${Number(old.slice(5))}월 펫 랭크 시즌이 끝났어요`, text: list.slice(0, 3).map(([id], i) => `${['🥇', '🥈', '🥉'][i]} <@${id}>`).join('\n') + `\n\n랭크전을 한 ${list.length}명에게 등급 보상을 드렸어요. 새 시즌이 시작됐어요!`, color: 0xf3cf8a });
    return list.length;
}

// ── 유저 대결 ──
export interface DuelResult { foe: string; me: Fighter; you: Fighter; result: FightResult; tactics: [Tactic, Tactic]; delta: number; points: number; care: CareResult; trophy: number; note: string }
/** 트로피가 비슷한 상대를 골라요. 오늘 덜 만난 상대를 먼저 봐요. */
export function pickFoe(guildId: string, userId: string, now = Date.now(), rng: () => number = Math.random) {
    const mine = peekPlayer(guildId, userId), day = mine.day?.date === kstDate(now) ? mine.day.foes : {};
    const list = fighters(guildId, now).filter(u => u !== userId).map(u => ({ u, d: Math.abs(peekPlayer(guildId, u).trophy - mine.trophy) + (day[u] || 0) * 150 })).sort((a, b) => a.d - b.d).slice(0, 4);
    if (!list.length) throw new Error('아직 겨룰 상대가 없어요. 다른 멤버도 펫을 레벨 3까지 키우면 대결할 수 있어요.');
    return list[Math.floor(rng() * list.length)].u;
}
/** 랭크전 능력치: 상대보다 레벨이 많이 높으면 LEVEL_GAP만큼만 높은 것으로 계산해요. 장비와 부스터는 그대로예요. */
const ranked = (guildId: string, userId: string, pet: PetView, foeLevel: number, now: number): Fighter => fighterOf(guildId, userId, pet, now, Math.min(pet.level, foeLevel + LEVEL_GAP), PVP_WEAR);
export function duel(guildId: string, userId: string, foe: string | null, tactic: unknown, now = Date.now(), rng: () => number = Math.random): DuelResult {
    if (!isTactic(tactic)) throw new Error('전술을 골라 주세요.');
    const pet = readyPet(guildId, userId, now); rollSeason(guildId, now);
    if (foe === userId) throw new Error('나와는 겨룰 수 없어요. 다른 멤버를 골라 주세요.');
    const target = foe || pickFoe(guildId, userId, now, rng), fp = petOf(guildId, target, now);
    if (!fp) throw new Error('그 멤버는 아직 펫을 키우지 않아요.');
    if (fp.level < 3) throw new Error('그 멤버의 펫은 아직 알이에요. 태어난 뒤에 겨뤄 주세요.');
    spendEnergy(guildId, userId, PVP_ENERGY, now);
    const a = player(guildId, userId), b = player(guildId, target), me = ranked(guildId, userId, pet, fp.level, now), you = ranked(guildId, target, fp, pet.level, now);
    const result = fight(me, you, tactic, b.guard, rng), win = result.win, day = today(a, now), fday = today(b, now);
    day.foes[target] = (day.foes[target] || 0) + 1;
    let delta = 0, points = 0, note = '';
    // 같은 사람만 계속 때려서 트로피를 쌓지 못하게, 하루 3번까지만 랭크에 반영해요.
    if (day.foes[target] > SAME_FOE) note = `오늘 이 상대와 ${SAME_FOE}번 넘게 겨뤄서 연습 경기로 쳤어요. 경험치만 받아요.`;
    else {
        const expect = 1 / (1 + 10 ** ((b.trophy - a.trophy) / 400));
        delta = win ? Math.max(5, Math.round(32 * (1 - expect))) : -Math.min(a.trophy, Math.max(3, Math.round(24 * expect)));
        a.trophy += delta; a.season++;
        if (win) {
            const shield = b.buffs.shield && b.buffs.shield.until > now, loss = shield || fday.lost >= LOSS_CAP ? 0 : Math.min(b.trophy, Math.ceil(delta / 2));
            if (loss) { b.trophy -= loss; fday.lost++; }
            pushLog(b, { at: now, kind: 'rank', foe: userId, foePet: pet.name, win: false, delta: -loss, attack: false });
            if (day.paid < PVP_PAID) { day.paid++; points = petPoints(guildId, userId, petSettings(guildId).pvpPoints); }
        } else { b.trophy += 3; pushLog(b, { at: now, kind: 'rank', foe: userId, foePet: pet.name, win: true, delta: 3, attack: false }); }
        clubExp(guildId, userId, win ? 5 : 2);
    }
    if (win) { a.wins++; a.streak++; a.best = Math.max(a.best, a.streak); } else { a.losses++; a.streak = 0; }
    pushLog(a, { at: now, kind: 'rank', foe: target, foePet: fp.name, win, delta, attack: true });
    savePets();
    if (points) addPoints(guildId, userId, points, '펫 랭크전 승리');
    const care = trainPet(guildId, userId, petExp(guildId, userId, win ? DUEL_EXP.win : DUEL_EXP.lose, now), 3, now);
    return { foe: target, me, you, result, tactics: [tactic, b.guard], delta, points, care, trophy: a.trophy, note };
}

// ── 팀 대결: 3마리가 차례로 나와서, 이긴 펫은 남은 체력으로 다음 상대와 싸워요 ──
export interface TeamRound { me: number; you: number; win: boolean; hp: [number, number] }
export interface TeamResult { foe: string | null; me: Fighter[]; you: Fighter[]; rounds: TeamRound[]; win: boolean; delta: number; points: number; trophy: number; care: CareResult; note: string; edge: 0 | 1 | null }
const teamRecord = (p: PetPlayer): TeamRecord => p.team ??= { trophy: START_TROPHY, wins: 0, losses: 0, season: 0 };
export const teamReady = (guildId: string, userId: string, now = Date.now()) => { const t = teamOf(guildId, userId, now); return t.length === TEAM_SIZE && t.every(p => p.level >= MIN_BATTLE_LEVEL); };
export function teamFight(me: Fighter[], you: Fighter[], ta: Tactic, tb: Tactic, rng: () => number = Math.random) {
    const rounds: TeamRound[] = [], hp = [me.map(f => f.hp), you.map(f => f.hp)]; let i = 0, j = 0, edge: 0 | 1 | null = null;
    while (i < me.length && j < you.length) {
        const r = fight({ ...me[i], hp: hp[0][i] }, { ...you[j], hp: hp[1][j] }, ta, tb, rng); edge = r.edge;
        hp[0][i] = r.hp[0]; hp[1][j] = r.hp[1]; rounds.push({ me: i, you: j, win: r.win, hp: r.hp }); if (r.win) j++; else i++;
    }
    return { win: j >= you.length, rounds, edge };
}
/** 상대가 없을 때 나오는 야생 팀. 내 팀과 레벨이 비슷해요. */
function wildTeam(mine: PetView[], rng: () => number): Fighter[] {
    const all = Object.keys(SPECIES);
    return mine.map(p => { const id = all[Math.floor(rng() * all.length)], level = Math.max(MIN_BATTLE_LEVEL, p.level + Math.floor(rng() * 4) - 2), s = baseStats(id, level); return { ...s, hp: Math.round(s.hp), atk: Math.round(s.atk), def: Math.round(s.def), spd: Math.round(s.spd), name: `야생 ${SPECIES[id].name}`, emoji: petEmoji(id, level), level, skill: TRAITS[id].skill }; });
}
export function teamDuel(guildId: string, userId: string, wild: boolean, tactic: unknown, now = Date.now(), rng: () => number = Math.random): TeamResult {
    if (!isTactic(tactic)) throw new Error('전술을 골라 주세요.');
    const mine = teamOf(guildId, userId, now); if (mine.length < TEAM_SIZE) throw new Error(`팀 대결에는 펫이 ${TEAM_SIZE}마리 필요해요. 알을 열어 새 펫을 만나고 '내 펫들·도감'에서 팀에 넣어 주세요.`);
    const egg = mine.find(p => p.level < MIN_BATTLE_LEVEL); if (egg) throw new Error(`${josa(egg.name, '은', '는')} 아직 알이에요. 팀에 넣어 두면 대표 펫이 받는 경험치의 절반을 받아서 곧 태어나요.`);
    const list = wild ? [] : fighters(guildId, now).filter(u => u !== userId && teamReady(guildId, u, now)).map(u => ({ u, d: Math.abs((peekPlayer(guildId, u).team?.trophy ?? START_TROPHY) - (peekPlayer(guildId, userId).team?.trophy ?? START_TROPHY)) })).sort((a, b) => a.d - b.d).slice(0, 4);
    rollSeason(guildId, now); spendEnergy(guildId, userId, TEAM_ENERGY, now);
    const foe = list.length ? list[Math.floor(rng() * list.length)].u : null, a = player(guildId, userId), rec = teamRecord(a);
    let me: Fighter[], you: Fighter[], guard: Tactic;
    if (foe) {
        const theirs = teamOf(guildId, foe, now), top = (l: PetView[]) => Math.max(...l.map(p => p.level)), cap = (u: string, l: PetView[], max: number) => l.map(p => fighterOf(guildId, u, p, now, Math.min(p.level, max + LEVEL_GAP), PVP_WEAR));
        me = cap(userId, mine, top(theirs)); you = cap(foe, theirs, top(mine)); guard = player(guildId, foe).guard;
    } else { me = mine.map(p => fighterOf(guildId, userId, p, now)); you = wildTeam(mine, rng); guard = (Object.keys(TACTICS) as Tactic[])[Math.floor(rng() * 3)]; }
    const r = teamFight(me, you, tactic, guard, rng), date = kstDate(now); let delta = 0, points = 0, note = '';
    if (rec.day?.date !== date) rec.day = { date, paid: 0, foes: {} };
    if (!foe) note = '야생 팀과의 대결은 트로피가 바뀌지 않아요.';
    else {
        const b = teamRecord(player(guildId, foe)), n = rec.day.foes[foe] = (rec.day.foes[foe] || 0) + 1;
        if (n > SAME_FOE) note = `오늘 이 상대와 ${SAME_FOE}번 넘게 겨뤄서 연습 경기로 쳤어요.`;
        else {
            const expect = 1 / (1 + 10 ** ((b.trophy - rec.trophy) / 400));
            delta = r.win ? Math.max(5, Math.round(32 * (1 - expect))) : -Math.min(rec.trophy, Math.max(3, Math.round(24 * expect)));
            rec.trophy += delta; rec.season++; if (r.win) rec.wins++; else rec.losses++;
            if (r.win && rec.day.paid < TEAM_PAID) { rec.day.paid++; points = petPoints(guildId, userId, TEAM_POINTS); }
        }
    }
    clubExp(guildId, userId, r.win ? 5 : 2); savePets(); if (points) addPoints(guildId, userId, points, '펫 팀 대결 승리');
    return { foe, me, you, rounds: r.rounds, edge: r.edge, win: r.win, delta, points, trophy: rec.trophy, note, care: trainPet(guildId, userId, petExp(guildId, userId, r.win ? TEAM_EXP.win : TEAM_EXP.lose, now), 3, now) };
}
export function teamBoard(guildId: string, limit = 10) {
    return Object.entries(peekPets(guildId).users).filter(([u, p]) => p.team && p.team.wins + p.team.losses > 0 && teamOf(guildId, u).length).map(([id, p]) => ({ id, trophy: p.team!.trophy, wins: p.team!.wins, losses: p.team!.losses, pets: teamOf(guildId, id).map(x => x.emoji).join('') })).sort((a, b) => b.trophy - a.trophy).slice(0, limit);
}

// ── 레이드 ──
export function currentRaid(guildId: string, now = Date.now()): Raid | null { const r = peekPets(guildId).raid; return r && r.endsAt > now && r.hp > 0 ? r : null; }
/** 보스를 불러요. 체력은 최근 3일 안에 펫을 돌본 멤버들의 힘에 맞추고, 지난 레이드 결과에 따라 조금씩 바뀌어요. */
export function startRaid(guildId: string, now = Date.now(), bossId?: string): Raid {
    if (currentRaid(guildId, now)) throw new Error('이미 레이드가 진행 중이에요.');
    const all = fighters(guildId, now); if (!all.length) throw new Error('레이드를 하려면 레벨 3 이상인 펫이 한 마리는 있어야 해요.');
    const g = petGuild(guildId), active = all.filter(u => now - (peekGuild(guildId)?.users[u].pet?.at ?? 0) < 3 * 24 * HOUR), team = (active.length ? active : all).slice(0, 50).map(u => myFighter(guildId, u, now)!);
    const level = g.raidLevel ??= 1, scale = g.raidScale ??= 1, id = g.nextId++;
    const boss = bossId ? bossOf(bossId) : BOSSES[id % BOSSES.length], avg = (k: 'atk' | 'def') => team.reduce((s, f) => s + f[k], 0) / team.length;
    // 보스 방어를 뺀 한 번 도전의 피해를 어림해서, 한 사람이 네 번쯤 도전하면 잡히게 맞춰요.
    const def = Math.round(avg('def') * boss.def), per = team.reduce((s, f) => s + f.atk * 10 * 1.1 * 100 / (100 + def * 2), 0);
    const max = Math.max(500, Math.round(per * 4 * scale / 10) * 10);
    g.raid = { id, boss: boss.id, level, hp: max, max, atk: Math.round(avg('atk') * boss.atk), def, startedAt: now, endsAt: now + RAID_HOURS * HOUR, hits: {} };
    savePets();
    notifyPets(guildId, { title: `${boss.emoji} 레이드 보스 '${boss.name}' 등장! (레벨 ${level})`, text: `${boss.desc}\n체력 **${max.toLocaleString()}** · ${RAID_HOURS}시간 안에 다 함께 쓰러뜨려 주세요!\n패널의 **레이드** 버튼으로 바로 도전할 수 있어요.`, color: 0xe07a7a });
    return g.raid;
}
export interface RaidResult { fight: RaidFight; dmg: number; raid: Raid; killed: boolean; weak: boolean; care: CareResult; readyAt: number }
export function raidAttack(guildId: string, userId: string, tactic: unknown, now = Date.now(), rng: () => number = Math.random): RaidResult {
    if (!isTactic(tactic)) throw new Error('전술을 골라 주세요.');
    const pet = readyPet(guildId, userId, now), r = currentRaid(guildId, now);
    if (!r) throw new Error('지금은 레이드 보스가 없어요. 다음 보스를 기다려 주세요.');
    const wait = (r.hits[userId]?.at ?? 0) + RAID_COOLDOWN - now; if (wait > 0) throw new Error(`${josa(pet.name, '이', '가')} 숨을 고르고 있어요. ${Math.ceil(wait / 60_000)}분 뒤에 다시 도전할 수 있어요.`);
    spendEnergy(guildId, userId, RAID_ENERGY, now);
    const weak = bossOf(r.boss).weak === tactic, f = raidFight(fighterOf(guildId, userId, pet, now), r, weak, rng), dmg = Math.min(r.hp, f.dmg), h = r.hits[userId] ??= { dmg: 0, n: 0, at: 0 }, p = player(guildId, userId);
    if (!h.n) p.raids++;
    h.dmg += dmg; h.n++; h.at = now; r.hp -= dmg; r.last = userId; p.raidDamage += dmg; clubExp(guildId, userId, 5);
    const killed = r.hp <= 0, care = trainPet(guildId, userId, petExp(guildId, userId, RAID_EXP.hit, now), 4, now);
    if (killed) finishRaid(guildId, true, now); else savePets();
    return { fight: f, dmg, raid: r, killed, weak, care, readyAt: now + RAID_COOLDOWN };
}
export function raidRanking(r: Raid) { return Object.entries(r.hits).map(([id, h]) => ({ id, dmg: h.dmg, n: h.n })).sort((a, b) => b.dmg - a.dmg); }
function finishRaid(guildId: string, killed: boolean, now: number) {
    const g = petGuild(guildId), r = g.raid; if (!r) return;
    const list = raidRanking(r), boss = bossOf(r.boss), total = Math.max(1, list.reduce((s, x) => s + x.dmg, 0));
    // 보상을 주기 전에 먼저 끝난 것으로 저장해서, 중간에 꺼져도 두 번 받지 않게 해요.
    g.raid = null; g.raidLog.unshift({ boss: r.boss, level: r.level, at: now, killed, people: list.length, top: list[0]?.id }); if (g.raidLog.length > 20) g.raidLog.length = 20;
    if (killed) { g.raidLevel = r.level + 1; g.raidScale = Math.min(5, (g.raidScale ?? 1) * 1.12); } else { g.raidLevel = Math.max(1, r.level - 1); g.raidScale = Math.max(0.1, (g.raidScale ?? 1) * 0.65); }
    for (const [i, x] of list.entries()) if (killed) { giveItem(guildId, x.id, i === 0 ? 'box2' : 'box1'); if (i === 0 || Math.random() < RAID_EGG) giveItem(guildId, x.id, 'egg1'); }
    savePets();
    for (const x of list) {
        addPoints(guildId, x.id, petPoints(guildId, x.id, killed ? 80 + Math.round(320 * x.dmg / total) + (x.id === r.last ? 50 : 0) : 30), `펫 레이드 ${killed ? '성공' : '참가'}: ${boss.name}`);
        if (petOf(guildId, x.id, now)) trainPet(guildId, x.id, petExp(guildId, x.id, killed ? RAID_EXP.kill : RAID_EXP.fail, now), 0, now);
    }
    if (!list.length) return notifyPets(guildId, { title: `${boss.emoji} '${boss.name}' 보스가 돌아갔어요`, text: '아무도 도전하지 않았어요. 다음 보스는 조금 더 약해져서 와요.' });
    notifyPets(guildId, killed
        ? { title: `🎉 '${boss.name}' 레이드 성공!`, text: `${list.slice(0, 5).map((x, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} <@${x.id}> · 피해 **${x.dmg.toLocaleString()}**`).join('\n')}\n\n참가한 ${list.length}명 모두 포인트, 경험치, ${ITEMS.box1.name}를 받았어요. 1등은 ${ITEMS.box2.name}예요!`, color: 0x8fd19e }
        : { title: `💨 '${boss.name}' 보스가 달아났어요`, text: `체력이 ${Math.ceil(r.hp / r.max * 100)}% 남았어요. 참가한 ${list.length}명에게 위로 보상을 드렸어요. 다음 보스는 조금 더 약해져서 와요.` });
}
/** 시간이 지난 레이드를 끝내고, 정한 시각이 되면 하루 한 번 새 보스를 불러요. */
export function tickRaid(guildId: string, now = Date.now()) {
    const g = peekPets(guildId), s = petSettings(guildId);
    if (g.raid && g.raid.endsAt <= now) finishRaid(guildId, false, now);
    if (!s.raidAuto || !s.channelId || kstHour(now) < s.raidHour || g.raidDay === kstDate(now) || currentRaid(guildId, now) || !fighters(guildId, now).length) return;
    petGuild(guildId).raidDay = kstDate(now); startRaid(guildId, now);
}

// ── 서버 대항전: 참가를 켠 서버끼리 자동으로 만나서 24시간 동안 겨뤄요 ──
export const warOf = (guildId: string) => wars().find(w => w.a === guildId || w.b === guildId) ?? null;
export const warFoe = (w: War, guildId: string) => w.a === guildId ? w.b : w.a;
const serverPower = (guildId: string, now: number) => { const l = fighters(guildId, now).map(u => powerOf(myFighter(guildId, u, now)!)).sort((a, b) => b - a).slice(0, 10); return l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); };
export function tickWars(isOnline: (guildId: string) => boolean, guildIds: string[], nameOf: (guildId: string) => string, now = Date.now()) {
    for (const w of [...wars()]) if (w.endsAt <= now) endWar(w, nameOf, now);
    const idle = guildIds.filter(g => petSettings(g).war && isOnline(g) && !warOf(g) && now - (peekPets(g).warEndedAt || 0) >= WAR_REST && fighters(g, now).length).map(g => ({ g, p: serverPower(g, now) })).sort((a, b) => a.p - b.p);
    for (let i = 0; i + 1 < idle.length; i += 2) startWar(idle[i].g, idle[i + 1].g, nameOf, now);
}
export function startWar(a: string, b: string, nameOf: (guildId: string) => string, now = Date.now()) {
    // 사람이 많은 서버가 무조건 이기지 않게, 두 서버 모두 같은 수의 대결까지만 점수로 세요.
    const limit = Math.max(3, Math.min(30, Math.min(fighters(a, now).length, fighters(b, now).length) * WAR_TRIES));
    const w: War = { id: newWarId(), a, b, startedAt: now, endsAt: now + WAR_HOURS * HOUR, limit, score: { [a]: 0, [b]: 0 }, count: { [a]: 0, [b]: 0 }, attacks: {} };
    wars().push(w); savePets();
    for (const g of [a, b]) notifyPets(g, { title: '🌍 서버 대항전 시작!', text: `상대는 **${nameOf(warFoe(w, g))}** 서버예요.\n24시간 동안 한 사람이 ${WAR_TRIES}번씩, 서버마다 먼저 한 **${limit}번**의 대결이 점수가 돼요. 이기면 1점이에요!`, color: 0x7fa8e8 });
    return w;
}
export interface WarResult { foeGuild: string; me: Fighter; you: Fighter; result: FightResult; tactics: [Tactic, Tactic]; war: War; left: number; care: CareResult }
export function warAttack(guildId: string, userId: string, tactic: unknown, now = Date.now(), rng: () => number = Math.random): WarResult {
    if (!isTactic(tactic)) throw new Error('전술을 골라 주세요.');
    const w = warOf(guildId); if (!w || w.endsAt <= now) throw new Error('지금은 진행 중인 서버 대항전이 없어요.');
    const pet = readyPet(guildId, userId, now), foeGuild = warFoe(w, guildId), key = `${guildId}:${userId}`, at = w.attacks[key] ?? { n: 0, wins: 0 };
    if (at.n >= WAR_TRIES) throw new Error(`이번 대항전에서 ${WAR_TRIES}번을 모두 겨뤘어요. 결과를 기다려 주세요!`);
    if (w.count[guildId] >= w.limit) throw new Error('우리 서버의 대결 횟수를 모두 썼어요. 결과를 기다려 주세요!');
    const war = (g: string, u: string, p: PetView) => fighterOf(g, u, p, now, p.level, PVP_WEAR), me = war(guildId, userId, pet), mine = powerOf(me);
    const list = fighters(foeGuild, now).filter(u => u !== userId).map(u => ({ u, d: Math.abs(powerOf(war(foeGuild, u, petOf(foeGuild, u, now)!)) - mine) })).sort((a, b) => a.d - b.d).slice(0, 5);
    if (!list.length) throw new Error('상대 서버에 지금 겨룰 수 있는 펫이 없어요.');
    const target = list[Math.floor(rng() * list.length)].u, you = war(foeGuild, target, petOf(foeGuild, target, now)!), guard = peekPlayer(foeGuild, target).guard, result = fight(me, you, tactic, guard, rng);
    at.n++; if (result.win) { at.wins++; w.score[guildId]++; } w.attacks[key] = at; w.count[guildId]++;
    // 다른 서버 멤버가 누구인지는 남기지 않고 펫 이름만 기록해요.
    pushLog(player(guildId, userId), { at: now, kind: 'war', foe: '', foePet: you.name, win: result.win, delta: 0, attack: true });
    clubExp(guildId, userId, 5); savePets();
    const care = trainPet(guildId, userId, petExp(guildId, userId, result.win ? WAR_EXP.win : WAR_EXP.lose, now), 3, now);
    return { foeGuild, me, you, result, tactics: [tactic, guard], war: w, left: WAR_TRIES - at.n, care };
}
export function endWar(w: War, nameOf: (guildId: string) => string, now = Date.now(), forfeit?: string) {
    setWars(wars().filter(x => x !== w));
    const [sa, sb] = [w.score[w.a], w.score[w.b]], winner = forfeit ? warFoe(w, forfeit) : sa === sb ? null : sa > sb ? w.a : w.b;
    const mine = (g: string) => Object.entries(w.attacks).filter(([k]) => k.startsWith(g + ':')).map(([k, v]) => ({ id: k.slice(g.length + 1), ...v }));
    for (const g of [w.a, w.b]) {
        const r = petGuild(g); r.warEndedAt = now;
        if (winner === null) { r.war.draws++; r.war.points += 1; } else if (winner === g) { r.war.wins++; r.war.points += 3; for (const x of mine(g)) giveItem(g, x.id, 'box1'); } else r.war.losses++;
    }
    savePets();
    for (const g of [w.a, w.b]) {
        const l = mine(g), pts = winner === null ? 100 : winner === g ? 200 : 60, foe = warFoe(w, g);
        if (forfeit !== g) for (const x of l) addPoints(g, x.id, petPoints(g, x.id, pts), '펫 서버 대항전');
        const mvp = [...l].sort((a, b) => b.wins - a.wins)[0];
        notifyPets(g, { title: winner === null ? '🤝 서버 대항전 무승부!' : winner === g ? '🏆 서버 대항전 승리!' : '🌍 서버 대항전이 끝났어요', text: `우리 서버 **${w.score[g]}** : **${w.score[foe]}** ${nameOf(foe)}${forfeit ? `\n${forfeit === g ? '우리' : '상대'} 서버가 참가를 꺼서 바로 끝났어요.` : ''}${forfeit !== g && l.length ? `\n참가한 ${l.length}명이 ${pts}포인트${winner === g ? `와 ${ITEMS.box1.name}를` : '를'} 받았어요.` : ''}${mvp?.wins ? `\n가장 많이 이긴 사람은 <@${mvp.id}>님(${mvp.wins}승)이에요!` : ''}`, color: 0x7fa8e8 });
    }
}

// ── 순위 ──
export function trophyBoard(guildId: string, limit = 10, now = Date.now()) {
    const have = new Set(fighters(guildId, now));
    return Object.entries(peekPets(guildId).users).filter(([id, p]) => have.has(id) && p.wins + p.losses > 0).sort((a, b) => b[1].trophy - a[1].trophy || b[1].wins - a[1].wins).slice(0, limit)
        .map(([id, p]) => { const pet = petOf(guildId, id, now)!, t = tierOf(p.trophy); return { id, pet: pet.name, emoji: pet.emoji, level: pet.level, trophy: p.trophy, wins: p.wins, losses: p.losses, tier: t.name, tierEmoji: t.emoji }; });
}
export function trophyRank(guildId: string, userId: string) { const i = trophyBoard(guildId, Infinity).findIndex(x => x.id === userId); return i < 0 ? null : i + 1; }
export function powerBoard(guildId: string, limit = 10, now = Date.now()) {
    return fighters(guildId, now).map(id => { const f = myFighter(guildId, id, now)!; return { id, pet: f.name, emoji: f.emoji, level: f.level, power: powerOf(f) }; }).sort((a, b) => b.power - a.power).slice(0, limit);
}
export function raidBoard(guildId: string, limit = 10) { return Object.entries(peekPets(guildId).users).filter(([, p]) => p.raidDamage > 0).sort((a, b) => b[1].raidDamage - a[1].raidDamage).slice(0, limit).map(([id, p]) => ({ id, damage: p.raidDamage, raids: p.raids })); }
/** 참가를 켠 서버들의 순위 */
export function serverBoard(guildIds: string[], nameOf: (guildId: string) => string, limit = 10) {
    return guildIds.filter(g => petSettings(g).war).map(g => ({ id: g, name: nameOf(g), ...peekPets(g).war })).filter(x => x.wins + x.losses + x.draws > 0).sort((a, b) => b.points - a.points || b.wins - a.wins).slice(0, limit);
}
