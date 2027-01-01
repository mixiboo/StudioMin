import fs from 'node:fs/promises';
import path from 'node:path';
import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Role } from 'discord.js';
import { checkRole, managerGuild, needPerm, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { ensureNoRace } from '../lock';
import { actorOf, answer, card, featureStore, kstText, loadAll, missingPerms, needStaff, type Command, type Feature, type Item, type Section } from '../kit';

// 역할 정리: 아무도 갖고 있지 않은 역할을 찾아 지워요. 봇 설정이나 채널 권한에 쓰이는 역할은 따로 표시하고, 지운 역할은 다시 만들 수 있어요.

interface Gone { id: string; name: string; color: number; hoist: boolean; mentionable: boolean; perms: string; at: number; by: string }
export const store = featureStore('rolesweep', {}, () => ({ gone: [] as Gone[], keep: [] as string[] }));
let cache: { at: number; text: string } | undefined;
/** 봇이 저장한 설정 파일에 이 역할이 적혀 있는지 봐요. 기능이 늘어도 따로 고치지 않아도 돼요. */
async function savedText(now = Date.now()) {
    if (cache && now - cache.at < 30_000) return cache.text; const dirs = [...new Set([path.resolve('data'), path.resolve(process.env.FEATURES_DIR || 'data'), process.cwd()])], out: string[] = [];
    for (const dir of dirs) for (const f of await fs.readdir(dir).catch(() => [] as string[])) if (f.endsWith('.json') && !/^(package|tsconfig|f-rolesweep)/.test(f)) out.push(await fs.readFile(path.join(dir, f), 'utf8').catch(() => ''));
    cache = { at: now, text: out.join('\n') }; return cache.text;
}
interface Found { role: Role; bot: boolean; channels: number }
export async function empties(guild: Guild, fresh = false): Promise<Found[]> {
    await loadAll(guild); if (guild.members.cache.size < guild.memberCount) { if (fresh) await guild.members.fetch().catch(() => null); if (guild.members.cache.size < guild.memberCount) throw new Error('멤버 목록을 아직 다 불러오지 못했어요. 10분쯤 뒤에 다시 열어 주세요.'); }
    const used = new Set<string>(); for (const m of guild.members.cache.values()) for (const id of m.roles.cache.keys()) used.add(id); if (fresh) cache = undefined; const text = await savedText(), keep = new Set(store.get(guild.id).keep);
    return [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed && !used.has(r.id) && !keep.has(r.id)).map(role => ({ role, bot: text.includes(role.id), channels: guild.channels.cache.filter(c => 'permissionOverwrites' in c && c.permissionOverwrites.cache.has(role.id)).size })).sort((a, b) => Number(a.bot) - Number(b.bot) || a.channels - b.channels || a.role.position - b.role.position);
}
async function wipe(guild: Guild, ids: string[], a: Actor) {
    needPerm(a, P.ManageRoles, '역할 관리', ['decor']);
    return ensureNoRace(`roles:${guild.id}`, async () => {
        const now = await empties(guild, true); let done = 0; const fails: string[] = [];
        for (const id of ids) {
            const x = now.find(y => y.role.id === id); if (!x) { fails.push(`${guild.roles.cache.get(id)?.name ?? '없는 역할'}: 그사이 누가 받았거나 이미 지워졌어요.`); continue; }
            try { const r = checkRole(guild, id, a), g: Gone = { id, name: r.name, color: r.color, hoist: !!r.hoist, mentionable: !!r.mentionable, perms: String(r.permissions.bitfield), at: Date.now(), by: a.id }; await r.delete('역할 정리').catch(() => { throw new Error('지우지 못했어요. 봇 역할 위치와 권한을 확인해 주세요.'); }); store.update(guild.id, d => { d.gone = [g, ...d.gone].slice(0, 50); }); done++; } catch (e) { fails.push(`${x.role.name}: ${(e as Error).message}`); }
        }
        return { done, fails };
    });
}
async function remake(guild: Guild, id: unknown, a: Actor) {
    needPerm(a, P.ManageRoles, '역할 관리', ['decor']); const g = store.get(guild.id).gone.find(x => x.id === id); if (!g) throw new Error('지운 기록을 찾지 못했어요.');
    // 누른 사람과 봇이 갖고 있지 않은 권한은 빼고 만들어요. 역할을 되살려서 권한을 얻지 못하게요.
    const has = (guild.members.me?.permissions.bitfield ?? 0n) & (a.member ? a.member.permissions.bitfield : ~0n), perms = BigInt(g.perms), ok = perms & has;
    await guild.roles.create({ name: g.name, colors: { primaryColor: g.color }, hoist: g.hoist, mentionable: g.mentionable, permissions: ok, reason: '역할 정리 되돌리기' }).catch(() => { throw new Error('역할을 만들지 못했어요. 봇에 역할 관리 권한이 있는지 확인해 주세요.'); });
    store.update(guild.id, d => { d.gone = d.gone.filter(x => x.id !== g.id); }); return `@${g.name} 역할을 다시 만들었어요.${ok !== perms ? ' 줄 수 없는 권한은 빼고 만들었어요.' : ''}`;
}
const free = (l: Found[]) => l.filter(x => !x.bot && !x.channels);
const data = new SlashCommandBuilder().setName('빈역할').setDescription('아무도 없는 역할을 찾아요 (관리진)').setDMPermission(false);
const command: Command = { data, execute: (i: ChatInputCommandInteraction) => answer(i, async () => { const guild = managerGuild(i.guild!); needStaff(actorOf(i as any), 'decor'); const l = await empties(guild); return { embeds: [card('info', '🏷️ 아무도 없는 역할', l.slice(0, 30).map(x => `• <@&${x.role.id}>${x.bot ? ' · 봇 설정에 쓰여요' : x.channels ? ` · 채널 ${x.channels}곳의 권한에 쓰여요` : ''}`).join('\n') || '모든 역할을 누군가 갖고 있어요.', l.length ? [['지우려면', '대시보드의 서버 정리에서 골라 지울 수 있어요.']] : [])], components: withDashboard([], 'tidy', guild.id) }; }) };
export const rolesweep: Feature = {
    id: 'rolesweep', store, commands: [command], isOn: () => null,
    actions: {
        drop: async c => { const r = await wipe(managerGuild(c.guild), [String(c.b.id)], actorOf(c)); if (!r.done) throw new Error(r.fails[0]); return { toast: '역할을 지웠어요.' }; },
        all: async c => { const g = managerGuild(c.guild), r = await wipe(g, free(await empties(g, true)).map(x => x.role.id), actorOf(c)); return { toast: `역할 ${r.done}개를 지웠어요.`, notes: r.fails.slice(0, 10) }; },
        keep: c => { const id = String(c.b.id); if (!c.guild.roles.cache.has(id)) throw new Error('역할을 찾지 못했어요.'); store.update(c.guild.id, d => { d.keep = [...new Set([...d.keep, id])].filter(x => c.guild.roles.cache.has(x)); }); }, unkeep: c => { store.update(c.guild.id, d => { d.keep = []; }); },
        remake: async c => ({ toast: await remake(managerGuild(c.guild), c.b.id, actorOf(c)) }),
    },
    sections: async c => {
        const guild = managerGuild(c.guild), d = store.get(guild.id), intro = { kind: 'intro' as const, text: '아무도 갖고 있지 않은 역할을 찾아요. 봇 설정이나 채널 권한에 쓰이는 역할은 지우기 전에 한 번 더 확인해 주세요.', commands: ['/빈역할'], warn: missingPerms(guild, 'ManageRoles') };
        let l: Found[]; try { l = await empties(guild); } catch (e) { return [intro, { kind: 'note', tone: 'warn', text: (e as Error).message }]; }
        const clean = free(l);
        return [
            intro, { kind: 'stats', items: [{ label: '모든 역할', value: `${guild.roles.cache.size - 1}개` }, { label: '아무도 없는 역할', value: `${l.length}개` }, { label: '바로 지워도 되는 역할', value: `${clean.length}개` }] },
            { kind: 'list', title: '아무도 없는 역할', empty: '모든 역할을 누군가 갖고 있어요.', buttons: clean.length > 1 ? [{ label: `쓰이지 않는 ${clean.length}개 모두 지우기`, tone: 'danger', action: 'rolesweep.all', confirm: `봇 설정과 채널 권한에 쓰이지 않는 역할 ${clean.length}개를 지울까요?` }] : [], items: l.slice(0, 80).map((x): Item => ({ title: `@${x.role.name}`, sub: x.bot ? '봇 설정에 쓰여요. 지우면 그 기능이 멈출 수 있어요' : x.channels ? `채널 ${x.channels}곳의 권한에 쓰여요` : '어디에도 쓰이지 않아요', badge: x.bot ? '봇이 써요' : x.channels ? '채널 권한' : '안 써요', tone: x.bot || x.channels ? 'warn' : 'off', buttons: [{ label: '남겨 두기', action: 'rolesweep.keep', data: { id: x.role.id }, ok: '다음부터 찾지 않아요' }, { label: '지우기', tone: 'danger', action: 'rolesweep.drop', data: { id: x.role.id }, confirm: x.bot ? '봇 설정에 쓰이는 역할이에요. 지우면 그 기능이 멈출 수 있어요. 그래도 지울까요?' : '이 역할을 지울까요?' }] })) },
            { kind: 'list', title: '지운 역할', note: '다시 만들면 같은 이름과 색, 권한으로 새로 생겨요. 채널마다 따로 준 권한은 돌아오지 않아요.', empty: '아직 없어요.', items: d.gone.map((g): Item => ({ title: `@${g.name}`, sub: `${kstText(g.at)}에 지움`, buttons: [{ label: '다시 만들기', action: 'rolesweep.remake', data: { id: g.id } }] })) },
            ...(d.keep.length ? [{ kind: 'note' as const, title: `남겨 두기로 한 역할 ${d.keep.length}개`, text: d.keep.map(x => `@${guild.roles.cache.get(x)?.name ?? '없는 역할'}`).join(', '), buttons: [{ label: '다시 모두 찾기', action: 'rolesweep.unkeep' }] }] : []),
        ] as Section[];
    },
};
