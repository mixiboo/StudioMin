import { dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { peekGuild, peekUser } from './playData';
import { SPECIES, dexOf, receivePet, petOf } from './playPets';
import { funUser, addPoints } from './fun';
import { effectsOf } from './petEffects';
import { BOXES, DEX_REWARDS, EGG_PITY, EGG_RATES, EGG_REFUND, RARITY, ENERGY_MAX, ENERGY_REGEN, ENHANCE_MAX, ENHANCE_RATE, GEAR, ITEMS, MIN_BATTLE_LEVEL, START_TROPHY, enhanceCost, type BuffKind, type Slot, type Tactic } from './petCatalog';

// 펫 대결·레이드·길드·아이템 저장소예요. data/pets.json
// 펫 자체(이름, 경험치, 배부름)는 data/play.json, 포인트는 data/fun.json에 그대로 있어요.

export interface PetSettings {
    /** 펫 키우기 전용 채널과 거기 올린 패널 */
    channelId: string | null;
    /** 레이드 보스가 매일 자동으로 나타나는지와 시각(한국 시간) */
    raidAuto: boolean; raidHour: number;
    /** 다른 서버와 대항전에 참가하는지. 켜면 서버 이름과 펫 이름이 상대 서버에 보여요. */
    war: boolean;
    /** 랭크전에서 이기면 받는 포인트(하루 10번까지) */
    pvpPoints: number;
    /** 상점 값 배율(%) */
    priceRate: number;
}
export const PET_DEFAULTS: PetSettings = { channelId: null, raidAuto: true, raidHour: 20, war: false, pvpPoints: 20, priceRate: 100 };

export interface BattleLog { at: number; kind: 'rank' | 'war'; foe: string; foePet: string; win: boolean; delta: number; attack: boolean }
export interface PetPlayer {
    items: Record<string, number>;
    /** 가진 장비 id → 강화 단계 */
    gear: Record<string, number>;
    equip: Partial<Record<Slot, string>>;
    /** 부스터 종류 → 끝나는 시각과 세기 */
    buffs: Partial<Record<BuffKind, { until: number; power: number }>>;
    energy: number; energyAt: number;
    trophy: number; wins: number; losses: number; streak: number; best: number;
    /** 이번 시즌에 한 랭크전 수 */
    season: number;
    guard: Tactic;
    log: BattleLog[];
    /** 하루 단위로 세는 것(날짜가 바뀌면 새로 시작) */
    day?: { date: string; paid: number; lost: number; foes: Record<string, number> };
    /** 레벨업 보상을 받은 가장 높은 레벨 */
    rewarded: number;
    raids: number; raidDamage: number; games: number;
    /** 팀 대결 기록 */
    team?: TeamRecord;
    /** 전설 없이 연 알 수, 연 알 모두, 받은 도감 보상 수, 첫 알 선물을 받았는지 */
    pity?: number; eggs?: number; dexPaid?: number; eggGift?: boolean;
    /** 모험·탐험·재료(petAdventure.ts) */
    adv?: AdvRecord;
    /** 펫 집(petHouse.ts) */
    house?: HouseRecord;
}
export interface HouseNote { id: number; uid: string; text: string; at: number }
export interface HouseRecord {
    /** 산 물건 id → 산 시각 */
    items: Record<string, number>;
    /** 자리 → 놓은 물건. 펫 옷도 여기에 있어요. */
    place: Record<string, string>;
    hearts: number;
    /** 방명록과 받은 선물. 새것이 앞이에요. */
    book: HouseNote[]; gifts: { from: string; item: string; at: number }[];
    /** 하루 단위로 세는 것: 하트를 누른 집, 방명록을 쓴 집, 오늘 받은 하트 */
    day?: { date: string; hearts: string[]; notes: string[]; got: number };
    /** 마지막으로 내 집을 본 때와 그때의 하트 수 */
    seen?: { at: number; hearts: number };
    /** 문을 닫았는지, 방명록을 닫았는지 */
    closed?: boolean; noBook?: boolean;
    sharedAt?: number; lastNote?: number;
}
export interface Trip { species: string; region: string; hours: number; at: number; until: number; /** 돌아왔다고 DM으로 알렸는지 */ told?: boolean }
export interface AdvRecord {
    /** 지역 id → 단계마다 받은 별(1~3) */
    stars: Record<string, number[]>;
    /** 지역 id → 받은 별 선물 수 */
    gifts: Record<string, number>;
    /** 재료 id → 가진 수 */
    mats: Record<string, number>;
    trips: Trip[]; wins: number; crafted: number;
    /** 탐험이 끝나면 DM으로 알릴지(기본은 끔) */
    dm?: boolean;
}
export interface TeamRecord { trophy: number; wins: number; losses: number; /** 이번 시즌에 한 팀 대결 수 */ season: number; day?: { date: string; paid: number; foes: Record<string, number> } }
export interface PetClub { id: string; name: string; emoji: string; leader: string; members: string[]; open: boolean; requests: string[]; exp: number; contrib: Record<string, number>; at: number }
export interface RaidHit { dmg: number; n: number; at: number }
export interface Raid { id: number; boss: string; level: number; hp: number; max: number; atk: number; def: number; startedAt: number; endsAt: number; hits: Record<string, RaidHit>; last?: string }
export interface RaidRecord { boss: string; level: number; at: number; killed: boolean; people: number; top?: string }
export interface WarRecord { wins: number; losses: number; draws: number; points: number }
export interface GuildPets {
    settings?: Partial<PetSettings>;
    panelId?: string | null;
    users: Record<string, PetPlayer>;
    clubs: PetClub[];
    nextId: number;
    raid?: Raid | null;
    raidLevel?: number; raidScale?: number; raidDay?: string;
    raidLog: RaidRecord[];
    /** 랭크 시즌(YYYY-MM) */
    season?: string;
    war: WarRecord; warEndedAt?: number;
}
export interface War { id: number; a: string; b: string; startedAt: number; endsAt: number; limit: number; score: Record<string, number>; count: Record<string, number>; attacks: Record<string, { n: number; wins: number }> }
type Data = { guilds: Record<string, GuildPets>; wars: War[]; nextWar: number };

const file = path.resolve(process.env.PETS_FILE || 'data/pets.json');
let data: Data = { guilds: {}, wars: [], nextWar: 1 };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object' || !Array.isArray(loaded.wars)) throw new Error('펫 대결 파일(data/pets.json) 형식이 잘못되었습니다.');
    data = loaded;
}
export function savePets() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
export const petGuilds = () => Object.keys(data.guilds);
export const wars = () => data.wars;
export function newWarId() { return data.nextWar++; }
export function setWars(list: War[]) { data.wars = list; }

const emptyGuild = (): GuildPets => ({ users: {}, clubs: [], nextId: 1, raidLog: [], war: { wins: 0, losses: 0, draws: 0, points: 0 } });
const emptyPlayer = (): PetPlayer => ({ items: {}, gear: {}, equip: {}, buffs: {}, energy: ENERGY_MAX, energyAt: 0, trophy: START_TROPHY, wins: 0, losses: 0, streak: 0, best: 0, season: 0, guard: 'guard', log: [], rewarded: 1, raids: 0, raidDamage: 0, games: 0 });
export function petGuild(guildId: string): GuildPets { return data.guilds[guildId] ??= emptyGuild(); }
/** 읽기만 할 때(없으면 빈 값을 돌려주고 만들지는 않아요). */
export function peekPets(guildId: string): GuildPets { return data.guilds[guildId] ?? emptyGuild(); }
export function player(guildId: string, userId: string): PetPlayer { const g = petGuild(guildId); return g.users[userId] ??= emptyPlayer(); }
export function peekPlayer(guildId: string, userId: string): PetPlayer { return data.guilds[guildId]?.users[userId] ?? emptyPlayer(); }

export function petSettings(guildId: string): PetSettings { return { ...PET_DEFAULTS, ...data.guilds[guildId]?.settings }; }
export function setPetSettings(guildId: string, patch: Partial<Record<keyof PetSettings, unknown>>) {
    const next = petSettings(guildId);
    const int = (v: unknown, lo: number, hi: number, what: string) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new Error(`${what}: ${lo.toLocaleString()}~${hi.toLocaleString()} 사이의 정수로 입력해 주세요.`); return n; };
    if (patch.raidHour !== undefined) next.raidHour = int(patch.raidHour, 0, 23, '레이드 시각');
    if (patch.pvpPoints !== undefined) next.pvpPoints = int(patch.pvpPoints, 0, 10_000, '랭크전 보상');
    if (patch.priceRate !== undefined) next.priceRate = int(patch.priceRate, 10, 1000, '상점 값 배율(%)');
    if (patch.raidAuto !== undefined) next.raidAuto = patch.raidAuto === true;
    if (patch.war !== undefined) next.war = patch.war === true;
    if (patch.channelId !== undefined) { if (patch.channelId && !/^\d{5,25}$/.test(String(patch.channelId))) throw new Error('채널을 다시 골라 주세요.'); next.channelId = patch.channelId ? String(patch.channelId) : null; }
    petGuild(guildId).settings = next; savePets();
    return next;
}

// 레이드 등장, 대항전 결과, 시즌 마감 같은 소식을 채널에 올리는 쪽(petRun.ts)에 알려요.
export interface PetNotice { title: string; text: string; color?: number; mention?: string[] }
type NoticeListener = (guildId: string, n: PetNotice) => void;
let listener: NoticeListener | null = null;
export function onPetNotice(fn: NoticeListener | null) { listener = fn; }
export function notifyPets(guildId: string, n: PetNotice) { try { listener?.(guildId, n); } catch (e) { console.error('펫 소식 처리 실패:', (e as Error)?.message ?? e); } }

/** 대결에 나갈 수 있는 펫이 있는지 확인하고 펫을 돌려줘요. */
export function readyPet(guildId: string, userId: string, now = Date.now()) {
    const p = petOf(guildId, userId, now);
    if (!p) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (p.level < MIN_BATTLE_LEVEL) throw new Error(`알은 아직 싸울 수 없어요. 밥을 주거나 미니게임을 해서 레벨 ${MIN_BATTLE_LEVEL}이 되면 태어나요.`);
    return p;
}
/** 대결할 수 있는 펫을 키우는 멤버들 */
export function fighters(guildId: string, now = Date.now()) {
    return Object.keys(peekGuild(guildId)?.users || {}).filter(u => peekUser(guildId, u).pet && petOf(guildId, u, now)!.level >= MIN_BATTLE_LEVEL);
}

// ── 기력 ──
/** 켜져 있는 가구와 옷 효과(%) */
export const myEffects = (guildId: string, userId: string) => effectsOf(peekPlayer(guildId, userId).house);
/** 기력 1이 차는 데 걸리는 시간. 쉬는 가구를 놓으면 짧아져요. */
export const energyRegen = (guildId: string, userId: string) => Math.round(ENERGY_REGEN / (1 + myEffects(guildId, userId).rest / 100));
/** 펫으로 버는 포인트에 가구 효과를 더해요. */
export const petPoints = (guildId: string, userId: string, n: number) => (n > 0 ? Math.round(n * (1 + myEffects(guildId, userId).point / 100)) : n);
export function energyOf(guildId: string, userId: string, now = Date.now()) {
    const p = peekPlayer(guildId, userId), step = energyRegen(guildId, userId);
    if (p.energy >= ENERGY_MAX) return { value: p.energy, max: ENERGY_MAX, nextAt: 0 };
    const gained = Math.max(0, Math.floor((now - p.energyAt) / step)), value = Math.min(ENERGY_MAX, p.energy + gained);
    return { value, max: ENERGY_MAX, nextAt: value >= ENERGY_MAX ? 0 : p.energyAt + (gained + 1) * step };
}
export function spendEnergy(guildId: string, userId: string, n: number, now = Date.now()) {
    const e = energyOf(guildId, userId, now);
    if (e.value < n) throw new Error(`기력이 모자라요(지금 ${e.value}). ${Math.max(1, Math.ceil((e.nextAt - now) / 60_000))}분 뒤에 1이 차요. 기력 드링크로 바로 채울 수도 있어요.`);
    const p = player(guildId, userId);
    p.energyAt = e.value >= ENERGY_MAX ? now : e.nextAt - energyRegen(guildId, userId); p.energy = e.value - n;
}
/** 지금까지 찬 기력을 저장해요. 회복 빠르기가 바뀌기 직전에 불러서, 전에 찬 것이 줄거나 늘지 않게 해요. */
export function settleEnergy(guildId: string, userId: string, now = Date.now()) { if (peekPlayer(guildId, userId).energy < ENERGY_MAX) addEnergy(guildId, userId, 0, now); }
function addEnergy(guildId: string, userId: string, n: number, now: number) {
    const e = energyOf(guildId, userId, now), p = player(guildId, userId);
    p.energyAt = e.nextAt ? e.nextAt - energyRegen(guildId, userId) : now; p.energy = e.value + n;
}

// ── 상점·가방 ──
export const priceOf = (guildId: string, base: number) => Math.max(1, Math.round(base * petSettings(guildId).priceRate / 100));
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export function shopEntry(id: string) {
    if (own(ITEMS, id)) return { id, kind: 'item' as const, name: ITEMS[id].name, price: ITEMS[id].price };
    if (own(GEAR, id)) return { id, kind: 'gear' as const, name: GEAR[id].name, price: GEAR[id].price };
    throw new Error('그 물건을 찾지 못했어요. 상점을 다시 열어 주세요.');
}
export function buyPetItem(guildId: string, userId: string, id: string, count = 1) {
    const e = shopEntry(id);
    if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error('한 번에 1~20개까지 살 수 있어요.');
    if (e.price === null) throw new Error('상점에서는 살 수 없는 물건이에요.');
    if (e.kind === 'gear') { count = 1; if (own(peekPlayer(guildId, userId).gear, id)) throw new Error('이미 가지고 있는 장비예요.'); }
    const cost = priceOf(guildId, e.price) * count, have = funUser(guildId, userId).points;
    if (have < cost) throw new Error(`포인트가 모자라요. ${cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    const p = player(guildId, userId);
    if (e.kind === 'gear') { p.gear[id] = 0; const g = GEAR[id], lv = petOf(guildId, userId)?.level ?? 0; if (!p.equip[g.slot] && lv >= g.level) p.equip[g.slot] = id; }
    else p.items[id] = (p.items[id] || 0) + count;
    addPoints(guildId, userId, -cost, `펫 상점: ${e.name}${count > 1 ? ` ${count}개` : ''}`);
    savePets();
    return { name: e.name, count, cost };
}
export function giveItem(guildId: string, userId: string, id: string, n = 1) { const p = player(guildId, userId); p.items[id] = (p.items[id] || 0) + n; }
function rollBox(box: 'silver' | 'gold', rng: () => number) {
    const list = BOXES[box]; let r = rng() * list.reduce((a, [, w]) => a + w, 0);
    for (const [id, w] of list) if ((r -= w) < 0) return id;
    return list[0][0];
}
// ── 알·도감 ──
function openEgg(guildId: string, userId: string, egg: 'basic' | 'shiny', now: number, rng: () => number) {
    const p = player(guildId, userId), rates = EGG_RATES[egg]; let r = rng() * 100, rarity = 3;
    if ((p.pity ?? 0) < EGG_PITY) { rarity = 0; while (rarity < 3 && (r -= rates[rarity]) >= 0) rarity++; }
    const list = Object.keys(SPECIES).filter(s => SPECIES[s].rarity === rarity), species = list[Math.min(list.length - 1, Math.floor(rng() * list.length))], s = SPECIES[species], got = receivePet(guildId, userId, species, now);
    p.eggs = (p.eggs ?? 0) + 1; p.pity = rarity === 3 ? 0 : (p.pity ?? 0) + 1;
    const head = `${RARITY[rarity].emoji} ${RARITY[rarity].name} 펫 ${s.adult} **${s.name}**`;
    if (got.result === 'star') return `${head}, 이미 함께 살고 있어서 별이 올랐어요! ${'⭐'.repeat(got.stars)}`;
    if (got.result === 'full') { addPoints(guildId, userId, EGG_REFUND[rarity], `별이 가득한 펫: ${s.name}`); return `${head}, 별이 이미 가득해서 ${EGG_REFUND[rarity].toLocaleString()}포인트로 바꿨어요.`; }
    return `🎉 새 친구를 만났어요! ${head}${claimDex(guildId, userId)}`;
}
/** 도감이 정한 수만큼 채워졌으면 보상을 한 번씩 줘요. 받은 보상을 문구로 돌려줘요. */
export function claimDex(guildId: string, userId: string) {
    const n = dexOf(guildId, userId).length, p = player(guildId, userId); let msg = '';
    for (const d of DEX_REWARDS.slice(p.dexPaid ?? 0)) {
        if (n < d.n) break;
        p.dexPaid = (p.dexPaid ?? 0) + 1; addPoints(guildId, userId, d.points, `펫 도감 ${d.n}종`); if (d.egg) giveItem(guildId, userId, d.egg);
        msg += `\n📖 도감 ${d.n}종 달성! +${d.points.toLocaleString()}포인트${d.egg ? ` · ${ITEMS[d.egg].name} 1개` : ''}`;
    }
    if (msg) savePets();
    return msg;
}
/** 펫을 키우는 사람은 누구나 한 번, 첫 알을 선물로 받아요. */
export function giftEgg(guildId: string, userId: string) {
    if (peekPlayer(guildId, userId).eggGift || !petOf(guildId, userId)) return false;
    player(guildId, userId).eggGift = true; giveItem(guildId, userId, 'egg1'); savePets(); return true;
}
export function useItem(guildId: string, userId: string, id: string, now = Date.now(), rng: () => number = Math.random): string {
    const it = own(ITEMS, id) ? ITEMS[id] : null, p = player(guildId, userId);
    if (!it) throw new Error('그 아이템을 찾지 못했어요.');
    if (!(p.items[id] > 0)) throw new Error(`${it.name} 아이템이 없어요. 상점에서 살 수 있어요.`);
    let msg = '';
    if (it.buff) {
        const cur = p.buffs[it.buff.kind], alive = cur && cur.until > now;
        if (alive && cur.power > it.buff.power) throw new Error('더 센 부스터가 켜져 있어요. 끝난 뒤에 써 주세요.');
        // 같은 세기면 시간이 이어지고, 더 센 것을 쓰면 새로 시작해요.
        const from = alive && cur.power === it.buff.power ? cur.until : now, until = from + it.buff.minutes * 60_000;
        if (until - now > 3 * 86_400_000) throw new Error('이미 넉넉하게 켜져 있어요. 나중에 써 주세요.');
        p.buffs[it.buff.kind] = { until, power: it.buff.power };
        msg = `${it.emoji} ${it.name} 사용! ${it.desc}`;
    } else if (it.energy) {
        if (energyOf(guildId, userId, now).value >= ENERGY_MAX) throw new Error('기력이 이미 가득해요.');
        addEnergy(guildId, userId, it.energy, now); msg = `${it.emoji} 기력을 ${it.energy} 채웠어요. 지금 ${energyOf(guildId, userId, now).value}이에요.`;
    } else if (it.box) {
        const got = rollBox(it.box, rng);
        if (own(ITEMS, got)) { giveItem(guildId, userId, got); msg = `${it.emoji} 상자에서 ${ITEMS[got].emoji} ${ITEMS[got].name} 아이템이 나왔어요!`; }
        else if (!own(p.gear, got)) { p.gear[got] = 0; msg = `${it.emoji} 상자에서 새 장비 '${GEAR[got].name}'(${gearStat(got)}) 획득! 가방에서 끼울 수 있어요.`; }
        else { const back = 200 * (GEAR[got].rarity + 1); addPoints(guildId, userId, back, `중복 장비: ${GEAR[got].name}`); msg = `${it.emoji} 이미 가진 '${GEAR[got].name}' 장비가 나와서 ${back.toLocaleString()}포인트로 바꿨어요.`; }
    }
    else if (it.egg) msg = openEgg(guildId, userId, it.egg, now, rng);
    if (--p.items[id] <= 0) delete p.items[id];
    savePets();
    return msg;
}
const gearStat = (id: string) => `${['일반', '희귀', '영웅', '전설'][GEAR[id].rarity]}`;
/** 장비를 끼우거나, 이미 낀 것이면 빼요. */
export function toggleGear(guildId: string, userId: string, id: string) {
    const p = player(guildId, userId); if (!own(GEAR, id) || !own(p.gear, id)) throw new Error('가지고 있는 장비만 끼울 수 있어요.');
    const g = GEAR[id], pet = petOf(guildId, userId);
    if (p.equip[g.slot] === id) { delete p.equip[g.slot]; savePets(); return { name: g.name, on: false }; }
    if (!pet) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (pet.level < g.level) throw new Error(`${g.name} 장비는 펫 레벨 ${g.level}부터 낄 수 있어요.`);
    p.equip[g.slot] = id; savePets();
    return { name: g.name, on: true };
}
export function enhanceInfo(guildId: string, userId: string, id: string) {
    const p = peekPlayer(guildId, userId); if (!own(GEAR, id) || !own(p.gear, id)) throw new Error('가지고 있는 장비만 강화할 수 있어요.');
    const plus = p.gear[id];
    return { name: GEAR[id].name, plus, max: plus >= ENHANCE_MAX, cost: priceOf(guildId, enhanceCost(GEAR[id].rarity, plus)), rate: ENHANCE_RATE[plus] ?? 0 };
}
export function enhanceGear(guildId: string, userId: string, id: string, rng: () => number = Math.random) {
    const e = enhanceInfo(guildId, userId, id), have = funUser(guildId, userId).points;
    if (e.max) throw new Error('이미 끝까지 강화했어요.');
    if (have < e.cost) throw new Error(`포인트가 모자라요. 강화에 ${e.cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    addPoints(guildId, userId, -e.cost, `펫 장비 강화: ${e.name}`);
    const ok = rng() < e.rate, p = player(guildId, userId); if (ok) p.gear[id]++;
    savePets();
    return { ok, name: e.name, plus: p.gear[id], cost: e.cost };
}
export function deleteUserPetData(guildId: string, userId: string): boolean {
    const gd = data.guilds[guildId];
    if (!gd) return false;
    let changed = dropKey(gd.users, userId);
    // 다른 사람 집에 남긴 방명록 글과 선물 기록도 지워요.
    for (const u of Object.values(gd.users)) {
        const h = u.house; if (!h) continue;
        const book = h.book.filter(n => n.uid !== userId), gifts = h.gifts.filter(x => x.from !== userId);
        if (book.length !== h.book.length || gifts.length !== h.gifts.length) { h.book = book; h.gifts = gifts; changed = true; }
    }
    if (changed) savePets();
    return changed;
}
export function deleteGuildPetData(guildId: string): boolean {
    let changed = false;
    if (guildId in data.guilds) { delete data.guilds[guildId]; changed = true; }
    const beforeWars = data.wars.length;
    data.wars = data.wars.filter(w => w.a !== guildId && w.b !== guildId);
    if (data.wars.length !== beforeWars) changed = true;
    if (changed) savePets();
    return changed;
}
