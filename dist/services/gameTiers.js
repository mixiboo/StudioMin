"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPanel = exports.rankMark = exports.userTiers = exports.getTier = exports.serverLabel = exports.SERVERS = exports.MAX_LIST = exports.TIER_COLOR = void 0;
exports.gameKey = gameKey;
exports.cleanText = cleanText;
exports.setTier = setTier;
exports.removeTier = removeTier;
exports.gameEntries = gameEntries;
exports.guildGames = guildGames;
exports.tierScore = tierScore;
exports.entryLine = entryLine;
exports.panelGameKey = panelGameKey;
exports.panelEmbed = panelEmbed;
exports.panelButtons = panelButtons;
exports.panelMessage = panelMessage;
exports.rememberPanel = rememberPanel;
exports.refreshPanels = refreshPanels;
exports.tierModal = tierModal;
exports.handleTierInteraction = handleTierInteraction;
exports.deleteUserTierData = deleteUserTierData;
exports.deleteGuildTierData = deleteGuildTierData;
const botPerms_1 = require("../utils/botPerms");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = __importDefault(require("node:crypto"));
const discord_js_1 = require("discord.js");
const gameIcons_1 = require("./gameIcons");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.TIER_COLOR = 0xB9A3E3;
exports.MAX_LIST = 25;
exports.SERVERS = [
    { label: '한국 서버', value: 'kr' },
    { label: '아시아 서버', value: 'asia' },
    { label: '일본 서버', value: 'jp' },
    { label: '북미 서버', value: 'na' },
    { label: '유럽 서버', value: 'eu' },
    { label: '기타 서버', value: 'etc' },
];
const NO_SERVER = 'none';
const serverLabel = (v) => exports.SERVERS.find(s => s.value === v)?.label;
exports.serverLabel = serverLabel;
const file = node_path_1.default.resolve(process.env.TIERS_FILE || 'data/tiers.json');
let data = { guilds: {}, panels: {} };
try {
    if (node_fs_1.default.existsSync(file)) {
        const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
        if (loaded && typeof loaded.guilds === 'object')
            data = { guilds: loaded.guilds, panels: loaded.panels ?? {} };
    }
}
catch {
    console.error('[게임티어] 저장 파일을 읽지 못해 새로 시작해요.');
}
function save() {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
    node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data));
    node_fs_1.default.renameSync(file + '.tmp', file);
}
const guildData = (guildId) => { var _a; return ((_a = data.guilds)[guildId] ?? (_a[guildId] = { entries: {} })); };
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function gameKey(game) {
    const preset = gameIcons_1.GAME_PRESETS.find(p => norm(p.label) === norm(game) || p.value === game);
    if (preset)
        return preset.value;
    return 'c:' + node_crypto_1.default.createHash('sha1').update(norm(game) || game).digest('hex').slice(0, 10);
}
function cleanText(raw, max) {
    return (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
}
function setTier(guildId, userId, input) {
    var _a;
    const game = cleanText(input.game, 80);
    if (!game)
        throw new Error('게임 이름을 적어 주세요.');
    const key = gameKey(game);
    const g = guildData(guildId);
    const prev = g.entries[userId]?.[key];
    const best = cleanText(input.best, 30) || prev?.best || '';
    const current = cleanText(input.current, 30) || prev?.current || '';
    if (!best)
        throw new Error('최고 티어를 적어 주세요.');
    if (!current)
        throw new Error('현재 티어를 적어 주세요.');
    const nickRaw = cleanText(input.nick, 32);
    let server = prev?.server;
    if (input.server === NO_SERVER)
        server = undefined;
    else if (input.server && exports.SERVERS.some(s => s.value === input.server))
        server = input.server;
    const entry = {
        game: (0, gameIcons_1.presetByValue)(key)?.label ?? game,
        nick: nickRaw || cleanText(input.defaultNick, 32) || '이름 없음',
        nickIsDefault: !nickRaw || undefined,
        best, current, server,
        at: prev?.at ?? Date.now(),
    };
    ((_a = g.entries)[userId] ?? (_a[userId] = {}))[key] = entry;
    save();
    return { key, entry, created: !prev };
}
function removeTier(guildId, userId, key) {
    const mine = data.guilds[guildId]?.entries[userId];
    if (!mine?.[key])
        return false;
    delete mine[key];
    if (!Object.keys(mine).length)
        delete data.guilds[guildId].entries[userId];
    save();
    return true;
}
const getTier = (guildId, userId, key) => data.guilds[guildId]?.entries[userId]?.[key];
exports.getTier = getTier;
const userTiers = (guildId, userId) => Object.entries(data.guilds[guildId]?.entries[userId] ?? {});
exports.userTiers = userTiers;
function gameEntries(guildId, key) {
    const out = [];
    for (const [userId, games] of Object.entries(data.guilds[guildId]?.entries ?? {}))
        if (games[key])
            out.push({ userId, entry: games[key] });
    return out.sort((a, b) => tierScore(b.entry.current) - tierScore(a.entry.current) || tierScore(b.entry.best) - tierScore(a.entry.best) || a.entry.at - b.entry.at);
}
function guildGames(guildId) {
    const map = new Map();
    for (const games of Object.values(data.guilds[guildId]?.entries ?? {})) {
        for (const [key, e] of Object.entries(games)) {
            const cur = map.get(key) ?? { key, game: e.game, count: 0 };
            cur.count++;
            map.set(key, cur);
        }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.game.localeCompare(b.game, 'ko'));
}
const TIER_WORDS = [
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
function tierScore(tier) {
    for (const [re, score] of TIER_WORDS)
        if (re.test(tier))
            return score;
    return 0;
}
const SERVER_SHORT = { kr: '🇰🇷 한국', asia: '🌏 아시아', jp: '🇯🇵 일본', na: '🇺🇸 북미', eu: '🇪🇺 유럽', etc: '🌐 기타' };
const MEDALS = ['🥇', '🥈', '🥉'];
function entryLine(e, userId) {
    const parts = [`**${(0, discord_js_1.escapeMarkdown)(e.nick)}**`, `현티 : **${(0, discord_js_1.escapeMarkdown)(e.current)}**`, `최티 : ${(0, discord_js_1.escapeMarkdown)(e.best)}`];
    if (userId)
        parts.unshift(`<@${userId}>`);
    if (e.server && SERVER_SHORT[e.server])
        parts.push(SERVER_SHORT[e.server]);
    return parts.join(' | ');
}
const rankMark = (n) => MEDALS[n] ?? `\`${String(n + 1).padStart(2, '0')}\``;
exports.rankMark = rankMark;
function panelGameKey(guildId, panel) {
    if (panel?.game && gameEntries(guildId, panel.game).length)
        return panel.game;
    return guildGames(guildId)[0]?.key ?? panel?.game;
}
function panelEmbed(guildId, key, guild) {
    const embed = new discord_js_1.EmbedBuilder().setColor(exports.TIER_COLOR).setTimestamp();
    if (guild)
        embed.setAuthor({ name: `${guild.name} · 게임 티어`, iconURL: guild.iconURL?.() ?? undefined });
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
    const shown = list.slice(0, exports.MAX_LIST);
    const lines = shown.map((x, n) => `${(0, exports.rankMark)(n)} ${entryLine(x.entry, x.userId)}`);
    let desc = `**게임 이름 : ${(0, discord_js_1.escapeMarkdown)(gameName)}**\n━━━━━━━━━━━━━━━━━━━━\n` + lines.join('\n');
    if (list.length > exports.MAX_LIST)
        desc += `\n\n외 ${list.length - exports.MAX_LIST}명`;
    if (desc.length > 4000)
        desc = desc.slice(0, 3990) + '\n…';
    embed.setTitle(`🏆 ${gameName} 티어 랭크`).setDescription(desc);
    const games = guildGames(guildId);
    if (games.length > 1) {
        const others = games.filter(g => g.key !== key).slice(0, 12).map(g => `${(0, discord_js_1.escapeMarkdown)(g.game)} \`${g.count}명\``).join(' · ');
        embed.addFields({ name: '🎮 다른 게임', value: others.slice(0, 1024) });
    }
    embed.setFooter({ text: `등록 ${list.length}명 · 🔄 게임 전환으로 다른 게임을 볼 수 있어요` });
    const icon = (0, gameIcons_1.findGameIcon)(gameName);
    if (icon)
        embed.setThumbnail(icon);
    return embed;
}
function panelButtons(guildId) {
    return (0, dashboardLink_1.withDashboard)([new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('tier:register').setLabel('티어 등록').setEmoji('📝').setStyle(discord_js_1.ButtonStyle.Primary), new discord_js_1.ButtonBuilder().setCustomId('tier:edit').setLabel('티어 수정').setEmoji('✏️').setStyle(discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder().setCustomId('tier:switch').setLabel('게임 전환').setEmoji('🔄').setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder().setCustomId('tier:delete').setLabel('등록 삭제').setEmoji('🗑️').setStyle(discord_js_1.ButtonStyle.Secondary))], 'tiers', guildId, '웹에서 보기');
}
function panelMessage(guildId, key, guild) {
    return { embeds: [panelEmbed(guildId, key, guild)], components: panelButtons(guildId), allowedMentions: { parse: [] } };
}
function rememberPanel(messageId, panel) { data.panels[messageId] = panel; save(); }
const getPanel = (messageId) => data.panels[messageId];
exports.getPanel = getPanel;
async function refreshPanels(client, guildId, focus) {
    for (const [messageId, panel] of Object.entries(data.panels)) {
        if (panel.guildId !== guildId)
            continue;
        if (focus && focus.messageId === messageId)
            panel.game = focus.key;
        try {
            const channel = await client.channels.fetch(panel.channelId);
            if (!channel || !('messages' in channel))
                throw new Error('gone');
            const msg = await channel.messages.fetch(messageId);
            await msg.edit(panelMessage(guildId, panelGameKey(guildId, panel), client.guilds.cache.get(guildId)));
        }
        catch (e) {
            if (e?.code === 10008 || e?.code === 10003 || e?.message === 'gone')
                delete data.panels[messageId];
        }
    }
    save();
}
function gameSelect(customId, placeholder) {
    return new discord_js_1.StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder).addOptions(...gameIcons_1.GAME_PRESETS.map(p => ({ label: p.label, value: p.value })), { label: '기타 (직접 입력)', value: gameIcons_1.OTHER_GAME });
}
function tierModal(customId, opts) {
    const title = opts.gameName ? `티어 등록 · ${opts.gameName}`.slice(0, 45) : '티어 등록';
    const modal = new discord_js_1.ModalBuilder().setCustomId(customId).setTitle(title);
    const labels = [];
    if (opts.askGame)
        labels.push(new discord_js_1.LabelBuilder().setLabel('게임').setDescription('목록에 없는 게임 이름을 적어 주세요.').setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('game').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(80).setPlaceholder('예: 몬스터 헌터 와일즈')));
    const nick = new discord_js_1.TextInputBuilder().setCustomId('nick').setStyle(discord_js_1.TextInputStyle.Short).setRequired(false).setMaxLength(32).setPlaceholder('비우면 디스코드 이름으로 등록돼요');
    if (opts.prev && !opts.prev.nickIsDefault)
        nick.setValue(opts.prev.nick);
    labels.push(new discord_js_1.LabelBuilder().setLabel('게임 이름 (닉네임)').setDescription('작성 안 하면 디스코드 이름으로 돼요.').setTextInputComponent(nick));
    const best = new discord_js_1.TextInputBuilder().setCustomId('best').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder('예: 다이아 2');
    if (opts.prev)
        best.setValue(opts.prev.best);
    labels.push(new discord_js_1.LabelBuilder().setLabel('최고 티어').setTextInputComponent(best));
    const current = new discord_js_1.TextInputBuilder().setCustomId('current').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(30).setPlaceholder('예: 플래티넘 1');
    if (opts.prev)
        current.setValue(opts.prev.current);
    labels.push(new discord_js_1.LabelBuilder().setLabel('현재 티어').setTextInputComponent(current));
    const server = new discord_js_1.StringSelectMenuBuilder().setCustomId('server').setPlaceholder('선택이에요. 모르면 그냥 넘어가세요').setRequired(false).addOptions(...exports.SERVERS.map(s => ({ label: s.label, value: s.value, default: opts.prev?.server === s.value })), { label: '선택 안 함', value: NO_SERVER });
    labels.push(new discord_js_1.LabelBuilder().setLabel('서버 (선택)').setDescription('아시아·한국 서버 등. 모르면 그냥 넘어가세요.').setStringSelectMenuComponent(server));
    return modal.addLabelComponents(...labels);
}
const pickRow = (menu) => [new discord_js_1.ActionRowBuilder().addComponents(menu)];
function displayName(i) {
    return i.member?.displayName ?? i.member?.nick ?? i.user.globalName ?? i.user.username;
}
function fieldText(i, id) { try {
    return i.fields.getTextInputValue(id);
}
catch {
    return '';
} }
function fieldSelect(i, id) { try {
    return i.fields.getStringSelectValues(id)[0];
}
catch {
    return undefined;
} }
async function replyError(i, error) {
    const content = (0, botPerms_1.whyFailed)(error, '게임 티어 처리에 실패했어요.');
    if (!(error instanceof Error))
        console.error('[게임티어] 처리 오류:', error);
    if (i.replied || i.deferred)
        await i.followUp({ content, ephemeral: true }).catch(() => { });
    else
        await i.reply({ content, ephemeral: true }).catch(() => { });
}
function myGamesMenu(customId, guildId, userId, placeholder) {
    const mine = (0, exports.userTiers)(guildId, userId);
    if (!mine.length)
        return null;
    return new discord_js_1.StringSelectMenuBuilder().setCustomId(customId).setPlaceholder(placeholder)
        .addOptions(...mine.slice(0, 25).map(([key, e]) => ({ label: e.game.slice(0, 100), value: key, description: `현티 ${e.current} · 최티 ${e.best}`.slice(0, 100) })));
}
async function handleTierInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('tier:'))
        return false;
    try {
        if (!i.guildId)
            throw new Error('서버에서만 사용할 수 있어요.');
        const guildId = i.guildId;
        const [, action, panelId = '', extra = ''] = i.customId.split(':');
        if (i.isButton()) {
            const pid = i.message.id;
            if (!(0, exports.getPanel)(pid))
                rememberPanel(pid, { guildId, channelId: i.channelId });
            if (action === 'register') {
                await i.reply({ content: '📝 **티어 등록**\n먼저 게임을 골라 주세요. 그다음 게임 이름(닉네임), 최고 티어, 현재 티어를 적어요.\n서버(아시아·한국 서버 등)는 선택이에요. 모르면 그냥 넘어가세요.', components: pickRow(gameSelect(`tier:pickreg:${pid}`, '게임을 골라 주세요')), ephemeral: true });
                return true;
            }
            if (action === 'edit' || action === 'delete') {
                const menu = myGamesMenu(`tier:${action === 'edit' ? 'pickedit' : 'pickdel'}:${pid}`, guildId, i.user.id, action === 'edit' ? '수정할 게임을 골라 주세요' : '삭제할 게임을 골라 주세요');
                if (!menu)
                    throw new Error('아직 등록한 티어가 없어요. **티어 등록** 버튼을 먼저 눌러 주세요.');
                await i.reply({ content: action === 'edit' ? '✏️ 수정할 게임을 골라 주세요.' : '🗑️ 등록을 지울 게임을 골라 주세요.', components: pickRow(menu), ephemeral: true });
                return true;
            }
            if (action === 'switch') {
                const games = guildGames(guildId);
                if (!games.length)
                    throw new Error('아직 등록된 게임이 없어요.');
                const menu = new discord_js_1.StringSelectMenuBuilder().setCustomId(`tier:pickswitch:${pid}`).setPlaceholder('볼 게임을 골라 주세요')
                    .addOptions(...games.slice(0, 25).map(g => ({ label: g.game.slice(0, 100), value: g.key, description: `${g.count}명 등록` })));
                await i.reply({ content: '🔄 패널에 보여 줄 게임을 골라 주세요.', components: pickRow(menu), ephemeral: true });
                return true;
            }
            return false;
        }
        if (i.isStringSelectMenu()) {
            const value = i.values[0];
            if (action === 'pickreg') {
                if (value === gameIcons_1.OTHER_GAME) {
                    await i.showModal(tierModal(`tier:modal:${panelId}:${gameIcons_1.OTHER_GAME}`, { askGame: true }));
                }
                else {
                    const game = (0, gameIcons_1.presetByValue)(value)?.label ?? value;
                    await i.showModal(tierModal(`tier:modal:${panelId}:${value}`, { gameName: game, askGame: false, prev: (0, exports.getTier)(guildId, i.user.id, value) }));
                }
                return true;
            }
            if (action === 'pickedit') {
                const prev = (0, exports.getTier)(guildId, i.user.id, value);
                if (!prev)
                    throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요.');
                await i.showModal(tierModal(`tier:modal:${panelId}:${value}`, { gameName: prev.game, askGame: false, prev }));
                return true;
            }
            if (action === 'pickdel') {
                const prev = (0, exports.getTier)(guildId, i.user.id, value);
                if (!prev || !removeTier(guildId, i.user.id, value))
                    throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요.');
                await i.update({ content: `🗑️ **${(0, discord_js_1.escapeMarkdown)(prev.game)}** 티어 등록을 지웠어요.`, components: [] });
                await refreshPanels(i.client, guildId);
                return true;
            }
            if (action === 'pickswitch') {
                const panel = (0, exports.getPanel)(panelId);
                if (!panel)
                    throw new Error('패널을 찾지 못했어요. 패널을 다시 만들어 주세요.');
                await i.update({ content: '🔄 패널을 바꿨어요.', components: [] });
                await refreshPanels(i.client, guildId, { messageId: panelId, key: value });
                return true;
            }
            return false;
        }
        if (i.isModalSubmit() && action === 'modal') {
            const prevKey = extra;
            let game;
            if (prevKey === gameIcons_1.OTHER_GAME)
                game = fieldText(i, 'game');
            else
                game = (0, gameIcons_1.presetByValue)(prevKey)?.label ?? (0, exports.getTier)(guildId, i.user.id, prevKey)?.game ?? '';
            if (!game)
                throw new Error('이미 지워졌거나 찾을 수 없는 등록이에요. 티어 등록으로 다시 적어 주세요.');
            const { key, entry, created } = setTier(guildId, i.user.id, {
                game, nick: fieldText(i, 'nick'), defaultNick: displayName(i),
                best: fieldText(i, 'best'), current: fieldText(i, 'current'), server: fieldSelect(i, 'server'),
            });
            const done = `${created ? '✅ 등록했어요!' : '✏️ 수정했어요!'}\n**${(0, discord_js_1.escapeMarkdown)(entry.game)}** · ${entryLine(entry, i.user.id)}`;
            if (i.isFromMessage())
                await i.update({ content: done, components: [] });
            else
                await i.reply({ content: done, ephemeral: true });
            await refreshPanels(i.client, guildId, (0, exports.getPanel)(panelId) ? { messageId: panelId, key } : undefined);
            return true;
        }
    }
    catch (error) {
        await replyError(i, error);
        return true;
    }
    return false;
}
function deleteUserTierData(guildId, userId) {
    const gd = data.guilds[guildId];
    if (!gd || !(userId in gd.entries))
        return false;
    delete gd.entries[userId];
    save();
    return true;
}
function deleteGuildTierData(guildId) {
    let changed = false;
    if (guildId in data.guilds) {
        delete data.guilds[guildId];
        changed = true;
    }
    for (const [k, p] of Object.entries(data.panels)) {
        if (p.guildId === guildId) {
            delete data.panels[k];
            changed = true;
        }
    }
    if (changed)
        save();
    return changed;
}
