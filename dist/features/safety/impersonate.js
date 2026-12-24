"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.impersonate = exports.titleOnly = exports.sameName = exports.store = void 0;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const opsShared_1 = require("../../services/opsShared");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const kit_1 = require("../kit");
const phish_1 = require("./phish");
const shared_1 = require("./shared");
exports.store = (0, kit_1.featureStore)('impersonate', {
    enabled: kit_1.F.toggle(false, '사칭 찾기 사용', { slash: '사용' }),
    titles: kit_1.F.toggle(true, "'관리자', '운영자'처럼 직함만 쓴 이름도 찾기", { slash: '직함' }),
    rename: kit_1.F.toggle(false, '찾으면 바로 이름 바꾸기', { slash: '이름바꾸기', hint: '끄면 알리기만 해요' }),
    renameTo: kit_1.F.text('이름 확인 필요', 32, '바꿔 줄 이름', { min: 1 }),
    roles: kit_1.F.roles('이름을 더 지킬 역할', { max: 10, hint: '어드민, 매니저, 봇 이름은 항상 지켜요' }),
    names: kit_1.F.words(30, 32, '더 지킬 이름', { def: ['Discord', '디스코드'], ph: '유명한 멤버나 서버 이름' }),
}, () => ({ ok: [], found: [] }), { check: (n, guild, b) => n.enabled && !b.enabled ? (0, shared_1.readyAlerts)(guild) : undefined });
const TITLES = '서버관리자 서버운영자 부관리자 부운영자 관리자 운영자 운영진 운영팀 관리진 관리팀 매니저 스태프 스탭 어드민 부방장 방장 서버장 서버주인 고객센터 공식 문의 서버'.split(' ');
const LATIN_TITLES = new Set('admin admins administrator mod mods moderator staff official support helper manager owner team'.split(' ').map(x => (0, phish_1.foldLatin)(x)));
const words = (name) => (0, phish_1.foldLatin)(name.replace(/[ㅣㅡ丨]/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function core(name, digraphs) {
    let t = words(name).filter(w => !LATIN_TITLES.has(w)).map(w => digraphs ? w.replace(/rn/g, 'm').replace(/vv/g, 'w') : w).join('');
    for (let again = true; again;) {
        again = false;
        for (const k of TITLES) {
            if (t.startsWith(k)) {
                t = t.slice(k.length);
                again = true;
            }
            else if (t.endsWith(k)) {
                t = t.slice(0, -k.length);
                again = true;
            }
        }
    }
    return t.replace(/([a-z])\1+/g, '$1');
}
const keysOf = (name) => [...new Set([name.replace(/\|/g, ' '), name].flatMap(n => [core(n, false), core(n, true)]))].filter(k => [...k].length >= 2);
const sameName = (a, b) => { const x = keysOf(b); return keysOf(a).some(k => x.includes(k)); };
exports.sameName = sameName;
const titleOnly = (name) => words(name).length > 0 && !core(name, false);
exports.titleOnly = titleOnly;
const markOf = (name) => keysOf(name)[0] ?? words(name).join('');
function match(guild, m) {
    const s = exports.store.settings(guild.id), name = m.displayName, mine = keysOf(name);
    if (m.user.bot || (0, opsShared_1.isStaff)(m) || m.roles.cache.some(r => s.roles.includes(r.id)))
        return null;
    if (mine.length) {
        const same = (x) => !!x && keysOf(x).some(k => mine.includes(k)), bots = (0, shared_1.ownBots)(guild);
        const who = guild.members.cache.find(x => x.id !== m.id && (bots.has(x.id) || (!x.user.bot && ((0, opsShared_1.isStaff)(x) || x.roles.cache.some(r => s.roles.includes(r.id))))) && [x.nickname, x.user.globalName, x.user.username].some(same));
        if (who)
            return who.displayName;
        const word = [...Object.values(bots_1.BOT_NAMES), ...s.names].find(same);
        if (word)
            return word;
    }
    return s.titles && (0, exports.titleOnly)(name) ? '관리진 직함' : null;
}
const okKey = (m) => `${m.id}:${markOf(m.displayName)}`;
function remember(guild, m, like) {
    const key = markOf(m.displayName);
    return exports.store.update(guild.id, d => {
        if (d.found.some(f => f.userId === m.id && f.key === key && !f.done))
            return false;
        d.found = [{ userId: m.id, name: m.displayName, key, like, at: Date.now() }, ...d.found.filter(f => f.userId !== m.id || f.done)].slice(0, 60);
        return true;
    });
}
const finish = (guildId, userId, done) => exports.store.update(guildId, d => { d.found = d.found.map(f => f.userId === userId && !f.done ? { ...f, done } : f); });
async function look(m) {
    const guild = m.guild, s = exports.store.settings(guild.id);
    if (!s.enabled || m.user.bot)
        return;
    await (0, kit_1.loadAll)(guild);
    const like = match(guild, m);
    if (!like || exports.store.get(guild.id).ok.includes(okKey(m)) || !remember(guild, m, like))
        return;
    const name = m.displayName;
    let line = '이름이 정말 같은 사람일 수도 있어요. 확인한 뒤 골라 주세요.', renamed = false;
    if (s.rename) {
        try {
            await rename(m, '사칭으로 보이는 이름');
            renamed = true;
            line = `이름을 '${s.renameTo}'(으)로 바꿨어요.`;
        }
        catch (e) {
            line = `이름을 바꾸지 못했어요: ${e.message}`;
        }
    }
    (0, shared_1.record)(guild, 'impersonate', `${name} · ${like} 이름과 비슷해요${renamed ? ' · 이름 바꿈' : ''}`, { id: m.id, name });
    await (0, shared_1.sendAlert)(guild, (0, kit_1.card)('warn', '🎭 관리진을 따라 한 것 같은 이름이 있어요', `<@${m.id}> 님의 이름 **${name.replace(/[*_`~|\\]/g, '\\$&')}**이(가) **${like.replace(/[*_`~|\\]/g, '\\$&')}**와(과) 비슷해요.\n${line}`, [['계정을 만든 때', (0, kit_1.stamp)(m.user.createdTimestamp), true], ['서버에 온 때', m.joinedTimestamp ? (0, kit_1.stamp)(m.joinedTimestamp) : '-', true]]).setThumbnail(m.displayAvatarURL({ size: 128 })), [(0, kit_1.row)(...(renamed ? [] : [(0, kit_1.btn)(`impersonate:name:${m.id}`, '이름 바꾸기', 'blue')]), (0, kit_1.btn)(`impersonate:kick:${m.id}`, '추방', 'red'), (0, kit_1.btn)(`impersonate:ok:${m.id}`, '괜찮아요'))]);
}
async function rename(m, why) {
    if (!m.manageable)
        throw new Error('봇이 이 멤버의 이름을 바꿀 수 없어요. 별명 관리 권한과 역할 순서를 확인해 주세요.');
    await m.setNickname(exports.store.settings(m.guild.id).renameTo, why);
    finish(m.guild.id, m.id, '이름 바꿈');
}
async function act(g, what, userId, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), m = await guild.members.fetch(userId).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); }), name = m.displayName;
    if (what === 'ok') {
        exports.store.update(guild.id, d => { d.ok = [...new Set([...d.ok, okKey(m)])].slice(-500); });
        finish(guild.id, m.id, '괜찮음');
        return `${name} 님은 괜찮은 이름으로 기억할게요.`;
    }
    (0, opsShared_1.checkAbove)(actor, m);
    if (what === 'name') {
        (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.ManageNicknames, '별명 관리', ['safety', 'members']);
        await rename(m, `사칭으로 보이는 이름 (처리: ${actor.id})`);
        (0, shared_1.record)(guild, 'impersonate', `이름을 바꿨어요 (처리: <@${actor.id}>)`, { id: m.id, name });
        return `${name} 님의 이름을 '${exports.store.settings(guild.id).renameTo}'(으)로 바꿨어요.`;
    }
    (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방', ['kickban']);
    if (!m.kickable)
        throw new Error('봇이 이 멤버를 추방할 수 없어요. 권한과 역할 순서를 확인해 주세요.');
    await (0, sanctionNotice_1.withNotice)(guild, { kind: 'kick', userId: m.id, reason: '관리진을 사칭하는 이름으로 보임', by: actor.id }, () => m.kick(`사칭 (처리: ${actor.id})`));
    finish(guild.id, m.id, '추방');
    (0, shared_1.record)(guild, 'impersonate', `추방했어요 (처리: <@${actor.id}>)`, { id: m.id, name });
    return `${name} 님을 추방했어요.`;
}
const itemOf = (guild, f) => {
    const m = guild.members.cache.get(f.userId), left = !m ? '서버 나감' : !f.done && markOf(m.displayName) !== f.key ? '이름이 바뀜' : f.done;
    return {
        title: f.name, sub: `${(0, kit_1.kstText)(f.at)} · ${f.like} 이름과 비슷해요`, avatar: (0, kit_1.avatarOf)(guild, f.userId), ...(left ? { badge: left, tone: 'off' } : { badge: '확인 필요', tone: 'warn' }),
        buttons: left ? [] : [{ label: '이름 바꾸기', action: 'impersonate.name', data: { userId: f.userId }, ok: '이름을 바꿨어요' }, { label: '추방', action: 'impersonate.kick', data: { userId: f.userId }, tone: 'danger', confirm: `${f.name} 님을 추방할까요?`, ok: '추방했어요' }, { label: '괜찮아요', action: 'impersonate.ok', data: { userId: f.userId }, ok: '이 이름은 다시 알리지 않을게요' }],
    };
};
const run = (what) => async (c) => { await act(c.guild, what, String(c.b.userId ?? ''), (0, kit_1.actorOf)(c)); };
exports.impersonate = {
    id: 'impersonate', store: exports.store,
    on: {
        guildMemberAdd: look,
        guildMemberUpdate: (o, n) => o?.displayName !== n.displayName ? look(n) : undefined,
        userUpdate: (o, n) => {
            if (n.bot || (o?.globalName === n.globalName && o?.username === n.username))
                return undefined;
            return (0, kit_1.eachGuild)(exports.store, 'manager', n.client, async (g) => { const m = exports.store.settings(g.id).enabled ? g.members.cache.get(n.id) : undefined; if (m && !m.nickname)
                await look(m); });
        },
    },
    interact: (i, [what, userId]) => (0, kit_1.answer)(i, async () => { (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'safety'); return act(i.guild, what, userId, (0, kit_1.actorOf)(i)); }),
    actions: {
        name: run('name'), kick: run('kick'), ok: run('ok'),
        scan: async (c) => {
            const guild = (0, opsShared_1.managerGuild)(c.guild);
            await (0, kit_1.loadAll)(guild);
            const ok = exports.store.get(guild.id).ok, hits = [...guild.members.cache.values()].map(m => ({ m, like: match(guild, m) })).filter((x) => !!x.like && !ok.includes(okKey(x.m))).slice(0, 40);
            for (const x of hits)
                remember(guild, x.m, x.like);
            const list = exports.store.get(guild.id).found;
            return { title: '지금 있는 멤버 확인', show: [{ kind: 'list', title: `${guild.memberCount}명 가운데 ${hits.length}명을 찾았어요`, empty: '관리진을 따라 한 이름이 없어요.', items: hits.map(x => itemOf(guild, list.find(f => f.userId === x.m.id && !f.done))) }] };
        },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: '새로 들어오거나 이름을 바꾼 멤버가 어드민, 매니저, 봇 이름을 따라 하면 관리진에게 알려요. 점이나 특수 문자를 끼워 넣거나 비슷한 글자로 바꿔도 찾아요.', commands: ['/보안 사칭'], warn: (0, kit_1.missingPerms)(guild, 'ManageNicknames') },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'impersonate.save' }),
            { kind: 'list', title: '찾은 이름', empty: '아직 찾은 이름이 없어요.', items: exports.store.get(guild.id).found.slice(0, 25).map(f => itemOf(guild, f)), buttons: [{ label: '지금 있는 멤버 확인하기', action: 'impersonate.scan', tone: 'primary' }] },
        ];
    },
};
