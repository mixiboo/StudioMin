"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.houseScreen = houseScreen;
exports.decoScreen = decoScreen;
exports.visitScreen = visitScreen;
exports.houseNames = houseNames;
exports.actHouse = actHouse;
const discord_js_1 = require("discord.js");
const permInteraction_1 = require("./permInteraction");
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playBonds_1 = require("./playBonds");
const playPets_1 = require("./playPets");
const petViews_1 = require("./petViews");
const petHouse_1 = require("./petHouse");
const petEffects_1 = require("./petEffects");
const petData_1 = require("./petData");
const petEasyViews_1 = require("./petEasyViews");
const petEasy_1 = require("./petEasy");
const petHouseItems_1 = require("./petHouseItems");
const COLOR = 0xe8a6c4;
const owner = (guild, uid) => (0, petViews_1.nameIn)(guild, uid);
const isManager = (guild, uid) => { const m = guild.members.cache.get(uid); return guild.ownerId === uid || (!!m && (0, permInteraction_1.canManageHere)(m, 'pet', m.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))); };
const noteLine = (guild, n) => `**${(0, petViews_1.md)((0, petViews_1.nameIn)(guild, n.uid))}** ${(0, petViews_1.md)(n.text)} · ${(0, petViews_1.when)(n.at)}`;
const notes = (guild, list, empty) => list.map(n => noteLine(guild, n)).join('\n').slice(0, 1024) || empty;
const eraseMenu = (guild, host, list, sel) => (0, petViews_1.menu)(`hdel:${host}`, '지울 글 고르기', list.slice(0, 25).map(n => ({ value: String(n.id), label: [...n.text].slice(0, 90).join(''), description: `${(0, petViews_1.nameIn)(guild, n.uid)}님이 씀`.slice(0, 100), emoji: '🗑️', default: n.id === sel })));
const eraseButton = (host, id) => (0, petViews_1.btn)(`hdelgo:${host}:${id}`, '정말 지우기', '🗑️', discord_js_1.ButtonStyle.Danger);
function houseScreen(guild, uid, content = '') {
    const g = guild.id;
    if (!(0, playPets_1.petOf)(g, uid))
        return (0, petViews_1.adoptScreen)(guild, 'house');
    const lv = (0, petHouse_1.houseLevel)(g, uid), h = (0, petHouse_1.houseOf)(g, uid), day = (0, petHouse_1.houseDay)(g, uid), news = (0, petHouse_1.seeHouse)(g, uid), wait = (0, petHouse_1.shareReadyAt)(g, uid);
    const fresh = [news.hearts ? `💗 새 하트 ${(0, petViews_1.num)(news.hearts)}개` : '', news.notes ? `📖 새 방명록 ${news.notes}개` : ''].filter(Boolean).join(' · '), gifts = news.gifts.map(x => `🎁 <@${x.from}>님이 **${(0, petHouse_1.houseItem)(x.item).name}** 선물을 보냈어요! 꾸미기에서 놓아 보세요.`);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`🏠 내 펫 집 · 집 레벨 ${lv.level}`).setDescription([
        lv.next ? `🛋️ 아늑함 ${(0, petViews_1.gauge)(lv.cozy - lv.from, lv.next - lv.from)} **${lv.cozy}** · 다음 레벨까지 ${lv.next - lv.cozy}` : `🛋️ 아늑함 **${lv.cozy}** · 가장 높은 집 레벨이에요!`,
        `🐾 하루 첫 돌봄 경험치 **+${(0, playPets_1.firstCareExp)(g, uid)}**${lv.care ? ` (집 레벨 덕분에 +${lv.care})` : ' · 집 레벨이 오르면 10씩 늘어요'}`,
        `💗 하트 **${(0, petViews_1.num)(h.hearts)}**개 · 오늘 ${day.got}개 · 💰 **${(0, petViews_1.num)((0, fun_1.funUser)(g, uid).points)}**포인트`,
        h.closed ? '🔒 문을 닫아 둬서 지금은 아무도 놀러 올 수 없어요.' : ''
    ].filter(Boolean).join('\n'))
        .addFields({ name: '👕 옷 효과 (싸울 때)', value: (0, petEasyViews_1.effectLine)((0, petData_1.myEffects)(g, uid), true) || '아직 없어요. 옷을 입히면 공격력, 방어력, 체력이 올라요.' }, { name: '🛋️ 가구 효과 (키울 때)', value: (0, petEasyViews_1.effectLine)((0, petData_1.myEffects)(g, uid), false) || '아직 없어요. 가구를 놓으면 밥, 놀아주기, 포인트 효과가 붙어요.' })
        .addFields({ name: '📖 방명록', value: h.noBook ? '방명록을 닫아 뒀어요.' : notes(guild, h.book.slice(0, 3), '아직 비어 있어요. 자랑하기로 친구들을 불러 보세요!') })
        .setFooter({ text: '가구와 옷을 모으면 집 레벨이 올라요 · 모험, 레이드, 도감, 레벨로만 얻는 기념품도 있어요' });
    return { ...(0, petViews_1.screen)(guild, 'house', [e], [
            (0, petViews_1.row)((0, petViews_1.btn)('hdeco', '방 꾸미기', '🖌️', discord_js_1.ButtonStyle.Primary), (0, petViews_1.btn)('hwear', '펫 옷 입히기', '🎩', discord_js_1.ButtonStyle.Primary), (0, petViews_1.btn)('hout', '놀러 가기', '🚪', discord_js_1.ButtonStyle.Success), (0, petViews_1.btn)('hbook', '방명록', '📖'), (0, petViews_1.btn)('hshare', wait ? '자랑 완료' : '자랑하기', '📣', discord_js_1.ButtonStyle.Secondary, !!wait)),
            (0, petViews_1.row)((0, petViews_1.btn)('hbest', '가진 것으로 자동 꾸미기', '🪄'), (0, petViews_1.btn)(`hdoor:${h.closed ? 'y' : 'n'}`, h.closed ? '문 열기' : '문 닫기', h.closed ? '🔓' : '🔒')),
        ], [content, fresh, ...gifts].filter(Boolean).join('\n')), room: (0, petHouse_1.roomOf)(g, uid, owner(guild, uid)) };
}
function decoScreen(guild, uid, wear, spotId, item, content = '') {
    const g = guild.id, pet = (0, playPets_1.petOf)(g, uid);
    if (!pet)
        return (0, petViews_1.adoptScreen)(guild, 'house');
    const spots = wear ? petHouseItems_1.WEAR_SPOTS : petHouseItems_1.ROOM_SPOTS, spot = spotId ? (0, petHouse_1.checkSpot)(spotId) : spots[0], s = petHouseItems_1.SPOTS[spot], now = (0, petHouse_1.placedOf)(g, uid), here = now[spot], id = item ?? here, x = id ? (0, petHouse_1.houseItem)(id) : null, has = !!id && (0, petHouse_1.hasHouseItem)(g, uid, id), pts = (0, fun_1.funUser)(g, uid).points, price = id ? (0, petHouse_1.housePrice)(g, id) : 0, where = (i) => Object.keys(now).find(k => now[k] === i);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${s.emoji} ${wear ? `${(0, petViews_1.md)(pet.name)} 옷 입히기` : '방 꾸미기'} · ${s.name}`).setDescription([
        `지금: ${here ? `${petHouseItems_1.HOUSE_ITEMS[here].emoji} **${petHouseItems_1.HOUSE_ITEMS[here].name}** (${(0, petEffects_1.itemEffectText)(here)})` : spot === 'wall' ? '기본 벽지' : spot === 'floor' ? '기본 바닥' : '비어 있어요'} · 💰 **${(0, petViews_1.num)(pts)}**포인트`,
        x && id !== here ? `\n👀 미리 보기: ${x.emoji} **${x.name}**\n✨ 효과: **${(0, petEffects_1.itemEffectText)(id)}**\n${has ? `가지고 있어요. 버튼을 누르면 바로 ${wear ? '입혀요' : '놓아요'}.` : x.price === null ? `🔒 상점에서 팔지 않는 기념품이에요. 얻는 방법: **${x.how}**` : `값 **${(0, petViews_1.num)(price)}**포인트${pts < price ? ` · ${(0, petViews_1.num)(price - pts)}포인트가 모자라요` : ''}`}` : '\n아래에서 자리와 물건을 골라 보세요. 사기 전에 그림으로 미리 볼 수 있어요.'
    ].join('\n'));
    const items = (0, petHouseItems_1.itemsOf)(s.kind).sort((a, b) => Number((0, petHouse_1.hasHouseItem)(g, uid, b)) - Number((0, petHouse_1.hasHouseItem)(g, uid, a)));
    return { ...(0, petViews_1.screen)(guild, 'house', [e], [
            (0, petViews_1.menu)(wear ? 'hwspot' : 'hspot', '꾸밀 자리 고르기', spots.map(k => ({ value: k, label: petHouseItems_1.SPOTS[k].name, emoji: petHouseItems_1.SPOTS[k].emoji, description: now[k] ? petHouseItems_1.HOUSE_ITEMS[now[k]].name : '비어 있어요', default: k === spot }))),
            (0, petViews_1.menu)(`hitem:${spot}`, `${petHouseItems_1.KINDS[s.kind]} 고르기`, items.map(i => { const y = petHouseItems_1.HOUSE_ITEMS[i], mine = (0, petHouse_1.hasHouseItem)(g, uid, i), at = where(i); return { value: i, label: `${y.name}${mine ? '' : y.price === null ? ' (기념품)' : ` · ${(0, petViews_1.num)((0, petHouse_1.housePrice)(g, i))}P`}`, emoji: mine || y.price !== null ? y.emoji : '🔒', description: (`${(0, petEffects_1.itemEffectText)(i)} · ` + (at ? (wear ? '지금 입고 있어요' : `지금 ${petHouseItems_1.SPOTS[at].name}에 있어요`) : mine ? '가지고 있어요' : y.price === null ? y.how : `사면 바로 ${wear ? '입혀요' : '놓아요'}`)).slice(0, 100), default: i === id }; })),
            (0, petViews_1.row)(...(x && id !== here ? [(0, petViews_1.btn)(`hput:${spot}:${id}`, has ? (wear ? '입히기' : '여기에 놓기') : x.price === null ? '아직 못 얻었어요' : `사서 ${wear ? '입히기' : '놓기'} (${(0, petViews_1.num)(price)}P)`, has ? '✅' : x.price === null ? '🔒' : '🛒', discord_js_1.ButtonStyle.Success, !has && (x.price === null || pts < price))] : []), ...(here ? [(0, petViews_1.btn)(`hoff:${spot}`, wear ? '벗기기' : '치우기', '🧹')] : []), (0, petViews_1.btn)(wear ? 'hdeco' : 'hwear', wear ? '방 꾸미기' : '옷 입히기', wear ? '🖌️' : '🎩'), (0, petViews_1.btn)('go:house', '내 집 보기', '🏠')),
        ], content), room: (0, petHouse_1.roomOf)(g, uid, owner(guild, uid), id ? { [spot]: id } : {}) };
}
function outScreen(guild, uid, content = '') {
    const g = guild.id, board = (0, petHouse_1.houseBoard)(g, 50, id => id === uid || (0, petViews_1.hasLeft)(guild, id)), day = (0, petHouse_1.houseDay)(g, uid), done = new Set(day.hearts), bonds = new Map((0, playBonds_1.bondsOf)(g, uid).map(b => { const v = (0, playBonds_1.bondView)(g, b, uid); return [v.partner, v.type]; })), left = Math.max(0, petHouse_1.HEART_VISITS - day.hearts.length);
    const list = [...board].sort((a, b) => Number(bonds.has(b.id)) - Number(bonds.has(a.id))).slice(0, 25);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🚪 놀러 가기').setDescription(`친구 집을 구경하고 하트와 방명록을 남겨 보세요.\n하트를 누르면 **${petHouse_1.HEART_VISITOR}포인트**를 받아요. ${left ? `오늘 ${left}곳 더 받을 수 있어요.` : '오늘 받을 포인트는 모두 받았어요.'}\n\n${board.slice(0, 10).map((x, i) => `${(0, petViews_1.medal)(i)} ${x.emoji} **${(0, petViews_1.md)((0, petViews_1.nameIn)(guild, x.id))}**님 집 · 💗 ${(0, petViews_1.num)(x.hearts)} · 집 레벨 ${x.level}${bonds.has(x.id) ? (bonds.get(x.id) === 'couple' ? ' · 💕 커플' : ' · 🤝 친구') : ''}${done.has(x.id) ? ' · 오늘 다녀왔어요' : ''}`).join('\n') || '아직 문을 연 집이 없어요. 친구에게 펫을 데려오자고 해 보세요!'}`)
        .setFooter({ text: `내 집에 하트를 받으면 ${petHouse_1.HEART_HOST}포인트씩, 하루 ${petHouse_1.HEART_HOSTS}번까지 받아요` });
    const rows = [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.UserSelectMenuBuilder().setCustomId('pet:hvisit').setPlaceholder('놀러 갈 멤버를 직접 고르기'))];
    if (list.length)
        rows.push((0, petViews_1.menu)('hlist', '목록에서 고르기', list.map(x => ({ value: x.id, label: `${(0, petViews_1.nameIn)(guild, x.id)}님 집`.slice(0, 100), emoji: x.emoji, description: `${bonds.has(x.id) ? '내 친구 · ' : ''}하트 ${(0, petViews_1.num)(x.hearts)}개 · 집 레벨 ${x.level}${done.has(x.id) ? ' · 오늘 다녀왔어요' : ''}` }))));
    rows.push((0, petViews_1.row)((0, petViews_1.btn)('hrand', '아무 집이나 가 보기', '🎲', discord_js_1.ButtonStyle.Success, !list.length), (0, petViews_1.btn)('go:house', '내 집', '🏠')));
    return (0, petViews_1.screen)(guild, 'house', [e], rows, content);
}
function visitScreen(guild, uid, hostId, content = '', sel) {
    if (hostId === uid)
        return houseScreen(guild, uid, content);
    const g = guild.id, host = (0, petHouse_1.openHouse)(g, hostId), p = (0, playPets_1.petOf)(g, host), h = (0, petHouse_1.houseOf)(g, host), day = (0, petHouse_1.houseDay)(g, uid), hearted = day.hearts.includes(host), wrote = day.notes.includes(host), mine = isManager(guild, uid) ? h.book : h.book.filter(n => n.uid === uid);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`🏠 ${(0, petViews_1.md)((0, petViews_1.nameIn)(guild, host))}님의 펫 집`).setDescription(`${p.emoji} **${(0, petViews_1.md)(p.name)}** 레벨 ${p.level} · 집 레벨 **${(0, petHouse_1.houseLevel)(g, host).level}** · 💗 **${(0, petViews_1.num)(h.hearts)}**`)
        .addFields({ name: '📖 방명록', value: h.noBook ? '방명록을 닫아 둔 집이에요.' : notes(guild, h.book.slice(0, 5), '아직 비어 있어요. 첫 글을 남겨 보세요!') });
    const rows = [(0, petViews_1.row)((0, petViews_1.btn)(`hheart:${host}`, hearted ? '오늘 하트 완료' : '하트 누르기', '💗', discord_js_1.ButtonStyle.Danger, hearted), (0, petViews_1.btn)(`hwrite:${host}`, wrote ? '오늘 방명록 완료' : '방명록 쓰기', '✏️', discord_js_1.ButtonStyle.Primary, wrote || !!h.noBook), (0, petViews_1.btn)(`hgift:${host}`, '선물하기', '🎁', discord_js_1.ButtonStyle.Success), (0, petViews_1.btn)(`hrand:${host}`, '다른 집 가기', '🎲'), (0, petViews_1.btn)('go:house', '내 집', '🏠'))];
    if (mine.length)
        rows.push(eraseMenu(guild, host, mine, sel));
    if (sel)
        rows.push((0, petViews_1.row)(eraseButton(host, sel)));
    return { ...(0, petViews_1.screen)(guild, 'house', [e], rows, content), room: (0, petHouse_1.roomOf)(g, host, owner(guild, host)) };
}
function bookScreen(guild, uid, content = '', sel) {
    const g = guild.id;
    if (!(0, playPets_1.petOf)(g, uid))
        return (0, petViews_1.adoptScreen)(guild, 'house');
    (0, petHouse_1.seeHouse)(g, uid);
    const h = (0, petHouse_1.houseOf)(g, uid), e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`📖 내 집 방명록 · ${h.book.length}개`).setDescription(h.book.slice(0, 15).map(n => noteLine(guild, n)).join('\n').slice(0, 4000) || '아직 비어 있어요. 자랑하기로 친구들을 불러 보세요!').setFooter({ text: `한 사람이 하루에 한 번, ${petHouse_1.NOTE_MAX}자까지 쓸 수 있어요 · 최근 ${petHouse_1.BOOK_MAX}개까지 남아요` });
    const rows = h.book.length ? [eraseMenu(guild, uid, h.book, sel)] : [];
    rows.push((0, petViews_1.row)(...(sel ? [eraseButton(uid, sel)] : []), (0, petViews_1.btn)(`hbk:${h.noBook ? 'y' : 'n'}`, h.noBook ? '방명록 열기' : '방명록 닫기', h.noBook ? '🔓' : '🔒'), (0, petViews_1.btn)('go:house', '내 집', '🏠')));
    return (0, petViews_1.screen)(guild, 'house', [e], rows, content);
}
function giftScreen(guild, uid, hostId, kindId = 'small', item, content = '') {
    const g = guild.id, host = (0, petHouse_1.openHouse)(g, hostId), kind = (Object.keys(petHouseItems_1.KINDS).includes(kindId) ? kindId : 'small'), pts = (0, fun_1.funUser)(g, uid).points, x = item ? (0, petHouse_1.houseItem)(item) : null, has = !!item && (0, petHouse_1.hasHouseItem)(g, host, item), price = item ? (0, petHouse_1.housePrice)(g, item) : 0, now = (0, petHouse_1.placedOf)(g, host), spots = Object.keys(petHouseItems_1.SPOTS).filter(s => petHouseItems_1.SPOTS[s].kind === kind), spot = spots.find(s => !now[s]) ?? spots[0];
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`🎁 ${(0, petViews_1.md)((0, petViews_1.nameIn)(guild, host))}님께 선물하기`).setDescription(`내 포인트로 사서 보내요. 💰 **${(0, petViews_1.num)(pts)}**포인트가 있어요.\n${x ? `\n${x.emoji} **${x.name}** · ${has ? '이미 가지고 있는 물건이에요. 다른 것을 골라 주세요.' : `**${(0, petViews_1.num)(price)}**포인트${pts < price ? ` (${(0, petViews_1.num)(price - pts)}포인트가 모자라요)` : ''}\n이 방에 놓으면 아래 그림처럼 보여요.`}` : '\n종류와 물건을 골라 주세요.'}`);
    return { ...(0, petViews_1.screen)(guild, 'house', [e], [
            (0, petViews_1.menu)(`hgk:${host}`, '선물 종류 고르기', Object.keys(petHouseItems_1.KINDS).map(k => ({ value: k, label: petHouseItems_1.KINDS[k], emoji: petHouseItems_1.SPOTS[Object.keys(petHouseItems_1.SPOTS).find(s => petHouseItems_1.SPOTS[s].kind === k)].emoji, default: k === kind }))),
            (0, petViews_1.menu)(`hgi:${host}`, `${petHouseItems_1.KINDS[kind]} 고르기`, (0, petHouseItems_1.itemsOf)(kind).filter(i => petHouseItems_1.HOUSE_ITEMS[i].price).map(i => ({ value: i, label: `${petHouseItems_1.HOUSE_ITEMS[i].name} · ${(0, petViews_1.num)((0, petHouse_1.housePrice)(g, i))}P`, emoji: petHouseItems_1.HOUSE_ITEMS[i].emoji, description: (0, petHouse_1.hasHouseItem)(g, host, i) ? '이미 가지고 있어요' : '선물할 수 있어요', default: i === item }))),
            (0, petViews_1.row)((0, petViews_1.btn)(`hgo:${host}:${item ?? 'none'}`, x ? `선물하기 (${(0, petViews_1.num)(price)}P)` : '먼저 물건을 골라 주세요', '🎁', discord_js_1.ButtonStyle.Success, !x || has || pts < price), (0, petViews_1.btn)(`hin:${host}`, '집으로 돌아가기', '🏠')),
        ], content), room: (0, petHouse_1.roomOf)(g, host, owner(guild, host), item && !has ? { [spot]: item } : {}) };
}
function houseNames(guild, uid, a, b, value) {
    const g = guild.id, page = a === 'open' || a === 'go' ? b : a === 'nav' ? value : '', home = (id) => [id, ...(0, petHouse_1.houseOf)(g, id).book.slice(0, 25).map(n => n.uid)];
    if (a === 'hout' || a === 'hrand')
        return (0, petHouse_1.houseBoard)(g, 50, id => id === uid).map(x => x.id);
    if (a === 'hvisit' || a === 'hlist')
        return home(value);
    if (/^h(in|heart|note|del|delgo|gift|gk|gi|go)$/.test(a))
        return home(b);
    return page === 'house' || a === 'hbook' || a === 'hdoor' || a === 'hbk' ? home(uid) : [];
}
function actHouse(guild, uid, a, b, c, value) {
    const g = guild.id, up = (n) => (n ? `\n🎊 집 레벨 **${n}** 달성! 하루 첫 돌봄 경험치가 **+${(0, playPets_1.firstCareExp)(g, uid)}**으로 늘었어요.` : ''), isWear = (s) => petHouseItems_1.WEAR_SPOTS.includes(s);
    switch (a) {
        case 'hdeco':
        case 'hwear': return decoScreen(guild, uid, a === 'hwear');
        case 'hspot':
        case 'hwspot': return decoScreen(guild, uid, a === 'hwspot', value);
        case 'hitem': return decoScreen(guild, uid, isWear(b), b, value);
        case 'hput': {
            const spot = (0, petHouse_1.checkSpot)(b), x = (0, petHouse_1.houseItem)(c), wear = isWear(spot);
            let head = '';
            if (x.kind !== petHouseItems_1.SPOTS[spot].kind)
                throw new Error('꾸밀 자리를 다시 골라 주세요.');
            if (!(0, petHouse_1.hasHouseItem)(g, uid, c)) {
                const r = (0, petHouse_1.buyHouseItem)(g, uid, c);
                head = `🛒 **${r.name}** 구매 완료! (-${(0, petViews_1.num)(r.cost)}포인트)${up(r.up)}\n`;
            }
            const r = (0, petHouse_1.placeHouseItem)(g, uid, spot, c);
            return decoScreen(guild, uid, wear, spot, undefined, `${head}${wear ? `✨ **${(0, petViews_1.md)((0, playPets_1.petOf)(g, uid).name)}** 옷차림이 바뀌었어요.` : `✨ ${petHouseItems_1.SPOTS[spot].name}에 놓았어요.`}${r.moved ? ' 전에 있던 자리에서 옮겨 왔어요.' : ''}`);
        }
        case 'hoff':
            (0, petHouse_1.placeHouseItem)(g, uid, b, null);
            return decoScreen(guild, uid, isWear(b), b, undefined, isWear(b) ? '🧹 옷을 벗겼어요. 옷장에 그대로 있어요.' : '🧹 물건을 치웠어요. 언제든 다시 놓을 수 있어요.');
        case 'hbest': return houseScreen(guild, uid, (0, petEasyViews_1.dressText)((0, petEasy_1.autoDress)(g, uid)));
        case 'hdoor': return houseScreen(guild, uid, (0, petHouse_1.setHouseDoor)(g, uid, b === 'n') ? '🔒 문을 닫았어요. 이제 아무도 놀러 올 수 없고, 목록에도 보이지 않아요.' : '🔓 문을 열었어요. 이제 친구들이 놀러 올 수 있어요!');
        case 'hbook': return bookScreen(guild, uid);
        case 'hbk': return bookScreen(guild, uid, (0, petHouse_1.setHouseBook)(g, uid, b === 'n') ? '🔒 방명록을 닫았어요. 전에 쓴 글은 나만 볼 수 있어요.' : '🔓 방명록을 열었어요.');
        case 'hout': return outScreen(guild, uid);
        case 'hvisit':
        case 'hlist': return visitScreen(guild, uid, value);
        case 'hin': return visitScreen(guild, uid, b);
        case 'hrand': {
            const id = (0, petHouse_1.randomHouse)(g, uid, b || undefined, x => (0, petViews_1.hasLeft)(guild, x));
            return id ? visitScreen(guild, uid, id) : outScreen(guild, uid, '아직 놀러 갈 수 있는 집이 없어요.');
        }
        case 'hheart': {
            const r = (0, petHouse_1.heartHouse)(g, uid, b);
            return visitScreen(guild, uid, b, `💗 하트를 눌렀어요!${r.points ? ` +${r.points}포인트` : ''}`);
        }
        case 'hnote': {
            const n = (0, petHouse_1.writeNote)(g, uid, b, value);
            return visitScreen(guild, uid, b, `📖 방명록을 남겼어요: ${(0, petViews_1.md)(n.text)}`);
        }
        case 'hdel': return b === uid ? bookScreen(guild, uid, '이 글을 지울까요? 지우면 되돌릴 수 없어요.', Number(value)) : visitScreen(guild, uid, b, '이 글을 지울까요? 지우면 되돌릴 수 없어요.', Number(value));
        case 'hdelgo':
            (0, petHouse_1.eraseNote)(g, uid, b, Number(c), isManager(guild, uid));
            return b === uid ? bookScreen(guild, uid, '🗑️ 글을 지웠어요.') : visitScreen(guild, uid, b, '🗑️ 글을 지웠어요.');
        case 'hgift': return giftScreen(guild, uid, b);
        case 'hgk': return giftScreen(guild, uid, b, value);
        case 'hgi': return giftScreen(guild, uid, b, (0, petHouse_1.houseItem)(value).kind, value);
        case 'hgo': {
            const r = (0, petHouse_1.giftHouseItem)(g, uid, b, c);
            return visitScreen(guild, uid, b, `🎁 **${(0, petViews_1.md)((0, petViews_1.nameIn)(guild, b))}**님께 **${(0, playData_1.josa)(r.name, '을', '를')}** 선물했어요! (-${(0, petViews_1.num)(r.cost)}포인트)`);
        }
    }
    return null;
}
