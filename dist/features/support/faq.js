"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.faq = exports.store = void 0;
exports.match = match;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const ticketSystem_1 = require("../../utils/ticketSystem");
const kit_1 = require("../kit");
const ROW = {
    title: kit_1.F.text('', 80, '질문', { min: 1, ph: '예: 서버 여는 시간' }), keys: kit_1.F.text('', 200, '알아볼 단어', { min: 1, ph: '예: 서버 시간, 언제+열려', hint: '쉼표로 나누면 하나만 맞아도 되고, +로 이으면 모두 있어야 해요' }),
    answer: kit_1.F.area('', 1500, '답', { min: 1 }),
};
const plain = (s) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
const groups = (keys) => keys.split(',').map(g => g.split('+').map(plain).filter(Boolean)).filter(g => g.length);
exports.store = (0, kit_1.featureStore)('faq', {
    enabled: kit_1.F.toggle(false, '자동 답변 사용', { slash: '켜기' }),
    rows: kit_1.F.rows(ROW, 50, '질문과 답', { add: '질문 더하기' }),
    channels: kit_1.F.channels('답할 채널', { hint: '비우면 모든 채널에서 답해요' }),
    rest: kit_1.F.int(60, 0, 3600, '같은 답을 다시 하기까지', { unit: '초', slash: '쉬는시간', hint: '채널마다 따로 세요' }),
    staff: kit_1.F.toggle(false, '관리진이 쓴 글에도 답하기'),
}, () => ({ hits: {} }), {
    check: next => {
        const seen = new Set();
        for (const r of next.rows) {
            if (seen.has(r.title))
                throw new Error(`같은 질문이 두 번 있어요: ${r.title}`);
            seen.add(r.title);
            const g = groups(r.keys);
            if (!g.length)
                throw new Error(`${r.title}: 알아볼 단어를 적어 주세요.`);
            if (g.some(x => x.join('').length < 2))
                throw new Error(`${r.title}: 알아볼 단어는 두 글자 이상으로 적어 주세요. 한 글자는 아무 글에나 맞아요.`);
        }
    },
});
function match(rows, text) { const s = plain(text); return s ? rows.find(r => groups(r.keys).some(g => g.every(w => s.includes(w)))) ?? null : null; }
function reply(guild, r) {
    const panel = ticketSystem_1.ticketSystem.getSetup(guild.id)?.panelChannel, more = panel && guild.channels.cache.has(panel) ? `\n\n-# 해결되지 않았다면 <#${panel}>에서 문의해 주세요.` : '';
    return { embeds: [(0, kit_1.card)('blue', r.title, r.answer + more)], allowedMentions: { parse: [], repliedUser: false } };
}
const last = new Map();
function onMessage(m) {
    if (!m.guild || m.author?.bot || m.webhookId || m.system || !m.content)
        return;
    const s = exports.store.settings(m.guild.id);
    if (!s.enabled || !s.rows.length || (s.channels.length && !s.channels.includes(m.channelId)))
        return;
    if (!s.staff && m.member?.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages))
        return;
    const hit = match(s.rows, m.content);
    if (!hit)
        return;
    const key = `${m.channelId}:${hit.title}`, now = Date.now();
    if (now - (last.get(key) ?? 0) < s.rest * 1000)
        return;
    last.set(key, now);
    if (last.size > 2000)
        for (const [k, t] of last)
            if (now - t > 3600000)
                last.delete(k);
    return m.reply(reply(m.guild, hit)).then(() => exports.store.touch(m.guild.id, d => { d.hits = { ...d.hits, [hit.title]: (d.hits[hit.title] ?? 0) + 1 }; }));
}
const preview = (guild, text) => match(exports.store.settings(guild.id).rows, text);
const data = new discord_js_1.SlashCommandBuilder().setName('자동답변').setDescription('자주 나오는 질문에 답을 바로 달아요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('추가').setDescription('질문과 답을 넣어요. 같은 질문이 있으면 바꿔요')
    .addStringOption(o => o.setName('질문').setDescription('답 위에 보일 제목').setRequired(true).setMaxLength(80)).addStringOption(o => o.setName('단어').setDescription('알아볼 단어. 쉼표로 나누고, 모두 있어야 하면 +로 이어요').setRequired(true).setMaxLength(200))
    .addStringOption(o => o.setName('답').setDescription('달아 줄 답').setRequired(true).setMaxLength(1500)))
    .addSubcommand(s => s.setName('목록').setDescription('넣어 둔 질문을 봐요'))
    .addSubcommand(s => s.setName('삭제').setDescription('질문을 지워요').addStringOption(o => o.setName('질문').setDescription('지울 질문').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('시험').setDescription('이 글에 무엇이라고 답할지 봐요').addStringOption(o => o.setName('글').setDescription('멤버가 쓸 만한 글').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('켜고 끄거나, 쉬는 시간을 정해요'), exports.store.fields));
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(exports.store.settings(i.guildId).rows.filter(r => r.title.includes(q)).slice(0, 25).map(r => ({ name: r.title, value: r.title }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = i.guild, sub = i.options.getSubcommand(), s = exports.store.settings(guild.id), a = (0, kit_1.actorOf)(i), off = s.enabled ? '' : '\n자동 답변이 아직 꺼져 있어요. `/자동답변 설정`에서 켜 주세요.';
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'faq', exports.store);
        if (sub === '추가') {
            const r = { title: i.options.getString('질문', true).trim(), keys: i.options.getString('단어', true), answer: i.options.getString('답', true) }, had = s.rows.some(x => x.title === r.title);
            await exports.store.save(guild, { rows: had ? s.rows.map(x => x.title === r.title ? r : x) : [...s.rows, r] }, a);
            return `**${r.title}** 답을 ${had ? '바꿨어요' : '넣었어요'}.${off}`;
        }
        if (sub === '삭제') {
            const t = i.options.getString('질문', true);
            if (!s.rows.some(r => r.title === t))
                throw new Error('그 질문을 찾지 못했어요.');
            await exports.store.save(guild, { rows: s.rows.filter(r => r.title !== t) }, a);
            return `**${t}** 답을 지웠어요.`;
        }
        if (sub === '시험') {
            const hit = preview(guild, i.options.getString('글', true));
            return hit ? reply(guild, hit) : '맞는 답이 없어요. 알아볼 단어를 더해 보세요.';
        }
        const hits = exports.store.get(guild.id).hits;
        return { embeds: [(0, kit_1.card)('info', `💬 자동 답변 ${s.rows.length}개`, s.rows.map(r => `• **${r.title}** · ${r.keys} · ${hits[r.title] ?? 0}번 답함`).join('\n') || '아직 넣은 질문이 없어요.').setFooter({ text: s.enabled ? '켜져 있어요' : '꺼져 있어요' })], components: (0, dashboardLink_1.withDashboard)([], 'support', guild.id) };
    }),
};
exports.faq = {
    id: 'faq', store: exports.store, commands: [command], on: { messageCreate: onMessage },
    actions: { test: c => { const hit = preview(c.guild, (0, opsShared_1.textIn)(c.b.text, 300, '시험할 글')); return { title: '시험 결과', show: [hit ? { kind: 'note', tone: 'ok', title: hit.title, text: hit.answer } : { kind: 'note', tone: 'warn', text: '맞는 답이 없어요. 알아볼 단어를 더해 보세요.' }] }; } },
    sections: c => {
        const s = exports.store.settings(c.guild.id), hits = exports.store.get(c.guild.id).hits;
        return [
            { kind: 'intro', on: s.enabled, text: '멤버가 쓴 글에 정해 둔 단어가 있으면 미리 적어 둔 답을 바로 달아요. 띄어쓰기는 상관없어요.', commands: ['/자동답변'] },
            (0, kit_1.formSection)('질문과 답', exports.store.fields, s, c.guild, { action: 'faq.save' }),
            { kind: 'form', title: '시험해 보기', note: '저장한 답으로 시험해요.', fields: [{ key: 'text', t: 'text', label: '멤버가 쓸 만한 글', value: '', max: 300, ph: '예: 서버 언제 열려요?' }], action: 'faq.test', button: '시험하기' },
            { kind: 'bars', title: '많이 나온 질문', empty: '아직 답한 적이 없어요.', items: s.rows.map(r => ({ label: r.title, value: hits[r.title] ?? 0 })).filter(x => x.value).sort((a, b) => b.value - a.value).slice(0, 15).map(x => ({ ...x, text: `${x.value}번` })) },
        ];
    },
};
