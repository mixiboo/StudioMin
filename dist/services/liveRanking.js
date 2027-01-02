"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REFRESH_MS = void 0;
exports.liveRanking = liveRanking;
exports.setLiveRanking = setLiveRanking;
exports.formatMinutes = formatMinutes;
exports.rankingEmbed = rankingEmbed;
exports.refreshRanking = refreshRanking;
exports.startLiveRanking = startLiveRanking;
const maintenance_1 = require("./maintenance");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const levels_1 = require("./levels");
const dashboardLink_1 = require("../utils/dashboardLink");
const file = () => node_path_1.default.resolve(process.env.LIVE_RANKING_FILE || 'data/live-ranking.json');
let data;
function load() {
    if (data)
        return data;
    const f = file();
    data = node_fs_1.default.existsSync(f) ? JSON.parse(node_fs_1.default.readFileSync(f, 'utf8')) : { guilds: {} };
    if (!data || typeof data.guilds !== 'object')
        throw new Error('실시간 랭킹 파일 형식이 잘못되었습니다.');
    return data;
}
function save() { const f = file(); node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true }); node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(load(), null, 2)); node_fs_1.default.renameSync(f + '.tmp', f); }
exports.REFRESH_MS = 5 * 60000;
function liveRanking(guildId) { return load().guilds[guildId]; }
function setLiveRanking(guildId, entry) {
    const d = load(), old = d.guilds[guildId];
    if (entry)
        d.guilds[guildId] = entry;
    else
        delete d.guilds[guildId];
    try {
        save();
    }
    catch (e) {
        if (old)
            d.guilds[guildId] = old;
        else
            delete d.guilds[guildId];
        throw e;
    }
}
function formatMinutes(min) {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h.toLocaleString('ko-KR')}시간 ${m}분` : `${h.toLocaleString('ko-KR')}시간`) : `${m}분`;
}
function rankingEmbed(guildId, guildName, now = Date.now()) {
    const medal = ['🥇', '🥈', '🥉'];
    const list = (rows, fmt) => rows.length ? rows.map((r, n) => `${medal[n] || `\`${n + 1}.\``} <@${r.id}> · **${fmt(r.value)}**`).join('\n') : '아직 기록이 없어요.';
    const t = (0, levels_1.guildTotals)(guildId);
    return new discord_js_1.EmbedBuilder().setColor(0x8B7CF8).setTitle(`📊 ${guildName} 실시간 랭킹`)
        .setDescription(`서버 전체 · 음성 **${formatMinutes(t.voiceMinutes)}** · 채팅 **${t.messages.toLocaleString('ko-KR')}회**`)
        .addFields({ name: '🎙️ 음성 채널 총 시간', value: list((0, levels_1.rankBy)(guildId, 'voiceMinutes'), formatMinutes), inline: false }, { name: '💬 채팅 총 횟수', value: list((0, levels_1.rankBy)(guildId, 'messages'), v => `${v.toLocaleString('ko-KR')}회`), inline: false }, { name: '🏆 레벨', value: list((0, levels_1.rankBy)(guildId, 'xp'), v => `레벨 ${(0, levels_1.levelInfo)(v).level} · ${v.toLocaleString('ko-KR')} XP`), inline: false })
        .setFooter({ text: '5분마다 자동으로 새로 고쳐져요 · 마지막 갱신' }).setTimestamp(now);
}
async function refreshRanking(client, guildId) {
    const entry = liveRanking(guildId);
    if (!entry)
        return;
    const guild = client.guilds.cache.get(guildId);
    const channel = await client.channels.fetch(entry.channelId).catch(() => null);
    if (!guild || !channel || (channel.type !== discord_js_1.ChannelType.GuildText && channel.type !== discord_js_1.ChannelType.GuildAnnouncement))
        return;
    const payload = { embeds: [rankingEmbed(guildId, guild.name)], components: (0, dashboardLink_1.withDashboard)([], 'ranking', guildId, '대시보드에서 전체 순위 보기', '🏆'), allowedMentions: { parse: [] } };
    if (entry.messageId) {
        const msg = await channel.messages.fetch(entry.messageId).catch((e) => e?.code === 10008 ? null : undefined);
        if (msg === undefined)
            return;
        if (msg && msg.author.id === client.user?.id) {
            await msg.edit(payload);
            return;
        }
    }
    const sent = await channel.send(payload);
    setLiveRanking(guildId, { channelId: channel.id, messageId: sent.id });
}
function startLiveRanking(client) {
    const tick = () => {
        for (const id of Object.keys(load().guilds)) {
            if ((0, maintenance_1.isFeatureBlocked)('member', 'levels', { guildId: id, part: 'ranking' }))
                continue;
            void refreshRanking(client, id).catch(() => console.error('실시간 랭킹 갱신 실패: 채널 권한을 확인해주세요.'));
        }
    };
    const timer = setInterval(tick, exports.REFRESH_MS);
    timer.unref();
    setTimeout(tick, 10000).unref();
    return timer;
}
(0, jsonStore_1.cleanOnLeave)(id => (0, jsonStore_1.dropKey)(load().guilds, id) && (save(), true));
