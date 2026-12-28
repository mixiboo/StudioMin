"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stepLine = exports.dressText = exports.equipText = exports.isDev = exports.careButton = exports.effectLine = void 0;
exports.careAllText = careAllText;
exports.easyRunText = easyRunText;
exports.easyScreen = easyScreen;
exports.devScreen = devScreen;
exports.devModal = devModal;
exports.devSubmit = devSubmit;
exports.actEasy = actEasy;
const discord_js_1 = require("discord.js");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const playRun_1 = require("./playRun");
const petWorld_1 = require("./petWorld");
const petCatalog_1 = require("./petCatalog");
const petArena_1 = require("./petArena");
const devGuild_1 = require("./devGuild");
const maintenance_1 = require("./maintenance");
const petViews_1 = require("./petViews");
const petEasy_1 = require("./petEasy");
const petDev_1 = require("./petDev");
const petEffects_1 = require("./petEffects");
const COLOR = 0xf3a45c;
const effectLine = (e, battle) => (0, petEffects_1.activeEffects)(e).filter(x => battle === undefined || x.battle === battle).map(x => `${x.emoji} ${x.text}`).join(' · ');
exports.effectLine = effectLine;
const matText = (m) => Object.entries(m).map(([id, n]) => `${petWorld_1.MATS[id].emoji} ${petWorld_1.MATS[id].name} ${n}개`).join(' · ');
const tripText = (t) => `🧭 ${t.emoji} ${(0, petViews_1.md)((0, playData_1.josa)(t.name, '이', '가'))} ${petWorld_1.REGIONS[t.region].name}에서 돌아왔어요. ${matText(t.mats)} · 경험치 +${t.exp}`;
function careAllText(r) {
    const did = [r.meals ? `🥣 사료 ${r.meals}번` : '', r.played ? '🧶 놀아 주기' : '', r.trips.length ? `🎉 탐험 맞이 ${r.trips.length}마리` : ''].filter(Boolean).join(' · ');
    return [`${did} 완료!`, r.exp ? `경험치 **+${(0, petViews_1.num)(r.exp)}**${r.points ? ` · 💰 +${(0, petViews_1.num)(r.points)}포인트` : ''}${r.cost ? ` · ${(0, petViews_1.num)(r.cost)}포인트 사용` : ''}` : '', ...r.trips.map(tripText),
        r.evolved ? `✨ **${(0, petViews_1.md)(r.pet.name)}**의 모습이 바뀌었어요! 이제 **${r.pet.stageName}** ${r.pet.emoji}` : r.leveled ? `⬆️ **${(0, petViews_1.md)(r.pet.name)}** 레벨 ${r.pet.level} 달성!` : ''].filter(Boolean).join('\n');
}
function easyRunText(r) {
    const lines = r.fights.map(f => `${f.win ? '✅' : '❌'} ${petWorld_1.REGIONS[f.region].emoji} ${f.stage}단계 ${f.foe.emoji} ${f.foe.name}${f.win ? ` ${'⭐'.repeat(f.stars)}` : ''}${f.opened ? ` · 🗺️ 새 지역 ${petWorld_1.REGIONS[f.opened].name} 열림!` : ''}`);
    return [...lines, '', `경험치 **+${(0, petViews_1.num)(r.exp)}**${r.points ? ` · 💰 +${(0, petViews_1.num)(r.points)}포인트` : ''}`, matText(r.mats), r.items.length ? `받은 아이템: ${(0, petEasy_1.itemNames)(r.items)}` : '', r.leveled ? `⬆️ **${(0, petViews_1.md)(r.pet.name)}** 레벨 ${r.pet.level} 달성!` : '',
        r.stop === 'lose' ? '아쉽게 졌어요. 돌봐 주거나 장비와 옷을 갖추면 더 강해져요.' : r.stop === 'energy' ? '기력을 다 썼어요. 쉬는 동안 저절로 다시 차요.' : ''].filter((x, i) => x || i === lines.length).join('\n');
}
const careButton = (g, u) => { const p = (0, petEasy_1.carePlan)(g, u); return (0, petViews_1.btn)('care', p.any ? `한 번에 돌보기${p.cost ? ` (${(0, petViews_1.num)(p.cost)}P)` : ''}` : '돌보기 완료', '💛', discord_js_1.ButtonStyle.Success, !p.any); };
exports.careButton = careButton;
exports.isDev = devGuild_1.isDeveloperHere;
function needDev(uid, guildId) {
    if (!(0, maintenance_1.isDeveloperId)(uid))
        throw new Error('개발자 계정만 쓸 수 있어요.');
    if (!(0, devGuild_1.devGuildAllowed)(guildId))
        throw new Error(devGuild_1.DEV_GUILD_ONLY);
}
function easyScreen(guild, uid, first, content = '') {
    const g = guild.id, p = (0, playPets_1.petOf)(g, uid);
    if (!p)
        return (0, petViews_1.adoptScreen)(guild, 'easy');
    const x = (0, petEasy_1.easyInfo)(g, uid), k = x.pick, raid = (0, petArena_1.currentRaid)(g), gearUp = (0, exports.effectLine)(x.effects, true);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('⚡ 쉬운 전투').setDescription([`${p.emoji} **${(0, petViews_1.md)(p.name)}** 레벨 ${p.level} · 전투력 **${(0, petViews_1.num)(x.power)}** · 기력 **${x.energy.value}/${x.energy.max}**${x.energy.nextAt ? ` (다음 1은 ${(0, petViews_1.when)(x.energy.nextAt)})` : ''}`,
        k ? `\n**추천 상대**\n${petWorld_1.REGIONS[k.region].emoji} ${petWorld_1.REGIONS[k.region].name} ${k.stage}단계 ${k.emoji} **${k.name}** · 전투력 ${(0, petViews_1.num)(k.power)}\n예상 승률 **${Math.round(k.chance * 100)}%** · ${(0, petEasy_1.chanceText)(k.chance)}${k.boss ? '\n👑 보스는 모험 화면에서 힌트를 읽고 전술을 고르면 이길 확률이 올라가요.' : ''}` : '\n🥚 아직 알이에요. 레벨 3이 되면 싸울 수 있어요. 먼저 돌봐 주세요!'].join('\n'));
    e.addFields({ name: '👕 입고 있는 옷 효과', value: gearUp || '아직 없어요. 펫 집에서 옷을 입히면 공격력, 방어력, 체력이 올라요.' }).setFooter({ text: '전술은 상대에 맞춰 저절로 골라요. 연속 전투는 기력을 다 쓰거나 질 때 멈춰요.' });
    const off = !k || x.energy.value < k.cost;
    return (0, petViews_1.screen)(guild, 'easy', first ? [first, e] : [e], [
        (0, petViews_1.row)((0, petViews_1.btn)('efight:1', '바로 싸우기', '⚔️', discord_js_1.ButtonStyle.Danger, off), (0, petViews_1.btn)(`efight:${petEasy_1.EASY_MAX}`, x.runs > 1 ? `연속 전투 (${x.runs}번까지)` : '연속 전투', '🔁', discord_js_1.ButtonStyle.Danger, off || x.runs < 2), (0, petViews_1.btn)('eduel', `멤버와 대결 (기력 ${x.duelCost})`, '🤺', discord_js_1.ButtonStyle.Primary, !k || x.energy.value < x.duelCost), (0, petViews_1.btn)('go:raid', raid ? '레이드 진행 중' : '레이드', '🐲', raid ? discord_js_1.ButtonStyle.Success : discord_js_1.ButtonStyle.Secondary)),
        (0, petViews_1.row)((0, petViews_1.btn)('eequip', '좋은 장비 끼우기', '🦺'), (0, petViews_1.btn)('edress', '좋은 옷 입히기', '👕'), (0, exports.careButton)(g, uid), (0, petViews_1.btn)('go:home', '내 펫', '🐾')),
    ], content);
}
function devScreen(guild, uid, content = '') {
    needDev(uid, guild.id);
    const v = (0, petDev_1.devView)(guild.id, uid);
    if (!v)
        return (0, petViews_1.adoptScreen)(guild, 'home');
    return (0, petViews_1.screen)(guild, 'home', [new discord_js_1.EmbedBuilder().setColor(0x6f7bd9).setTitle('🛠️ 내 펫 조절').setDescription(`개발자 계정에만 보여요. 이 서버에 있는 **내 펫과 내 포인트**만 바뀌어요.\n\n${Object.keys(petDev_1.DEV_NAMES).map(k => `${petDev_1.DEV_NAMES[k]} **${(0, petViews_1.num)(v[k])}**`).join(' · ')}`)], [
        (0, petViews_1.menu)('dvgift', '받을 것 고르기', Object.entries(petDev_1.DEV_GIFTS).map(([value, [label, description]]) => ({ value, label, description }))),
        (0, petViews_1.row)((0, petViews_1.btn)('dvedit', '값 바꾸기', '✏️', discord_js_1.ButtonStyle.Primary), (0, petViews_1.btn)('go:home', '내 펫', '🐾'), (0, petViews_1.btn)('go:easy', '쉬운 전투', '⚡')),
    ], content);
}
const DEV_FORM = ['points', 'level', 'stars', 'energy', 'trophy'];
function devModal(guildId, uid) {
    needDev(uid, guildId);
    const v = (0, petDev_1.devView)(guildId, uid);
    if (!v)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    return new discord_js_1.ModalBuilder().setCustomId('pet:dvset').setTitle('내 펫 조절').addComponents(...DEV_FORM.map(k => new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId(k).setLabel(`${petDev_1.DEV_NAMES[k]} (최대 ${(0, petViews_1.num)(petDev_1.DEV_LIMITS[k])})`).setStyle(discord_js_1.TextInputStyle.Short).setRequired(false).setMaxLength(11).setValue(String(v[k])))));
}
function devSubmit(guild, uid, read) {
    needDev(uid, guild.id);
    const v = (0, petDev_1.devView)(guild.id, uid), patch = {};
    for (const k of DEV_FORM) {
        const s = read(k).trim();
        if (s && s !== String(v?.[k]))
            patch[k] = s;
    }
    return devScreen(guild, uid, `✅ 바꿨어요. ${(0, petDev_1.devSetPet)(guild.id, uid, patch).join(' · ')}`);
}
function actEasy(guild, uid, a, b, value) {
    const g = guild.id, after = () => { (0, playRun_1.progress)(g, uid); return (0, playRun_1.newsText)(g, uid); };
    switch (a) {
        case 'care': {
            const r = (0, petEasy_1.careAll)(g, uid);
            return (0, petViews_1.homeScreen)(guild, uid, careAllText(r) + after());
        }
        case 'efight': {
            const r = (0, petEasy_1.easyBattle)(g, uid, Number(b)), one = r.fights.length === 1, title = one ? (r.wins ? '🎉 이겼어요!' : '😢 졌어요') : `⚔️ ${r.fights.length}번 싸워서 ${r.wins}번 이겼어요`;
            return easyScreen(guild, uid, new discord_js_1.EmbedBuilder().setColor(r.wins ? 0x8fd19e : 0xe07a7a).setTitle(title).setDescription((easyRunText(r) + after()).slice(0, 4000)));
        }
        case 'eduel': {
            const r = (0, petArena_1.duel)(g, uid, null, (0, petEasy_1.anyTactic)());
            return easyScreen(guild, uid, new discord_js_1.EmbedBuilder().setColor(r.result.win ? 0x8fd19e : 0xe07a7a).setTitle(r.result.win ? '🎉 이겼어요!' : '😢 졌어요').setDescription(`${r.me.emoji} **${(0, petViews_1.md)(r.me.name)}** ${petCatalog_1.TACTICS[r.tactics[0]].emoji} ${(0, petViews_1.num)(r.result.hp[0])}/${(0, petViews_1.num)(r.result.max[0])}\n${r.you.emoji} **${(0, petViews_1.md)(r.you.name)}** (<@${r.foe}>) ${petCatalog_1.TACTICS[r.tactics[1]].emoji} ${(0, petViews_1.num)(r.result.hp[1])}/${(0, petViews_1.num)(r.result.max[1])}\n\n${r.note || `🏆 트로피 **${r.delta > 0 ? '+' : ''}${r.delta}** (지금 ${r.trophy})`}${r.points ? ` · 💰 +${r.points}포인트` : ''} · 경험치 **+${r.care.exp}**${after()}`));
        }
        case 'eequip': {
            const r = (0, petEasy_1.autoEquip)(g, uid);
            return easyScreen(guild, uid, undefined, (0, exports.equipText)(r));
        }
        case 'edress': return easyScreen(guild, uid, undefined, (0, exports.dressText)((0, petEasy_1.autoDress)(g, uid)));
        case 'dev': return devScreen(guild, uid);
        case 'dvgift':
            needDev(uid, g);
            return devScreen(guild, uid, `✅ ${(0, petDev_1.devGift)(g, uid, value)}`);
    }
    return null;
}
const equipText = (r) => (r.names.length ? `🦺 ${r.names.join(', ')} 장비를 끼웠어요. 전투력이 ${(0, petViews_1.num)(r.after - r.before)} 올라서 ${(0, petViews_1.num)(r.after)}이에요.` : '🦺 이미 가장 좋은 장비를 끼고 있어요. 상자나 만들기에서 새 장비를 얻어 보세요.');
exports.equipText = equipText;
const dressText = (r) => [r.clothes.length ? `👕 ${(0, playData_1.josa)(r.clothes.join(', '), '으로', '로')} 갈아입혔어요.` : '', r.furniture.length ? `🏠 빈자리에 ${r.furniture.join(', ')} 놓기 완료!` : ''].filter(Boolean).join('\n') || '👕 이미 가장 좋은 옷을 입고 있어요. 펫 집에서 새 옷을 사 보세요.';
exports.dressText = dressText;
const stepLine = (g, u) => { const s = (0, petEasy_1.nextStep)(g, u); return `${s.emoji} **지금 하면 좋아요:** ${s.text}`; };
exports.stepLine = stepLine;
