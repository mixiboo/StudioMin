"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.raidPerms = exports.raidHistory = exports.raidLock = exports.raidSettings = exports.NEWCOMER_LABELS = void 0;
exports.setRaidSettings = setRaidSettings;
exports.saveRaidSettings = saveRaidSettings;
exports.trackJoin = trackJoin;
exports.lockGuild = lockGuild;
exports.unlockGuild = unlockGuild;
exports.handleRaidJoin = handleRaidJoin;
exports.runRaidTimers = runRaidTimers;
exports.startRaidGuard = startRaidGuard;
exports.handleRaidInteraction = handleRaidInteraction;
const settingWatch_1 = require("../utils/settingWatch");
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const jsonStore_1 = require("../utils/jsonStore");
const dashboardLink_1 = require("../utils/dashboardLink");
const opsShared_1 = require("./opsShared");
exports.NEWCOMER_LABELS = { none: '그대로 두기', timeout: '1시간 타임아웃', kick: '추방' };
const store = (0, jsonStore_1.guildStore)('RAID_FILE', 'data/raid-guard.json', () => ({ settings: {}, history: [] }));
const raidSettings = (guildId) => ({ enabled: false, joinCount: 10, seconds: 30, lockMinutes: 15, pauseInvites: true, raiseVerification: true, newcomers: 'none', newAccountDays: 0, ...store.get(guildId).settings });
exports.raidSettings = raidSettings;
const raidLock = (guildId) => store.get(guildId).lock;
exports.raidLock = raidLock;
const raidHistory = (guildId) => [...store.get(guildId).history].reverse();
exports.raidHistory = raidHistory;
function setRaidSettings(guildId, patch) {
    const n = { ...(0, exports.raidSettings)(guildId), ...patch };
    const int = (v, lo, hi, what) => { if (!Number.isInteger(v) || v < lo || v > hi)
        throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); };
    int(n.joinCount, 3, 100, '가입 인원');
    int(n.seconds, 5, 600, '시간(초)');
    int(n.lockMinutes, 1, 1440, '잠금 시간(분)');
    int(n.newAccountDays, 0, 365, '새 계정 기준(일)');
    if (!Object.keys(exports.NEWCOMER_LABELS).includes(n.newcomers))
        throw new Error('몰려온 멤버를 어떻게 할지 골라주세요.');
    if (n.enabled && !n.pauseInvites && !n.raiseVerification && n.newcomers === 'none')
        throw new Error('초대 멈추기, 보안 수준 올리기, 몰려온 멤버 처리 중 하나는 켜 주세요.');
    const before = (0, exports.raidSettings)(guildId);
    store.update(guildId, d => { d.settings = n; });
    (0, settingWatch_1.settingChanged)('raid', guildId, before, n);
    return n;
}
async function saveRaidSettings(guild, patch) {
    let made = false;
    const n = { ...(0, exports.raidSettings)(guild.id), ...patch };
    if (n.enabled && !(0, opsShared_1.textChannelOf)(guild, n.channelId)) {
        const r = await (0, opsShared_1.ensureStaffChannel)(guild, '🛡️보안알림', '레이드 방어 알림이 올라와요.', 'safety');
        n.channelId = r.id;
        made = r.made;
    }
    return { settings: setRaidSettings(guild.id, n), made };
}
const recent = new Map();
function trackJoin(guildId, userId, now = Date.now()) {
    const s = (0, exports.raidSettings)(guildId);
    const list = (recent.get(guildId) || []).filter(x => x.at > now - s.seconds * 1000 && x.id !== userId);
    list.push({ id: userId, at: now });
    recent.set(guildId, list);
    return list.length >= s.joinCount ? list.map(x => x.id) : null;
}
async function handleNewcomer(guild, m, s) {
    if (s.newcomers === 'none' || m.user.bot)
        return 'skip';
    if (s.newAccountDays > 0 && Date.now() - m.user.createdTimestamp > s.newAccountDays * 86400000)
        return 'skip';
    try {
        if (s.newcomers === 'kick')
            await m.kick('레이드 방어');
        else
            await m.timeout(3600000, '레이드 방어');
        return 'ok';
    }
    catch {
        return 'fail';
    }
}
const working = new Set();
async function lockGuild(guild, by, joinIds = [], minutes) {
    guild = (0, opsShared_1.managerGuild)(guild);
    if ((0, exports.raidLock)(guild.id) || working.has(guild.id))
        throw new Error('이미 잠겨 있어요.');
    working.add(guild.id);
    try {
        const s = (0, exports.raidSettings)(guild.id), now = Date.now(), mins = minutes ?? s.lockMinutes;
        if (!Number.isInteger(mins) || mins < 1 || mins > 1440)
            throw new Error('잠금 시간은 1~1440분으로 입력해주세요.');
        const pause = s.pauseInvites || (by !== 'auto' && !s.raiseVerification);
        const lock = { at: now, until: now + mins * 60000, by, joins: joinIds.length, handled: 0, failed: 0, invitesPaused: false, problems: [] };
        const alreadyPaused = guild.features.includes('INVITES_DISABLED');
        const oldLevel = guild.verificationLevel;
        if (pause && !alreadyPaused)
            lock.invitesPaused = true;
        if (s.raiseVerification && oldLevel < discord_js_1.GuildVerificationLevel.High)
            lock.oldVerification = oldLevel;
        store.update(guild.id, d => { d.lock = { ...lock }; });
        if (lock.invitesPaused)
            await guild.disableInvites(true).catch(() => { lock.invitesPaused = false; lock.problems.push('초대를 멈추지 못했어요(서버 관리 권한 필요).'); });
        if (lock.oldVerification !== undefined)
            await guild.setVerificationLevel(discord_js_1.GuildVerificationLevel.High, '레이드 방어').catch(() => { delete lock.oldVerification; lock.problems.push('보안 수준을 올리지 못했어요(서버 관리 권한 필요).'); });
        for (const id of joinIds) {
            const m = guild.members.cache.get(id);
            if (!m)
                continue;
            const r = await handleNewcomer(guild, m, s);
            if (r === 'ok')
                lock.handled++;
            else if (r === 'fail')
                lock.failed++;
        }
        if (lock.failed)
            lock.problems.push(`몰려온 멤버 ${lock.failed}명을 처리하지 못했어요. 봇 권한과 역할 순서를 확인해주세요.`);
        store.update(guild.id, d => { if (d.lock)
            d.lock = { ...lock, joins: d.lock.joins, handled: d.lock.handled + lock.handled, failed: d.lock.failed + lock.failed, until: Math.max(d.lock.until, lock.until) }; });
        recent.delete(guild.id);
        await announceLock(guild);
        await (0, opsShared_1.logOps)(guild, 'opsRaid', '🛡️ 서버 잠금', [{ name: '이유', value: by === 'auto' ? `${s.seconds}초 안에 ${joinIds.length}명 가입` : `<@${by}> 님이 직접 잠금`, inline: true }, { name: '풀리는 시각', value: `<t:${Math.floor(lock.until / 1000)}:R>`, inline: true }]);
        return (0, exports.raidLock)(guild.id) ?? lock;
    }
    finally {
        working.delete(guild.id);
    }
}
async function announceLock(guild) {
    const s = (0, exports.raidSettings)(guild.id), l = (0, exports.raidLock)(guild.id), ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!l || !ch)
        return;
    const done = [l.invitesPaused && '초대 링크를 멈췄어요', l.oldVerification !== undefined && '서버 보안 수준을 높음으로 올렸어요', l.handled && `몰려온 멤버 ${l.handled}명을 ${exports.NEWCOMER_LABELS[s.newcomers]} 처리했어요`].filter(Boolean);
    const e = new discord_js_1.EmbedBuilder().setColor(0xF29A9A).setTitle('🛡️ 레이드 방어: 서버를 잠갔어요')
        .setDescription((l.by === 'auto' ? `${s.seconds}초 안에 **${l.joins}명**이 가입했어요.` : `<@${l.by}> 님이 직접 잠갔어요.`) + `\n${done.map(x => `• ${x}`).join('\n') || '• 바꾼 설정이 없어요(이미 잠긴 설정이었어요)'}${l.problems.length ? `\n⚠️ ${l.problems.join('\n⚠️ ')}` : ''}\n<t:${Math.floor(l.until / 1000)}:R>에 자동으로 풀려요.`).setTimestamp(l.at);
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('raid:unlock').setLabel('지금 풀기').setStyle(discord_js_1.ButtonStyle.Success));
    await ch.send({ embeds: [e], components: (0, dashboardLink_1.withDashboard)([row], 'raid', guild.id), ...(s.pingRoleId ? { content: `<@&${s.pingRoleId}>`, allowedMentions: { roles: [s.pingRoleId] } } : {}) }).catch(() => console.error('레이드 알림 전송 실패'));
}
async function unlockGuild(guild, by) {
    guild = (0, opsShared_1.managerGuild)(guild);
    if (working.has(guild.id))
        throw new Error('지금 잠그거나 푸는 중이에요. 잠시 뒤 다시 해 주세요.');
    const l = (0, exports.raidLock)(guild.id);
    if (!l)
        throw new Error('잠겨 있지 않아요.');
    working.add(guild.id);
    try {
        try {
            if (l.invitesPaused && guild.features.includes('INVITES_DISABLED'))
                await guild.disableInvites(false);
            if (l.oldVerification !== undefined && guild.verificationLevel === discord_js_1.GuildVerificationLevel.High)
                await guild.setVerificationLevel(l.oldVerification, '레이드 방어 해제');
        }
        catch {
            throw new Error('서버 설정을 되돌리지 못했어요. 봇의 서버 관리 권한을 확인해주세요.');
        }
        store.update(guild.id, d => { delete d.lock; d.history.push({ at: l.at, endedAt: Date.now(), by: l.by, endedBy: by, joins: l.joins, handled: l.handled }); d.history = d.history.slice(-20); });
        recent.delete(guild.id);
        await (0, opsShared_1.textChannelOf)(guild, (0, exports.raidSettings)(guild.id).channelId)?.send({ content: `🔓 서버 잠금을 풀었어요. (${by === 'auto' ? '시간이 지나 자동으로' : `<@${by}>`})`, allowedMentions: { parse: [] } }).catch(() => { });
        await (0, opsShared_1.logOps)(guild, 'opsRaid', '🔓 서버 잠금 해제', [{ name: '방법', value: by === 'auto' ? '시간이 지나 자동 해제' : `<@${by}>`, inline: true }]);
    }
    finally {
        working.delete(guild.id);
    }
}
async function handleRaidJoin(member) {
    const guild = member.guild, s = (0, exports.raidSettings)(guild.id);
    if (member.user.bot)
        return;
    if ((0, exports.raidLock)(guild.id)) {
        const auto = (0, exports.raidLock)(guild.id).by === 'auto';
        const r = auto ? await handleNewcomer(guild, member, s) : 'skip';
        store.update(guild.id, d => { if (!d.lock)
            return; d.lock.joins++; if (r === 'ok')
            d.lock.handled++;
        else if (r === 'fail')
            d.lock.failed++; if (auto)
            d.lock.until = Math.max(d.lock.until, Date.now() + s.lockMinutes * 60000); });
        return;
    }
    if (!s.enabled)
        return;
    const ids = trackJoin(guild.id, member.id);
    if (ids && !working.has(guild.id))
        await lockGuild(guild, 'auto', ids);
}
async function runRaidTimers(client, now = Date.now()) {
    for (const id of store.ids()) {
        const l = (0, exports.raidLock)(id);
        if (!l || l.until > now)
            continue;
        const guild = (0, bots_1.guildFor)('manager', id, client);
        if (guild)
            await unlockGuild(guild, 'auto').catch(e => console.error('레이드 잠금 자동 해제 실패:', e.message));
    }
}
function startRaidGuard(client) {
    const t = setInterval(() => { void runRaidTimers(client); }, 30000);
    t.unref();
}
async function handleRaidInteraction(i) {
    if (!i.isButton() || i.customId !== 'raid:unlock')
        return false;
    if (!i.inCachedGuild())
        return true;
    await i.deferReply({ ephemeral: true });
    try {
        if (!(0, opsShared_1.isStaff)(i.member, 'safety'))
            throw new Error('레이드 방어를 맡은 사람이나 매니저 이상만 잠금을 풀 수 있어요.');
        await unlockGuild(i.guild, i.user.id);
        await i.editReply('🔓 잠금을 풀었어요.');
    }
    catch (e) {
        await i.editReply((0, botPerms_1.whyFailed)(e, '잠금을 풀지 못했어요.'));
    }
    return true;
}
const raidPerms = (guild) => ({ manageGuild: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild), moderate: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ModerateMembers), kick: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.KickMembers) });
exports.raidPerms = raidPerms;
