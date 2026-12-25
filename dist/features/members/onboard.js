"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onboard = exports.store = void 0;
const jsonStore_1 = require("../../utils/jsonStore");
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const STEP = { rules: '규칙 읽기', roles: '역할 고르기', intro: '자기소개' };
exports.store = (0, kit_1.featureStore)('onboard', {
    enabled: kit_1.F.toggle(false, '길잡이 사용', { slash: '켜기' }),
    channelId: kit_1.F.channel('시작 버튼을 올릴 채널'),
    title: kit_1.F.text('👋 서버에 온 것을 환영해요', 100, '안내 제목', { min: 1 }),
    text: kit_1.F.area('아래 버튼을 누르면 서버를 시작하는 방법을 차례로 알려 드려요. 1분이면 끝나요.', 1000, '안내 글', { min: 1 }),
    rules: kit_1.F.area('', 3500, '규칙', { group: '1. 규칙 읽기', hint: '비우면 이 단계를 건너뛰어요' }),
    roles: kit_1.F.roles('고를 수 있는 역할', { give: true, group: '2. 역할 고르기', hint: '비우면 이 단계를 건너뛰어요' }),
    introId: kit_1.F.channel('자기소개를 올릴 채널', { group: '3. 자기소개', hint: '비우면 이 단계를 건너뛰어요' }),
    ask: kit_1.F.text('닉네임, 좋아하는 게임, 하고 싶은 말을 적어 주세요', 100, '자기소개 칸에 보일 안내', { group: '3. 자기소개' }),
    doneRole: kit_1.F.role('다 하면 줄 역할', { give: true, group: '끝나면' }),
}, () => ({ people: {}, panel: null }), {
    check: next => { if (!next.enabled)
        return; if (!next.channelId)
        throw new Error('시작 버튼을 올릴 채널을 골라주세요.'); if (!stepsOf(next).length)
        throw new Error('규칙, 역할, 자기소개 중 하나는 정해 주세요.'); },
    after: async (guild, next) => {
        const p = exports.store.get(guild.id).panel;
        if (!next.enabled)
            return;
        if (!p || p[0] !== next.channelId)
            return '아래 "시작 버튼 올리기"를 눌러야 멤버에게 보여요.';
        const ok = await (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), p[0])?.messages.edit(p[1], panel(guild.id)).then(() => true, () => false);
        if (!ok) {
            exports.store.update(guild.id, d => { d.panel = null; });
            return '올려 둔 시작 버튼이 없어졌어요. 다시 올려 주세요.';
        }
    },
});
const stepsOf = (s) => [...(s.rules ? ['rules'] : []), ...(s.roles.length ? ['roles'] : []), ...(s.introId ? ['intro'] : [])];
const panel = (guildId) => { const s = exports.store.settings(guildId); return { embeds: [(0, kit_1.card)('info', s.title, s.text)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)('onboard:start', '시작하기', 'green', { emoji: '👋' }))], 'newcomers', guildId) }; };
const left = (s, p) => stepsOf(s).filter(x => !p?.did.includes(x));
async function next(guild, m, note = '') {
    const s = exports.store.settings(guild.id), p = exports.store.get(guild.id).people[m.id], rest = left(s, p), all = stepsOf(s), head = `${note ? note + '\n\n' : ''}`, count = `${all.length - rest.length + 1}/${all.length}`;
    if (!rest.length)
        return finish(guild, m, head);
    if (rest[0] === 'rules')
        return { embeds: [(0, kit_1.card)('info', `${count} 규칙을 읽어 주세요`, head + s.rules)], components: [(0, kit_1.row)((0, kit_1.btn)('onboard:agree', '읽었고 지킬게요', 'green', { emoji: '✅' }))] };
    if (rest[0] === 'roles') {
        const list = s.roles.map(id => guild.roles.cache.get(id)).filter(r => !!r).slice(0, 25);
        const menu = new discord_js_1.StringSelectMenuBuilder().setCustomId('onboard:roles').setPlaceholder('받고 싶은 역할').setMinValues(1).setMaxValues(Math.max(1, list.length)).addOptions(list.map(r => ({ label: r.name.slice(0, 100), value: r.id, default: m.roles.cache.has(r.id) })));
        return { embeds: [(0, kit_1.card)('info', `${count} 역할을 골라 주세요`, `${head}여러 개를 골라도 돼요. 필요 없으면 건너뛰세요.`)], components: [...(list.length ? [new discord_js_1.ActionRowBuilder().addComponents(menu)] : []), (0, kit_1.row)((0, kit_1.btn)('onboard:skip', '건너뛰기'))] };
    }
    return { embeds: [(0, kit_1.card)('info', `${count} 자기소개를 남겨 주세요`, `${head}적은 글은 <#${s.introId}>에 올라가요.`)], components: [(0, kit_1.row)((0, kit_1.btn)('onboard:intro', '자기소개 쓰기', 'blue', { emoji: '✏️' }))] };
}
async function finish(guild, m, head) {
    const s = exports.store.settings(guild.id), p = exports.store.get(guild.id).people[m.id];
    let gave = '', trouble = '';
    if (s.doneRole && !m.roles.cache.has(s.doneRole)) {
        try {
            const r = (0, opsShared_1.checkRole)(guild, s.doneRole, { id: '', member: null }, true);
            await m.roles.add(r.id, '새 멤버 길잡이를 마침');
            gave = ` ${r.name} 역할을 받았어요.`;
        }
        catch {
            trouble = '\n역할을 주지 못했어요. 관리진에게 알려 주세요.';
        }
    }
    if (!p?.done && !trouble)
        exports.store.update(guild.id, d => { d.people = { ...d.people, [m.id]: { at: p?.at ?? Date.now(), did: p?.did ?? [], done: Date.now() } }; });
    return { embeds: [(0, kit_1.card)(trouble ? 'warn' : 'ok', trouble ? '거의 다 됐어요' : p?.done && !gave ? '이미 모두 마쳤어요' : '🎉 모두 마쳤어요', `${head}이제 서버에서 즐겁게 놀아요.${gave}${trouble}`)], components: trouble ? [(0, kit_1.row)((0, kit_1.btn)('onboard:start', '다시 해 보기'))] : [] };
}
function mark(guildId, userId, step) { exports.store.update(guildId, d => { const p = d.people[userId] ?? { at: Date.now(), did: [] }; d.people = { ...d.people, [userId]: { ...p, did: p.did.includes(step) ? p.did : [...p.did, step] } }; }); }
function turn(guildId, userId, step) { const s = exports.store.settings(guildId); if (!s.enabled)
    throw new Error('길잡이가 꺼져 있어요.'); if (left(s, exports.store.get(guildId).people[userId])[0] !== step)
    throw new Error('이미 했거나 아직 차례가 아니에요. 시작하기를 다시 눌러 주세요.'); return s; }
async function post(g) {
    const guild = (0, opsShared_1.managerGuild)(g), s = exports.store.settings(guild.id), ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!s.enabled || !ch)
        throw new Error('길잡이를 켜고 채널을 먼저 정해 주세요.');
    const m = await ch.send(panel(guild.id));
    exports.store.update(guild.id, d => { d.panel = [ch.id, m.id]; });
    return ch;
}
const data = new discord_js_1.SlashCommandBuilder().setName('길잡이').setDescription('규칙, 역할, 자기소개를 차례로 해요').setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('길잡이를 시작하거나 이어서 해요')).addSubcommand(s => s.setName('올리기').setDescription('정한 채널에 시작 버튼을 올려요 (관리진)'));
const start = (i) => { if (!exports.store.settings(i.guildId).enabled)
    throw new Error('이 서버는 길잡이를 아직 켜지 않았어요.'); return next(i.guild, i.member); };
const command = { data, execute: (i) => (0, kit_1.answer)(i, async () => { if (i.options.getSubcommand() === '시작')
        return start(i); (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'welcome'); return `#${(await post(i.guild)).name}에 시작 버튼을 올렸어요.`; }) };
exports.onboard = {
    id: 'onboard', store: exports.store, commands: [command],
    interact: async (i, [what]) => {
        const g = i.guild, m = i.member, id = m.id, guildId = g.id, fresh = what === 'start' && !i.message?.flags?.has?.(64);
        if (what === 'start')
            return (0, kit_1.answer)(i, () => start(i), { update: !fresh });
        if (what === 'intro') {
            try {
                turn(guildId, id, 'intro');
            }
            catch (e) {
                return (0, kit_1.answer)(i, () => { throw e; });
            }
            return i.showModal((0, kit_1.modal)('onboard:say', '자기소개', [{ id: 'text', label: '나를 소개해 주세요', ph: exports.store.settings(guildId).ask, para: true, min: 2, max: 1500 }]));
        }
        return (0, kit_1.answer)(i, async () => {
            if (what === 'agree') {
                turn(guildId, id, 'rules');
                mark(guildId, id, 'rules');
                return next(g, m);
            }
            if (what === 'skip') {
                turn(guildId, id, 'roles');
                mark(guildId, id, 'roles');
                return next(g, m);
            }
            if (what === 'roles') {
                const s = turn(guildId, id, 'roles'), want = i.values.filter(r => s.roles.includes(r));
                if (!want.length)
                    throw new Error('고를 수 없는 역할이에요. 시작하기를 다시 눌러 주세요.');
                const safe = want.filter(r => { try {
                    (0, opsShared_1.checkRole)(g, r, { id: '', member: null }, true);
                    return true;
                }
                catch {
                    return false;
                } });
                if (safe.length)
                    await m.roles.add(safe, '새 멤버 길잡이에서 고름');
                mark(guildId, id, 'roles');
                return next(g, m, safe.length < want.length ? `역할 ${want.length - safe.length}개는 봇이 줄 수 없었어요.` : '역할을 받았어요.');
            }
            if (what === 'say') {
                const s = turn(guildId, id, 'intro'), ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(g), s.introId);
                if (!ch)
                    throw new Error('자기소개 채널이 없어졌어요. 관리진에게 알려 주세요.');
                await ch.send({ content: `<@${id}>`, embeds: [(0, kit_1.card)('blue', `👋 ${m.displayName} 님의 자기소개`, i.fields.getTextInputValue('text')).setThumbnail(m.displayAvatarURL({ size: 128 }))], allowedMentions: { parse: [] } });
                mark(guildId, id, 'intro');
                return next(g, m, '자기소개를 올렸어요.');
            }
        }, { update: true });
    },
    on: { guildMemberRemove: (m) => { if (exports.store.get(m.guild.id).people[m.id])
            exports.store.update(m.guild.id, d => { const { [m.id]: _, ...rest } = d.people; d.people = rest; }); } },
    actions: { panel: async (c) => ({ toast: `#${(await post(c.guild)).name}에 올렸어요.` }) },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), all = Object.entries(exports.store.get(guild.id).people).sort((a, b) => b[1].at - a[1].at);
        await (0, kit_1.loadPeople)(guild, all.slice(0, 40).map(x => x[0]));
        const done = all.filter(x => x[1].done).length;
        return [
            { kind: 'intro', on: s.enabled, text: '새로 온 멤버가 버튼 하나로 규칙 읽기, 역할 고르기, 자기소개를 차례로 해요. 다 하면 역할을 줘요.', commands: ['/길잡이 시작'], warn: (0, kit_1.missingPerms)(guild, 'ManageRoles'), buttons: s.enabled ? [{ label: '시작 버튼 올리기', action: 'onboard.panel' }] : [] },
            { kind: 'stats', items: [{ label: '시작한 멤버', value: `${all.length}명` }, { label: '모두 마친 멤버', value: `${done}명` }, { label: '하다가 멈춘 멤버', value: `${all.length - done}명` }] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'onboard.save' }),
            { kind: 'list', title: '최근에 시작한 멤버', empty: '아직 없어요.', items: all.slice(0, 40).map(([id, p]) => ({ title: (0, kit_1.nameOf)(guild, id), sub: `${(0, kit_1.kstText)(p.at)}에 시작`, avatar: (0, kit_1.avatarOf)(guild, id), badge: p.done ? '마쳤어요' : `다음: ${STEP[left(s, p)[0]] ?? '마무리'}`, tone: p.done ? 'ok' : 'warn' })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('길잡이 진행 기록', (guildId, userId) => userId in exports.store.get(guildId).people && exports.store.update(guildId, d => delete d.people[userId]));
