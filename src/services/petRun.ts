import { perkOpen } from './voteUnlock';
import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits, escapeMarkdown, type Client, type Guild, type TextChannel } from 'discord.js';
import { addPoints } from './fun';
import { onPetLevel, petOf, petStage, petsOf } from './playPets';
import { renderEvolve } from './playCard';
import { josa, playSettings } from './playData';
import { addNews } from './playRun';
import { ITEMS, LEVEL_POINTS_MAX } from './petCatalog';
import { giveItem, onPetNotice, peekPets, petGuild, petGuilds, petSettings, player, savePets, setPetSettings, type PetNotice } from './petData';
import { endWar, rollSeason, tickRaid, tickWars, warOf } from './petArena';
import { isFeatureBlocked } from './maintenance';
import { panelMessage } from './petViews';
import { dueTrips } from './petAdventure';
import { houseLevel, houseOf, markShared, openHouse, roomOf, shareReadyAt } from './petHouse';
import { renderRoom } from './petRoom';
import { REGIONS } from './petWorld';
import { dashboardButton, withDashboard } from '../utils/dashboardLink';

// 펫 전용 채널 관리: 패널 올리기와 새로 고침, 레이드·대항전·시즌 소식, 정해진 시각에 할 일

let bot: Client | null = null;
const dirty = new Set<string>(), shown = new Map<string, string>(), busy = new Map<string, Promise<unknown>>();
export const PET_CHANNEL = '펫-키우기';
export const serverNameOf = (id: string) => bot?.guilds.cache.get(id)?.name ?? '다른 서버';
/** 패널 내용이 바뀌었을 수 있어요. 다음 새로 고침(30초마다) 때 한 번만 고쳐요. */
export function touchPanel(guildId: string) { dirty.add(guildId); }

// 레벨업 보상: 처음 도달한 레벨에만 줘요(펫을 보내고 다시 키워도 또 받지 않아요).
onPetLevel((guildId, userId, level) => {
    const p = player(guildId, userId), from = p.rewarded; if (level <= from) return;
    let points = 0, boxes = 0, gold = 0, egg1 = 0, egg2 = 0; for (let l = from + 1; l <= level; l++) { points += Math.min(l * 10, LEVEL_POINTS_MAX); 
        if (l >= 30 && l <= 50 && l % 10 === 0) { gold++; egg2++; } // 새 진화 단계
        else if (l % 5 === 0) { boxes++; if (l === 10 || l === 20) egg1++; }
    }
    p.rewarded = level; if (boxes) giveItem(guildId, userId, 'box1', boxes); if (gold) giveItem(guildId, userId, 'box2', gold); if (egg1) giveItem(guildId, userId, 'egg1', egg1); if (egg2) giveItem(guildId, userId, 'egg2', egg2); savePets(); touchPanel(guildId);
    addPoints(guildId, userId, points, `펫 레벨 ${level} 달성`);
    addNews(guildId, userId, `🎁 레벨 ${level} 보상: ${points.toLocaleString()}포인트${boxes ? ` · ${ITEMS.box1.name} ${boxes}개` : ''}${gold ? ` · ${ITEMS.box2.name} ${gold}개` : ''}${egg1 ? ` · ${ITEMS.egg1.name} ${egg1}개` : ''}${egg2 ? ` · ${ITEMS.egg2.name} ${egg2}개` : ''}`);
    if (petStage(level) !== petStage(from)) void showEvolution(guildId, userId).catch(e => console.error('펫 진화 소식을 올리지 못했어요:', e?.message ?? e));
});
/** 펫의 모습이 처음 바뀌면 그림 카드로 자랑해요. 펫 채널에, 없으면 뱃지·미션 소식 채널에 올려요. */
export async function showEvolution(guildId: string, userId: string) {
    const guild = bot?.guilds.cache.get(guildId), pet = petOf(guildId, userId); if (!guild || !pet) return;
    const home = channelOf(guild), other = home ? null : guild.channels.cache.get(playSettings(guildId).noticeChannelId ?? ''), ch = home ?? (other?.isTextBased() && 'send' in other ? other as TextChannel : null);
    if (!ch) return;
    const owner = guild.members.cache.get(userId)?.displayName ?? '', img = await renderEvolve(pet, owner), name = escapeMarkdown(pet.name);
    const embed = new EmbedBuilder().setColor(0xf3cf8a).setTitle(`${pet.crown || '✨'} ${name}, ${pet.stage === 'baby' ? '알에서 태어났어요!' : `${pet.stageName} 단계로 진화했어요!`}`)
        .setDescription(`<@${userId}>님의 ${pet.emoji} **${name}** 레벨 ${pet.level}이에요. 다 함께 축하해 주세요!`);
    if (img) embed.setImage('attachment://pet.png');
    const rows = [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId('pet:open:home').setLabel('나도 키우기').setEmoji('🐾').setStyle(ButtonStyle.Success))];
    const message = { embeds: [embed], files: img ? [new AttachmentBuilder(img, { name: 'pet.png' })] : [], components: withDashboard(rows, 'pet', guildId, '대시보드에서 보기', '🌐'), allowedMentions: { parse: [] as never[] } };
    // 펫 채널에서는 패널이 늘 맨 아래에 오게 해요.
    if (home) await queue(guildId, async () => { await ch.send(message); await postPanel(guild, ch); }); else await ch.send(message);
}

/** 같은 서버의 채널 작업은 차례대로 해요(패널이 두 개 생기지 않게). */
function queue<T>(guildId: string, fn: () => Promise<T>): Promise<T> {
    const p = (busy.get(guildId) ?? Promise.resolve()).then(fn, fn); busy.set(guildId, p.catch(() => {})); return p;
}
function channelOf(guild: Guild) { const id = petSettings(guild.id).channelId, ch = id ? guild.channels.cache.get(id) : null; return ch?.isTextBased() && 'send' in ch ? ch as TextChannel : null; }
const key = (guild: Guild) => { const m = panelMessage(guild); return JSON.stringify([m.embeds, m.components]); };
async function postPanel(guild: Guild, ch: TextChannel) {
    const g = petGuild(guild.id), old = g.panelId, m = await ch.send(panelMessage(guild));
    g.panelId = m.id; savePets(); shown.set(guild.id, key(guild)); dirty.delete(guild.id);
    if (old && old !== m.id) await ch.messages.delete(old).catch(() => {});
}
/** 채널을 정하고 패널을 올려요. 채널을 바꾸면 옛 채널의 패널은 지워요. */
export function setPetChannel(guild: Guild, ch: TextChannel) {
    return queue(guild.id, async () => {
        const me = guild.members.me; if (me && !ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new Error('그 채널에 글을 쓸 권한이 없어요. 봇에 채널 보기, 메시지 보내기, 링크 첨부 권한을 주세요.');
        const before = channelOf(guild), old = peekPets(guild.id).panelId;
        if (before && before.id !== ch.id && old) { await before.messages.delete(old).catch(() => {}); petGuild(guild.id).panelId = null; }
        setPetSettings(guild.id, { channelId: ch.id }); await postPanel(guild, ch);
        return ch.id;
    });
}
/** 펫 전용 채널을 새로 만들고 패널을 올려요. 이미 있으면 그 채널을 써요. */
export async function createPetChannel(guild: Guild) {
    const now = channelOf(guild); if (now) return setPetChannel(guild, now);
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) throw new Error('채널을 만들려면 봇에 채널 관리 권한이 필요해요. 이미 있는 채널을 골라도 돼요.');
    const ch = await guild.channels.create({ name: PET_CHANNEL, type: ChannelType.GuildText, topic: '대시보드에서 펫을 키우고, 여기서는 레이드와 대항전 소식을 봐요.', reason: '펫 키우기 채널',
        permissionOverwrites: [{ id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory] }, { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }] });
    return setPetChannel(guild, ch);
}
async function refresh(guild: Guild) {
    const ch = channelOf(guild), id = peekPets(guild.id).panelId; dirty.delete(guild.id); if (!ch || !id) return;
    const k = key(guild); if (shown.get(guild.id) === k) return;
    try { await ch.messages.edit(id, panelMessage(guild)); shown.set(guild.id, k); }
    catch (e) { if ((e as { code?: number }).code === 10008) await postPanel(guild, ch); else throw e; } // 누가 패널을 지웠으면 다시 올려요.
}
/** 소식을 올리고 패널을 맨 아래로 옮겨요. */
async function announce(guild: Guild, n: PetNotice) {
    const ch = channelOf(guild); if (!ch) return;
    await ch.send({ embeds: [new EmbedBuilder().setColor(n.color ?? 0x9b7fd4).setTitle(n.title).setDescription(n.text)], components: withDashboard([], 'pet', guild.id, '대시보드에서 보기', '🐾'), allowedMentions: { parse: [] } });
    await postPanel(guild, ch);
}
/** 내 펫 집을 그림으로 자랑해요. 펫 채널에, 없으면 부른 채널에 올리고 올린 채널 id를 돌려줘요. */
export async function shareHouse(guild: Guild, userId: string, here: TextChannel | null): Promise<string> {
    const g = guild.id, pet = petOf(g, userId), wait = shareReadyAt(g, userId), home = channelOf(guild), ch = home ?? here;
    if (!pet) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (houseOf(g, userId).closed) throw new Error('문을 닫아 둔 집이에요. 먼저 문을 열어 주세요.');
    if (wait) throw new Error(`자랑하기는 6시간에 한 번 할 수 있어요. ${Math.ceil((wait - Date.now()) / 60_000).toLocaleString()}분 뒤에 다시 해 주세요.`);
    if (!ch) throw new Error('올릴 채널이 없어요. 관리자가 펫 전용 채널을 정하면 자랑할 수 있어요.');
    // 두 번 눌러도 한 번만 올라가게 먼저 적어 두고, 올리지 못하면 되돌려요.
    const old = markShared(g, userId, Date.now());
    try {
        const name = guild.members.cache.get(userId)?.displayName ?? '', img = await renderRoom(roomOf(g, openHouse(g, userId), name)), h = houseOf(g, userId);
        const embed = new EmbedBuilder().setColor(0xe8a6c4).setTitle(`🏠 ${escapeMarkdown(name || '멤버')}님의 펫 집에 놀러 오세요!`).setDescription(`<@${userId}>님과 ${pet.emoji} **${escapeMarkdown(pet.name)}** 레벨 ${pet.level}의 집이에요.\n집 레벨 **${houseLevel(g, userId).level}** · 💗 **${h.hearts.toLocaleString()}**`);
        if (img) embed.setImage('attachment://house.webp');
        const rows = [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`pet:hin:${userId}`).setLabel('놀러 가기').setEmoji('🚪').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId('pet:open:house').setLabel('내 집 꾸미기').setEmoji('🏠').setStyle(ButtonStyle.Primary))];
        const message = { embeds: [embed], files: img ? [new AttachmentBuilder(img, { name: 'house.webp' })] : [], components: withDashboard(rows, 'pet', g, '대시보드', '🌐'), allowedMentions: { parse: [] as never[] } };
        if (home) await queue(g, async () => { await ch.send(message); await postPanel(guild, ch); }); else await ch.send(message);
        return ch.id;
    } catch (e) {
        markShared(g, userId, old);
        if ((e as { code?: unknown })?.code) { console.error('펫 집을 자랑하지 못했어요:', (e as Error)?.message ?? e); throw new Error(`<#${ch.id}> 채널에 올리지 못했어요. 봇이 그 채널에 글과 파일을 올릴 수 있는지 확인해 주세요.`); }
        throw e;
    }
}

/** 대항전 참가를 켜거나 꺼요. 진행 중에 끄면 우리 서버가 진 것으로 바로 끝나요. */
export function setWarJoin(guildId: string, on: boolean) { const w = warOf(guildId); setPetSettings(guildId, { war: on }); if (!on && w) endWar(w, serverNameOf, Date.now(), guildId); touchPanel(guildId); }

export function tickPets(client: Client, now = Date.now()) {
    const ids = petGuilds().filter(id => client.guilds.cache.has(id));
    for (const id of ids) try { rollSeason(id, now); if (perkOpen('play', id, now)) tickRaid(id, now); } catch (e) { console.error('펫 레이드·시즌 처리 실패:', (e as Error)?.message ?? e); }
    try { tickWars(id => client.guilds.cache.has(id), ids, serverNameOf, now); } catch (e) { console.error('펫 대항전 처리 실패:', (e as Error)?.message ?? e); }
}
/** 탐험에서 돌아온 펫을 DM으로 알려요. 화면에서 알림을 켠 사람에게만 한 번 보내요. */
export async function remindTrips(client: Client, now = Date.now()) {
    for (const guildId of petGuilds()) {
        const guild = client.guilds.cache.get(guildId); if (!guild || !perkOpen('play', guildId, now)) continue;
        for (const { id, trips } of dueTrips(guildId, now)) {
            const pets = petsOf(guildId, id), names = trips.map(t => { const p = pets.find(x => x.species === t.species); return `${p?.emoji ?? '🐾'} **${escapeMarkdown(josa(p?.name ?? '펫', '이', '가'))}** ${REGIONS[t.region].name}에서 돌아왔어요.`; }), ch = petSettings(guildId).channelId, link = dashboardButton('pet', guildId, '대시보드에서 맞이하기', '🌐');
            const buttons = [...(ch ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guildId}/${ch}`).setLabel('펫 채널로 가기').setEmoji('🐾')] : []), ...(link ? [link] : [])];
            // DM을 막아 둔 사람에게는 보내지 못해요. 다시 시도하지 않아요.
            await client.users.send(id, { embeds: [new EmbedBuilder().setColor(0x7fa8e8).setTitle('🧭 탐험이 끝났어요').setDescription(`${names.join('\n')}\n\n**${escapeMarkdown(guild.name)}** 서버의 펫 메뉴 → 탐험 보내기에서 맞이해 주세요. 알림도 거기서 끌 수 있어요.`)], components: buttons.length ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [] }).catch(() => {});
        }
    }
}
export function startPets(client: Client) {
    bot = client;
    onPetNotice((guildId, n) => { const g = client.guilds.cache.get(guildId); if (g) void queue(guildId, () => announce(g, n)).catch(e => console.error('펫 소식을 올리지 못했어요:', e?.message ?? e)); });
    const off = () => isFeatureBlocked('member', 'play');
    const paint = (list: string[]) => { for (const id of list) { const g = client.guilds.cache.get(id); if (g) void queue(id, () => refresh(g)).catch(e => console.error('펫 패널 새로 고침 실패:', e?.message ?? e)); else dirty.delete(id); } };
    setInterval(() => { if (!off()) paint([...dirty]); }, 30_000).unref();
    const slow = () => { if (off()) return; tickPets(client); void remindTrips(client).catch(e => console.error('탐험 알림을 보내지 못했어요:', e?.message ?? e)); paint(petGuilds()); };
    slow(); setInterval(slow, 120_000).unref();
}
