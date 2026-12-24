"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JOIN_PERM_DEFAULT = exports.JOIN_PERMS = exports.DELAY_MAX = exports.JOIN_MAX = exports.JOIN_WHEN = void 0;
exports.joinSettings = joinSettings;
exports.joinRoleBlocker = joinRoleBlocker;
exports.saveJoin = saveJoin;
exports.setJoinPerms = setJoinPerms;
exports.createJoinRole = createJoinRole;
exports.joinState = joinState;
exports.giveJoinRoles = giveJoinRoles;
exports.handleJoinRoles = handleJoinRoles;
exports.handleJoinRules = handleJoinRules;
exports.handleJoinVerified = handleJoinVerified;
exports.sweepJoinRoles = sweepJoinRoles;
exports.startJoinRoles = startJoinRoles;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const jsonStore_1 = require("../utils/jsonStore");
const commandCatalog_1 = require("./commandCatalog");
const dashboardAccess_1 = require("./dashboardAccess");
const database_1 = require("./database");
const maintenance_1 = require("./maintenance");
const opsShared_1 = require("./opsShared");
const permCategories_1 = require("./permCategories");
const verification_1 = require("./verification");
exports.JOIN_WHEN = { now: '들어오면 바로', rules: '서버 규칙에 동의하면', verify: '입장 인증을 마치면', delay: '시간이 지나면' };
exports.JOIN_MAX = 10, exports.DELAY_MAX = 7 * 1440;
const store = (0, jsonStore_1.guildStore)('JOIN_ROLES_FILE', 'data/join-roles.json', () => ({ extra: [], when: 'now', delayMinutes: 10, waiting: {} }));
async function joinSettings(guildId) {
    const d = store.get(guildId), first = (await database_1.db.guild.findUnique({ where: { id: guildId } }))?.autoRoleId;
    return { roles: [...new Set([...(first ? [first] : []), ...d.extra])], botRoles: d.botRoles ?? (first ? [first] : []), when: d.when, delayMinutes: d.delayMinutes };
}
function joinRoleBlocker(guild, roleId, actor = { id: '', member: null }) {
    let name;
    try {
        name = (0, opsShared_1.checkRole)(guild, roleId, actor, true).name;
    }
    catch (e) {
        return e.message;
    }
    const a = (0, dashboardAccess_1.guildAccess)(guild.id);
    if (a.managerRoleIds.includes(roleId))
        return `${name} 역할은 매니저 역할이라서 들어올 때 줄 수 없어요.`;
    const cat = Object.entries(a.categories).filter(([, r]) => r.roles.includes(roleId)).map(([id]) => (0, permCategories_1.permCategory)(id)).find(c => c && (c.bot === 'manager' || c.caution || c.id === 'setup'));
    if (cat)
        return `${name} 역할에는 '${cat.label}' 기능을 맡겨 둬서 들어올 때 줄 수 없어요.`;
    const cmd = Object.entries(a.commandRoles).find(([n, roles]) => roles.includes(roleId) && (0, commandCatalog_1.commandInfo)(n)?.defaultPerm);
    return cmd ? `${name} 역할에는 관리 명령어 /${cmd[0]}를 맡겨 둬서 들어올 때 줄 수 없어요.` : null;
}
async function saveJoin(g, patch, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), cur = await joinSettings(guild.id);
    const list = (v, old) => {
        if (!Array.isArray(v))
            throw new Error('역할 목록을 확인해 주세요.');
        const ids = [...new Set(v.map(String))].filter(id => guild.roles.cache.has(id) || !old.includes(id));
        if (ids.length > exports.JOIN_MAX)
            throw new Error(`역할은 ${exports.JOIN_MAX}개까지 고를 수 있어요.`);
        for (const id of ids)
            if (!old.includes(id)) {
                const why = joinRoleBlocker(guild, id, actor);
                if (why)
                    throw new Error(why);
            }
        return ids;
    };
    const roles = patch.roles === undefined ? undefined : list(patch.roles, cur.roles), botRoles = patch.botRoles === undefined ? undefined : list(patch.botRoles, cur.botRoles);
    const when = patch.when === undefined ? cur.when : String(patch.when);
    if (!Object.prototype.hasOwnProperty.call(exports.JOIN_WHEN, when))
        throw new Error('언제 줄지 골라 주세요.');
    const delayMinutes = patch.delayMinutes === undefined ? cur.delayMinutes : (0, opsShared_1.intIn)(patch.delayMinutes, 1, exports.DELAY_MAX, '기다릴 시간(분)');
    store.update(guild.id, d => {
        Object.assign(d, { when, delayMinutes });
        if (roles)
            d.extra = roles.slice(1);
        if (roles || botRoles)
            d.botRoles = botRoles ?? cur.botRoles;
    });
    if (roles) {
        const p = { autoRoleId: roles[0] };
        await database_1.db.guild.upsert({ where: { id: guild.id }, update: p, create: { id: guild.id, ...p } });
    }
    return joinSettings(guild.id);
}
exports.JOIN_PERMS = [
    { id: 'view', bit: discord_js_1.PermissionFlagsBits.ViewChannel, label: '채널 보기', desc: '채널 목록과 내용을 봐요' },
    { id: 'history', bit: discord_js_1.PermissionFlagsBits.ReadMessageHistory, label: '지난 메시지 보기', desc: '들어오기 전에 올라온 글도 봐요' },
    { id: 'send', bit: discord_js_1.PermissionFlagsBits.SendMessages, label: '메시지 보내기', desc: '채널에 글을 써요' },
    { id: 'link', bit: discord_js_1.PermissionFlagsBits.EmbedLinks, label: '링크 미리보기', desc: '링크를 올리면 미리보기가 떠요' },
    { id: 'file', bit: discord_js_1.PermissionFlagsBits.AttachFiles, label: '사진·파일 올리기', desc: '사진과 파일을 올려요' },
    { id: 'react', bit: discord_js_1.PermissionFlagsBits.AddReactions, label: '반응 달기', desc: '메시지에 새 이모지 반응을 달아요' },
    { id: 'emoji', bit: discord_js_1.PermissionFlagsBits.UseExternalEmojis, label: '다른 서버 이모지', desc: '다른 서버의 이모지를 써요' },
    { id: 'thread', bit: discord_js_1.PermissionFlagsBits.CreatePublicThreads, label: '스레드 만들기', desc: '공개 스레드를 만들어요' },
    { id: 'command', bit: discord_js_1.PermissionFlagsBits.UseApplicationCommands, label: '봇 명령어 쓰기', desc: '/ 로 시작하는 명령어를 써요' },
    { id: 'connect', bit: discord_js_1.PermissionFlagsBits.Connect, label: '음성채널 들어가기', desc: '음성채널에 들어가요' },
    { id: 'speak', bit: discord_js_1.PermissionFlagsBits.Speak, label: '음성채널에서 말하기', desc: '마이크로 말해요' },
    { id: 'stream', bit: discord_js_1.PermissionFlagsBits.Stream, label: '화면 공유', desc: '화면 공유와 카메라를 켜요' },
    { id: 'nick', bit: discord_js_1.PermissionFlagsBits.ChangeNickname, label: '별명 바꾸기', desc: '이 서버에서 쓰는 내 별명을 바꿔요' },
    { id: 'invite', bit: discord_js_1.PermissionFlagsBits.CreateInstantInvite, label: '초대 링크 만들기', desc: '친구를 서버에 초대해요' },
];
exports.JOIN_PERM_DEFAULT = ['view', 'history', 'send', 'link', 'file', 'react', 'command', 'connect', 'speak', 'nick'];
const held = (bits) => exports.JOIN_PERMS.filter(p => bits.has(p.bit, false)).map(p => p.id);
function bitsOf(guild, want, now = 0n) {
    if (!Array.isArray(want) || want.some(id => !exports.JOIN_PERMS.some(p => p.id === id)))
        throw new Error('권한을 다시 골라 주세요.');
    const me = guild.members.me;
    if (me && !me.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
        throw new Error('봇에 역할 관리 권한이 없어요. 디스코드에서 봇 역할에 켜 주세요.');
    let bits = now;
    for (const p of exports.JOIN_PERMS) {
        if (!want.includes(p.id)) {
            bits &= ~p.bit;
            continue;
        }
        if (!(now & p.bit) && me && !me.permissions.has(p.bit))
            throw new Error(`봇에게 '${p.label}' 권한이 없어서 켤 수 없어요. 봇 역할에 먼저 켜 주세요.`);
        bits |= p.bit;
    }
    return bits;
}
async function setJoinPerms(g, roleId, want, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), id = String(roleId ?? ''), s = await joinSettings(guild.id);
    if (!s.roles.includes(id) && !s.botRoles.includes(id))
        throw new Error('들어올 때 줄 역할에 먼저 넣어 주세요.');
    const role = (0, opsShared_1.checkRole)(guild, id, actor), next = bitsOf(guild, want, role.permissions.bitfield);
    if (next !== role.permissions.bitfield)
        await role.setPermissions(next, `들어올 때 줄 권한 변경 (${actor.id})`).catch(() => { throw new Error('역할 권한을 바꾸지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해 주세요.'); });
}
async function createJoinRole(g, name, want, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), n = typeof name === 'string' ? name.trim() : '';
    if (!n || n.length > 100)
        throw new Error('역할 이름은 1~100자로 적어 주세요.');
    if (guild.roles.cache.some(r => r.name === n))
        throw new Error('같은 이름의 역할이 이미 있어요. 목록에서 고르거나 다른 이름을 적어 주세요.');
    const cur = await joinSettings(guild.id);
    if (cur.roles.length >= exports.JOIN_MAX)
        throw new Error(`역할은 ${exports.JOIN_MAX}개까지 고를 수 있어요.`);
    const role = await guild.roles.create({ name: n, permissions: bitsOf(guild, want), reason: `들어올 때 줄 역할 만들기 (${actor.id})` }).catch(() => { throw new Error('역할을 만들지 못했어요. 봇의 역할 관리 권한을 확인해 주세요.'); });
    await saveJoin(guild, { roles: [...cur.roles, role.id] }, actor);
    return role.id;
}
async function joinState(g) {
    const guild = (0, opsShared_1.managerGuild)(g), s = await joinSettings(guild.id), v = (0, verification_1.verifySettings)(guild.id);
    const roles = [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed);
    return {
        ...s, whens: exports.JOIN_WHEN, names: Object.fromEntries(roles.map(r => [r.id, r.name])), max: exports.JOIN_MAX, waiting: Object.keys(store.get(guild.id).waiting).length,
        rulesOn: guild.features.includes('MEMBER_VERIFICATION_GATE_ENABLED'), verifyOn: v.enabled,
        perms: exports.JOIN_PERMS.map(({ bit: _bit, ...p }) => p), permDefault: exports.JOIN_PERM_DEFAULT, everyone: held(guild.roles.everyone.permissions),
        rolePerms: Object.fromEntries(roles.map(r => [r.id, held(r.permissions)])),
        blocked: Object.fromEntries(roles.flatMap(r => { const why = joinRoleBlocker(guild, r.id); return why ? [[r.id, why]] : []; })),
    };
}
const warned = new Map();
async function warn(guild, text) {
    const key = `${guild.id}:${text}`;
    if (Date.now() - (warned.get(key) || 0) < 3600000)
        return;
    warned.set(key, Date.now());
    await (0, opsShared_1.logOps)(guild, 'opsRole', '⚠️ 들어올 때 줄 역할을 주지 못했어요', [{ name: '이유', value: text }]);
}
async function giveJoinRoles(member) {
    const s = await joinSettings(member.guild.id), given = [];
    for (const id of member.user.bot ? s.botRoles : s.roles) {
        if (member.roles.cache.has(id) || !member.guild.roles.cache.has(id))
            continue;
        const why = joinRoleBlocker(member.guild, id);
        if (why) {
            await warn(member.guild, why);
            continue;
        }
        try {
            await member.roles.add(id, '서버에 들어올 때 주는 역할');
            given.push(id);
        }
        catch {
            await warn(member.guild, `<@&${id}> 역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해 주세요.`);
        }
    }
    return given;
}
const wait = (guildId, userId, w) => store.update(guildId, d => { if (w)
    d.waiting[userId] = w;
else
    delete d.waiting[userId]; });
async function handleJoinRoles(member, now = Date.now()) {
    const s = await joinSettings(member.guild.id);
    if (!member.user.bot && s.roles.length) {
        if (s.when === 'verify' && (0, verification_1.verifySettings)(member.guild.id).enabled)
            return;
        if (s.when === 'rules' && member.pending)
            return wait(member.guild.id, member.id, { kind: 'rules', at: now });
        if (s.when === 'delay')
            return wait(member.guild.id, member.id, { kind: 'delay', at: now, due: now + s.delayMinutes * 60000 });
    }
    await giveJoinRoles(member);
}
async function handleJoinRules(member) {
    if (member.pending || store.get(member.guild.id).waiting[member.id]?.kind !== 'rules')
        return;
    wait(member.guild.id, member.id, null);
    await giveJoinRoles(member);
}
async function handleJoinVerified(member) {
    if ((await joinSettings(member.guild.id)).when === 'verify')
        await giveJoinRoles(member);
}
async function sweepJoinRoles(guild, now = Date.now()) {
    let done = 0;
    for (const [id, w] of Object.entries(store.get(guild.id).waiting)) {
        if (w.kind === 'delay' && (w.due ?? 0) > now)
            continue;
        if (w.kind === 'rules' && now - w.at > 30 * 86400000) {
            wait(guild.id, id, null);
            continue;
        }
        let m;
        try {
            m = await guild.members.fetch(id);
        }
        catch (e) {
            if ([10007, 10013].includes(e.code ?? 0))
                wait(guild.id, id, null);
            continue;
        }
        if (w.kind === 'rules' && m.pending)
            continue;
        wait(guild.id, id, null);
        await giveJoinRoles(m);
        done++;
    }
    return done;
}
function startJoinRoles(client) {
    let busy = false;
    setInterval(async () => {
        if (busy || (0, maintenance_1.isFeatureBlocked)('manager', 'welcome'))
            return;
        busy = true;
        try {
            for (const g of (0, bots_1.allGuilds)(client))
                if (Object.keys(store.get(g.id).waiting).length)
                    await sweepJoinRoles((0, bots_1.botFor)('manager', g.id, client).guilds.cache.get(g.id) ?? (0, opsShared_1.managerGuild)(g)).catch(() => console.error('들어올 때 줄 역할 처리 실패'));
        }
        finally {
            busy = false;
        }
    }, 60000).unref();
}
