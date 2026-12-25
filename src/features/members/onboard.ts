import { onUserDelete } from '../../utils/jsonStore';
import { ActionRowBuilder, SlashCommandBuilder, StringSelectMenuBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember } from 'discord.js';
import { checkRole, managerGuild, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, answer, avatarOf, btn, card, featureStore, formSection, kstText, loadPeople, missingPerms, modal, nameOf, needStaff, row, type Command, type Feature, type Section } from '../kit';

// 36. 새 멤버 길잡이: 규칙 읽기 → 역할 고르기 → 자기소개를 차례로 하고, 다 하면 역할을 줘요. 정하지 않은 단계는 건너뛰어요.

type Step = 'rules' | 'roles' | 'intro';
const STEP: Record<Step, string> = { rules: '규칙 읽기', roles: '역할 고르기', intro: '자기소개' };
interface Progress { at: number; did: Step[]; done?: number }
export const store = featureStore('onboard', {
    enabled: F.toggle(false, '길잡이 사용', { slash: '켜기' }),
    channelId: F.channel('시작 버튼을 올릴 채널'),
    title: F.text('👋 서버에 온 것을 환영해요', 100, '안내 제목', { min: 1 }),
    text: F.area('아래 버튼을 누르면 서버를 시작하는 방법을 차례로 알려 드려요. 1분이면 끝나요.', 1000, '안내 글', { min: 1 }),
    rules: F.area('', 3500, '규칙', { group: '1. 규칙 읽기', hint: '비우면 이 단계를 건너뛰어요' }),
    roles: F.roles('고를 수 있는 역할', { give: true, group: '2. 역할 고르기', hint: '비우면 이 단계를 건너뛰어요' }),
    introId: F.channel('자기소개를 올릴 채널', { group: '3. 자기소개', hint: '비우면 이 단계를 건너뛰어요' }),
    ask: F.text('닉네임, 좋아하는 게임, 하고 싶은 말을 적어 주세요', 100, '자기소개 칸에 보일 안내', { group: '3. 자기소개' }),
    doneRole: F.role('다 하면 줄 역할', { give: true, group: '끝나면' }),
}, () => ({ people: {} as Record<string, Progress>, panel: null as [string, string] | null }), {
    check: next => { if (!next.enabled) return; if (!next.channelId) throw new Error('시작 버튼을 올릴 채널을 골라주세요.'); if (!stepsOf(next).length) throw new Error('규칙, 역할, 자기소개 중 하나는 정해 주세요.'); },
    after: async (guild, next) => {
        const p = store.get(guild.id).panel; if (!next.enabled) return; if (!p || p[0] !== next.channelId) return '아래 "시작 버튼 올리기"를 눌러야 멤버에게 보여요.';
        const ok = await textChannelOf(managerGuild(guild), p[0])?.messages.edit(p[1], panel(guild.id)).then(() => true, () => false); if (!ok) { store.update(guild.id, d => { d.panel = null; }); return '올려 둔 시작 버튼이 없어졌어요. 다시 올려 주세요.'; }
    },
});
type Settings = ReturnType<typeof store.settings>;
const stepsOf = (s: Settings): Step[] => [...(s.rules ? ['rules' as const] : []), ...(s.roles.length ? ['roles' as const] : []), ...(s.introId ? ['intro' as const] : [])];
const panel = (guildId: string) => { const s = store.settings(guildId); return { embeds: [card('info', s.title, s.text)], components: withDashboard([row(btn('onboard:start', '시작하기', 'green', { emoji: '👋' }))], 'newcomers', guildId) }; };
const left = (s: Settings, p?: Progress) => stepsOf(s).filter(x => !p?.did.includes(x));

/** 다음에 할 일을 보여 주고, 다 했으면 역할을 줘요. */
async function next(guild: Guild, m: GuildMember, note = '') {
    const s = store.settings(guild.id), p = store.get(guild.id).people[m.id], rest = left(s, p), all = stepsOf(s), head = `${note ? note + '\n\n' : ''}`, count = `${all.length - rest.length + 1}/${all.length}`;
    if (!rest.length) return finish(guild, m, head);
    if (rest[0] === 'rules') return { embeds: [card('info', `${count} 규칙을 읽어 주세요`, head + s.rules)], components: [row(btn('onboard:agree', '읽었고 지킬게요', 'green', { emoji: '✅' }))] };
    if (rest[0] === 'roles') {
        const list = s.roles.map(id => guild.roles.cache.get(id)).filter(r => !!r).slice(0, 25);
        const menu = new StringSelectMenuBuilder().setCustomId('onboard:roles').setPlaceholder('받고 싶은 역할').setMinValues(1).setMaxValues(Math.max(1, list.length)).addOptions(list.map(r => ({ label: r!.name.slice(0, 100), value: r!.id, default: m.roles.cache.has(r!.id) })));
        return { embeds: [card('info', `${count} 역할을 골라 주세요`, `${head}여러 개를 골라도 돼요. 필요 없으면 건너뛰세요.`)], components: [...(list.length ? [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] : []), row(btn('onboard:skip', '건너뛰기'))] };
    }
    return { embeds: [card('info', `${count} 자기소개를 남겨 주세요`, `${head}적은 글은 <#${s.introId}>에 올라가요.`)], components: [row(btn('onboard:intro', '자기소개 쓰기', 'blue', { emoji: '✏️' }))] };
}
async function finish(guild: Guild, m: GuildMember, head: string) {
    const s = store.settings(guild.id), p = store.get(guild.id).people[m.id]; let gave = '', trouble = '';
    if (s.doneRole && !m.roles.cache.has(s.doneRole)) {
        // 정한 뒤에 관리 권한이 생긴 역할은 저절로 퍼지면 위험해서 주지 않아요.
        try { const r = checkRole(guild, s.doneRole, { id: '', member: null }, true); await m.roles.add(r.id, '새 멤버 길잡이를 마침'); gave = ` ${r.name} 역할을 받았어요.`; } catch { trouble = '\n역할을 주지 못했어요. 관리진에게 알려 주세요.'; }
    }
    if (!p?.done && !trouble) store.update(guild.id, d => { d.people = { ...d.people, [m.id]: { at: p?.at ?? Date.now(), did: p?.did ?? [], done: Date.now() } }; });
    return { embeds: [card(trouble ? 'warn' : 'ok', trouble ? '거의 다 됐어요' : p?.done && !gave ? '이미 모두 마쳤어요' : '🎉 모두 마쳤어요', `${head}이제 서버에서 즐겁게 놀아요.${gave}${trouble}`)], components: trouble ? [row(btn('onboard:start', '다시 해 보기'))] : [] };
}
function mark(guildId: string, userId: string, step: Step) { store.update(guildId, d => { const p = d.people[userId] ?? { at: Date.now(), did: [] }; d.people = { ...d.people, [userId]: { ...p, did: p.did.includes(step) ? p.did : [...p.did, step] } }; }); }
/** 지금 할 차례인지 봐요. 예전 화면의 버튼을 눌러도 순서를 건너뛸 수 없어요. */
function turn(guildId: string, userId: string, step: Step) { const s = store.settings(guildId); if (!s.enabled) throw new Error('길잡이가 꺼져 있어요.'); if (left(s, store.get(guildId).people[userId])[0] !== step) throw new Error('이미 했거나 아직 차례가 아니에요. 시작하기를 다시 눌러 주세요.'); return s; }
async function post(g: Guild) {
    const guild = managerGuild(g), s = store.settings(guild.id), ch = textChannelOf(guild, s.channelId); if (!s.enabled || !ch) throw new Error('길잡이를 켜고 채널을 먼저 정해 주세요.');
    const m = await ch.send(panel(guild.id)); store.update(guild.id, d => { d.panel = [ch.id, m.id]; }); return ch;
}
const data = new SlashCommandBuilder().setName('길잡이').setDescription('규칙, 역할, 자기소개를 차례로 해요').setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('길잡이를 시작하거나 이어서 해요')).addSubcommand(s => s.setName('올리기').setDescription('정한 채널에 시작 버튼을 올려요 (관리진)'));
const start = (i: any) => { if (!store.settings(i.guildId).enabled) throw new Error('이 서버는 길잡이를 아직 켜지 않았어요.'); return next(i.guild, i.member); };
const command: Command = { data, execute: (i: ChatInputCommandInteraction) => answer(i, async () => { if (i.options.getSubcommand() === '시작') return start(i); needStaff(actorOf(i as any), 'welcome'); return `#${(await post(i.guild!)).name}에 시작 버튼을 올렸어요.`; }) };

export const onboard: Feature = {
    id: 'onboard', store, commands: [command],
    interact: async (i, [what]) => {
        const g: Guild = i.guild, m: GuildMember = i.member, id = m.id, guildId = g.id, fresh = what === 'start' && !i.message?.flags?.has?.(64);
        if (what === 'start') return answer(i, () => start(i), { update: !fresh });
        if (what === 'intro') { try { turn(guildId, id, 'intro'); } catch (e) { return answer(i, () => { throw e; }); } return i.showModal(modal('onboard:say', '자기소개', [{ id: 'text', label: '나를 소개해 주세요', ph: store.settings(guildId).ask, para: true, min: 2, max: 1500 }])); }
        return answer(i, async () => {
            if (what === 'agree') { turn(guildId, id, 'rules'); mark(guildId, id, 'rules'); return next(g, m); }
            if (what === 'skip') { turn(guildId, id, 'roles'); mark(guildId, id, 'roles'); return next(g, m); }
            if (what === 'roles') {
                const s = turn(guildId, id, 'roles'), want = (i.values as string[]).filter(r => s.roles.includes(r)); if (!want.length) throw new Error('고를 수 없는 역할이에요. 시작하기를 다시 눌러 주세요.');
                const safe = want.filter(r => { try { checkRole(g, r, { id: '', member: null }, true); return true; } catch { return false; } }); if (safe.length) await m.roles.add(safe, '새 멤버 길잡이에서 고름');
                mark(guildId, id, 'roles'); return next(g, m, safe.length < want.length ? `역할 ${want.length - safe.length}개는 봇이 줄 수 없었어요.` : '역할을 받았어요.');
            }
            if (what === 'say') {
                const s = turn(guildId, id, 'intro'), ch = textChannelOf(managerGuild(g), s.introId); if (!ch) throw new Error('자기소개 채널이 없어졌어요. 관리진에게 알려 주세요.');
                await ch.send({ content: `<@${id}>`, embeds: [card('blue', `👋 ${m.displayName} 님의 자기소개`, i.fields.getTextInputValue('text')).setThumbnail(m.displayAvatarURL({ size: 128 }))], allowedMentions: { parse: [] } });
                mark(guildId, id, 'intro'); return next(g, m, '자기소개를 올렸어요.');
            }
        }, { update: true });
    },
    on: { guildMemberRemove: (m: GuildMember) => { if (store.get(m.guild.id).people[m.id]) store.update(m.guild.id, d => { const { [m.id]: _, ...rest } = d.people; d.people = rest; }); } },
    actions: { panel: async c => ({ toast: `#${(await post(c.guild)).name}에 올렸어요.` }) },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), all = Object.entries(store.get(guild.id).people).sort((a, b) => b[1].at - a[1].at); await loadPeople(guild, all.slice(0, 40).map(x => x[0]));
        const done = all.filter(x => x[1].done).length;
        return [
            { kind: 'intro', on: s.enabled, text: '새로 온 멤버가 버튼 하나로 규칙 읽기, 역할 고르기, 자기소개를 차례로 해요. 다 하면 역할을 줘요.', commands: ['/길잡이 시작'], warn: missingPerms(guild, 'ManageRoles'), buttons: s.enabled ? [{ label: '시작 버튼 올리기', action: 'onboard.panel' }] : [] },
            { kind: 'stats', items: [{ label: '시작한 멤버', value: `${all.length}명` }, { label: '모두 마친 멤버', value: `${done}명` }, { label: '하다가 멈춘 멤버', value: `${all.length - done}명` }] },
            formSection('설정', store.fields, s, guild, { action: 'onboard.save' }),
            { kind: 'list', title: '최근에 시작한 멤버', empty: '아직 없어요.', items: all.slice(0, 40).map(([id, p]) => ({ title: nameOf(guild, id), sub: `${kstText(p.at)}에 시작`, avatar: avatarOf(guild, id), badge: p.done ? '마쳤어요' : `다음: ${STEP[left(s, p)[0]] ?? '마무리'}`, tone: p.done ? 'ok' as const : 'warn' as const })) },
        ] as Section[];
    },
};

onUserDelete('길잡이 진행 기록', (guildId, userId) => userId in store.get(guildId).people && store.update(guildId, d => delete d.people[userId]));
