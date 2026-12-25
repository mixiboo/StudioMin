import { ActionRowBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits, UserSelectMenuBuilder, type Guild } from 'discord.js';
import { canManageHere } from './permInteraction';
import { funUser } from './fun';
import { josa } from './playData';
import { bondView, bondsOf } from './playBonds';
import { firstCareExp, petOf } from './playPets';
import { adoptScreen, btn, gauge, hasLeft, md, medal, menu, nameIn, num, row, screen, when, type PetScreen, type Rows } from './petViews';
import { BOOK_MAX, HEART_HOST, HEART_HOSTS, HEART_VISITOR, HEART_VISITS, NOTE_MAX, buyHouseItem, checkSpot, eraseNote, giftHouseItem, hasHouseItem, heartHouse, houseBoard, houseDay, houseItem, houseLevel, houseOf, housePrice, openHouse, placeHouseItem, placedOf, randomHouse, roomOf, seeHouse, setHouseBook, setHouseDoor, shareReadyAt, writeNote } from './petHouse';
import { itemEffectText } from './petEffects';
import { myEffects } from './petData';
import { dressText, effectLine } from './petEasyViews';
import { autoDress } from './petEasy';
import { HOUSE_ITEMS, KINDS, ROOM_SPOTS, SPOTS, WEAR_SPOTS, itemsOf, type AnySpot, type HouseKind } from './petHouseItems';
import type { HouseNote } from './petData';

// 펫 집 화면(pet:h* 버튼): 꾸미기, 옷 입히기, 놀러 가기, 방명록, 선물. 방 그림은 petViews.ts의 showScreen이 그려서 붙여요.

const COLOR = 0xe8a6c4;
const owner = (guild: Guild, uid: string) => nameIn(guild, uid);
const isManager = (guild: Guild, uid: string) => { const m = guild.members.cache.get(uid); return guild.ownerId === uid || (!!m && canManageHere(m, 'pet', m.permissions.has(PermissionFlagsBits.ManageGuild))); };
const noteLine = (guild: Guild, n: HouseNote) => `**${md(nameIn(guild, n.uid))}** ${md(n.text)} · ${when(n.at)}`;
const notes = (guild: Guild, list: HouseNote[], empty: string) => list.map(n => noteLine(guild, n)).join('\n').slice(0, 1024) || empty;
/** 지울 글 고르기. 고르면 바로 지우지 않고 빨간 버튼으로 한 번 더 물어봐요. */
const eraseMenu = (guild: Guild, host: string, list: HouseNote[], sel?: number) => menu(`hdel:${host}`, '지울 글 고르기', list.slice(0, 25).map(n => ({ value: String(n.id), label: [...n.text].slice(0, 90).join(''), description: `${nameIn(guild, n.uid)}님이 씀`.slice(0, 100), emoji: '🗑️', default: n.id === sel })));
const eraseButton = (host: string, id: number) => btn(`hdelgo:${host}:${id}`, '정말 지우기', '🗑️', ButtonStyle.Danger);

/** 내 집 */
export function houseScreen(guild: Guild, uid: string, content = ''): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'house');
    const lv = houseLevel(g, uid), h = houseOf(g, uid), day = houseDay(g, uid), news = seeHouse(g, uid), wait = shareReadyAt(g, uid);
    const fresh = [news.hearts ? `💗 새 하트 ${num(news.hearts)}개` : '', news.notes ? `📖 새 방명록 ${news.notes}개` : ''].filter(Boolean).join(' · '), gifts = news.gifts.map(x => `🎁 <@${x.from}>님이 **${houseItem(x.item).name}** 선물을 보냈어요! 꾸미기에서 놓아 보세요.`);
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`🏠 내 펫 집 · 집 레벨 ${lv.level}`).setDescription([
        lv.next ? `🛋️ 아늑함 ${gauge(lv.cozy - lv.from, lv.next - lv.from)} **${lv.cozy}** · 다음 레벨까지 ${lv.next - lv.cozy}` : `🛋️ 아늑함 **${lv.cozy}** · 가장 높은 집 레벨이에요!`,
        `🐾 하루 첫 돌봄 경험치 **+${firstCareExp(g, uid)}**${lv.care ? ` (집 레벨 덕분에 +${lv.care})` : ' · 집 레벨이 오르면 10씩 늘어요'}`,
        `💗 하트 **${num(h.hearts)}**개 · 오늘 ${day.got}개 · 💰 **${num(funUser(g, uid).points)}**포인트`,
        h.closed ? '🔒 문을 닫아 둬서 지금은 아무도 놀러 올 수 없어요.' : ''].filter(Boolean).join('\n'))
        .addFields({ name: '👕 옷 효과 (싸울 때)', value: effectLine(myEffects(g, uid), true) || '아직 없어요. 옷을 입히면 공격력, 방어력, 체력이 올라요.' }, { name: '🛋️ 가구 효과 (키울 때)', value: effectLine(myEffects(g, uid), false) || '아직 없어요. 가구를 놓으면 밥, 놀아주기, 포인트 효과가 붙어요.' })
        .addFields({ name: '📖 방명록', value: h.noBook ? '방명록을 닫아 뒀어요.' : notes(guild, h.book.slice(0, 3), '아직 비어 있어요. 자랑하기로 친구들을 불러 보세요!') })
        .setFooter({ text: '가구와 옷을 모으면 집 레벨이 올라요 · 모험, 레이드, 도감, 레벨로만 얻는 기념품도 있어요' });
    return { ...screen(guild, 'house', [e], [
        row(btn('hdeco', '방 꾸미기', '🖌️', ButtonStyle.Primary), btn('hwear', '펫 옷 입히기', '🎩', ButtonStyle.Primary), btn('hout', '놀러 가기', '🚪', ButtonStyle.Success), btn('hbook', '방명록', '📖'), btn('hshare', wait ? '자랑 완료' : '자랑하기', '📣', ButtonStyle.Secondary, !!wait)),
        row(btn('hbest', '가진 것으로 자동 꾸미기', '🪄'), btn(`hdoor:${h.closed ? 'y' : 'n'}`, h.closed ? '문 열기' : '문 닫기', h.closed ? '🔓' : '🔒')),
    ], [content, fresh, ...gifts].filter(Boolean).join('\n')), room: roomOf(g, uid, owner(guild, uid)) };
}

/** 방 꾸미기와 펫 옷 입히기. 고른 물건은 아직 안 샀어도 그림으로 미리 보여 줘요. */
export function decoScreen(guild: Guild, uid: string, wear: boolean, spotId?: string, item?: string, content = ''): PetScreen {
    const g = guild.id, pet = petOf(g, uid); if (!pet) return adoptScreen(guild, 'house');
    const spots = wear ? WEAR_SPOTS : ROOM_SPOTS, spot: AnySpot = spotId ? checkSpot(spotId) : spots[0], s = SPOTS[spot], now = placedOf(g, uid), here = now[spot], id = item ?? here, x = id ? houseItem(id) : null, has = !!id && hasHouseItem(g, uid, id), pts = funUser(g, uid).points, price = id ? housePrice(g, id) : 0, where = (i: string) => (Object.keys(now) as AnySpot[]).find(k => now[k] === i);
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`${s.emoji} ${wear ? `${md(pet.name)} 옷 입히기` : '방 꾸미기'} · ${s.name}`).setDescription([
        `지금: ${here ? `${HOUSE_ITEMS[here].emoji} **${HOUSE_ITEMS[here].name}** (${itemEffectText(here)})` : spot === 'wall' ? '기본 벽지' : spot === 'floor' ? '기본 바닥' : '비어 있어요'} · 💰 **${num(pts)}**포인트`,
        x && id !== here ? `\n👀 미리 보기: ${x.emoji} **${x.name}**\n✨ 효과: **${itemEffectText(id!)}**\n${has ? `가지고 있어요. 버튼을 누르면 바로 ${wear ? '입혀요' : '놓아요'}.` : x.price === null ? `🔒 상점에서 팔지 않는 기념품이에요. 얻는 방법: **${x.how}**` : `값 **${num(price)}**포인트${pts < price ? ` · ${num(price - pts)}포인트가 모자라요` : ''}`}` : '\n아래에서 자리와 물건을 골라 보세요. 사기 전에 그림으로 미리 볼 수 있어요.'].join('\n'));
    const items = itemsOf(s.kind).sort((a, b) => Number(hasHouseItem(g, uid, b)) - Number(hasHouseItem(g, uid, a)));
    return { ...screen(guild, 'house', [e], [
        menu(wear ? 'hwspot' : 'hspot', '꾸밀 자리 고르기', spots.map(k => ({ value: k, label: SPOTS[k].name, emoji: SPOTS[k].emoji, description: now[k] ? HOUSE_ITEMS[now[k]!].name : '비어 있어요', default: k === spot }))),
        menu(`hitem:${spot}`, `${KINDS[s.kind]} 고르기`, items.map(i => { const y = HOUSE_ITEMS[i], mine = hasHouseItem(g, uid, i), at = where(i); return { value: i, label: `${y.name}${mine ? '' : y.price === null ? ' (기념품)' : ` · ${num(housePrice(g, i))}P`}`, emoji: mine || y.price !== null ? y.emoji : '🔒', description: (`${itemEffectText(i)} · ` + (at ? (wear ? '지금 입고 있어요' : `지금 ${SPOTS[at].name}에 있어요`) : mine ? '가지고 있어요' : y.price === null ? y.how! : `사면 바로 ${wear ? '입혀요' : '놓아요'}`)).slice(0, 100), default: i === id }; })),
        row(...(x && id !== here ? [btn(`hput:${spot}:${id}`, has ? (wear ? '입히기' : '여기에 놓기') : x.price === null ? '아직 못 얻었어요' : `사서 ${wear ? '입히기' : '놓기'} (${num(price)}P)`, has ? '✅' : x.price === null ? '🔒' : '🛒', ButtonStyle.Success, !has && (x.price === null || pts < price))] : []),
            ...(here ? [btn(`hoff:${spot}`, wear ? '벗기기' : '치우기', '🧹')] : []), btn(wear ? 'hdeco' : 'hwear', wear ? '방 꾸미기' : '옷 입히기', wear ? '🖌️' : '🎩'), btn('go:house', '내 집 보기', '🏠')),
    ], content), room: roomOf(g, uid, owner(guild, uid), id ? { [spot]: id } : {}) };
}

/** 놀러 갈 집 고르기 */
function outScreen(guild: Guild, uid: string, content = ''): PetScreen {
    const g = guild.id, board = houseBoard(g, 50, id => id === uid || hasLeft(guild, id)), day = houseDay(g, uid), done = new Set(day.hearts), bonds = new Map(bondsOf(g, uid).map(b => { const v = bondView(g, b, uid); return [v.partner, v.type] as const; })), left = Math.max(0, HEART_VISITS - day.hearts.length);
    const list = [...board].sort((a, b) => Number(bonds.has(b.id)) - Number(bonds.has(a.id))).slice(0, 25);
    const e = new EmbedBuilder().setColor(COLOR).setTitle('🚪 놀러 가기').setDescription(`친구 집을 구경하고 하트와 방명록을 남겨 보세요.\n하트를 누르면 **${HEART_VISITOR}포인트**를 받아요. ${left ? `오늘 ${left}곳 더 받을 수 있어요.` : '오늘 받을 포인트는 모두 받았어요.'}\n\n${board.slice(0, 10).map((x, i) => `${medal(i)} ${x.emoji} **${md(nameIn(guild, x.id))}**님 집 · 💗 ${num(x.hearts)} · 집 레벨 ${x.level}${bonds.has(x.id) ? (bonds.get(x.id) === 'couple' ? ' · 💕 커플' : ' · 🤝 친구') : ''}${done.has(x.id) ? ' · 오늘 다녀왔어요' : ''}`).join('\n') || '아직 문을 연 집이 없어요. 친구에게 펫을 데려오자고 해 보세요!'}`)
        .setFooter({ text: `내 집에 하트를 받으면 ${HEART_HOST}포인트씩, 하루 ${HEART_HOSTS}번까지 받아요` });
    const rows: Rows = [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(new UserSelectMenuBuilder().setCustomId('pet:hvisit').setPlaceholder('놀러 갈 멤버를 직접 고르기'))];
    if (list.length) rows.push(menu('hlist', '목록에서 고르기', list.map(x => ({ value: x.id, label: `${nameIn(guild, x.id)}님 집`.slice(0, 100), emoji: x.emoji, description: `${bonds.has(x.id) ? '내 친구 · ' : ''}하트 ${num(x.hearts)}개 · 집 레벨 ${x.level}${done.has(x.id) ? ' · 오늘 다녀왔어요' : ''}` }))));
    rows.push(row(btn('hrand', '아무 집이나 가 보기', '🎲', ButtonStyle.Success, !list.length), btn('go:house', '내 집', '🏠')));
    return screen(guild, 'house', [e], rows, content);
}
/** 다른 멤버의 집 */
export function visitScreen(guild: Guild, uid: string, hostId: string, content = '', sel?: number): PetScreen {
    if (hostId === uid) return houseScreen(guild, uid, content);
    const g = guild.id, host = openHouse(g, hostId), p = petOf(g, host)!, h = houseOf(g, host), day = houseDay(g, uid), hearted = day.hearts.includes(host), wrote = day.notes.includes(host), mine = isManager(guild, uid) ? h.book : h.book.filter(n => n.uid === uid);
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`🏠 ${md(nameIn(guild, host))}님의 펫 집`).setDescription(`${p.emoji} **${md(p.name)}** 레벨 ${p.level} · 집 레벨 **${houseLevel(g, host).level}** · 💗 **${num(h.hearts)}**`)
        .addFields({ name: '📖 방명록', value: h.noBook ? '방명록을 닫아 둔 집이에요.' : notes(guild, h.book.slice(0, 5), '아직 비어 있어요. 첫 글을 남겨 보세요!') });
    const rows: Rows = [row(btn(`hheart:${host}`, hearted ? '오늘 하트 완료' : '하트 누르기', '💗', ButtonStyle.Danger, hearted), btn(`hwrite:${host}`, wrote ? '오늘 방명록 완료' : '방명록 쓰기', '✏️', ButtonStyle.Primary, wrote || !!h.noBook), btn(`hgift:${host}`, '선물하기', '🎁', ButtonStyle.Success), btn(`hrand:${host}`, '다른 집 가기', '🎲'), btn('go:house', '내 집', '🏠'))];
    if (mine.length) rows.push(eraseMenu(guild, host, mine, sel)); if (sel) rows.push(row(eraseButton(host, sel)));
    return { ...screen(guild, 'house', [e], rows, content), room: roomOf(g, host, owner(guild, host)) };
}
/** 내 방명록 */
function bookScreen(guild: Guild, uid: string, content = '', sel?: number): PetScreen {
    const g = guild.id; if (!petOf(g, uid)) return adoptScreen(guild, 'house'); seeHouse(g, uid);
    const h = houseOf(g, uid), e = new EmbedBuilder().setColor(COLOR).setTitle(`📖 내 집 방명록 · ${h.book.length}개`).setDescription(h.book.slice(0, 15).map(n => noteLine(guild, n)).join('\n').slice(0, 4000) || '아직 비어 있어요. 자랑하기로 친구들을 불러 보세요!').setFooter({ text: `한 사람이 하루에 한 번, ${NOTE_MAX}자까지 쓸 수 있어요 · 최근 ${BOOK_MAX}개까지 남아요` });
    const rows: Rows = h.book.length ? [eraseMenu(guild, uid, h.book, sel)] : [];
    rows.push(row(...(sel ? [eraseButton(uid, sel)] : []), btn(`hbk:${h.noBook ? 'y' : 'n'}`, h.noBook ? '방명록 열기' : '방명록 닫기', h.noBook ? '🔓' : '🔒'), btn('go:house', '내 집', '🏠')));
    return screen(guild, 'house', [e], rows, content);
}
/** 선물 고르기. 친구 방에 놓으면 어떤 모습인지 그림으로 보여 줘요. */
function giftScreen(guild: Guild, uid: string, hostId: string, kindId: string = 'small', item?: string, content = ''): PetScreen {
    const g = guild.id, host = openHouse(g, hostId), kind = (Object.keys(KINDS).includes(kindId) ? kindId : 'small') as HouseKind, pts = funUser(g, uid).points, x = item ? houseItem(item) : null, has = !!item && hasHouseItem(g, host, item), price = item ? housePrice(g, item) : 0, now = placedOf(g, host), spots = (Object.keys(SPOTS) as AnySpot[]).filter(s => SPOTS[s].kind === kind), spot = spots.find(s => !now[s]) ?? spots[0];
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`🎁 ${md(nameIn(guild, host))}님께 선물하기`).setDescription(`내 포인트로 사서 보내요. 💰 **${num(pts)}**포인트가 있어요.\n${x ? `\n${x.emoji} **${x.name}** · ${has ? '이미 가지고 있는 물건이에요. 다른 것을 골라 주세요.' : `**${num(price)}**포인트${pts < price ? ` (${num(price - pts)}포인트가 모자라요)` : ''}\n이 방에 놓으면 아래 그림처럼 보여요.`}` : '\n종류와 물건을 골라 주세요.'}`);
    return { ...screen(guild, 'house', [e], [
        menu(`hgk:${host}`, '선물 종류 고르기', (Object.keys(KINDS) as HouseKind[]).map(k => ({ value: k, label: KINDS[k], emoji: SPOTS[(Object.keys(SPOTS) as AnySpot[]).find(s => SPOTS[s].kind === k)!].emoji, default: k === kind }))),
        menu(`hgi:${host}`, `${KINDS[kind]} 고르기`, itemsOf(kind).filter(i => HOUSE_ITEMS[i].price).map(i => ({ value: i, label: `${HOUSE_ITEMS[i].name} · ${num(housePrice(g, i))}P`, emoji: HOUSE_ITEMS[i].emoji, description: hasHouseItem(g, host, i) ? '이미 가지고 있어요' : '선물할 수 있어요', default: i === item }))),
        row(btn(`hgo:${host}:${item ?? 'none'}`, x ? `선물하기 (${num(price)}P)` : '먼저 물건을 골라 주세요', '🎁', ButtonStyle.Success, !x || has || pts < price), btn(`hin:${host}`, '집으로 돌아가기', '🏠')),
    ], content), room: roomOf(g, host, owner(guild, host), item && !has ? { [spot]: item } : {}) };
}

/** 다음 화면에 이름이 나올 멤버들. 화면을 만들기 전에 이름을 불러 두려고 알려 줘요. */
export function houseNames(guild: Guild, uid: string, a: string, b: string, value: string): string[] {
    const g = guild.id, page = a === 'open' || a === 'go' ? b : a === 'nav' ? value : '', home = (id: string) => [id, ...houseOf(g, id).book.slice(0, 25).map(n => n.uid)];
    if (a === 'hout' || a === 'hrand') return houseBoard(g, 50, id => id === uid).map(x => x.id);
    if (a === 'hvisit' || a === 'hlist') return home(value);
    if (/^h(in|heart|note|del|delgo|gift|gk|gi|go)$/.test(a)) return home(b);
    return page === 'house' || a === 'hbook' || a === 'hdoor' || a === 'hbk' ? home(uid) : [];
}
/** 펫 집 버튼 하나를 처리해요. 모르는 버튼이면 null이에요. */
export function actHouse(guild: Guild, uid: string, a: string, b: string, c: string, value: string): PetScreen | null {
    const g = guild.id, up = (n: number | null) => (n ? `\n🎊 집 레벨 **${n}** 달성! 하루 첫 돌봄 경험치가 **+${firstCareExp(g, uid)}**으로 늘었어요.` : ''), isWear = (s: string) => (WEAR_SPOTS as string[]).includes(s);
    switch (a) {
        case 'hdeco': case 'hwear': return decoScreen(guild, uid, a === 'hwear');
        case 'hspot': case 'hwspot': return decoScreen(guild, uid, a === 'hwspot', value);
        case 'hitem': return decoScreen(guild, uid, isWear(b), b, value);
        case 'hput': {
            const spot = checkSpot(b), x = houseItem(c), wear = isWear(spot); let head = '';
            if (x.kind !== SPOTS[spot].kind) throw new Error('꾸밀 자리를 다시 골라 주세요.');
            if (!hasHouseItem(g, uid, c)) { const r = buyHouseItem(g, uid, c); head = `🛒 **${r.name}** 구매 완료! (-${num(r.cost)}포인트)${up(r.up)}\n`; }
            const r = placeHouseItem(g, uid, spot, c); return decoScreen(guild, uid, wear, spot, undefined, `${head}${wear ? `✨ **${md(petOf(g, uid)!.name)}** 옷차림이 바뀌었어요.` : `✨ ${SPOTS[spot].name}에 놓았어요.`}${r.moved ? ' 전에 있던 자리에서 옮겨 왔어요.' : ''}`);
        }
        case 'hoff': placeHouseItem(g, uid, b, null); return decoScreen(guild, uid, isWear(b), b, undefined, isWear(b) ? '🧹 옷을 벗겼어요. 옷장에 그대로 있어요.' : '🧹 물건을 치웠어요. 언제든 다시 놓을 수 있어요.');
        case 'hbest': return houseScreen(guild, uid, dressText(autoDress(g, uid)));
        case 'hdoor': return houseScreen(guild, uid, setHouseDoor(g, uid, b === 'n') ? '🔒 문을 닫았어요. 이제 아무도 놀러 올 수 없고, 목록에도 보이지 않아요.' : '🔓 문을 열었어요. 이제 친구들이 놀러 올 수 있어요!');
        case 'hbook': return bookScreen(guild, uid);
        case 'hbk': return bookScreen(guild, uid, setHouseBook(g, uid, b === 'n') ? '🔒 방명록을 닫았어요. 전에 쓴 글은 나만 볼 수 있어요.' : '🔓 방명록을 열었어요.');
        case 'hout': return outScreen(guild, uid);
        case 'hvisit': case 'hlist': return visitScreen(guild, uid, value);
        case 'hin': return visitScreen(guild, uid, b);
        case 'hrand': { const id = randomHouse(g, uid, b || undefined, x => hasLeft(guild, x)); return id ? visitScreen(guild, uid, id) : outScreen(guild, uid, '아직 놀러 갈 수 있는 집이 없어요.'); }
        case 'hheart': { const r = heartHouse(g, uid, b); return visitScreen(guild, uid, b, `💗 하트를 눌렀어요!${r.points ? ` +${r.points}포인트` : ''}`); }
        case 'hnote': { const n = writeNote(g, uid, b, value); return visitScreen(guild, uid, b, `📖 방명록을 남겼어요: ${md(n.text)}`); }
        case 'hdel': return b === uid ? bookScreen(guild, uid, '이 글을 지울까요? 지우면 되돌릴 수 없어요.', Number(value)) : visitScreen(guild, uid, b, '이 글을 지울까요? 지우면 되돌릴 수 없어요.', Number(value));
        case 'hdelgo': eraseNote(g, uid, b, Number(c), isManager(guild, uid)); return b === uid ? bookScreen(guild, uid, '🗑️ 글을 지웠어요.') : visitScreen(guild, uid, b, '🗑️ 글을 지웠어요.');
        case 'hgift': return giftScreen(guild, uid, b);
        case 'hgk': return giftScreen(guild, uid, b, value);
        case 'hgi': return giftScreen(guild, uid, b, houseItem(value).kind, value);
        case 'hgo': { const r = giftHouseItem(g, uid, b, c); return visitScreen(guild, uid, b, `🎁 **${md(nameIn(guild, b))}**님께 **${josa(r.name, '을', '를')}** 선물했어요! (-${num(r.cost)}포인트)`); }
    }
    return null;
}
