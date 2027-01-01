"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyFailed = exports.DEFAULT_MESSAGE = exports.DEFAULT_TITLE = exports.VERIFY_MODES = void 0;
exports.verifySettings = verifySettings;
exports.setVerify = setVerify;
exports.ensureVerifySetup = ensureVerifySetup;
exports.verifyPanel = verifyPanel;
exports.postVerifyPanel = postVerifyPanel;
exports.makeQuestion = makeQuestion;
exports.accountTooNew = accountTooNew;
exports.grantVerified = grantVerified;
exports.setVerifyQuiz = setVerifyQuiz;
exports.handleVerifyInteraction = handleVerifyInteraction;
exports.handleVerifyJoin = handleVerifyJoin;
const settingWatch_1 = require("../utils/settingWatch");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = require("node:crypto");
const discord_js_1 = require("discord.js");
const serverLog_1 = require("./serverLog");
const bots_1 = require("../bots");
const joinRoles_1 = require("./joinRoles");
exports.VERIFY_MODES = { button: '버튼 누르기', math: '계산 문제 풀기' };
const file = node_path_1.default.resolve(process.env.VERIFY_FILE || 'data/verification.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('입장 인증 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
exports.DEFAULT_TITLE = '✅ 서버 입장 인증';
exports.DEFAULT_MESSAGE = '아래 버튼을 눌러 사람인지 확인해 주세요. 인증하면 서버의 다른 채널이 열려요.';
function verifySettings(guildId) {
    return { enabled: false, mode: 'button', minAccountDays: 0, title: exports.DEFAULT_TITLE, message: exports.DEFAULT_MESSAGE, passed: 0, failed: 0, ...data.guilds[guildId] };
}
function setVerify(guildId, patch) {
    const next = { ...verifySettings(guildId), ...patch };
    if (!['button', 'math'].includes(next.mode))
        throw new Error('인증 방식을 골라주세요.');
    if (!Number.isInteger(next.minAccountDays) || next.minAccountDays < 0 || next.minAccountDays > 365)
        throw new Error('최소 계정 나이는 0~365일로 입력해주세요.');
    if (!next.title.trim() || next.title.length > 200)
        throw new Error('제목은 1~200자로 입력해주세요.');
    if (!next.message.trim() || next.message.length > 2000)
        throw new Error('안내 문구는 1~2000자로 입력해주세요.');
    if (next.enabled && (!next.channelId || !next.roleId))
        throw new Error('인증 채널과 인증 역할을 먼저 정해주세요.');
    if (next.roleId && next.roleId === next.unverifiedRoleId)
        throw new Error('인증 역할과 미인증 역할은 서로 달라야 해요.');
    const old = data.guilds[guildId];
    const before = verifySettings(guildId);
    data.guilds[guildId] = next;
    try {
        save();
    }
    catch (e) {
        data.guilds[guildId] = old;
        throw e;
    }
    (0, settingWatch_1.settingChanged)('verify', guildId, before, next);
    return next;
}
function bump(guildId, key) {
    const s = verifySettings(guildId);
    data.guilds[guildId] = { ...s, [key]: s[key] + 1 };
    try {
        save();
    }
    catch { }
}
async function ensureVerifySetup(guild, opts) {
    let roleId = opts.roleId, channelId = opts.channelId;
    const made = [];
    if (!roleId) {
        const existing = guild.roles.cache.find(r => r.name === '인증 완료');
        const role = existing ?? await guild.roles.create({ name: '인증 완료', reason: '입장 인증 역할 자동 생성' });
        roleId = role.id;
        if (!existing)
            made.push('역할 @인증 완료');
    }
    if (!channelId) {
        const existing = guild.channels.cache.find(c => c.type === discord_js_1.ChannelType.GuildText && c.name.includes('인증'));
        const ch = existing ?? await guild.channels.create({
            name: '✅인증', type: discord_js_1.ChannelType.GuildText, position: 0, reason: '입장 인증 채널 자동 생성',
            permissionOverwrites: [
                { id: guild.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.ReadMessageHistory], deny: [discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.AddReactions, discord_js_1.PermissionFlagsBits.CreatePublicThreads] },
                { id: roleId, deny: [discord_js_1.PermissionFlagsBits.ViewChannel] },
            ],
        });
        channelId = ch.id;
        if (!existing)
            made.push('채널 #✅인증');
    }
    return { roleId, channelId, made };
}
function verifyPanel(s) {
    const embed = new discord_js_1.EmbedBuilder().setColor(0x57F287).setTitle(s.title).setDescription(s.message)
        .setFooter({ text: s.mode === 'math' ? '버튼을 누르면 간단한 계산 문제가 나와요.' : '버튼 한 번이면 끝나요.' });
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('verify:start').setStyle(discord_js_1.ButtonStyle.Success).setLabel('인증하기').setEmoji('✅'));
    return { embeds: [embed], components: [row] };
}
async function postVerifyPanel(guild) {
    const s = verifySettings(guild.id);
    if (!s.channelId || !s.roleId)
        throw new Error('인증 채널과 인증 역할을 먼저 정해주세요.');
    const bot = (0, bots_1.botFor)('manager', guild.id);
    const ch = await bot.channels.fetch(s.channelId).catch(() => null);
    if (!ch || !ch.isTextBased() || !('send' in ch))
        throw new Error('인증 채널을 찾지 못했어요.');
    if (s.panelMessageId && s.panelChannelId) {
        const old = await bot.channels.fetch(s.panelChannelId).catch(() => null);
        await old?.messages?.delete(s.panelMessageId).catch(() => { });
    }
    const msg = await ch.send(verifyPanel(s)).catch(() => { throw new Error('인증 채널에 글을 올리지 못했어요. 봇의 보기·메시지 보내기·임베드 권한을 확인해주세요.'); });
    setVerify(guild.id, { panelMessageId: msg.id, panelChannelId: ch.id });
    return msg.id;
}
const pending = new Map();
const fails = new Map();
function makeQuestion() {
    const a = (0, node_crypto_1.randomInt)(2, 20), b = (0, node_crypto_1.randomInt)(2, 20), plus = (0, node_crypto_1.randomInt)(0, 2) === 0;
    const [x, y] = plus ? [a, b] : [Math.max(a, b), Math.min(a, b)];
    return { text: `${x} ${plus ? '+' : '-'} ${y}`, answer: plus ? x + y : x - y };
}
function accountTooNew(createdAt, days, now = Date.now()) {
    return days > 0 && now - createdAt < days * 86400000;
}
async function grantVerified(member) {
    const s = verifySettings(member.guild.id);
    if (!s.roleId)
        return '인증 역할이 정해지지 않았어요. 관리자에게 알려 주세요.';
    const role = member.guild.roles.cache.get(s.roleId);
    if (!role)
        return '인증 역할을 찾지 못했어요. 관리자에게 알려 주세요.';
    if (member.roles.cache.has(role.id))
        return '이미 인증했어요.';
    try {
        await member.roles.add(role, '입장 인증 통과');
        if (s.unverifiedRoleId && member.roles.cache.has(s.unverifiedRoleId))
            await member.roles.remove(s.unverifiedRoleId, '입장 인증 통과').catch(() => { });
    }
    catch {
        return '역할을 주지 못했어요. 봇 역할이 인증 역할보다 위에 있는지 관리자에게 알려 주세요.';
    }
    bump(member.guild.id, 'passed');
    await (0, joinRoles_1.handleJoinVerified)(member).catch(() => console.error('인증 뒤 역할 주기 실패'));
    return undefined;
}
let quiz = () => null;
function setVerifyQuiz(fn) { quiz = fn; }
const verifyFailed = (member, why) => fail(member, why);
exports.verifyFailed = verifyFailed;
async function fail(member, why) {
    bump(member.guild.id, 'failed');
    await (0, serverLog_1.logWarning)(member.guild, '🚫 입장 인증 실패', [
        { name: '멤버', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '이유', value: why, inline: true },
    ]).catch(() => { });
}
async function handleVerifyInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('verify:'))
        return false;
    if (!i.inCachedGuild() || !i.isRepliable())
        return true;
    const s = verifySettings(i.guildId), key = `${i.guildId}:${i.user.id}`, now = Date.now();
    const say = (content) => i.reply({ content, ephemeral: true });
    if (!s.enabled)
        return void await say('지금은 입장 인증을 쓰지 않아요.'), true;
    const lock = fails.get(key);
    if (lock && lock.n >= 3 && lock.until > now)
        return void await say(`너무 많이 틀렸어요. <t:${Math.ceil(lock.until / 1000)}:R>에 다시 해 주세요.`), true;
    const member = i.member;
    if (i.isButton() && i.customId === 'verify:start') {
        if (s.roleId && member.roles.cache.has(s.roleId))
            return void await say('이미 인증했어요. 🎉'), true;
        if (accountTooNew(i.user.createdTimestamp, s.minAccountDays, now)) {
            await fail(member, `계정 나이 ${Math.floor((now - i.user.createdTimestamp) / 86400000)}일 (최소 ${s.minAccountDays}일)`);
            return void await say(`디스코드 계정이 만들어진 지 ${s.minAccountDays}일이 지나야 인증할 수 있어요. 나중에 다시 해 주세요.`), true;
        }
        let first;
        try {
            first = quiz(i.guildId, i.user.id);
        }
        catch (e) {
            return void await say(e.message), true;
        }
        if (first)
            return void await i.reply({ ...first, ephemeral: true }), true;
        if (s.mode === 'math') {
            const q = makeQuestion();
            pending.set(key, { answer: q.answer, until: now + 5 * 60000 });
            if (pending.size > 2000)
                for (const [k, v] of pending)
                    if (v.until < now)
                        pending.delete(k);
            const modal = new discord_js_1.ModalBuilder().setCustomId('verify:answer').setTitle('입장 인증 문제').addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('answer').setLabel(`${q.text} = ?`).setStyle(discord_js_1.TextInputStyle.Short).setMaxLength(4).setRequired(true).setPlaceholder('숫자만 적어 주세요')));
            await i.showModal(modal);
            return true;
        }
        const err = await grantVerified(member);
        return void await say(err ?? '✅ 인증되었어요! 이제 서버를 둘러볼 수 있어요.'), true;
    }
    if (i.isModalSubmit() && i.customId === 'verify:answer') {
        const p = pending.get(key);
        if (!p || p.until < now)
            return void await say('문제 시간이 지났어요. 인증하기 버튼을 다시 눌러 주세요.'), true;
        const got = Number(i.fields.getTextInputValue('answer').trim());
        if (got !== p.answer) {
            pending.delete(key);
            const f = lock && lock.until > now ? { n: lock.n + 1, until: lock.until } : { n: 1, until: now + 10 * 60000 };
            fails.set(key, f);
            await fail(member, `계산 문제 오답 (${f.n}번째)`);
            return void await say(f.n >= 3 ? '세 번 틀려서 10분 동안 인증할 수 없어요.' : `틀렸어요. 인증하기 버튼을 다시 눌러 주세요. (${f.n}/3)`), true;
        }
        pending.delete(key);
        fails.delete(key);
        const err = await grantVerified(member);
        return void await say(err ?? '✅ 정답이에요! 인증되었어요.'), true;
    }
    return true;
}
async function handleVerifyJoin(member) {
    const s = verifySettings(member.guild.id);
    if (!s.enabled || !s.unverifiedRoleId || member.user.bot)
        return;
    await member.roles.add(s.unverifiedRoleId, '입장 인증 대기').catch(() => { });
}
(0, jsonStore_1.cleanOnLeave)(id => (0, jsonStore_1.dropKey)(data.guilds, id) && (save(), true));
