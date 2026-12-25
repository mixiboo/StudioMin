"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.momoSetupRecord = exports.channelName = exports.MOMO_CHANNELS = exports.RECRUIT_ROLE = exports.MOMO_CATEGORY = exports.MOMO_COLOR = void 0;
exports.momoSetupPlan = momoSetupPlan;
exports.planEmbed = planEmbed;
exports.applyMomoSetup = applyMomoSetup;
exports.resultText = resultText;
const botPerms_1 = require("../utils/botPerms");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("./serverDecor");
const gameRecruit_1 = require("./gameRecruit");
const gameTiers_1 = require("./gameTiers");
const liveRanking_1 = require("./liveRanking");
const updateNotice_1 = require("./updateNotice");
const ttsPanel_1 = require("./ttsPanel");
const levels_1 = require("./levels");
const petData_1 = require("./petData");
const petRun_1 = require("./petRun");
exports.MOMO_COLOR = 0xB9A3E3;
exports.MOMO_CATEGORY = '✦ ❤️ 민쭌봇 ✦';
const LEGACY_CATEGORIES = ['✦ ❤️ 모모 MOMO ✦'];
const LEGACY_CHANNELS = { tts: ['tts-모모'] };
exports.RECRUIT_ROLE = '🎮 게임모집';
exports.MOMO_CHANNELS = [
    { key: 'recruit', name: '게임모집', emoji: '👾', panel: '게임 모집 패널', topic: '버튼을 눌러 같이 게임할 사람을 불러요.', readOnly: true },
    { key: 'tier', name: '게임티어', emoji: '💙', panel: '게임 티어 패널', topic: '버튼으로 내 게임 티어를 등록하고 랭크를 봐요.', readOnly: true },
    { key: 'ranking', name: '실시간-랭킹', emoji: '🏅', panel: '실시간 랭킹 패널', topic: '음성 시간·채팅 횟수·레벨 랭킹이 5분마다 새로 고쳐져요.', readOnly: true },
    { key: 'update', name: '업데이트', emoji: '💙', panel: '업데이트 공지', topic: '민쭌봇의 새 기능 소식이 올라와요.', readOnly: true },
    { key: 'tts', name: 'tts-민쭌봇', emoji: '🟣', panel: 'TTS 패널', topic: '여기에 쓴 글을 민쭌봇이 음성 채널에서 읽어 줘요.', readOnly: false },
    { key: 'levelup', name: '레벨업', emoji: '✨', panel: '레벨업 알림', topic: '레벨이 오르면 여기에 축하 멘트가 올라와요.', readOnly: true },
    { key: 'pet', name: '펫-키우기', emoji: '🐾', panel: '펫 키우기 패널', topic: '대시보드에서 펫을 키우고, 여기서는 레이드와 대항전 소식을 봐요.', readOnly: true },
];
const channelName = (c) => `ʚ${c.emoji}ɞ${c.name}`;
exports.channelName = channelName;
const file = () => node_path_1.default.resolve(process.env.MOMO_SETUP_FILE || 'data/momo-setup.json');
function load() {
    try {
        const d = JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8'));
        if (d && typeof d === 'object')
            return d;
    }
    catch { }
    return {};
}
function save(d) {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file()), { recursive: true });
    node_fs_1.default.writeFileSync(file() + '.tmp', JSON.stringify(d, null, 2));
    node_fs_1.default.renameSync(file() + '.tmp', file());
}
const momoSetupRecord = (guildId) => load()[guildId];
exports.momoSetupRecord = momoSetupRecord;
const norm = (s) => (0, serverDecor_1.baseName)(s).toLowerCase().replace(/[\s\-_]+/g, '');
const findCategory = (guild) => [...guild.channels.cache.values()].find(c => c.type === discord_js_1.ChannelType.GuildCategory && [exports.MOMO_CATEGORY, ...LEGACY_CATEGORIES].some(n => norm(c.name) === norm(n)));
const findChannel = (guild, parentId, c) => parentId
    ? [...guild.channels.cache.values()].find(x => x.type === discord_js_1.ChannelType.GuildText && x.parentId === parentId && [c.name, ...(LEGACY_CHANNELS[c.key] ?? [])].some(n => norm(x.name) === norm(n)))
    : undefined;
const findRecruitRole = (guild) => [...guild.roles.cache.values()].find(r => !r.managed && r.id !== guild.id && norm(r.name) === norm(exports.RECRUIT_ROLE));
function momoSetupPlan(guild, recruitRoleId) {
    const cat = findCategory(guild);
    const role = recruitRoleId ? guild.roles.cache.get(recruitRoleId) : findRecruitRole(guild);
    return {
        category: { name: cat?.name ?? exports.MOMO_CATEGORY, existingId: cat?.id ?? null },
        channels: exports.MOMO_CHANNELS.map(c => {
            const found = findChannel(guild, cat?.id, c);
            return { key: c.key, name: found?.name ?? (0, exports.channelName)(c), panel: c.panel, topic: c.topic, readOnly: c.readOnly, existingId: found?.id ?? null };
        }),
        recruitRole: role ? { id: role.id, name: role.name, existing: true } : { id: null, name: exports.RECRUIT_ROLE, existing: false },
        done: !!(0, exports.momoSetupRecord)(guild.id),
    };
}
function planEmbed(plan) {
    const lines = plan.channels.map(c => `${c.existingId ? '♻️' : '➕'} **#${c.name}** → ${c.panel}`);
    return new discord_js_1.EmbedBuilder().setColor(exports.MOMO_COLOR).setTitle('✨ 민쭌봇 채널 세팅')
        .setDescription([
        `**${plan.category.name}** 카테고리${plan.category.existingId ? '(이미 있어요)' : ''} 안에 다음 채널이 생성돼요.`, '',
        ...lines, '',
        `🎮 게임 모집 패널은 **${plan.recruitRole.name}** 역할을 불러요.${plan.recruitRole.existing ? '' : ' (역할이 없어서 새로 만들어요)'}`,
        '🔒 게임모집·게임티어·랭킹·업데이트·레벨업·펫 채널은 멤버가 글을 못 쓰고 버튼만 눌러요.',
        '♻️ 표시는 이미 있는 채널이라 그대로 쓰고, 패널만 설치해요.',
    ].join('\n'))
        .setFooter({ text: '적용하기를 누르면 바로 만들어요. 대시보드 > 민쭌봇 채널 세팅에서도 할 수 있어요.' });
}
async function applyMomoSetup(client, guild, opts = {}, by) {
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels))
        throw new Error('봇에 채널 관리 권한이 필요해요.');
    const readOnly = opts.readOnly !== false;
    const all = load();
    const prev = all[guild.id];
    const results = [];
    let cat = findCategory(guild) ?? (prev?.categoryId ? guild.channels.cache.get(prev.categoryId) : undefined);
    if (!cat || cat.type !== discord_js_1.ChannelType.GuildCategory) {
        cat = await guild.channels.create({ name: exports.MOMO_CATEGORY, type: discord_js_1.ChannelType.GuildCategory, reason: '민쭌봇 채널 세팅' });
        results.push({ key: 'category', label: '카테고리', ok: true, note: `${cat.name} 카테고리를 만들었어요.`, channelId: cat.id });
    }
    else
        results.push({ key: 'category', label: '카테고리', ok: true, note: `${cat.name} 카테고리를 그대로 써요.`, channelId: cat.id });
    const rec = { at: Date.now(), by, categoryId: cat.id, channels: { ...prev?.channels }, messages: { ...prev?.messages } };
    const chans = {};
    for (const c of exports.MOMO_CHANNELS) {
        try {
            let ch = findChannel(guild, cat.id, c);
            const recorded = rec.channels[c.key] ? guild.channels.cache.get(rec.channels[c.key]) : undefined;
            if (!ch && recorded?.type === discord_js_1.ChannelType.GuildText && recorded.parentId === cat.id)
                ch = recorded;
            if (!ch) {
                const overwrites = [{ id: me.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.ReadMessageHistory] }];
                if (readOnly && c.readOnly)
                    overwrites.push({ id: guild.roles.everyone.id, deny: [discord_js_1.PermissionFlagsBits.SendMessages] });
                ch = await guild.channels.create({ name: (0, exports.channelName)(c), type: discord_js_1.ChannelType.GuildText, parent: cat.id, topic: c.topic, permissionOverwrites: overwrites, reason: '민쭌봇 채널 세팅' });
                if (rec.channels[c.key] !== ch.id)
                    delete rec.messages[c.key];
            }
            rec.channels[c.key] = ch.id;
            chans[c.key] = ch;
        }
        catch (e) {
            results.push({ key: c.key, label: (0, exports.channelName)(c), ok: false, note: `채널을 만들지 못했어요: ${(0, botPerms_1.whyFailed)(e)}` });
        }
    }
    const existsMsg = async (ch, id) => !!id && !!(await ch.messages.fetch(id).catch(() => null));
    const steps = {
        recruit: async (ch) => {
            let role = opts.recruitRoleId ? guild.roles.cache.get(opts.recruitRoleId) : findRecruitRole(guild);
            if (!role) {
                if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
                    throw new Error('게임 모집 역할을 만들려면 봇에 역할 관리 권한이 필요해요.');
                role = await guild.roles.create({ name: exports.RECRUIT_ROLE, mentionable: true, colors: { primaryColor: exports.MOMO_COLOR }, reason: '민쭌봇 채널 세팅: 게임 모집 알림 역할' });
                results.push({ key: 'role', label: '역할', ok: true, note: `${role.name} 역할을 만들었어요. 알림을 받고 싶은 멤버에게 주세요.` });
            }
            await (0, gameRecruit_1.assertCanPing)(guild, role.id);
            if (await existsMsg(ch, rec.messages.recruit))
                return '패널이 이미 있어요.';
            const m = await ch.send((0, gameRecruit_1.panelMessage)(role.id));
            rec.messages.recruit = m.id;
            return `게임 모집 패널을 올렸어요. (<@&${role.id}> 역할을 불러요)`;
        },
        tier: async (ch) => {
            if (await existsMsg(ch, rec.messages.tier))
                return '패널이 이미 있어요.';
            const key = (0, gameTiers_1.panelGameKey)(guild.id);
            const m = await ch.send((0, gameTiers_1.panelMessage)(guild.id, key, guild));
            (0, gameTiers_1.rememberPanel)(m.id, { guildId: guild.id, channelId: ch.id, game: key });
            rec.messages.tier = m.id;
            return '게임 티어 패널을 올렸어요.';
        },
        ranking: async (ch) => {
            const old = (0, liveRanking_1.liveRanking)(guild.id);
            (0, liveRanking_1.setLiveRanking)(guild.id, { channelId: ch.id, messageId: old?.channelId === ch.id ? old.messageId : undefined });
            await (0, liveRanking_1.refreshRanking)(client, guild.id);
            return '실시간 랭킹을 띄웠어요. 5분마다 새로 고쳐져요.';
        },
        update: async (ch) => {
            const already = (0, updateNotice_1.updateNotice)(guild.id).enabled && (0, updateNotice_1.updateNotice)(guild.id).channelId === ch.id;
            (0, updateNotice_1.setUpdateNotice)(guild.id, { channelId: ch.id, enabled: true });
            if (already && rec.messages.update)
                return '업데이트 공지가 이미 이 채널로 정해져 있어요.';
            const e = await (0, updateNotice_1.postUpdateNow)(client, guild);
            rec.messages.update = e.id;
            return `업데이트 공지 채널로 정하고 최근 소식 "${e.title}"을 올렸어요.`;
        },
        tts: async (ch) => { await (0, ttsPanel_1.configurePanel)(guild, ch); return 'TTS 전용 채널로 정하고 패널을 올렸어요. 여기에 쓰면 자동으로 읽어요.'; },
        levelup: async (ch) => {
            (0, levels_1.setLevelSettings)(guild.id, { announceChannelId: ch.id });
            if (!(await existsMsg(ch, rec.messages.levelup))) {
                const m = await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.MOMO_COLOR).setTitle('✨ 레벨업 알림')
                            .setDescription('채팅하거나 음성 채널에서 함께 놀면 경험치가 쌓여요.\n레벨이 오르면 이 채널에 축하 멘트가 올라와요! 🎉\n\n내 레벨은 `/레벨`, 순위는 `/순위`로 볼 수 있어요.')] });
                rec.messages.levelup = m.id;
            }
            return '레벨업 알림 채널로 정했어요.';
        },
        pet: async (ch) => {
            const cur = (0, petData_1.petSettings)(guild.id).channelId;
            if (cur && cur !== ch.id && guild.channels.cache.has(cur))
                return `펫 패널은 이미 <#${cur}> 채널에 있어서 그대로 뒀어요. 옮기려면 /펫관리 패널 을 써 주세요.`;
            if (cur === ch.id && await existsMsg(ch, (0, petData_1.peekPets)(guild.id).panelId ?? undefined))
                return '패널이 이미 있어요.';
            await (0, petRun_1.setPetChannel)(guild, ch);
            return '펫 키우기 패널을 올렸어요. 레이드 소식도 여기에 올라와요.';
        },
    };
    for (const c of exports.MOMO_CHANNELS) {
        const ch = chans[c.key];
        if (!ch)
            continue;
        try {
            results.push({ key: c.key, label: ch.name, ok: true, note: await steps[c.key](ch), channelId: ch.id });
        }
        catch (e) {
            results.push({ key: c.key, label: ch.name, ok: false, note: (0, botPerms_1.whyFailed)(e), channelId: ch.id });
        }
    }
    all[guild.id] = rec;
    save(all);
    return { categoryId: cat.id, results, ok: results.every(r => r.ok) };
}
function resultText(r) {
    return r.results.map(x => `${x.ok ? '✅' : '⚠️'} ${x.channelId && x.key !== 'category' ? `<#${x.channelId}>` : x.label} ${x.note}`).join('\n');
}
(0, jsonStore_1.cleanOnLeave)(id => { const d = load(); return (0, jsonStore_1.dropKey)(d, id) && (save(d), true); });
