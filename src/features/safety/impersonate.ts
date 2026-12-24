import { PermissionFlagsBits as P, type Guild, type GuildMember, type User } from 'discord.js';
import { BOT_NAMES } from '../../bots';
import { checkAbove, isStaff, managerGuild, needPerm, type Actor } from '../../services/opsShared';
import { withNotice } from '../../services/sanctionNotice';
import { F, actorOf, answer, avatarOf, btn, card, eachGuild, featureStore, formSection, kstText, loadAll, missingPerms, needStaff, row, stamp, type FCtx, type Feature, type Item, type Section } from '../kit';
import { foldLatin } from './phish';
import { ownBots, readyAlerts, record, sendAlert } from './shared';

// 24. 수상한 이름 잡기: 관리진이나 봇의 이름을 따라 한 계정을 찾아서 알려요.
// 이름이 정말 같은 사람일 수도 있어서, 처음에는 알리기만 하고 처리는 사람이 정해요.

interface Found { userId: string; name: string; key: string; like: string; at: number; done?: string }
export const store = featureStore('impersonate', {
    enabled: F.toggle(false, '사칭 찾기 사용', { slash: '사용' }),
    titles: F.toggle(true, "'관리자', '운영자'처럼 직함만 쓴 이름도 찾기", { slash: '직함' }),
    rename: F.toggle(false, '찾으면 바로 이름 바꾸기', { slash: '이름바꾸기', hint: '끄면 알리기만 해요' }),
    renameTo: F.text('이름 확인 필요', 32, '바꿔 줄 이름', { min: 1 }),
    roles: F.roles('이름을 더 지킬 역할', { max: 10, hint: '어드민, 매니저, 봇 이름은 항상 지켜요' }),
    names: F.words(30, 32, '더 지킬 이름', { def: ['Discord', '디스코드'], ph: '유명한 멤버나 서버 이름' }),
}, () => ({ ok: [] as string[], found: [] as Found[] }), { check: (n, guild, b) => n.enabled && !b.enabled ? readyAlerts(guild) : undefined });

// ── 이름 비교 ────────────────────────────────────────────
const TITLES = '서버관리자 서버운영자 부관리자 부운영자 관리자 운영자 운영진 운영팀 관리진 관리팀 매니저 스태프 스탭 어드민 부방장 방장 서버장 서버주인 고객센터 공식 문의 서버'.split(' ');
const LATIN_TITLES = new Set('admin admins administrator mod mods moderator staff official support helper manager owner team'.split(' ').map(x => foldLatin(x)));
/** 이름을 글자 묶음으로 나눠요. 꾸밈 문자와 이모지, 보이지 않는 글자는 빼요. */
const words = (name: string) => foldLatin(name.replace(/[ㅣㅡ丨]/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** 직함을 뺀 이름. 같은 글자를 여러 번 겹쳐 쓴 영어는 하나로 줄여요(minjuun → minjun). */
function core(name: string, digraphs: boolean) {
    let t = words(name).filter(w => !LATIN_TITLES.has(w)).map(w => digraphs ? w.replace(/rn/g, 'm').replace(/vv/g, 'w') : w).join('');
    for (let again = true; again;) { again = false; for (const k of TITLES) { if (t.startsWith(k)) { t = t.slice(k.length); again = true; } else if (t.endsWith(k)) { t = t.slice(0, -k.length); again = true; } } }
    return t.replace(/([a-z])\1+/g, '$1');
}
/** 비교할 때 쓰는 이름표들. '|'는 구분선일 수도, i를 흉내 낸 글자일 수도 있어서 둘 다 봐요. */
const keysOf = (name: string) => [...new Set([name.replace(/\|/g, ' '), name].flatMap(n => [core(n, false), core(n, true)]))].filter(k => [...k].length >= 2);
export const sameName = (a: string, b: string) => { const x = keysOf(b); return keysOf(a).some(k => x.includes(k)); };
/** '관리자', '[운영진]'처럼 직함만 쓴 이름인가요? */
export const titleOnly = (name: string) => words(name).length > 0 && !core(name, false);
const markOf = (name: string) => keysOf(name)[0] ?? words(name).join('');

/** 이름이 누구와 같은지 찾아요. 없으면 null이에요. */
function match(guild: Guild, m: GuildMember): string | null {
    const s = store.settings(guild.id), name = m.displayName, mine = keysOf(name);
    if (m.user.bot || isStaff(m) || m.roles.cache.some(r => s.roles.includes(r.id))) return null;
    if (mine.length) {
        const same = (x?: string | null) => !!x && keysOf(x).some(k => mine.includes(k)), bots = ownBots(guild);
        const who = guild.members.cache.find(x => x.id !== m.id && (bots.has(x.id) || (!x.user.bot && (isStaff(x) || x.roles.cache.some(r => s.roles.includes(r.id))))) && [x.nickname, x.user.globalName, x.user.username].some(same));
        if (who) return who.displayName;
        const word = [...Object.values(BOT_NAMES), ...s.names].find(same); if (word) return word;
    }
    return s.titles && titleOnly(name) ? '관리진 직함' : null;
}
const okKey = (m: GuildMember) => `${m.id}:${markOf(m.displayName)}`;
function remember(guild: Guild, m: GuildMember, like: string): boolean {
    const key = markOf(m.displayName);
    return store.update(guild.id, d => {
        if (d.found.some(f => f.userId === m.id && f.key === key && !f.done)) return false;
        d.found = [{ userId: m.id, name: m.displayName, key, like, at: Date.now() }, ...d.found.filter(f => f.userId !== m.id || f.done)].slice(0, 60); return true;
    });
}
const finish = (guildId: string, userId: string, done: string) => store.update(guildId, d => { d.found = d.found.map(f => f.userId === userId && !f.done ? { ...f, done } : f); });

async function look(m: GuildMember) {
    const guild = m.guild, s = store.settings(guild.id); if (!s.enabled || m.user.bot) return;
    await loadAll(guild);
    const like = match(guild, m); if (!like || store.get(guild.id).ok.includes(okKey(m)) || !remember(guild, m, like)) return;
    const name = m.displayName; let line = '이름이 정말 같은 사람일 수도 있어요. 확인한 뒤 골라 주세요.', renamed = false;
    if (s.rename) { try { await rename(m, '사칭으로 보이는 이름'); renamed = true; line = `이름을 '${s.renameTo}'(으)로 바꿨어요.`; } catch (e) { line = `이름을 바꾸지 못했어요: ${(e as Error).message}`; } }
    record(guild, 'impersonate', `${name} · ${like} 이름과 비슷해요${renamed ? ' · 이름 바꿈' : ''}`, { id: m.id, name });
    await sendAlert(guild, card('warn', '🎭 관리진을 따라 한 것 같은 이름이 있어요', `<@${m.id}> 님의 이름 **${name.replace(/[*_`~|\\]/g, '\\$&')}**이(가) **${like.replace(/[*_`~|\\]/g, '\\$&')}**와(과) 비슷해요.\n${line}`, [['계정을 만든 때', stamp(m.user.createdTimestamp), true], ['서버에 온 때', m.joinedTimestamp ? stamp(m.joinedTimestamp) : '-', true]]).setThumbnail(m.displayAvatarURL({ size: 128 })),
        [row(...(renamed ? [] : [btn(`impersonate:name:${m.id}`, '이름 바꾸기', 'blue')]), btn(`impersonate:kick:${m.id}`, '추방', 'red'), btn(`impersonate:ok:${m.id}`, '괜찮아요'))]);
}
async function rename(m: GuildMember, why: string) {
    if (!m.manageable) throw new Error('봇이 이 멤버의 이름을 바꿀 수 없어요. 별명 관리 권한과 역할 순서를 확인해 주세요.');
    await m.setNickname(store.settings(m.guild.id).renameTo, why); finish(m.guild.id, m.id, '이름 바꿈');
}
async function act(g: Guild, what: string, userId: string, actor: Actor): Promise<string> {
    const guild = managerGuild(g), m: GuildMember = await guild.members.fetch(userId).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); }), name = m.displayName;
    if (what === 'ok') {
        store.update(guild.id, d => { d.ok = [...new Set([...d.ok, okKey(m)])].slice(-500); }); finish(guild.id, m.id, '괜찮음');
        return `${name} 님은 괜찮은 이름으로 기억할게요.`;
    }
    checkAbove(actor, m);
    if (what === 'name') { needPerm(actor, P.ManageNicknames, '별명 관리', ['safety', 'members']); await rename(m, `사칭으로 보이는 이름 (처리: ${actor.id})`); record(guild, 'impersonate', `이름을 바꿨어요 (처리: <@${actor.id}>)`, { id: m.id, name }); return `${name} 님의 이름을 '${store.settings(guild.id).renameTo}'(으)로 바꿨어요.`; }
    needPerm(actor, P.KickMembers, '멤버 추방', ['kickban']); if (!m.kickable) throw new Error('봇이 이 멤버를 추방할 수 없어요. 권한과 역할 순서를 확인해 주세요.');
    await withNotice(guild, { kind: 'kick', userId: m.id, reason: '관리진을 사칭하는 이름으로 보임', by: actor.id }, () => m.kick(`사칭 (처리: ${actor.id})`)); finish(guild.id, m.id, '추방'); record(guild, 'impersonate', `추방했어요 (처리: <@${actor.id}>)`, { id: m.id, name });
    return `${name} 님을 추방했어요.`;
}
const itemOf = (guild: Guild, f: Found): Item => {
    const m = guild.members.cache.get(f.userId), left = !m ? '서버 나감' : !f.done && markOf(m.displayName) !== f.key ? '이름이 바뀜' : f.done;
    return {
        title: f.name, sub: `${kstText(f.at)} · ${f.like} 이름과 비슷해요`, avatar: avatarOf(guild, f.userId), ...(left ? { badge: left, tone: 'off' as const } : { badge: '확인 필요', tone: 'warn' as const }),
        buttons: left ? [] : [{ label: '이름 바꾸기', action: 'impersonate.name', data: { userId: f.userId }, ok: '이름을 바꿨어요' }, { label: '추방', action: 'impersonate.kick', data: { userId: f.userId }, tone: 'danger', confirm: `${f.name} 님을 추방할까요?`, ok: '추방했어요' }, { label: '괜찮아요', action: 'impersonate.ok', data: { userId: f.userId }, ok: '이 이름은 다시 알리지 않을게요' }],
    };
};
const run = (what: string) => async (c: FCtx) => { await act(c.guild, what, String(c.b.userId ?? ''), actorOf(c)); };

export const impersonate: Feature = {
    id: 'impersonate', store,
    on: {
        guildMemberAdd: look,
        guildMemberUpdate: (o: GuildMember, n: GuildMember) => o?.displayName !== n.displayName ? look(n) : undefined,
        // 전역 이름을 바꾼 일은 서버 정보 없이 와서, 켜 둔 서버를 하나씩 봐요.
        userUpdate: (o: User, n: User) => {
            if (n.bot || (o?.globalName === n.globalName && o?.username === n.username)) return undefined;
            return eachGuild(store, 'manager', n.client, async g => { const m = store.settings(g.id).enabled ? g.members.cache.get(n.id) : undefined; if (m && !m.nickname) await look(m); });
        },
    },
    interact: (i, [what, userId]) => answer(i, async () => { needStaff(actorOf(i), 'safety'); return act(i.guild, what, userId, actorOf(i)); }),
    actions: {
        name: run('name'), kick: run('kick'), ok: run('ok'),
        scan: async c => {
            const guild = managerGuild(c.guild); await loadAll(guild);
            const ok = store.get(guild.id).ok, hits = [...guild.members.cache.values()].map(m => ({ m, like: match(guild, m) })).filter((x): x is { m: GuildMember; like: string } => !!x.like && !ok.includes(okKey(x.m))).slice(0, 40);
            for (const x of hits) remember(guild, x.m, x.like);
            const list = store.get(guild.id).found;
            return { title: '지금 있는 멤버 확인', show: [{ kind: 'list', title: `${guild.memberCount}명 가운데 ${hits.length}명을 찾았어요`, empty: '관리진을 따라 한 이름이 없어요.', items: hits.map(x => itemOf(guild, list.find(f => f.userId === x.m.id && !f.done)!)) }] };
        },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: '새로 들어오거나 이름을 바꾼 멤버가 어드민, 매니저, 봇 이름을 따라 하면 관리진에게 알려요. 점이나 특수 문자를 끼워 넣거나 비슷한 글자로 바꿔도 찾아요.', commands: ['/보안 사칭'], warn: missingPerms(guild, 'ManageNicknames') },
            formSection('설정', store.fields, s, guild, { action: 'impersonate.save' }),
            { kind: 'list', title: '찾은 이름', empty: '아직 찾은 이름이 없어요.', items: store.get(guild.id).found.slice(0, 25).map(f => itemOf(guild, f)), buttons: [{ label: '지금 있는 멤버 확인하기', action: 'impersonate.scan', tone: 'primary' }] },
        ] as Section[];
    },
};
