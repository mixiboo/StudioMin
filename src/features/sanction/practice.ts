import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember } from 'discord.js';
import { activeWarnings, autoModSettings, checkMessage, nextPunishment, punishText, punishmentFor, setRehearsal, timeoutBlocker } from '../../services/moderation';
import { managerGuild } from '../../services/opsShared';
import { findProfanity } from '../../services/profanity';
import { withDashboard } from '../../utils/dashboardLink';
import { detectPhish, store as phish } from '../safety/phish';
import { ACTION_NAMES } from '../safety/shared';
import { F, actorOf, addOptions, answer, avatarOf, card, defaults, eachGuild, fieldViews, formSection, kstText, loadPeople, needStaff, paused, settingsReply, stamp, type Command, type Feature, type Item, type Section } from '../kit';
import { note, practising, store } from './practiceState';

// 연습 모드: 자동 관리가 누구를 왜 제재했을지 실제로 걸기 전에 미리 봐요. 글과 경고를 넣어 바로 시험할 수도 있어요.
// 레이드 방어와 관리자 보호, 직접 누르는 제재는 연습 모드에서도 그대로 움직여요.

/** 경고를 하나 더 받으면 어떻게 되는지. extra는 연습에서 받은 셈인 경고 수예요. */
export async function wouldWarn(member: GuildMember, extra = 0): Promise<{ count: number; text: string }> {
    const gid = member.guild.id, count = activeWarnings(gid, member.id).length + extra + 1, step = punishmentFor(gid, count), next = nextPunishment(gid, count);
    if (!step) return { count, text: `경고 ${count}회${next ? ` (경고 ${next.count}회에 ${punishText(next)})` : ''}` };
    const me = member.guild.members.me ?? await member.guild.members.fetchMe(), no = step.action === 'timeout' ? timeoutBlocker(member, me) : member.id === member.guild.ownerId || member.permissions.has(P.Administrator) ? '서버 주인이나 관리자는 자동으로 처리하지 않아요.' : (step.action === 'kick' ? member.kickable : member.bannable) ? '' : '봇 권한이나 역할 순서 때문에 처리하지 못해요.';
    return { count, text: `경고 ${count}회, ${punishText(step)}${no ? `. 하지만 실제로는 걸리지 않아요: ${no}` : ''}` };
}
setRehearsal((m, member, reason) => {
    const g = m.guild!; if (!practising(g.id)) return false; const extra = store.get(g.id).log.filter(x => x.warn && x.userId === member.id).length;
    void wouldWarn(member, extra).then(r => note(m, reason, `글 지움 · ${r.text}`, true)).catch(() => {}); return true;
});
let turn = 0;
/** 이 글을 올리면 어떤 기능이 잡는지 봐요. 실제 도배 기록을 건드리지 않게 없는 사람 이름으로 검사해요. */
export function tryText(guildId: string, text: string): { name: string; hit: string; on: boolean }[] {
    const s = autoModSettings(guildId), p = phish.settings(guildId), auto = s.enabled ? checkMessage(guildId, `practice-${++turn}`, text, Date.now()) : undefined, bad = findProfanity(text, guildId, true), ph = detectPhish(text, p);
    return [
        { name: '자동 관리', on: s.enabled, hit: auto ? `${auto}(으)로 글을 지우고 경고해요` : bad ? `'${bad}' 욕설이 있지만 욕설 검사가 꺼져 있어요` : '' },
        { name: '피싱 차단', on: p.enabled, hit: ph ? `${ph.why} ${p.enabled ? `글을 지우고 ${p.action === 'delete' ? '알려요' : `${ACTION_NAMES[p.action]} 처리해요`}` : '꺼져 있어서 막지 않아요'}` : '' },
    ];
}
const lines = (l: ReturnType<typeof tryText>) => l.map(x => `• **${x.name}**${x.on ? '' : ' (꺼짐)'}: ${x.hit || '걸리지 않아요'}`).join('\n');
const WHO = { member: F.member('멤버', { must: true }) }, TEXT = { text: F.area('', 1500, '시험할 글', { min: 1, ph: '올라올 만한 글을 적어 보세요' }) };
async function target(guild: Guild, id: unknown) { const m = typeof id === 'string' && /^\d{15,22}$/.test(id) ? await guild.members.fetch(id).catch(() => null) : null; if (!m) throw new Error('이 서버에 있는 멤버를 골라 주세요.'); if (m.user.bot) throw new Error('봇에게는 경고를 줄 수 없어요.'); return m; }
const data = new SlashCommandBuilder().setName('연습모드').setDescription('제재가 실제로 걸리기 전에 결과만 미리 봐요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('글').setDescription('이 글을 올리면 어떻게 되는지 봐요').addStringOption(o => o.setName('내용').setDescription('시험할 글').setRequired(true).setMaxLength(1500)))
    .addSubcommand(s => s.setName('경고').setDescription('이 멤버가 경고를 더 받으면 어떻게 되는지 봐요').addUserOption(o => o.setName('멤버').setDescription('볼 멤버').setRequired(true)))
    .addSubcommand(s => s.setName('결과').setDescription('연습 중에 제재받았을 글을 봐요')).addSubcommand(s => addOptions(s.setName('설정').setDescription('연습 모드를 켜고 꺼요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), a = actorOf(i as any); if (sub === '경고') { needStaff(a, 'members', 'moderation'); const m = await target(guild, i.options.getUser('멤버', true).id); return { embeds: [card('info', '🧪 경고를 더 받는다면', `<@${m.id}> 님은 ${(await wouldWarn(m)).text}이 돼요.\n실제로 경고를 주지는 않았어요.`)] }; }
        needStaff(a, 'moderation'); if (sub === '설정') return settingsReply(i, 'practice', store); if (sub === '글') return { embeds: [card('info', '🧪 이 글을 올린다면', `${lines(tryText(guild.id, i.options.getString('내용', true)))}\n\n짧은 시간에 되풀이해서 걸리는 도배는 글 하나로는 알 수 없어요.`)] };
        const d = store.get(guild.id); return { embeds: [card(practising(guild.id) ? 'warn' : 'info', '🧪 연습 모드 결과', `${practising(guild.id) ? `${stamp(d.until)}에 저절로 꺼져요.` : '지금은 꺼져 있어요.'}\n\n${d.log.slice(0, 10).map(x => `• <@${x.userId}> [${x.why}](${x.url}): ${x.result}`).join('\n') || '아직 걸린 글이 없어요.'}`)], components: withDashboard([], 'sanctions', guild.id) };
    }),
};
export const practice: Feature = {
    id: 'practice', store, commands: [command], isOn: g => practising(g) ? true : null,
    tick: (client, now) => paused('practice') ? undefined : eachGuild(store, 'manager', client, g => { if (store.settings(g.id).enabled && store.get(g.id).until <= now) store.patch(g.id, { enabled: false }); }),
    actions: {
        text: c => { const t = String(c.b.text ?? '').trim(); if (!t) throw new Error('시험할 글을 적어 주세요.'); return { title: '이 글을 올린다면', show: [{ kind: 'list', title: '결과', note: '짧은 시간에 되풀이해서 걸리는 도배는 글 하나로는 알 수 없어요.', empty: '', items: tryText(c.guild.id, t.slice(0, 1500)).map((x): Item => ({ title: x.name, text: x.hit || '걸리지 않아요', badge: !x.on ? '꺼짐' : x.hit ? '걸려요' : '괜찮아요', tone: !x.on ? 'off' : x.hit ? 'warn' : 'ok' })) }] }; },
        warn: async c => { const m = await target(managerGuild(c.guild), c.b.member); return { title: '경고를 더 받는다면', show: [{ kind: 'note', title: m.displayName, text: `${(await wouldWarn(m)).text}이 돼요.\n실제로 경고를 주지는 않았어요.` }] }; },
        clear: c => { store.update(c.guild.id, d => { d.log = []; }); return { toast: '연습 기록을 비웠어요.' }; },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), d = store.get(guild.id), on = practising(guild.id), auto = autoModSettings(guild.id).enabled; await loadPeople(guild, d.log.slice(0, 30).map(x => x.userId));
        return [
            { kind: 'intro', on, text: '자동 관리가 누구를 왜 제재했을지, 실제로 걸기 전에 미리 봐요. 레이드 방어와 관리자 보호, 직접 누르는 제재는 그대로 움직여요.', commands: ['/연습모드 글', '/연습모드 경고', '/연습모드 결과'], warn: [...(on ? [`지금은 연습 중이라 자동 관리가 아무도 제재하지 않아요. ${kstText(d.until)}에 저절로 꺼져요.`] : []), ...(auto ? [] : ['자동 관리가 꺼져 있어요. 자동 관리를 켜야 연습할 수 있어요.'])] },
            formSection('연습 모드', store.fields, store.settings(guild.id), guild, { action: 'practice.save' }),
            { kind: 'form', title: '글 시험하기', note: '채널에 올리지 않고 여기서만 검사해요.', action: 'practice.text', button: '시험하기', fields: fieldViews(TEXT, defaults(TEXT), guild) },
            { kind: 'form', title: '경고 시험하기', note: '이 멤버가 경고를 하나 더 받으면 어떻게 되는지 봐요.', action: 'practice.warn', button: '미리 보기', fields: fieldViews(WHO, defaults(WHO), guild) },
            { kind: 'list', title: '연습 중에 걸린 글', note: '연습 모드를 새로 켜면 비워져요.', empty: '아직 없어요.', items: d.log.slice(0, 30).map((x): Item => ({ title: x.name, sub: `${kstText(x.at)} · ${x.why}`, text: x.result, avatar: avatarOf(guild, x.userId), buttons: [{ label: '글 보기', href: x.url }] })), buttons: d.log.length ? [{ label: '기록 비우기', action: 'practice.clear', confirm: '연습 기록을 비울까요?' }] : [] },
        ] as Section[];
    },
};
