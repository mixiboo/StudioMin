import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { textIn } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { ticketSystem } from '../../utils/ticketSystem';
import { F, actorOf, addOptions, answer, card, featureStore, formSection, settingsReply, type Command, type Feature, type Section } from '../kit';

// 32. 자동 답변: 자주 나오는 질문에 미리 적어 둔 답을 바로 달아요. 단어는 쉼표로 나누고, 둘 다 있어야 하면 +로 이어요.

export interface Faq { title: string; keys: string; answer: string }
const ROW = {
    title: F.text('', 80, '질문', { min: 1, ph: '예: 서버 여는 시간' }), keys: F.text('', 200, '알아볼 단어', { min: 1, ph: '예: 서버 시간, 언제+열려', hint: '쉼표로 나누면 하나만 맞아도 되고, +로 이으면 모두 있어야 해요' }),
    answer: F.area('', 1500, '답', { min: 1 }),
};
/** 띄어쓰기와 문장 부호를 빼고 비교해요. '서버시간'과 '서버 시간?'은 같은 말이에요. */
const plain = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
const groups = (keys: string) => keys.split(',').map(g => g.split('+').map(plain).filter(Boolean)).filter(g => g.length);
export const store = featureStore('faq', {
    enabled: F.toggle(false, '자동 답변 사용', { slash: '켜기' }),
    rows: F.rows(ROW, 50, '질문과 답', { add: '질문 더하기' }),
    channels: F.channels('답할 채널', { hint: '비우면 모든 채널에서 답해요' }),
    rest: F.int(60, 0, 3600, '같은 답을 다시 하기까지', { unit: '초', slash: '쉬는시간', hint: '채널마다 따로 세요' }),
    staff: F.toggle(false, '관리진이 쓴 글에도 답하기'),
}, () => ({ hits: {} as Record<string, number> }), {
    check: next => {
        const seen = new Set<string>();
        for (const r of next.rows) {
            if (seen.has(r.title)) throw new Error(`같은 질문이 두 번 있어요: ${r.title}`); seen.add(r.title);
            const g = groups(r.keys); if (!g.length) throw new Error(`${r.title}: 알아볼 단어를 적어 주세요.`);
            if (g.some(x => x.join('').length < 2)) throw new Error(`${r.title}: 알아볼 단어는 두 글자 이상으로 적어 주세요. 한 글자는 아무 글에나 맞아요.`);
        }
    },
});
export function match(rows: Faq[], text: string): Faq | null { const s = plain(text); return s ? rows.find(r => groups(r.keys).some(g => g.every(w => s.includes(w)))) ?? null : null; }
function reply(guild: Guild, r: Faq) {
    const panel = ticketSystem.getSetup(guild.id)?.panelChannel, more = panel && guild.channels.cache.has(panel) ? `\n\n-# 해결되지 않았다면 <#${panel}>에서 문의해 주세요.` : '';
    return { embeds: [card('blue', r.title, r.answer + more)], allowedMentions: { parse: [], repliedUser: false } };
}
const last = new Map<string, number>();
/** 할 일이 없으면 기다릴 것 없이 바로 끝내요. */
function onMessage(m: Message) {
    if (!m.guild || m.author?.bot || m.webhookId || m.system || !m.content) return;
    const s = store.settings(m.guild.id); if (!s.enabled || !s.rows.length || (s.channels.length && !s.channels.includes(m.channelId))) return;
    if (!s.staff && m.member?.permissions.has(P.ManageMessages)) return;
    const hit = match(s.rows, m.content); if (!hit) return;
    const key = `${m.channelId}:${hit.title}`, now = Date.now(); if (now - (last.get(key) ?? 0) < s.rest * 1000) return;
    last.set(key, now); if (last.size > 2000) for (const [k, t] of last) if (now - t > 3_600_000) last.delete(k);
    return m.reply(reply(m.guild, hit)).then(() => store.touch(m.guild!.id, d => { d.hits = { ...d.hits, [hit.title]: (d.hits[hit.title] ?? 0) + 1 }; }));
}
const preview = (guild: Guild, text: string) => match(store.settings(guild.id).rows, text);

const data = new SlashCommandBuilder().setName('자동답변').setDescription('자주 나오는 질문에 답을 바로 달아요').setDMPermission(false).setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('추가').setDescription('질문과 답을 넣어요. 같은 질문이 있으면 바꿔요')
        .addStringOption(o => o.setName('질문').setDescription('답 위에 보일 제목').setRequired(true).setMaxLength(80)).addStringOption(o => o.setName('단어').setDescription('알아볼 단어. 쉼표로 나누고, 모두 있어야 하면 +로 이어요').setRequired(true).setMaxLength(200))
        .addStringOption(o => o.setName('답').setDescription('달아 줄 답').setRequired(true).setMaxLength(1500)))
    .addSubcommand(s => s.setName('목록').setDescription('넣어 둔 질문을 봐요'))
    .addSubcommand(s => s.setName('삭제').setDescription('질문을 지워요').addStringOption(o => o.setName('질문').setDescription('지울 질문').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('시험').setDescription('이 글에 무엇이라고 답할지 봐요').addStringOption(o => o.setName('글').setDescription('멤버가 쓸 만한 글').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('켜고 끄거나, 쉬는 시간을 정해요'), store.fields));
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond(store.settings(i.guildId).rows.filter(r => r.title.includes(q)).slice(0, 25).map(r => ({ name: r.title, value: r.title }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = i.guild!, sub = i.options.getSubcommand(), s = store.settings(guild.id), a = actorOf(i as any), off = s.enabled ? '' : '\n자동 답변이 아직 꺼져 있어요. `/자동답변 설정`에서 켜 주세요.';
        if (sub === '설정') return settingsReply(i, 'faq', store);
        if (sub === '추가') {
            const r = { title: i.options.getString('질문', true).trim(), keys: i.options.getString('단어', true), answer: i.options.getString('답', true) }, had = s.rows.some(x => x.title === r.title);
            await store.save(guild, { rows: had ? s.rows.map(x => x.title === r.title ? r : x) : [...s.rows, r] }, a); return `**${r.title}** 답을 ${had ? '바꿨어요' : '넣었어요'}.${off}`;
        }
        if (sub === '삭제') { const t = i.options.getString('질문', true); if (!s.rows.some(r => r.title === t)) throw new Error('그 질문을 찾지 못했어요.'); await store.save(guild, { rows: s.rows.filter(r => r.title !== t) }, a); return `**${t}** 답을 지웠어요.`; }
        if (sub === '시험') { const hit = preview(guild, i.options.getString('글', true)); return hit ? reply(guild, hit) : '맞는 답이 없어요. 알아볼 단어를 더해 보세요.'; }
        const hits = store.get(guild.id).hits;
        return { embeds: [card('info', `💬 자동 답변 ${s.rows.length}개`, s.rows.map(r => `• **${r.title}** · ${r.keys} · ${hits[r.title] ?? 0}번 답함`).join('\n') || '아직 넣은 질문이 없어요.').setFooter({ text: s.enabled ? '켜져 있어요' : '꺼져 있어요' })], components: withDashboard([], 'support', guild.id) };
    }),
};

export const faq: Feature = {
    id: 'faq', store, commands: [command], on: { messageCreate: onMessage },
    actions: { test: c => { const hit = preview(c.guild, textIn(c.b.text, 300, '시험할 글')); return { title: '시험 결과', show: [hit ? { kind: 'note', tone: 'ok', title: hit.title, text: hit.answer } : { kind: 'note', tone: 'warn', text: '맞는 답이 없어요. 알아볼 단어를 더해 보세요.' }] }; } },
    sections: c => {
        const s = store.settings(c.guild.id), hits = store.get(c.guild.id).hits;
        return [
            { kind: 'intro', on: s.enabled, text: '멤버가 쓴 글에 정해 둔 단어가 있으면 미리 적어 둔 답을 바로 달아요. 띄어쓰기는 상관없어요.', commands: ['/자동답변'] },
            formSection('질문과 답', store.fields, s, c.guild, { action: 'faq.save' }),
            { kind: 'form', title: '시험해 보기', note: '저장한 답으로 시험해요.', fields: [{ key: 'text', t: 'text', label: '멤버가 쓸 만한 글', value: '', max: 300, ph: '예: 서버 언제 열려요?' }], action: 'faq.test', button: '시험하기' },
            { kind: 'bars', title: '많이 나온 질문', empty: '아직 답한 적이 없어요.', items: s.rows.map(r => ({ label: r.title, value: hits[r.title] ?? 0 })).filter(x => x.value).sort((a, b) => b.value - a.value).slice(0, 15).map(x => ({ ...x, text: `${x.value}번` })) },
        ] as Section[];
    },
};
