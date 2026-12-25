"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tempRoles = exports.roleRules = exports.YEAR = exports.TEMP_MAX = exports.RULE_MAX = void 0;
exports.addRule = addRule;
exports.removeRule = removeRule;
exports.toggleRule = toggleRule;
exports.meetsRule = meetsRule;
exports.ruleText = ruleText;
exports.previewRule = previewRule;
exports.giveTempRole = giveTempRole;
exports.endTempRole = endTempRole;
exports.expireTempRoles = expireTempRoles;
exports.runRules = runRules;
exports.startAutoRoles = startAutoRoles;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const jsonStore_1 = require("../utils/jsonStore");
const maintenance_1 = require("./maintenance");
const levels_1 = require("./levels");
const opsShared_1 = require("./opsShared");
const store = (0, jsonStore_1.guildStore)('AUTO_ROLES_FILE', 'data/auto-roles.json', () => ({ rules: [], temps: [] }));
exports.RULE_MAX = 20, exports.TEMP_MAX = 500, exports.YEAR = 366 * 86400000;
const roleRules = (guildId) => store.get(guildId).rules;
exports.roleRules = roleRules;
const tempRoles = (guildId) => [...store.get(guildId).temps].sort((a, b) => a.until - b.until);
exports.tempRoles = tempRoles;
function parseRule(guild, input, actor) {
    const r = {
        roleId: (0, opsShared_1.checkRole)(guild, input.roleId, actor, true).id,
        minDays: (0, opsShared_1.intIn)(input.minDays ?? 0, 0, 3650, '서버에 있은 날'), minMessages: (0, opsShared_1.intIn)(input.minMessages ?? 0, 0, 1000000, '채팅 횟수'),
        minVoiceMinutes: (0, opsShared_1.intIn)(input.minVoiceMinutes ?? 0, 0, 1000000, '음성 시간(분)'), minLevel: (0, opsShared_1.intIn)(input.minLevel ?? 0, 0, 1000, '레벨'), keepDays: (0, opsShared_1.intIn)(input.keepDays ?? 0, 0, 365, '유지 기간(일)'),
    };
    if (!r.minDays && !r.minMessages && !r.minVoiceMinutes && !r.minLevel)
        throw new Error('조건을 하나 이상 넣어주세요.');
    return r;
}
function addRule(guild, input, actor) {
    const rule = { id: (0, jsonStore_1.shortId)(), enabled: true, granted: {}, ...parseRule(guild, input, actor) };
    store.update(guild.id, d => {
        if (d.rules.length >= exports.RULE_MAX)
            throw new Error(`자동 역할은 ${exports.RULE_MAX}개까지 만들 수 있어요.`);
        if (d.rules.some(r => r.roleId === rule.roleId))
            throw new Error('그 역할은 이미 자동 역할에 있어요. 지운 뒤 다시 만들어 주세요.');
        d.rules.push(rule);
    });
    return rule;
}
function removeRule(guildId, id) { store.update(guildId, d => { const n = d.rules.findIndex(r => r.id === id); if (n < 0)
    throw new Error('자동 역할을 찾지 못했어요.'); d.rules.splice(n, 1); }); }
function toggleRule(guildId, id, on) { store.update(guildId, d => { const r = d.rules.find(x => x.id === id); if (!r)
    throw new Error('자동 역할을 찾지 못했어요.'); r.enabled = on; }); }
function meetsRule(r, s, now = Date.now()) {
    if (r.minDays && (!s.joinedAt || now - s.joinedAt < r.minDays * 86400000))
        return false;
    return s.messages >= r.minMessages && s.voiceMinutes >= r.minVoiceMinutes && s.level >= r.minLevel;
}
function ruleText(r) {
    return [r.minDays && `서버에 ${r.minDays}일 이상`, r.minMessages && `채팅 ${r.minMessages}회 이상`, r.minVoiceMinutes && `음성 ${r.minVoiceMinutes}분 이상`, r.minLevel && `레벨 ${r.minLevel} 이상`].filter(Boolean).join(' · ') + (r.keepDays ? ` → ${r.keepDays}일 동안` : '');
}
const alreadyGiven = (r, m) => { const at = r.granted[m.id]; return !!at && !(m.joinedTimestamp && m.joinedTimestamp > at); };
const eligible = (r, m, now) => !m.user.bot && !m.roles.cache.has(r.roleId) && meetsRule(r, { joinedAt: m.joinedTimestamp, ...(0, levels_1.userStats)(m.guild.id, m.id) }, now);
async function allMembers(guild) {
    if (guild.members.cache.size < guild.memberCount)
        await guild.members.fetch().catch(() => null);
    return guild.members.cache;
}
async function previewRule(guild, input, actor) {
    const rule = parseRule(guild, input, actor), now = Date.now();
    const hit = [...(await allMembers(guild)).values()].filter(m => eligible(rule, m, now));
    return { count: hit.length, names: hit.slice(0, 8).map(m => m.displayName), text: ruleText(rule) };
}
async function giveTempRole(guild, userId, roleId, durationMs, actor, now = Date.now()) {
    const role = (0, opsShared_1.checkRole)(guild, roleId, actor);
    if (!Number.isFinite(durationMs) || durationMs < 60000 || durationMs > exports.YEAR)
        throw new Error('기간은 1분~1년으로 입력해주세요. 예: 7일, 12시간');
    const m = await guild.members.fetch(userId).catch(() => null);
    if (!m)
        throw new Error('서버에 없는 멤버예요.');
    if (m.user.bot)
        throw new Error('봇에게는 줄 수 없어요.');
    const had = m.roles.cache.has(role.id);
    const temp = { id: (0, jsonStore_1.shortId)(), userId, roleId: role.id, until: now + Math.round(durationMs), by: actor.id, at: now };
    const old = store.get(guild.id).temps.find(t => t.userId === userId && t.roleId === role.id);
    putTemp(guild.id, temp);
    if (!had) {
        try {
            await m.roles.add(role, `기간제 역할 (${actor.id})`);
        }
        catch {
            store.update(guild.id, d => { d.temps = d.temps.filter(t => t.id !== temp.id); if (old)
                d.temps.push(old); });
            throw new Error('역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.');
        }
    }
    await (0, opsShared_1.logOps)(guild, 'opsRole', '⏱️ 기간제 역할', [{ name: '대상', value: `<@${userId}>`, inline: true }, { name: '역할', value: `<@&${role.id}>`, inline: true }, { name: '끝나는 시각', value: `<t:${Math.floor(temp.until / 1000)}:f>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
    return { temp, had };
}
function putTemp(guildId, temp) {
    store.update(guildId, d => {
        d.temps = d.temps.filter(t => !(t.userId === temp.userId && t.roleId === temp.roleId));
        if (d.temps.length >= exports.TEMP_MAX)
            throw new Error(`기간제 역할은 서버마다 ${exports.TEMP_MAX}개까지 둘 수 있어요.`);
        d.temps.push(temp);
    });
}
async function endTempRole(guild, id, takeRole, actor) {
    const t = store.get(guild.id).temps.find(x => x.id === id);
    if (!t)
        throw new Error('기간제 역할을 찾지 못했어요. 이미 끝났을 수 있어요.');
    if (takeRole) {
        if (guild.roles.cache.has(t.roleId))
            (0, opsShared_1.checkRole)(guild, t.roleId, actor);
        await takeBack(guild, t, '기간제 역할 회수');
    }
    store.update(guild.id, d => { d.temps = d.temps.filter(x => x.id !== id); });
}
async function takeBack(guild, t, reason) {
    if (!guild.roles.cache.has(t.roleId))
        return;
    let m;
    try {
        m = await guild.members.fetch({ user: t.userId, force: true });
    }
    catch (e) {
        if (e.code === 10007 || e.code === 10013)
            return;
        throw new Error('멤버 정보를 불러오지 못했어요.');
    }
    if (!m.roles.cache.has(t.roleId))
        return;
    try {
        await m.roles.remove(t.roleId, reason);
    }
    catch {
        throw new Error('역할을 거두지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.');
    }
}
async function expireTempRoles(guild, now = Date.now()) {
    let done = 0;
    for (const t of store.get(guild.id).temps.filter(x => x.until <= now && (x.retryAt || 0) <= now)) {
        try {
            await takeBack(guild, t, '기간제 역할 만료');
            store.update(guild.id, d => { d.temps = d.temps.filter(x => x.id !== t.id); });
            done++;
            await (0, opsShared_1.logOps)(guild, 'opsRole', '⌛ 기간제 역할 만료', [{ name: '대상', value: `<@${t.userId}>`, inline: true }, { name: '역할', value: `<@&${t.roleId}>`, inline: true }]);
        }
        catch (e) {
            const error = (0, botPerms_1.whyFailed)(e, '역할을 거두지 못했어요.');
            store.update(guild.id, d => { const x = d.temps.find(y => y.id === t.id); if (x) {
                x.retryAt = now + 3600000;
                x.error = error;
            } });
        }
    }
    return done;
}
const GIVE_PER_RUN = 50;
const running = new Set();
async function runRules(guild, now = Date.now()) {
    const out = { given: 0, failed: 0, more: false };
    const rules = (0, exports.roleRules)(guild.id).filter(r => r.enabled);
    if (!rules.length || running.has(guild.id))
        return out;
    if (!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
        return out;
    running.add(guild.id);
    try {
        const members = await allMembers(guild), top = guild.members.me.roles.highest.position;
        for (const rule of rules) {
            const role = guild.roles.cache.get(rule.roleId);
            if (!role || role.position >= top)
                continue;
            const names = [];
            for (const m of members.values()) {
                if (alreadyGiven(rule, m) || !eligible(rule, m, now))
                    continue;
                if (out.given + out.failed >= GIVE_PER_RUN) {
                    out.more = true;
                    break;
                }
                try {
                    if (rule.keepDays)
                        putTemp(guild.id, { id: (0, jsonStore_1.shortId)(), userId: m.id, roleId: role.id, until: now + rule.keepDays * 86400000, by: 'auto', at: now });
                    await m.roles.add(role, `자동 역할: ${ruleText(rule)}`.slice(0, 400));
                    store.update(guild.id, d => { const r = d.rules.find(x => x.id === rule.id); if (r)
                        r.granted[m.id] = now; });
                    out.given++;
                    names.push(`<@${m.id}>`);
                }
                catch {
                    out.failed++;
                    if (rule.keepDays)
                        store.update(guild.id, d => { d.temps = d.temps.filter(t => !(t.userId === m.id && t.roleId === role.id && t.by === 'auto')); });
                }
            }
            if (names.length)
                await (0, opsShared_1.logOps)(guild, 'opsRole', '🎖️ 자동 역할', [{ name: '역할', value: `<@&${role.id}>`, inline: true }, { name: '조건', value: ruleText(rule), inline: true }, { name: `받은 멤버 ${names.length}명`, value: names.slice(0, 30).join(' ') + (names.length > 30 ? ` 외 ${names.length - 30}명` : '') }]);
        }
    }
    finally {
        running.delete(guild.id);
    }
    return out;
}
function startAutoRoles(client) {
    const each = async (fn) => {
        if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome'))
            return;
        for (const g of (0, bots_1.allGuilds)(client)) {
            const d = store.get(g.id);
            if (!d.rules.length && !d.temps.length)
                continue;
            try {
                await fn((0, bots_1.botFor)('manager', g.id, client).guilds.cache.get(g.id) ?? (0, opsShared_1.managerGuild)(g));
            }
            catch {
                console.error('자동 역할 처리 실패');
            }
        }
    };
    const a = setInterval(() => { void each(g => expireTempRoles(g)); }, 60000);
    a.unref();
    const b = setInterval(() => { void each(g => runRules(g)); }, 10 * 60000);
    b.unref();
}
