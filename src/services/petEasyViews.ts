import { ActionRowBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, type Guild } from 'discord.js';
import { josa } from './playData';
import { petOf } from './playPets';
import { newsText, progress } from './playRun';
import { REGIONS, MATS } from './petWorld';
import { TACTICS } from './petCatalog';
import { currentRaid, duel } from './petArena';
import { DEV_GUILD_ONLY, devGuildAllowed, isDeveloperHere } from './devGuild';
import { isDeveloperId } from './maintenance';
import { adoptScreen, btn, md, menu, num, row, screen, when, homeScreen, type PetScreen } from './petViews';
import { anyTactic, autoDress, autoEquip, careAll, carePlan, chanceText, easyBattle, easyInfo, itemNames, nextStep, EASY_MAX, type CareAll, type EasyRun } from './petEasy';
import { DEV_GIFTS, DEV_LIMITS, DEV_NAMES, devGift, devSetPet, devView, type DevField } from './petDev';
import { activeEffects, type Effects } from './petEffects';
import type { Trip } from './petData';
import type { TripResult } from './petAdventure';

// 쉬운 전투 화면, 한 번에 돌보기, 개발자 조절(pet:e*, pet:care, pet:dv* 버튼). 규칙은 petEasy.ts와 petDev.ts에 있어요.

const COLOR = 0xf3a45c;
export const effectLine = (e: Effects, battle?: boolean) => activeEffects(e).filter(x => battle === undefined || x.battle === battle).map(x => `${x.emoji} ${x.text}`).join(' · ');
const matText = (m: Record<string, number>) => Object.entries(m).map(([id, n]) => `${MATS[id].emoji} ${MATS[id].name} ${n}개`).join(' · ');
const tripText = (t: TripResult) => `🧭 ${t.emoji} ${md(josa(t.name, '이', '가'))} ${REGIONS[t.region as Trip['region']].name}에서 돌아왔어요. ${matText(t.mats)} · 경험치 +${t.exp}`;
/** 돌보고 난 뒤의 한마디. 대시보드도 같은 글을 써요. */
export function careAllText(r: CareAll) {
    const did = [r.meals ? `🥣 사료 ${r.meals}번` : '', r.played ? '🧶 놀아 주기' : '', r.trips.length ? `🎉 탐험 맞이 ${r.trips.length}마리` : ''].filter(Boolean).join(' · ');
    return [`${did} 완료!`, r.exp ? `경험치 **+${num(r.exp)}**${r.points ? ` · 💰 +${num(r.points)}포인트` : ''}${r.cost ? ` · ${num(r.cost)}포인트 사용` : ''}` : '', ...r.trips.map(tripText),
        r.evolved ? `✨ **${md(r.pet.name)}**의 모습이 바뀌었어요! 이제 **${r.pet.stageName}** ${r.pet.emoji}` : r.leveled ? `⬆️ **${md(r.pet.name)}** 레벨 ${r.pet.level} 달성!` : ''].filter(Boolean).join('\n');
}
export function easyRunText(r: EasyRun) {
    const lines = r.fights.map(f => `${f.win ? '✅' : '❌'} ${REGIONS[f.region].emoji} ${f.stage}단계 ${f.foe.emoji} ${f.foe.name}${f.win ? ` ${'⭐'.repeat(f.stars)}` : ''}${f.opened ? ` · 🗺️ 새 지역 ${REGIONS[f.opened].name} 열림!` : ''}`);
    return [...lines, '', `경험치 **+${num(r.exp)}**${r.points ? ` · 💰 +${num(r.points)}포인트` : ''}`, matText(r.mats), r.items.length ? `받은 아이템: ${itemNames(r.items)}` : '', r.leveled ? `⬆️ **${md(r.pet.name)}** 레벨 ${r.pet.level} 달성!` : '',
        r.stop === 'lose' ? '아쉽게 졌어요. 돌봐 주거나 장비와 옷을 갖추면 더 강해져요.' : r.stop === 'energy' ? '기력을 다 썼어요. 쉬는 동안 저절로 다시 차요.' : ''].filter((x, i) => x || i === lines.length).join('\n');
}
export const careButton = (g: string, u: string) => { const p = carePlan(g, u); return btn('care', p.any ? `한 번에 돌보기${p.cost ? ` (${num(p.cost)}P)` : ''}` : '돌보기 완료', '💛', ButtonStyle.Success, !p.any); };
/** 펫 조절 버튼을 보여 줄지: 개발자 계정이고 테스트 서버일 때만이에요. */
export const isDev = isDeveloperHere;
function needDev(uid: string, guildId: string) {
    if (!isDeveloperId(uid)) throw new Error('개발자 계정만 쓸 수 있어요.');
    if (!devGuildAllowed(guildId)) throw new Error(DEV_GUILD_ONLY);
}

export function easyScreen(guild: Guild, uid: string, first?: EmbedBuilder, content = ''): PetScreen {
    const g = guild.id, p = petOf(g, uid); if (!p) return adoptScreen(guild, 'easy');
    const x = easyInfo(g, uid), k = x.pick, raid = currentRaid(g), gearUp = effectLine(x.effects, true);
    const e = new EmbedBuilder().setColor(COLOR).setTitle('⚡ 쉬운 전투').setDescription([`${p.emoji} **${md(p.name)}** 레벨 ${p.level} · 전투력 **${num(x.power)}** · 기력 **${x.energy.value}/${x.energy.max}**${x.energy.nextAt ? ` (다음 1은 ${when(x.energy.nextAt)})` : ''}`,
        k ? `\n**추천 상대**\n${REGIONS[k.region].emoji} ${REGIONS[k.region].name} ${k.stage}단계 ${k.emoji} **${k.name}** · 전투력 ${num(k.power)}\n예상 승률 **${Math.round(k.chance * 100)}%** · ${chanceText(k.chance)}${k.boss ? '\n👑 보스는 모험 화면에서 힌트를 읽고 전술을 고르면 이길 확률이 올라가요.' : ''}` : '\n🥚 아직 알이에요. 레벨 3이 되면 싸울 수 있어요. 먼저 돌봐 주세요!'].join('\n'));
    e.addFields({ name: '👕 입고 있는 옷 효과', value: gearUp || '아직 없어요. 펫 집에서 옷을 입히면 공격력, 방어력, 체력이 올라요.' }).setFooter({ text: '전술은 상대에 맞춰 저절로 골라요. 연속 전투는 기력을 다 쓰거나 질 때 멈춰요.' });
    const off = !k || x.energy.value < k.cost;
    return screen(guild, 'easy', first ? [first, e] : [e], [
        row(btn('efight:1', '바로 싸우기', '⚔️', ButtonStyle.Danger, off), btn(`efight:${EASY_MAX}`, x.runs > 1 ? `연속 전투 (${x.runs}번까지)` : '연속 전투', '🔁', ButtonStyle.Danger, off || x.runs < 2), btn('eduel', `멤버와 대결 (기력 ${x.duelCost})`, '🤺', ButtonStyle.Primary, !k || x.energy.value < x.duelCost), btn('go:raid', raid ? '레이드 진행 중' : '레이드', '🐲', raid ? ButtonStyle.Success : ButtonStyle.Secondary)),
        row(btn('eequip', '좋은 장비 끼우기', '🦺'), btn('edress', '좋은 옷 입히기', '👕'), careButton(g, uid), btn('go:home', '내 펫', '🐾')),
    ], content);
}
export function devScreen(guild: Guild, uid: string, content = ''): PetScreen {
    needDev(uid, guild.id); const v = devView(guild.id, uid); if (!v) return adoptScreen(guild, 'home');
    return screen(guild, 'home', [new EmbedBuilder().setColor(0x6f7bd9).setTitle('🛠️ 내 펫 조절').setDescription(`개발자 계정에만 보여요. 이 서버에 있는 **내 펫과 내 포인트**만 바뀌어요.\n\n${(Object.keys(DEV_NAMES) as DevField[]).map(k => `${DEV_NAMES[k]} **${num(v[k])}**`).join(' · ')}`)], [
        menu('dvgift', '받을 것 고르기', Object.entries(DEV_GIFTS).map(([value, [label, description]]) => ({ value, label, description }))),
        row(btn('dvedit', '값 바꾸기', '✏️', ButtonStyle.Primary), btn('go:home', '내 펫', '🐾'), btn('go:easy', '쉬운 전투', '⚡')),
    ], content);
}
const DEV_FORM: DevField[] = ['points', 'level', 'stars', 'energy', 'trophy'];
export function devModal(guildId: string, uid: string) {
    needDev(uid, guildId); const v = devView(guildId, uid); if (!v) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    return new ModalBuilder().setCustomId('pet:dvset').setTitle('내 펫 조절').addComponents(...DEV_FORM.map(k => new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId(k).setLabel(`${DEV_NAMES[k]} (최대 ${num(DEV_LIMITS[k])})`).setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(11).setValue(String(v[k])))));
}
/** 입력창에서 바뀐 값만 저장해요. */
export function devSubmit(guild: Guild, uid: string, read: (k: string) => string): PetScreen {
    needDev(uid, guild.id); const v = devView(guild.id, uid), patch: Partial<Record<DevField, string>> = {};
    for (const k of DEV_FORM) { const s = read(k).trim(); if (s && s !== String(v?.[k])) patch[k] = s; }
    return devScreen(guild, uid, `✅ 바꿨어요. ${devSetPet(guild.id, uid, patch).join(' · ')}`);
}
/** 이 파일이 맡은 버튼이면 다음 화면을, 아니면 null을 돌려줘요. */
export function actEasy(guild: Guild, uid: string, a: string, b: string, value: string): PetScreen | null {
    const g = guild.id, after = () => { progress(g, uid); return newsText(g, uid); };
    switch (a) {
        case 'care': { const r = careAll(g, uid); return homeScreen(guild, uid, careAllText(r) + after()); }
        case 'efight': {
            const r = easyBattle(g, uid, Number(b)), one = r.fights.length === 1, title = one ? (r.wins ? '🎉 이겼어요!' : '😢 졌어요') : `⚔️ ${r.fights.length}번 싸워서 ${r.wins}번 이겼어요`;
            return easyScreen(guild, uid, new EmbedBuilder().setColor(r.wins ? 0x8fd19e : 0xe07a7a).setTitle(title).setDescription((easyRunText(r) + after()).slice(0, 4000)));
        }
        case 'eduel': {
            const r = duel(g, uid, null, anyTactic());
            return easyScreen(guild, uid, new EmbedBuilder().setColor(r.result.win ? 0x8fd19e : 0xe07a7a).setTitle(r.result.win ? '🎉 이겼어요!' : '😢 졌어요').setDescription(`${r.me.emoji} **${md(r.me.name)}** ${TACTICS[r.tactics[0]].emoji} ${num(r.result.hp[0])}/${num(r.result.max[0])}\n${r.you.emoji} **${md(r.you.name)}** (<@${r.foe}>) ${TACTICS[r.tactics[1]].emoji} ${num(r.result.hp[1])}/${num(r.result.max[1])}\n\n${r.note || `🏆 트로피 **${r.delta > 0 ? '+' : ''}${r.delta}** (지금 ${r.trophy})`}${r.points ? ` · 💰 +${r.points}포인트` : ''} · 경험치 **+${r.care.exp}**${after()}`));
        }
        case 'eequip': { const r = autoEquip(g, uid); return easyScreen(guild, uid, undefined, equipText(r)); }
        case 'edress': return easyScreen(guild, uid, undefined, dressText(autoDress(g, uid)));
        case 'dev': return devScreen(guild, uid);
        case 'dvgift': needDev(uid, g); return devScreen(guild, uid, `✅ ${devGift(g, uid, value)}`);
    }
    return null;
}
export const equipText = (r: ReturnType<typeof autoEquip>) => (r.names.length ? `🦺 ${r.names.join(', ')} 장비를 끼웠어요. 전투력이 ${num(r.after - r.before)} 올라서 ${num(r.after)}이에요.` : '🦺 이미 가장 좋은 장비를 끼고 있어요. 상자나 만들기에서 새 장비를 얻어 보세요.');
export const dressText = (r: ReturnType<typeof autoDress>) => [r.clothes.length ? `👕 ${josa(r.clothes.join(', '), '으로', '로')} 갈아입혔어요.` : '', r.furniture.length ? `🏠 빈자리에 ${r.furniture.join(', ')} 놓기 완료!` : ''].filter(Boolean).join('\n') || '👕 이미 가장 좋은 옷을 입고 있어요. 펫 집에서 새 옷을 사 보세요.';
export const stepLine = (g: string, u: string) => { const s = nextStep(g, u); return `${s.emoji} **지금 하면 좋아요:** ${s.text}`; };
