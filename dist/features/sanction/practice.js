"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.practice = void 0;
exports.wouldWarn = wouldWarn;
exports.tryText = tryText;
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const profanity_1 = require("../../services/profanity");
const dashboardLink_1 = require("../../utils/dashboardLink");
const phish_1 = require("../safety/phish");
const shared_1 = require("../safety/shared");
const kit_1 = require("../kit");
const practiceState_1 = require("./practiceState");
async function wouldWarn(member, extra = 0) {
    const gid = member.guild.id, count = (0, moderation_1.activeWarnings)(gid, member.id).length + extra + 1, step = (0, moderation_1.punishmentFor)(gid, count), next = (0, moderation_1.nextPunishment)(gid, count);
    if (!step)
        return { count, text: `경고 ${count}회${next ? ` (경고 ${next.count}회에 ${(0, moderation_1.punishText)(next)})` : ''}` };
    const me = member.guild.members.me ?? await member.guild.members.fetchMe(), no = step.action === 'timeout' ? (0, moderation_1.timeoutBlocker)(member, me) : member.id === member.guild.ownerId || member.permissions.has(discord_js_1.PermissionFlagsBits.Administrator) ? '서버 주인이나 관리자는 자동으로 처리하지 않아요.' : (step.action === 'kick' ? member.kickable : member.bannable) ? '' : '봇 권한이나 역할 순서 때문에 처리하지 못해요.';
    return { count, text: `경고 ${count}회, ${(0, moderation_1.punishText)(step)}${no ? `. 하지만 실제로는 걸리지 않아요: ${no}` : ''}` };
}
(0, moderation_1.setRehearsal)((m, member, reason) => {
    const g = m.guild;
    if (!(0, practiceState_1.practising)(g.id))
        return false;
    const extra = practiceState_1.store.get(g.id).log.filter(x => x.warn && x.userId === member.id).length;
    void wouldWarn(member, extra).then(r => (0, practiceState_1.note)(m, reason, `글 지움 · ${r.text}`, true)).catch(() => { });
    return true;
});
let turn = 0;
function tryText(guildId, text) {
    const s = (0, moderation_1.autoModSettings)(guildId), p = phish_1.store.settings(guildId), auto = s.enabled ? (0, moderation_1.checkMessage)(guildId, `practice-${++turn}`, text, Date.now()) : undefined, bad = (0, profanity_1.findProfanity)(text, guildId, true), ph = (0, phish_1.detectPhish)(text, p);
    return [
        { name: '자동 관리', on: s.enabled, hit: auto ? `${auto}(으)로 글을 지우고 경고해요` : bad ? `'${bad}' 욕설이 있지만 욕설 검사가 꺼져 있어요` : '' },
        { name: '피싱 차단', on: p.enabled, hit: ph ? `${ph.why} ${p.enabled ? `글을 지우고 ${p.action === 'delete' ? '알려요' : `${shared_1.ACTION_NAMES[p.action]} 처리해요`}` : '꺼져 있어서 막지 않아요'}` : '' },
    ];
}
const lines = (l) => l.map(x => `• **${x.name}**${x.on ? '' : ' (꺼짐)'}: ${x.hit || '걸리지 않아요'}`).join('\n');
const WHO = { member: kit_1.F.member('멤버', { must: true }) }, TEXT = { text: kit_1.F.area('', 1500, '시험할 글', { min: 1, ph: '올라올 만한 글을 적어 보세요' }) };
async function target(guild, id) { const m = typeof id === 'string' && /^\d{15,22}$/.test(id) ? await guild.members.fetch(id).catch(() => null) : null; if (!m)
    throw new Error('이 서버에 있는 멤버를 골라 주세요.'); if (m.user.bot)
    throw new Error('봇에게는 경고를 줄 수 없어요.'); return m; }
const data = new discord_js_1.SlashCommandBuilder().setName('연습모드').setDescription('제재가 실제로 걸리기 전에 결과만 미리 봐요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('글').setDescription('이 글을 올리면 어떻게 되는지 봐요').addStringOption(o => o.setName('내용').setDescription('시험할 글').setRequired(true).setMaxLength(1500)))
    .addSubcommand(s => s.setName('경고').setDescription('이 멤버가 경고를 더 받으면 어떻게 되는지 봐요').addUserOption(o => o.setName('멤버').setDescription('볼 멤버').setRequired(true)))
    .addSubcommand(s => s.setName('결과').setDescription('연습 중에 제재받았을 글을 봐요')).addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('연습 모드를 켜고 꺼요'), practiceState_1.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i);
        if (sub === '경고') {
            (0, kit_1.needStaff)(a, 'members', 'moderation');
            const m = await target(guild, i.options.getUser('멤버', true).id);
            return { embeds: [(0, kit_1.card)('info', '🧪 경고를 더 받는다면', `<@${m.id}> 님은 ${(await wouldWarn(m)).text}이 돼요.\n실제로 경고를 주지는 않았어요.`)] };
        }
        (0, kit_1.needStaff)(a, 'moderation');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'practice', practiceState_1.store);
        if (sub === '글')
            return { embeds: [(0, kit_1.card)('info', '🧪 이 글을 올린다면', `${lines(tryText(guild.id, i.options.getString('내용', true)))}\n\n짧은 시간에 되풀이해서 걸리는 도배는 글 하나로는 알 수 없어요.`)] };
        const d = practiceState_1.store.get(guild.id);
        return { embeds: [(0, kit_1.card)((0, practiceState_1.practising)(guild.id) ? 'warn' : 'info', '🧪 연습 모드 결과', `${(0, practiceState_1.practising)(guild.id) ? `${(0, kit_1.stamp)(d.until)}에 저절로 꺼져요.` : '지금은 꺼져 있어요.'}\n\n${d.log.slice(0, 10).map(x => `• <@${x.userId}> [${x.why}](${x.url}): ${x.result}`).join('\n') || '아직 걸린 글이 없어요.'}`)], components: (0, dashboardLink_1.withDashboard)([], 'sanctions', guild.id) };
    }),
};
exports.practice = {
    id: 'practice', store: practiceState_1.store, commands: [command], isOn: g => (0, practiceState_1.practising)(g) ? true : null,
    tick: (client, now) => (0, kit_1.paused)('practice') ? undefined : (0, kit_1.eachGuild)(practiceState_1.store, 'manager', client, g => { if (practiceState_1.store.settings(g.id).enabled && practiceState_1.store.get(g.id).until <= now)
        practiceState_1.store.patch(g.id, { enabled: false }); }),
    actions: {
        text: c => { const t = String(c.b.text ?? '').trim(); if (!t)
            throw new Error('시험할 글을 적어 주세요.'); return { title: '이 글을 올린다면', show: [{ kind: 'list', title: '결과', note: '짧은 시간에 되풀이해서 걸리는 도배는 글 하나로는 알 수 없어요.', empty: '', items: tryText(c.guild.id, t.slice(0, 1500)).map((x) => ({ title: x.name, text: x.hit || '걸리지 않아요', badge: !x.on ? '꺼짐' : x.hit ? '걸려요' : '괜찮아요', tone: !x.on ? 'off' : x.hit ? 'warn' : 'ok' })) }] }; },
        warn: async (c) => { const m = await target((0, opsShared_1.managerGuild)(c.guild), c.b.member); return { title: '경고를 더 받는다면', show: [{ kind: 'note', title: m.displayName, text: `${(await wouldWarn(m)).text}이 돼요.\n실제로 경고를 주지는 않았어요.` }] }; },
        clear: c => { practiceState_1.store.update(c.guild.id, d => { d.log = []; }); return { toast: '연습 기록을 비웠어요.' }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), d = practiceState_1.store.get(guild.id), on = (0, practiceState_1.practising)(guild.id), auto = (0, moderation_1.autoModSettings)(guild.id).enabled;
        await (0, kit_1.loadPeople)(guild, d.log.slice(0, 30).map(x => x.userId));
        return [
            { kind: 'intro', on, text: '자동 관리가 누구를 왜 제재했을지, 실제로 걸기 전에 미리 봐요. 레이드 방어와 관리자 보호, 직접 누르는 제재는 그대로 움직여요.', commands: ['/연습모드 글', '/연습모드 경고', '/연습모드 결과'], warn: [...(on ? [`지금은 연습 중이라 자동 관리가 아무도 제재하지 않아요. ${(0, kit_1.kstText)(d.until)}에 저절로 꺼져요.`] : []), ...(auto ? [] : ['자동 관리가 꺼져 있어요. 자동 관리를 켜야 연습할 수 있어요.'])] },
            (0, kit_1.formSection)('연습 모드', practiceState_1.store.fields, practiceState_1.store.settings(guild.id), guild, { action: 'practice.save' }),
            { kind: 'form', title: '글 시험하기', note: '채널에 올리지 않고 여기서만 검사해요.', action: 'practice.text', button: '시험하기', fields: (0, kit_1.fieldViews)(TEXT, (0, kit_1.defaults)(TEXT), guild) },
            { kind: 'form', title: '경고 시험하기', note: '이 멤버가 경고를 하나 더 받으면 어떻게 되는지 봐요.', action: 'practice.warn', button: '미리 보기', fields: (0, kit_1.fieldViews)(WHO, (0, kit_1.defaults)(WHO), guild) },
            { kind: 'list', title: '연습 중에 걸린 글', note: '연습 모드를 새로 켜면 비워져요.', empty: '아직 없어요.', items: d.log.slice(0, 30).map((x) => ({ title: x.name, sub: `${(0, kit_1.kstText)(x.at)} · ${x.why}`, text: x.result, avatar: (0, kit_1.avatarOf)(guild, x.userId), buttons: [{ label: '글 보기', href: x.url }] })), buttons: d.log.length ? [{ label: '기록 비우기', action: 'practice.clear', confirm: '연습 기록을 비울까요?' }] : [] },
        ];
    },
};
