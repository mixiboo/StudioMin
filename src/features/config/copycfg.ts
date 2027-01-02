import { ChannelType, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { allGuilds, guildFor } from '../../bots';
import { memberLevel } from '../../services/dashboardAccess';
import { funSettings, setFunSettings } from '../../services/fun';
import { autoModSettings, setAutoMod } from '../../services/moderation';
import { checkRole, managerGuild, type Actor } from '../../services/opsShared';
import { filterSettings, setFilter } from '../../services/profanity';
import { raidSettings, saveRaidSettings, setRaidSettings } from '../../services/raidGuard';
import { setTtsOptions, ttsOptions } from '../../services/ttsOptions';
import { withDashboard } from '../../utils/dashboardLink';
import { ensureNoRace } from '../lock';
import { FEATURE_TAB } from '../meta';
import { STORES, actorOf, answer, card, featureStore, friendly, kstText, type Command, type Feature, type Field, type Fields, type Section } from '../kit';

// 설정 복사: 이 서버의 봇 설정을 내가 어드민인 다른 서버로 옮겨요. 채널과 역할은 이름이 같은 것으로 바꿔 이어요. 기록(경고, 포인트 등)은 옮기지 않아요.

const WEEK = 7 * 86_400_000;
interface Last { from: string; at: number; by: string; before: Record<string, unknown> }
export const store = featureStore('copycfg', {}, () => ({ last: null as Last | null }));

/** 채널과 역할을 다른 서버의 같은 이름으로 바꿔 줘요. 못 찾은 이름은 lost에 모아요. */
interface Swap { from: Guild; to: Guild; actor: Actor; lost: Set<string> }
const bare = (s: string) => s.normalize('NFKC').toLowerCase();
function channel(w: Swap, id: string | null | undefined): string {
    if (!id) return ''; const c = w.from.channels.cache.get(id); if (!c) return ''; const kind = (t: ChannelType) => t === ChannelType.GuildAnnouncement ? ChannelType.GuildText : t;
    const hit = w.to.channels.cache.find(x => bare(x.name) === bare(c.name) && kind(x.type) === kind(c.type)); if (!hit) w.lost.add(`#${c.name}`); return hit?.id ?? '';
}
function role(w: Swap, id: string | null | undefined, give = false): string {
    if (!id) return ''; const r = w.from.roles.cache.get(id); if (!r) return ''; const hit = w.to.roles.cache.find(x => x.id !== w.to.id && bare(x.name) === bare(r.name));
    if (hit && give) try { checkRole(w.to, hit.id, w.actor, true); } catch { w.lost.add(`@${r.name}`); return ''; } if (!hit) w.lost.add(`@${r.name}`); return hit?.id ?? '';
}
const keep = <T>(l: T[]) => l.filter(Boolean);
function field(w: Swap, f: Field, v: any): unknown {
    switch (f.t) {
        case 'channel': return channel(w, v); case 'role': return role(w, v, f.give); case 'channels': return keep((v as string[]).map(x => channel(w, x))); case 'roles': return keep((v as string[]).map(x => role(w, x, f.give)));
        case 'member': return w.to.members.cache.has(v) ? v : ''; case 'members': return (v as string[]).filter(x => w.to.members.cache.has(x)); case 'rows': return (v as any[]).map(r => fields(w, f.cols, r)); default: return v;
    }
}
const fields = (w: Swap, fs: Fields, v: Record<string, any>) => Object.fromEntries(Object.entries(fs).map(([k, f]) => [k, field(w, f, v[k] ?? f.def)]));
interface Part { name: string; read: (guildId: string) => unknown; copy: (w: Swap) => Promise<unknown> | unknown; back: (guildId: string, v: any) => unknown }
const feature = (id: string): [string, Part] => [id, {
    name: FEATURE_TAB[id]?.name ?? (id === 'security' ? '보안 알림 채널' : id), read: g => STORES.get(id)!.settings(g), back: (g, v) => STORES.get(id)!.patch(g, v),
    copy: async w => { const s = STORES.get(id)!; await s.save(w.to, fields(w, s.fields, s.settings(w.from.id)), w.actor); },
}];
const PARTS: Record<string, Part> = Object.fromEntries([
    ['automod', { name: '자동 관리와 제재 단계', read: autoModSettings, back: setAutoMod, copy: w => { const s = autoModSettings(w.from.id); setAutoMod(w.to.id, { ...s, exemptRoleIds: keep(s.exemptRoleIds.map(x => role(w, x))), ignoredChannelIds: keep(s.ignoredChannelIds.map(x => channel(w, x))) }); } } as Part],
    ['filter', { name: '욕설 필터 단어', read: filterSettings, back: setFilter, copy: w => setFilter(w.to.id, filterSettings(w.from.id)) } as Part],
    ['raid', { name: '레이드 방어', read: raidSettings, back: setRaidSettings, copy: w => { const s = raidSettings(w.from.id); return saveRaidSettings(w.to, { ...s, channelId: channel(w, s.channelId) || undefined, pingRoleId: role(w, s.pingRoleId) || undefined }); } } as Part],
    ['tts', { name: 'TTS 읽기 설정', read: ttsOptions, back: setTtsOptions, copy: w => setTtsOptions(w.to.id, ttsOptions(w.from.id)) } as Part],
    ['fun', { name: '포인트와 생일', read: funSettings, back: setFunSettings, copy: w => { const s = funSettings(w.from.id); setFunSettings(w.to.id, { ...s, gameChannels: keep(s.gameChannels.map(x => channel(w, x))), birthdayChannelId: channel(w, s.birthdayChannelId) || null, birthdayRoleId: role(w, s.birthdayRoleId, true) || null }); } } as Part],
    ...['photoonly', 'autothread', 'nickrule', 'partner', 'multicast', 'security', 'phish', 'hacked', 'adminguard', 'impersonate', 'privacymask', 'night', 'sanction', 'tempban', 'appeal', 'chlock', 'tickettype', 'faq', 'suggest', 'rating', 'transcript', 'rulequiz', 'greet', 'invites', 'onboard', 'inactive', 'boost', 'weekly', 'bump', 'duty', 'todo', 'quietch', 'capsule', 'entrance', 'soundboard'].map(feature),
]);
export const GROUPS: Record<string, { name: string; parts: string[] }> = {
    safety: { name: '보안 지킴이와 레이드 방어', parts: ['security', 'phish', 'hacked', 'adminguard', 'impersonate', 'privacymask', 'night', 'raid'] },
    mod: { name: '자동 관리와 제재', parts: ['automod', 'sanction', 'tempban', 'appeal', 'chlock', 'photoonly', 'autothread'] },
    help: { name: '문의와 의견', parts: ['tickettype', 'faq', 'suggest', 'rating', 'transcript'] },
    people: { name: '멤버 챙기기', parts: ['greet', 'invites', 'onboard', 'inactive', 'boost', 'rulequiz', 'nickrule'] },
    ops: { name: '운영과 홍보', parts: ['weekly', 'bump', 'duty', 'todo', 'quietch', 'partner', 'multicast'] },
    member: { name: '민쭌봇 (TTS, 포인트, 놀이)', parts: ['tts', 'filter', 'fun', 'capsule', 'entrance', 'soundboard'] },
};
const memberIn = async (g: Guild, userId: string) => g.members.cache.get(userId) ?? await g.members.fetch(userId).catch(() => null);
/** 두 서버 모두 어드민이어야 해요. 다른 서버에서도 직접 확인해요. */
async function adminIn(g: Guild, userId: string) { const m = await memberIn(g, userId); return m && memberLevel(m) === 'admin' ? m : null; }
async function myGuilds(guild: Guild, userId: string) {
    const out: Guild[] = []; for (const x of allGuilds(guild.client)) { const g = guildFor('manager', x.id, guild.client) ?? x; if (g.id !== guild.id && g.available !== false && await adminIn(g, userId)) out.push(g); } return out.sort((a, b) => a.name.localeCompare(b.name, 'ko')).slice(0, 25);
}
export async function copyTo(source: Guild, targetId: unknown, groups: string[], userId: string) {
    const raw = allGuilds(source.client).find(g => g.id === targetId), to = raw && (guildFor('manager', raw.id, source.client) ?? raw), member = to && await adminIn(to, userId);
    if (!to || !member || to.id === source.id) throw new Error('어드민으로 있는 다른 서버를 골라 주세요.'); if (!await adminIn(source, userId)) throw new Error('이 서버의 어드민만 설정을 복사할 수 있어요.');
    const want = groups.filter(k => Object.prototype.hasOwnProperty.call(GROUPS, k)); if (!want.length) throw new Error('복사할 설정을 하나 이상 골라 주세요.');
    return ensureNoRace(`copycfg:${to.id}`, async () => {
        const actor: Actor = { id: userId, member }, parts = want.flatMap(k => GROUPS[k].parts), before = Object.fromEntries(parts.map(k => [k, structuredClone(PARTS[k].read(to.id))])), lost = new Set<string>(), done: string[] = [], fails: string[] = [];
        store.update(to.id, d => { d.last = { from: source.name, at: Date.now(), by: userId, before }; });
        for (const k of parts) try { await PARTS[k].copy({ from: source, to, actor, lost }); done.push(PARTS[k].name); } catch (e) { fails.push(`${PARTS[k].name}: ${friendly(e)}`); }
        return { name: to.name, done, fails, lost: [...lost] };
    });
}
function undo(guildId: string, now = Date.now()) {
    const l = store.get(guildId).last; if (!l || now - l.at > WEEK) throw new Error('되돌릴 복사 기록이 없어요.'); const fails: string[] = [];
    for (const [k, v] of Object.entries(l.before)) try { PARTS[k]?.back(guildId, v); } catch (e) { fails.push(`${PARTS[k].name}: ${friendly(e)}`); } store.update(guildId, d => { d.last = null; }); return fails;
}
const notes = (r: Awaited<ReturnType<typeof copyTo>>) => [`${r.name} 서버로 ${r.done.length}가지를 복사했어요.`, ...(r.lost.length ? [`이름이 같은 채널이나 역할이 없어서 비워 둔 것: ${r.lost.slice(0, 20).join(', ')}${r.lost.length > 20 ? ` 외 ${r.lost.length - 20}개` : ''}`] : []), ...(r.fails.length ? [`복사하지 못한 것\n${r.fails.slice(0, 12).join('\n')}`] : [])];
const data = new SlashCommandBuilder().setName('설정복사').setDescription('이 서버의 봇 설정을 내 다른 서버로 복사해요 (어드민)').setDMPermission(false).setDefaultMemberPermissions(8)
    .addStringOption(o => o.setName('서버').setDescription('설정을 받을 서버').setRequired(true).setAutocomplete(true)).addStringOption(o => o.setName('설정').setDescription('비우면 모두 복사해요').addChoices(...Object.entries(GROUPS).map(([value, g]) => ({ value, name: g.name }))));
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond((await myGuilds(i.guild, i.user.id)).filter(g => g.name.includes(q)).map(g => ({ name: g.name.slice(0, 100), value: g.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => { const k = i.options.getString('설정'), r = await copyTo(managerGuild(i.guild!), i.options.getString('서버', true), k ? [k] : Object.keys(GROUPS), i.user.id); return { embeds: [card(r.fails.length ? 'warn' : 'ok', '📋 설정을 복사했어요', `${notes(r).join('\n\n')}\n\n-# 받은 서버의 대시보드에서 7일 안에 되돌릴 수 있어요.`)], components: withDashboard([], 'setups', i.guildId!) }; }),
};
export const copycfg: Feature = {
    id: 'copycfg', store, commands: [command], isOn: () => null,
    adminActions: {
        run: async c => { const r = await copyTo(managerGuild(c.guild), c.b.to, Object.keys(GROUPS).filter(k => c.b[k] === true), c.userId); return { toast: '복사했어요.', notes: notes(r) }; },
        undo: c => { const f = undo(c.guild.id); return { toast: '복사하기 전 설정으로 되돌렸어요.', notes: f }; },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), list = c.level === 'admin' ? await myGuilds(guild, c.userId) : [], last = store.get(guild.id).last;
        return [
            { kind: 'intro', text: '이 서버에서 정한 봇 설정을 내 다른 서버로 한 번에 복사해요. 채널과 역할은 이름이 같은 것으로 이어요. 경고나 포인트 같은 기록은 옮기지 않아요.', commands: ['/설정복사'] },
            ...(last && Date.now() - last.at < WEEK ? [{ kind: 'note' as const, tone: 'warn' as const, title: `${last.from} 서버의 설정을 받았어요`, text: `${kstText(last.at)}에 복사했어요. 7일 안에는 받기 전 설정으로 되돌릴 수 있어요. 그 뒤에 바꾼 설정도 함께 돌아가요.`, buttons: [{ label: '받기 전으로 되돌리기', tone: 'danger' as const, action: 'copycfg.undo', confirm: '복사하기 전 설정으로 되돌릴까요?' }] }] : []),
            list.length ? { kind: 'form', title: '다른 서버로 복사하기', note: '받는 서버의 같은 설정은 이 서버 것으로 바뀌어요. 켜져 있는 기능은 그 서버에서도 바로 켜져요.', action: 'copycfg.run', button: '복사하기', fresh: true, fields: [{ key: 'to', t: 'select', label: '받을 서버', value: list[0].id, opts: list.map(g => [g.id, g.name] as [string, string]) }, ...Object.entries(GROUPS).map(([key, g]) => ({ key, t: 'toggle' as const, label: g.name, value: false, hint: g.parts.map(p => PARTS[p].name).join(', ') }))] }
                : { kind: 'note', title: '복사할 서버가 없어요', text: '만준봇이 있고 내가 어드민인 서버가 하나 더 있어야 해요.' },
        ] as Section[];
    },
};
