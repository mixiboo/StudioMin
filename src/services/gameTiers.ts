import { whyFailed } from '../utils/botPerms';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, Interaction, LabelBuilder, ModalBuilder,
    StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, escapeMarkdown, type Client,
} from 'discord.js';
import { GAME_PRESETS, OTHER_GAME, findGameIcon, presetByValue } from './gameIcons';
import { withDashboard } from '../utils/dashboardLink';

// 게임 티어: 패널의 버튼으로 게임별 최고/현재 티어와 서버를 등록하고, 한 패널에 모두 모아 보여 줍니다.
// 저장은 data/tiers.json. 패널 메시지도 기억해서 누가 등록·수정하면 자동으로 새로 그립니다.

export const TIER_COLOR = 0xB9A3E3;
export const MAX_LIST = 25;

export const SERVERS = [
    { label: '한국 서버', value: 'kr' },
    { label: '아시아 서버', value: 'asia' },
    { label: '일본 서버', value: 'jp' },
    { label: '북미 서버', value: 'na' },
    { label: '유럽 서버', value: 'eu' },
    { label: '기타 서버', value: 'etc' },
] as const;
const NO_SERVER = 'none';
export const serverLabel = (v?: string) => SERVERS.find(s => s.value === v)?.label;

export interface TierEntry {
    game: string;       // 보이는 게임 이름 (예: 발로란트)
    nick: string;       // 게임 닉네임. 안 적으면 디스코드 이름
    nickIsDefault?: boolean;
    best: string;
    current: string;
    server?: string;    // SERVERS 값
    at: number;
}
export interface TierPanel { guildId: string; channelId: string; game?: string }
type GuildData = { entries: Record<string, Record<string, TierEntry>> }; // userId → gameKey → 정보
type Data = { guilds: Record<string, GuildData>; panels: Record<string, TierPanel> };

const file = path.resolve(process.env.TIERS_FILE || 'data/tiers.json');
let data: Data = { guilds: {}, panels: {} };
try {
    if (fs.existsSync(file)) {
        const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (loaded && typeof loaded.guilds === 'object') data = { guilds: loaded.guilds, panels: loaded.panels ?? {} };
    }
} catch { console.error('[게임티어] 저장 파일을 읽지 못해 새로 시작해요.'); }
function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(data));
    fs.renameSync(file + '.tmp', file);
}
const guildData = (guildId: string) => (data.guilds[guildId] ??= { entries: {} });

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** 게임 이름 → 저장 키. 목록 게임은 목록 값, 직접 적은 게임은 c:해시 (버튼 ID 길이 제한 때문에 짧게) */
export function gameKey(game: string) {
    const preset = GAME_PRESETS.find(p => norm(p.label) === norm(game) || p.value === game);
    if (preset) return preset.value;
    return 'c:' + crypto.createHash('sha1').update(norm(game) || game).digest('hex').slice(0, 10);
}

export function cleanText(raw: string | null | undefined, max: number) {
    return (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
}

export interface TierInput { game: string; nick?: string | null; defaultNick: string; best?: string | null; current?: string | null; server?: string | null }

/** 등록 또는 수정. 수정일 때 비운 칸은 원래 값을 유지합니다(티어 칸). */
export function setTier(guildId: string, userId: string, input: TierInput) {
    const game = cleanText(input.game, 80);
    if (!game) throw new Error('게임 이름을 적어 주세요.');
    const key = gameKey(game);
    const g = guildData(guildId);
    const prev = g.entries[userId]?.[key];
    const best = cleanText(input.best, 30) || prev?.best || '';
    const current = cleanText(input.current, 30) || prev?.current || '';
    if (!best) throw new Error('최고 티어를 적어 주세요.');
    if (!current) throw new Error('현재 티어를 적어 주세요.');
    const nickRaw = cleanText(input.nick, 32);
    let server: string | undefined = prev?.server;
    if (input.server === NO_SERVER) server = undefined;
    else if (input.server && SERVERS.some(s => s.value === input.server)) server = input.server;
    const entry: TierEntry = {
        game: presetByValue(key)?.label ?? game,
        nick: nickRaw || cleanText(input.defaultNick, 32) || '이름 없음',
        nickIsDefault: !nickRaw || undefined,
        best, current, server,
        at: prev?.at ?? Date.now(),
    };
    (g.entries[userId] ??= {})[key] = entry;
    save();
    return { key, entry, created: !prev };
}

export function removeTier(guildId: string, userId: string, key: string) {
    const mine = data.guilds[guildId]?.entries[userId];
    if (!mine?.[key]) return false;
    delete mine[key];
    if (!Object.keys(mine).length) delete data.guilds[guildId].entries[userId];
    save();
    return true;
}

export const getTier = (guildId: string, userId: string, key: string) => data.guilds[guildId]?.entries[userId]?.[key];
export const userTiers = (guildId: string, userId: string) => Object.entries(data.guilds[guildId]?.entries[userId] ?? {});

/** 그 게임에 등록한 사람 목록 (높은 티어 먼저) */
export function gameEntries(guildId: string, key: string) {
    const out: { userId: string; entry: TierEntry }[] = [];
    for (const [userId, games] of Object.entries(data.guilds[guildId]?.entries ?? {})) if (games[key]) out.push({ userId, entry: games[key] });
    return out.sort((a, b) => tierScore(b.entry.current) - tierScore(a.entry.current) || tierScore(b.entry.best) - tierScore(a.entry.best) || a.entry.at - b.entry.at);
}

/** 등록된 게임 목록 (사람 많은 순) */
export function guildGames(guildId: string) {
    const map = new Map<string, { key: string; game: string; count: number }>();
    for (const games of Object.values(data.guilds[guildId]?.entries ?? {})) {
        for (const [key, e] of Object.entries(games)) {
            const cur = map.get(key) ?? { key, game: e.game, count: 0 };
            cur.count++; map.set(key, cur);
        }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.game.localeCompare(b.game, 'ko'));
}

// 티어 이름으로 대략 순서를 매깁니다. 모르는 이름은 맨 아래, 같으면 먼저 등록한 사람 먼저.
const TIER_WORDS: [RegExp, number][] = [
    [/챌린저|challenger|레디언트|radiant|프레데터|predator|top ?500|탑 ?500/i, 12],
    [/그랜드 ?마스터|grand ?master|그마|챔피언|champion/i, 11],
    [/마스터|master|불멸|immortal/i, 10],
    [/초월자|ascendant|크림슨|crimson/i, 9],
    [/다이아|diamond|다야/i, 8],
    [/에메랄드|emerald/i, 7],
    [/플래|플레|platinum|plat/i, 6],
    [/골드|gold/i, 5],
    [/실버|silver/i, 4],
    [/브론즈|bronze/i, 3],
    [/아이언|iron|루키|rookie|copper|코퍼/i, 2],
    [/언랭|unrank|배치/i, 1],
];
export function tierScore(tier: string) {
    for (const [re, score] of TIER_WORDS) if (re.test(tier)) return score;
    return 0;
}

const SERVER_SHORT: Record<string, string> = { kr: '🇰🇷 한국', asia: '🌏 아시아', jp: '🇯🇵 일본', na: '🇺🇸 북미', eu: '🇪🇺 유럽', etc: '🌐 기타' };
const MEDALS = ['🥇', '🥈', '🥉'];

/** 한 줄: 디코 이름 | 게임 이름 | 현티 | 최티 | 서버(있을 때만). userId를 주면 맨 앞에 디스코드 이름(멘션)을 붙입니다. */
export function entryLine(e: TierEntry, userId?: string) {
    const parts = [`**${escapeMarkdown(e.nick)}**`, `현티 : **${escapeMarkdown(e.current)}**`, `최티 : ${escapeMarkdown(e.best)}`];
    if (userId) parts.unshift(`<@${userId}>`);
    if (e.server && SERVER_SHORT[e.server]) parts.push(SERVER_SHORT[e.server]);
    return parts.join(' | ');
}

export const rankMark = (n: number) => MEDALS[n] ?? `\`${String(n + 1).padStart(2, '0')}\``;

/** 패널에 보여 줄 게임: 정한 게임이 있으면 그것, 없으면 사람이 가장 많은 게임 */
export function panelGameKey(guildId: string, panel?: TierPanel) {
    if (panel?.game && gameEntries(guildId, panel.game).length) return panel.game;
    return guildGames(guildId)[0]?.key ?? panel?.game;
}

export interface PanelGuild { name: string; iconURL?: () => string | null }

export function panelEmbed(guildId: string, key?: string, guild?: PanelGuild) {
    const embed = new EmbedBuilder().setColor(TIER_COLOR).setTimestamp();
    if (guild) embed.setAuthor({ name: `${guild.name} · 게임 티어`, iconURL: guild.iconURL?.() ?? undefined });
    const list = key ? gameEntries(guildId, key) : [];
    if (!key || !list.length) {
        return embed.setTitle('🏆 게임 티어 랭크')
            .setDescription([
                '아직 등록한 사람이 없어요.',
                '',
                '> 📝 **티어 등록**을 눌러 게임을 고르고',
                '> 게임 이름 · 최고 티어 · 현재 티어를 적어 주세요.',
                '> 서버는 선택이에요. 모르면 그냥 넘어가세요.',
            ].join('\n'))
            .setFooter({ text: '디코 이름 | 게임 이름 | 현티 | 최티 | 서버' });
    }
    const gameName = list[0].entry.game;
    const shown = list.slice(0, MAX_LIST);
    const lines = shown.map((x, n) => `${rankMark(n)} ${entryLine(x.entry, x.userId)}`);
    let desc = `**게임 이름 : ${escapeMarkdown(gameName)}**\n━━━━━━━━━━━━━━━━━━━━\n` + lines.join('\n');
    if (list.length > MAX_LIST) desc += `\n\n외 ${list.length - MAX_LIST}명`;
    if (desc.length > 4000) desc = desc.slice(0, 3990) + '\n…';
    embed.setTitle(`🏆 ${gameName} 티어 랭크`).setDescription(desc);
    const games = guildGames(guildId);
    if (games.length > 1) {
        const others = games.filter(g => g.key !== key).slice(0, 12).map(g => `${escapeMarkdown(g.game)} \`${g.count}명\``).join(' · ');
        embed.addFields({ name: '🎮 다른 게임', value: others.slice(0, 1024) });
    }
    embed.setFooter({ text: `등록 ${list.length}명 · 🔄 게임 전환으로 다른 게임을 볼 수 있어요` });
    const icon = findGameIcon(gameName);
    if (icon) embed.setThumbnail(icon);
    return embed;
}

export function panelButtons(guildId?: string) {
    return withDashboard([new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId('tier:register').setLabel('티어 등록').setEmoji('📝').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('tier:edit').setLabel('티어 수정').setEmoji('✏️').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('tier:switch').setLabel('게임 전환').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('tier:delete').setLabel('등록 삭제').setEmoji('🗑️').setStyle(ButtonStyle.Secondary),
    )], 'tiers', guildId, '웹에서 보기');
}

export function panelMessage(guildId: string, key?: string, guild?: PanelGuild) {
    return { embeds: [panelEmbed(guildId, key, guild)], components: panelButtons(guildId), allowedMentions: { parse: [] as [] } };
}

export function rememberPanel(messageId: string, panel: TierPanel) { data.panels[messageId] = panel; save(); }
export const getPanel = (messageId: string) => data.panels[messageId];

/** 그 서버의 패널을 모두 새로 그립니다. focus를 주면 그 패널은 그 게임으로 바꿔 보여 줍니다. */
export async function refreshPanels(client: Client, guildId: string, focus?: { messageId: string; key: string }) {
    for (const [messageId, panel] of Object.entries(data.panels)) {
        if (panel.guildId !== guildId) continue;
        if (focus && focus.messageId === messageId) panel.game = focus.key;
        try {
            const channel = await client.channels.fetch(panel.channelId);
            if (!channel || !('messages' in channel)) throw new Error('gone');
            const msg = await channel.messages.fetch(messageId);
            await msg.edit(panelMessage(guildId, panelGameKey(guildId, panel), client.guilds.cache.get(guildId)));
        } catch (e: any) {
            if (e?.code === 10008 || e?.code === 10003 || e?.message === 'gone') delete data.panels[messageId];
        }
    }
    save();
}

// ── 버튼·선택·입력창 ──

function gameSelect(customId: string, placeholder: string) {
    return new StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder).addOptions(
        ...GAME_PRESETS.map(p => ({ label: p.label, value: p.value })),
        { label: '기타 (직접 입력)', value: OTHER_GAME },
    );
}

export function tierModal(customId: string, opts: { gameName?: string; askGame: boolean; prev?: TierEntry }) {
    const title = opts.gameName ? `티어 등록 · ${opts.gameName}`.slice(0, 45) : '티어 등록';
    const modal = new ModalBuilder().setCustomId(customId).setTitle(title);
    const labels: LabelBuilder[] = [];
    if (opts.askGame) labels.push(new LabelBuilder().setLabel('게임').setDescription('목록에 없는 게임 이름을 적어 주세요.').setTextInputComponent(
        new TextInputBuilder().setCustomId('game').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80).setPlaceholder('예: 몬스터 헌터 와일즈')));
    const nick = new TextInputBuilder().setCustomId('nick').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(32).setPlaceholder('비우면 디스코드 이름으로 등록돼요');
    if (opts.prev && !opts.prev.nickIsDefault) nick.setValue(opts.prev.nick);
    labels.push(new LabelBuilder().setLabel('게임 이름 (닉네임)').setDescription('작성 안 하면 디스코드 이름으로 돼요.').setTextInputComponent(nick));
    const best = new TextInputBuilder().setCustomId('best').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder('예: 다이아 2');
    if (opts.prev) best.setValue(opts.prev.best);
    labels.push(new LabelBuilder().setLabel('최고 티어').setTextInputComponent(best));
    const current = new TextInputBuilder().setCustomId('current').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder('예: 플래티넘 1');
    if (opts.prev) current.setValue(opts.prev.current);
    labels.push(new LabelBuilder().setLabel('현재 티어').setTextInputComponent(current));
    const server = new StringSelectMenuBuilder().setCustomId('server').setPlaceholder('선택이에요. 모르면 그냥 넘어가세요').setRequired(false).addOptions(
        ...SERVERS.map(s => ({ label: s.label, value: s.value, default: opts.prev?.server === s.value })),
        { label: '선택 안 함', value: NO_SERVER },
    );
    labels.push(new LabelBuilder().setLabel('서버 (선택)').setDescription('아시아·한국 서버 등. 모르면 그냥 넘어가세요.').setStringSelectMenuComponent(server));
    return modal.addLabelComponents(...labels);
}

const pickRow = (menu: StringSelectMenuBuilder) => [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];

function displayName(i: any) {
    return i.member?.displayName ?? i.member?.nick ?? i.user.globalName ?? i.user.username;
}

function fieldText(i: any, id: string) { try { return i.fields.getTextInputValue(id) as string; } catch { return ''; } }
function fieldSelect(i: any, id: string) { try { return (i.fields.getStringSelectValues(id) as string[])[0]; } catch { return undefined; } }

async function replyError(i: any, error: unknown) {
    const content = whyFailed(error, '게임 티어 처리에 실패했어요.');
    if (!(error instanceof Error)) console.error('[게임티어] 처리 오류:', error);
    if (i.replied || i.deferred) await i.followUp({ content, ephemeral: true }).catch(() => {});
    else await i.reply({ content, ephemeral: true }).catch(() => {});
}

function myGamesMenu(customId: string, guildId: string, userId: string, placeholder: string) {
    const mine = userTiers(guildId, userId);
    if (!mine.length) return null;
    return new StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder)
        .addOptions(...mine.slice(0, 25).map(([key, e]) => ({ label: e.game.slice(0, 100), value: key, description: `현티 ${e.current} · 최티 ${e.best}`.slice(0, 100) })));
}

export async function handleTierInteraction(i: Interaction): Promise<boolean> {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('tier:')) return false;
    try {
        if (!i.guildId) throw new Error('서버에서만 사용할 수 있어요.');
        const guildId = i.guildId;
        const [, action, panelId = '', extra = ''] = i.customId.split(':');

        if (i.isButton()) {
            const pid = i.message.id;
            if (!getPanel(pid)) rememberPanel(pid, { guildId, channelId: i.channelId });
            if (action === 'register') {
                await i.reply({ content: '📝 **티어 등록**\n먼저 게임을 골라 주세요. 그다음 게임 이름(닉네임), 최고 티어, 현재 티어를 적어요.\n서버(아시아·한국 서버 등)는 선택이에요. 모르면 그냥 넘어가세요.', components: pickRow(gameSelect(`tier:pickreg:${pid}`, '게임을 골라 주세요')), ephemeral: true });
                return true;
            }
            if (action === 'edit' || action === 'delete') {
                const menu = myGamesMenu(`tier:${action === 'edit' ? 'pickedit' : 'pickdel'}:${pid}`, guildId, i.user.id, action === 'edit' ? '수정할 게임을 골라 주세요' : '삭제할 게임을 골라 주세요');
                if (!menu) throw new Error('아직 등록한 티어가 없어요. **티어 등록** 버튼을 먼저 눌러 주세요.');
                await i.reply({ content: action === 'edit' ? '✏️ 수정할 게임을 골라 주세요.' : '🗑️ 등록을 지울 게임을 골라 주세요.', components: pickRow(menu), ephemeral: true });
                return true;
            }
            if (action === 'switch') {
                const games = guildGames(guildId);
                if (!games.length) throw new Error('아직 등록된 게임이 없어요.');
                const menu = new StringSelectMenuBuilder().setCustomId(`tier:pickswitch:${pid}`).setPlaceholder('볼 게임을 골라 주세요')
                    .addOptions(...games.slice(0, 25).map(g => ({ label: g.game.slice(0, 100), value: g.key, description: `${g.count}명 등록` })));
                await i.reply({ content: '🔄 패널에 보여 줄 게임을 골라 주세요.', components: pickRow(menu), ephemeral: true });
                return true;
            }
            return false;
        }

        if (i.isStringSelectMenu()) {
            const value = i.values[0];
            if (action === 'pickreg') {
                if (value === OTHER_GAME) {
                    await i.showModal(tierModal(`tier:modal:${panelId}:${OTHER_GAME}`, { askGame: true }));
                } else {
                    const game = presetByValue(value)?.label ?? value;
                    await i.showModal(tierModal(`tier:modal:${panelId}:${value}`, { gameName: game, askGame: false, prev: getTier(guildId, i.user.id, value) }));
                }
                return true;
            }
            if (action === 'pickedit') {
                const prev = getTier(guildId, i.user.id, value);
                if (!prev) throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요.');
                await i.showModal(tierModal(`tier:modal:${panelId}:${value}`, { gameName: prev.game, askGame: false, prev }));
                return true;
            }
            if (action === 'pickdel') {
                const prev = getTier(guildId, i.user.id, value);
                if (!prev || !removeTier(guildId, i.user.id, value)) throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요.');
                await i.update({ content: `🗑️ **${escapeMarkdown(prev.game)}** 티어 등록을 지웠어요.`, components: [] });
                await refreshPanels(i.client, guildId);
                return true;
            }
            if (action === 'pickswitch') {
                const panel = getPanel(panelId);
                if (!panel) throw new Error('패널을 찾지 못했어요. 패널을 다시 만들어 주세요.');
                await i.update({ content: '🔄 패널을 바꿨어요.', components: [] });
                await refreshPanels(i.client, guildId, { messageId: panelId, key: value });
                return true;
            }
            return false;
        }

        if (i.isModalSubmit() && action === 'modal') {
            const prevKey = extra;
            let game: string;
            if (prevKey === OTHER_GAME) game = fieldText(i, 'game');
            else game = presetByValue(prevKey)?.label ?? getTier(guildId, i.user.id, prevKey)?.game ?? '';
            if (!game) throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요. 티어 등록으로 다시 적어 주세요.');
            const { key, entry, created } = setTier(guildId, i.user.id, {
                game, nick: fieldText(i, 'nick'), defaultNick: displayName(i),
                best: fieldText(i, 'best'), current: fieldText(i, 'current'), server: fieldSelect(i, 'server'),
            });
            const done = `${created ? '✅ 등록했어요!' : '✏️ 수정했어요!'}\n**${escapeMarkdown(entry.game)}** · ${entryLine(entry, i.user.id)}`;
            if (i.isFromMessage()) await i.update({ content: done, components: [] });
            else await i.reply({ content: done, ephemeral: true });
            await refreshPanels(i.client, guildId, getPanel(panelId) ? { messageId: panelId, key } : undefined);
            return true;
        }
    } catch (error) { await replyError(i, error); return true; }
    return false;
}
export function deleteUserTierData(guildId: string, userId: string): boolean {
    const gd = data.guilds[guildId];
    if (!gd || !(userId in gd.entries)) return false;
    delete gd.entries[userId];
    save();
    return true;
}
export function deleteGuildTierData(guildId: string): boolean {
    let changed = false;
    if (guildId in data.guilds) { delete data.guilds[guildId]; changed = true; }
    for (const [k, p] of Object.entries(data.panels)) {
        if (p.guildId === guildId) { delete data.panels[k]; changed = true; }
    }
    if (changed) save();
    return changed;
}
