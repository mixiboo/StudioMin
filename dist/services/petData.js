"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.priceOf = exports.petPoints = exports.energyRegen = exports.myEffects = exports.wars = exports.petGuilds = exports.PET_DEFAULTS = void 0;
exports.savePets = savePets;
exports.newWarId = newWarId;
exports.setWars = setWars;
exports.petGuild = petGuild;
exports.peekPets = peekPets;
exports.player = player;
exports.peekPlayer = peekPlayer;
exports.petSettings = petSettings;
exports.setPetSettings = setPetSettings;
exports.onPetNotice = onPetNotice;
exports.notifyPets = notifyPets;
exports.readyPet = readyPet;
exports.fighters = fighters;
exports.energyOf = energyOf;
exports.spendEnergy = spendEnergy;
exports.settleEnergy = settleEnergy;
exports.shopEntry = shopEntry;
exports.buyPetItem = buyPetItem;
exports.giveItem = giveItem;
exports.claimDex = claimDex;
exports.giftEgg = giftEgg;
exports.useItem = useItem;
exports.toggleGear = toggleGear;
exports.enhanceInfo = enhanceInfo;
exports.enhanceGear = enhanceGear;
exports.deleteUserPetData = deleteUserPetData;
exports.deleteGuildPetData = deleteGuildPetData;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const fun_1 = require("./fun");
const petEffects_1 = require("./petEffects");
const petCatalog_1 = require("./petCatalog");
exports.PET_DEFAULTS = { channelId: null, raidAuto: true, raidHour: 20, war: false, pvpPoints: 20, priceRate: 100 };
const file = node_path_1.default.resolve(process.env.PETS_FILE || 'data/pets.json');
let data = { guilds: {}, wars: [], nextWar: 1 };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object' || !Array.isArray(loaded.wars))
        throw new Error('펫 대결 파일(data/pets.json) 형식이 잘못되었습니다.');
    data = loaded;
}
function savePets() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data)); node_fs_1.default.renameSync(file + '.tmp', file); }
const petGuilds = () => Object.keys(data.guilds);
exports.petGuilds = petGuilds;
const wars = () => data.wars;
exports.wars = wars;
function newWarId() { return data.nextWar++; }
function setWars(list) { data.wars = list; }
const emptyGuild = () => ({ users: {}, clubs: [], nextId: 1, raidLog: [], war: { wins: 0, losses: 0, draws: 0, points: 0 } });
const emptyPlayer = () => ({ items: {}, gear: {}, equip: {}, buffs: {}, energy: petCatalog_1.ENERGY_MAX, energyAt: 0, trophy: petCatalog_1.START_TROPHY, wins: 0, losses: 0, streak: 0, best: 0, season: 0, guard: 'guard', log: [], rewarded: 1, raids: 0, raidDamage: 0, games: 0 });
function petGuild(guildId) { var _a; return (_a = data.guilds)[guildId] ?? (_a[guildId] = emptyGuild()); }
function peekPets(guildId) { return data.guilds[guildId] ?? emptyGuild(); }
function player(guildId, userId) { var _a; const g = petGuild(guildId); return (_a = g.users)[userId] ?? (_a[userId] = emptyPlayer()); }
function peekPlayer(guildId, userId) { return data.guilds[guildId]?.users[userId] ?? emptyPlayer(); }
function petSettings(guildId) { return { ...exports.PET_DEFAULTS, ...data.guilds[guildId]?.settings }; }
function setPetSettings(guildId, patch) {
    const next = petSettings(guildId);
    const int = (v, lo, hi, what) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
        throw new Error(`${what}: ${lo.toLocaleString()}~${hi.toLocaleString()} 사이의 정수로 입력해 주세요.`); return n; };
    if (patch.raidHour !== undefined)
        next.raidHour = int(patch.raidHour, 0, 23, '레이드 시각');
    if (patch.pvpPoints !== undefined)
        next.pvpPoints = int(patch.pvpPoints, 0, 10000, '랭크전 보상');
    if (patch.priceRate !== undefined)
        next.priceRate = int(patch.priceRate, 10, 1000, '상점 값 배율(%)');
    if (patch.raidAuto !== undefined)
        next.raidAuto = patch.raidAuto === true;
    if (patch.war !== undefined)
        next.war = patch.war === true;
    if (patch.channelId !== undefined) {
        if (patch.channelId && !/^\d{5,25}$/.test(String(patch.channelId)))
            throw new Error('채널을 다시 골라 주세요.');
        next.channelId = patch.channelId ? String(patch.channelId) : null;
    }
    petGuild(guildId).settings = next;
    savePets();
    return next;
}
let listener = null;
function onPetNotice(fn) { listener = fn; }
function notifyPets(guildId, n) { try {
    listener?.(guildId, n);
}
catch (e) {
    console.error('펫 소식 처리 실패:', e?.message ?? e);
} }
function readyPet(guildId, userId, now = Date.now()) {
    const p = (0, playPets_1.petOf)(guildId, userId, now);
    if (!p)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (p.level < petCatalog_1.MIN_BATTLE_LEVEL)
        throw new Error(`알은 아직 싸울 수 없어요. 밥을 주거나 미니게임을 해서 레벨 ${petCatalog_1.MIN_BATTLE_LEVEL}이 되면 태어나요.`);
    return p;
}
function fighters(guildId, now = Date.now()) {
    return Object.keys((0, playData_1.peekGuild)(guildId)?.users || {}).filter(u => (0, playData_1.peekUser)(guildId, u).pet && (0, playPets_1.petOf)(guildId, u, now).level >= petCatalog_1.MIN_BATTLE_LEVEL);
}
const myEffects = (guildId, userId) => (0, petEffects_1.effectsOf)(peekPlayer(guildId, userId).house);
exports.myEffects = myEffects;
const energyRegen = (guildId, userId) => Math.round(petCatalog_1.ENERGY_REGEN / (1 + (0, exports.myEffects)(guildId, userId).rest / 100));
exports.energyRegen = energyRegen;
const petPoints = (guildId, userId, n) => (n > 0 ? Math.round(n * (1 + (0, exports.myEffects)(guildId, userId).point / 100)) : n);
exports.petPoints = petPoints;
function energyOf(guildId, userId, now = Date.now()) {
    const p = peekPlayer(guildId, userId), step = (0, exports.energyRegen)(guildId, userId);
    if (p.energy >= petCatalog_1.ENERGY_MAX)
        return { value: p.energy, max: petCatalog_1.ENERGY_MAX, nextAt: 0 };
    const gained = Math.max(0, Math.floor((now - p.energyAt) / step)), value = Math.min(petCatalog_1.ENERGY_MAX, p.energy + gained);
    return { value, max: petCatalog_1.ENERGY_MAX, nextAt: value >= petCatalog_1.ENERGY_MAX ? 0 : p.energyAt + (gained + 1) * step };
}
function spendEnergy(guildId, userId, n, now = Date.now()) {
    const e = energyOf(guildId, userId, now);
    if (e.value < n)
        throw new Error(`기력이 모자라요(지금 ${e.value}). ${Math.max(1, Math.ceil((e.nextAt - now) / 60000))}분 뒤에 1이 차요. 기력 드링크로 바로 채울 수도 있어요.`);
    const p = player(guildId, userId);
    p.energyAt = e.value >= petCatalog_1.ENERGY_MAX ? now : e.nextAt - (0, exports.energyRegen)(guildId, userId);
    p.energy = e.value - n;
}
function settleEnergy(guildId, userId, now = Date.now()) { if (peekPlayer(guildId, userId).energy < petCatalog_1.ENERGY_MAX)
    addEnergy(guildId, userId, 0, now); }
function addEnergy(guildId, userId, n, now) {
    const e = energyOf(guildId, userId, now), p = player(guildId, userId);
    p.energyAt = e.nextAt ? e.nextAt - (0, exports.energyRegen)(guildId, userId) : now;
    p.energy = e.value + n;
}
const priceOf = (guildId, base) => Math.max(1, Math.round(base * petSettings(guildId).priceRate / 100));
exports.priceOf = priceOf;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function shopEntry(id) {
    if (own(petCatalog_1.ITEMS, id))
        return { id, kind: 'item', name: petCatalog_1.ITEMS[id].name, price: petCatalog_1.ITEMS[id].price };
    if (own(petCatalog_1.GEAR, id))
        return { id, kind: 'gear', name: petCatalog_1.GEAR[id].name, price: petCatalog_1.GEAR[id].price };
    throw new Error('그 물건을 찾지 못했어요. 상점을 다시 열어 주세요.');
}
function buyPetItem(guildId, userId, id, count = 1) {
    const e = shopEntry(id);
    if (!Number.isInteger(count) || count < 1 || count > 20)
        throw new Error('한 번에 1~20개까지 살 수 있어요.');
    if (e.price === null)
        throw new Error('상점에서는 살 수 없는 물건이에요.');
    if (e.kind === 'gear') {
        count = 1;
        if (own(peekPlayer(guildId, userId).gear, id))
            throw new Error('이미 가지고 있는 장비예요.');
    }
    const cost = (0, exports.priceOf)(guildId, e.price) * count, have = (0, fun_1.funUser)(guildId, userId).points;
    if (have < cost)
        throw new Error(`포인트가 모자라요. ${cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    const p = player(guildId, userId);
    if (e.kind === 'gear') {
        p.gear[id] = 0;
        const g = petCatalog_1.GEAR[id], lv = (0, playPets_1.petOf)(guildId, userId)?.level ?? 0;
        if (!p.equip[g.slot] && lv >= g.level)
            p.equip[g.slot] = id;
    }
    else
        p.items[id] = (p.items[id] || 0) + count;
    (0, fun_1.addPoints)(guildId, userId, -cost, `펫 상점: ${e.name}${count > 1 ? ` ${count}개` : ''}`);
    savePets();
    return { name: e.name, count, cost };
}
function giveItem(guildId, userId, id, n = 1) { const p = player(guildId, userId); p.items[id] = (p.items[id] || 0) + n; }
function rollBox(box, rng) {
    const list = petCatalog_1.BOXES[box];
    let r = rng() * list.reduce((a, [, w]) => a + w, 0);
    for (const [id, w] of list)
        if ((r -= w) < 0)
            return id;
    return list[0][0];
}
function openEgg(guildId, userId, egg, now, rng) {
    const p = player(guildId, userId), rates = petCatalog_1.EGG_RATES[egg];
    let r = rng() * 100, rarity = 3;
    if ((p.pity ?? 0) < petCatalog_1.EGG_PITY) {
        rarity = 0;
        while (rarity < 3 && (r -= rates[rarity]) >= 0)
            rarity++;
    }
    const list = Object.keys(playPets_1.SPECIES).filter(s => playPets_1.SPECIES[s].rarity === rarity), species = list[Math.min(list.length - 1, Math.floor(rng() * list.length))], s = playPets_1.SPECIES[species], got = (0, playPets_1.receivePet)(guildId, userId, species, now);
    p.eggs = (p.eggs ?? 0) + 1;
    p.pity = rarity === 3 ? 0 : (p.pity ?? 0) + 1;
    const head = `${petCatalog_1.RARITY[rarity].emoji} ${petCatalog_1.RARITY[rarity].name} 펫 ${s.adult} **${s.name}**`;
    if (got.result === 'star')
        return `${head}, 이미 함께 살고 있어서 별이 올랐어요! ${'⭐'.repeat(got.stars)}`;
    if (got.result === 'full') {
        (0, fun_1.addPoints)(guildId, userId, petCatalog_1.EGG_REFUND[rarity], `별이 가득한 펫: ${s.name}`);
        return `${head}, 별이 이미 가득해서 ${petCatalog_1.EGG_REFUND[rarity].toLocaleString()}포인트로 바꿨어요.`;
    }
    return `🎉 새 친구를 만났어요! ${head}${claimDex(guildId, userId)}`;
}
function claimDex(guildId, userId) {
    const n = (0, playPets_1.dexOf)(guildId, userId).length, p = player(guildId, userId);
    let msg = '';
    for (const d of petCatalog_1.DEX_REWARDS.slice(p.dexPaid ?? 0)) {
        if (n < d.n)
            break;
        p.dexPaid = (p.dexPaid ?? 0) + 1;
        (0, fun_1.addPoints)(guildId, userId, d.points, `펫 도감 ${d.n}종`);
        if (d.egg)
            giveItem(guildId, userId, d.egg);
        msg += `\n📖 도감 ${d.n}종 달성! +${d.points.toLocaleString()}포인트${d.egg ? ` · ${petCatalog_1.ITEMS[d.egg].name} 1개` : ''}`;
    }
    if (msg)
        savePets();
    return msg;
}
function giftEgg(guildId, userId) {
    if (peekPlayer(guildId, userId).eggGift || !(0, playPets_1.petOf)(guildId, userId))
        return false;
    player(guildId, userId).eggGift = true;
    giveItem(guildId, userId, 'egg1');
    savePets();
    return true;
}
function useItem(guildId, userId, id, now = Date.now(), rng = Math.random) {
    const it = own(petCatalog_1.ITEMS, id) ? petCatalog_1.ITEMS[id] : null, p = player(guildId, userId);
    if (!it)
        throw new Error('그 아이템을 찾지 못했어요.');
    if (!(p.items[id] > 0))
        throw new Error(`${it.name} 아이템이 없어요. 상점에서 살 수 있어요.`);
    let msg = '';
    if (it.buff) {
        const cur = p.buffs[it.buff.kind], alive = cur && cur.until > now;
        if (alive && cur.power > it.buff.power)
            throw new Error('더 센 부스터가 켜져 있어요. 끝난 뒤에 써 주세요.');
        const from = alive && cur.power === it.buff.power ? cur.until : now, until = from + it.buff.minutes * 60000;
        if (until - now > 3 * 86400000)
            throw new Error('이미 넉넉하게 켜져 있어요. 나중에 써 주세요.');
        p.buffs[it.buff.kind] = { until, power: it.buff.power };
        msg = `${it.emoji} ${it.name} 사용! ${it.desc}`;
    }
    else if (it.energy) {
        if (energyOf(guildId, userId, now).value >= petCatalog_1.ENERGY_MAX)
            throw new Error('기력이 이미 가득해요.');
        addEnergy(guildId, userId, it.energy, now);
        msg = `${it.emoji} 기력을 ${it.energy} 채웠어요. 지금 ${energyOf(guildId, userId, now).value}이에요.`;
    }
    else if (it.box) {
        const got = rollBox(it.box, rng);
        if (own(petCatalog_1.ITEMS, got)) {
            giveItem(guildId, userId, got);
            msg = `${it.emoji} 상자에서 ${petCatalog_1.ITEMS[got].emoji} ${petCatalog_1.ITEMS[got].name} 아이템이 나왔어요!`;
        }
        else if (!own(p.gear, got)) {
            p.gear[got] = 0;
            msg = `${it.emoji} 상자에서 새 장비 '${petCatalog_1.GEAR[got].name}'(${gearStat(got)}) 획득! 가방에서 끼울 수 있어요.`;
        }
        else {
            const back = 200 * (petCatalog_1.GEAR[got].rarity + 1);
            (0, fun_1.addPoints)(guildId, userId, back, `중복 장비: ${petCatalog_1.GEAR[got].name}`);
            msg = `${it.emoji} 이미 가진 '${petCatalog_1.GEAR[got].name}' 장비가 나와서 ${back.toLocaleString()}포인트로 바꿨어요.`;
        }
    }
    else if (it.egg)
        msg = openEgg(guildId, userId, it.egg, now, rng);
    if (--p.items[id] <= 0)
        delete p.items[id];
    savePets();
    return msg;
}
const gearStat = (id) => `${['일반', '희귀', '영웅', '전설'][petCatalog_1.GEAR[id].rarity]}`;
function toggleGear(guildId, userId, id) {
    const p = player(guildId, userId);
    if (!own(petCatalog_1.GEAR, id) || !own(p.gear, id))
        throw new Error('가지고 있는 장비만 끼울 수 있어요.');
    const g = petCatalog_1.GEAR[id], pet = (0, playPets_1.petOf)(guildId, userId);
    if (p.equip[g.slot] === id) {
        delete p.equip[g.slot];
        savePets();
        return { name: g.name, on: false };
    }
    if (!pet)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (pet.level < g.level)
        throw new Error(`${g.name} 장비는 펫 레벨 ${g.level}부터 낄 수 있어요.`);
    p.equip[g.slot] = id;
    savePets();
    return { name: g.name, on: true };
}
function enhanceInfo(guildId, userId, id) {
    const p = peekPlayer(guildId, userId);
    if (!own(petCatalog_1.GEAR, id) || !own(p.gear, id))
        throw new Error('가지고 있는 장비만 강화할 수 있어요.');
    const plus = p.gear[id];
    return { name: petCatalog_1.GEAR[id].name, plus, max: plus >= petCatalog_1.ENHANCE_MAX, cost: (0, exports.priceOf)(guildId, (0, petCatalog_1.enhanceCost)(petCatalog_1.GEAR[id].rarity, plus)), rate: petCatalog_1.ENHANCE_RATE[plus] ?? 0 };
}
function enhanceGear(guildId, userId, id, rng = Math.random) {
    const e = enhanceInfo(guildId, userId, id), have = (0, fun_1.funUser)(guildId, userId).points;
    if (e.max)
        throw new Error('이미 끝까지 강화했어요.');
    if (have < e.cost)
        throw new Error(`포인트가 모자라요. 강화에 ${e.cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    (0, fun_1.addPoints)(guildId, userId, -e.cost, `펫 장비 강화: ${e.name}`);
    const ok = rng() < e.rate, p = player(guildId, userId);
    if (ok)
        p.gear[id]++;
    savePets();
    return { ok, name: e.name, plus: p.gear[id], cost: e.cost };
}
function deleteUserPetData(guildId, userId) {
    const gd = data.guilds[guildId];
    if (!gd)
        return false;
    let changed = (0, jsonStore_1.dropKey)(gd.users, userId);
    for (const u of Object.values(gd.users)) {
        const h = u.house;
        if (!h)
            continue;
        const book = h.book.filter(n => n.uid !== userId), gifts = h.gifts.filter(x => x.from !== userId);
        if (book.length !== h.book.length || gifts.length !== h.gifts.length) {
            h.book = book;
            h.gifts = gifts;
            changed = true;
        }
    }
    if (changed)
        savePets();
    return changed;
}
function deleteGuildPetData(guildId) {
    let changed = false;
    if (guildId in data.guilds) {
        delete data.guilds[guildId];
        changed = true;
    }
    const beforeWars = data.wars.length;
    data.wars = data.wars.filter(w => w.a !== guildId && w.b !== guildId);
    if (data.wars.length !== beforeWars)
        changed = true;
    if (changed)
        savePets();
    return changed;
}
