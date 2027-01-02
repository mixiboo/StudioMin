"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.greetFeature = exports.store = void 0;
exports.mainChat = mainChat;
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const mtplCard_1 = require("../../services/mtplCard");
const opsShared_1 = require("../../services/opsShared");
const raidGuard_1 = require("../../services/raidGuard");
const verification_1 = require("../../services/verification");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const lock_1 = require("../lock");
const LOOKS = { chat: '한 줄 채팅', headline: '큰 글씨', card: '프로필 카드', picture: '그림 카드', question: '첫 질문 함께' };
const LINES = '{user} 님이 왔어요! 반갑게 인사해 주세요.\n새 친구 {user} 님이 들어왔어요. 다 같이 인사해요!\n{user} 님, 어서 와요! 모두 기다리고 있었어요.';
const QUESTIONS = ['요즘 제일 재미있게 하는 게임은 뭐예요?', '요즘 자주 듣는 노래가 있어요?', '주로 몇 시쯤 접속해요?', '좋아하는 음식은 뭐예요?', '최근에 재미있게 본 영화나 영상이 있어요?', '우리 서버는 어떻게 알고 왔어요?'];
const KEEP = 100, WAIT_MAX = 30 * 86400000, AGAIN = 10 * 60000, BURST = 5, NAMES = 10;
exports.store = (0, kit_1.featureStore)('greet', {
    enabled: kit_1.F.toggle(false, '환영 인사 사용', { slash: '켜기' }),
    channelId: kit_1.F.channel('인사를 올릴 주요 채팅 채널', { slash: '채널', hint: '비우고 켜면 수다방 같은 채널을 찾아 드려요' }),
    look: kit_1.F.select('chat', LOOKS, '인사 글 모양', { slash: '모양' }),
    lines: kit_1.F.area(LINES, 1500, '인사말', { min: 1, hint: '줄마다 하나씩 적으면 돌아가며 나와요. {user} 새 멤버, {server} 서버 이름, {memberCount} 멤버 수' }),
    button: kit_1.F.toggle(true, '인사하기 버튼 붙이기', { slash: '버튼' }),
    callRole: kit_1.F.role('함께 부를 역할', { slash: '부를역할', hint: '새 멤버가 올 때마다 이 역할에 알림이 가요' }),
    waitRole: kit_1.F.role('이 역할을 받으면 인사하기', { slash: '기다릴역할', hint: '비우면 들어오자마자 인사해요. 입장 인증을 쓰면 인증 역할을 골라 주세요' }),
}, () => ({ hellos: [], waiting: {}, total: 0 }), {
    check: async (next, guild) => {
        if (!next.enabled)
            return;
        const g = (0, opsShared_1.managerGuild)(guild), notes = [];
        if (!next.channelId) {
            const c = mainChat(g);
            if (!c)
                throw new Error('인사를 올릴 채팅 채널을 골라주세요.');
            next.channelId = c.id;
            notes.push(`인사는 #${c.name} 채널에 올릴게요.`);
        }
        const bad = trouble(g, next.channelId, next.look);
        if (bad)
            throw new Error(bad);
        const v = (0, verification_1.verifySettings)(g.id);
        if (v.enabled && v.roleId && !next.waitRole)
            notes.push('입장 인증을 쓰고 있어요. 인증을 마친 뒤에 인사하려면 "이 역할을 받으면 인사하기"에 인증 역할을 골라 주세요.');
        if ((await database_1.db.guild.findUnique({ where: { id: g.id } }))?.welcomeChannelId === next.channelId)
            notes.push('환영 메시지도 같은 채널에 올라가서 글이 두 개 보여요.');
        return notes;
    },
});
function mainChat(guild) {
    const list = [...guild.channels.cache.values()].map(c => (0, opsShared_1.textChannelOf)(guild, c.id)).filter((c) => !!c && !trouble(guild, c.id, 'chat')).sort((a, b) => a.rawPosition - b.rawPosition);
    const not = /공지|규칙|봇|명령|음악|tts|로그|관리|문의|안내|인증|notice|rule|bot|log|admin/i;
    for (const re of [/수다|잡담/, /자유|일반|메인|general|main/i, /채팅|대화|chat|talk|lounge/i]) {
        const c = list.find(x => re.test(x.name) && !not.test(x.name));
        if (c)
            return c;
    }
    return list.find(c => c.id === guild.systemChannelId) ?? null;
}
function trouble(guild, channelId, look) {
    const c = (0, opsShared_1.textChannelOf)(guild, channelId), me = guild.members.me;
    if (!c)
        return '인사를 올릴 채널이 없어졌어요. 다시 골라 주세요.';
    const p = me && c.permissionsFor(me);
    if (!p)
        return null;
    const miss = [[discord_js_1.PermissionFlagsBits.ViewChannel, '채널 보기'], [discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기'], ...(look === 'card' ? [[discord_js_1.PermissionFlagsBits.EmbedLinks, '링크 첨부']] : []), ...(look === 'picture' ? [[discord_js_1.PermissionFlagsBits.AttachFiles, '파일 첨부']] : [])].filter(([bit]) => !p.has(bit)).map(x => `'${x[1]}'`);
    return miss.length ? `#${c.name} 채널에서 봇에 ${miss.join(', ')} 권한이 필요해요.` : null;
}
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
function lineFor(s, m) {
    const line = pickOne(s.lines.split('\n').map(x => x.trim()).filter(Boolean)), full = line.includes('{user}') ? line : `{user} ${line}`;
    const v = { user: `<@${m.id}>`, server: m.guild.name, memberCount: m.guild.memberCount.toLocaleString('ko-KR') };
    return full.replace(/\{(user|server|memberCount)\}/g, (_, k) => v[k]).slice(0, 1000);
}
function body(guild, h, o) {
    const shown = h.by.slice(0, NAMES).map(id => `<@${id}>`).join(', '), more = h.by.length - NAMES;
    const said = h.by.length ? `\n-# 👋 ${shown}${more > 0 ? ` 외 ${more}명` : ''} 님이 인사했어요` : '', call = o.role ? `<@&${o.role}> ` : '';
    const out = { components: o.button ? [(0, kit_1.row)((0, kit_1.btn)('greet:hi', h.by.length ? `인사하기 ${h.by.length}` : '인사하기', 'green', { emoji: '👋', off: o.preview }))] : [] };
    if (h.look === 'card') {
        const e = (0, kit_1.card)('ok', '👋 새 친구가 왔어요', h.text + said), face = (0, kit_1.avatarOf)(guild, h.u);
        if (face)
            e.setThumbnail(face);
        return { ...out, content: `${call}<@${h.u}>`, embeds: [e] };
    }
    const text = h.look === 'headline' ? `# 🎉 새 친구가 왔어요\n${h.text}` : h.look === 'question' ? `👋 ${h.text}\n> 💬 **첫 질문** ${h.ask}` : `👋 ${h.text}`;
    return { ...out, content: call + (call && h.look === 'headline' ? '\n' : '') + text + said };
}
const compose = (s, m, c = '') => ({ m: '', c, u: m.id, text: lineFor(s, m), look: s.look, ...(s.look === 'question' ? { ask: pickOne(QUESTIONS) } : {}), at: Date.now(), by: [] });
async function picture(m) {
    const png = await (0, mtplCard_1.renderMtplCard)({ bg: 'clover', layout: 'left', title: `${m.displayName} 님, 반가워요`, sub: `${m.guild.name}의 ${m.guild.memberCount.toLocaleString('ko-KR')}번째 멤버`, picture: true, panel: true }, { url: m.displayAvatarURL({ extension: 'png', size: 256 }), name: m.displayName }).catch(() => null);
    return png ? [new discord_js_1.AttachmentBuilder(png, { name: 'hello.png' })] : [];
}
async function greet(m) {
    const guild = m.guild, s = exports.store.settings(guild.id), now = Date.now(), { hellos } = exports.store.get(guild.id);
    if (!s.enabled)
        return;
    if ((0, raidGuard_1.raidLock)(guild.id) || hellos.filter(h => now - h.at < 60000).length >= BURST || hellos.some(h => h.u === m.id && now - h.at < AGAIN))
        return;
    const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!ch)
        return;
    const h = compose(s, m, ch.id), files = s.look === 'picture' ? await picture(m) : [];
    const sent = await ch.send({ ...body(guild, h, { button: s.button, role: s.callRole }), ...(files.length ? { files } : {}), allowedMentions: { users: [m.id], roles: s.callRole ? [s.callRole] : [] } });
    exports.store.update(guild.id, d => { d.hellos = [{ ...h, m: sent.id }, ...d.hellos].slice(0, KEEP); d.total++; });
}
const greetInOrder = (m) => (0, lock_1.inOrder)('greet:' + m.guild.id, () => greet(m));
const stopWaiting = (guildId, id) => { if (id in exports.store.get(guildId).waiting)
    exports.store.update(guildId, d => { const { [id]: _, ...rest } = d.waiting; d.waiting = rest; }); };
function onJoin(m) {
    const s = exports.store.settings(m.guild.id);
    if (!s.enabled || m.user.bot)
        return;
    if (!s.waitRole || !m.guild.roles.cache.has(s.waitRole) || m.roles.cache.has(s.waitRole))
        return greetInOrder(m);
    const now = Date.now();
    exports.store.update(m.guild.id, d => { d.waiting = { ...Object.fromEntries(Object.entries(d.waiting).filter(([, at]) => now - at < WAIT_MAX)), [m.id]: now }; });
}
function onUpdate(_, m) {
    if (!(m.id in exports.store.get(m.guild.id).waiting))
        return;
    const s = exports.store.settings(m.guild.id);
    if (!s.enabled || !s.waitRole || !m.roles.cache.has(s.waitRole))
        return;
    stopWaiting(m.guild.id, m.id);
    return greetInOrder(m);
}
const data = new discord_js_1.SlashCommandBuilder().setName('환영인사').setDescription('새 멤버가 오면 주요 채팅 채널에서 다 같이 인사해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('환영 인사를 켜고 채널과 모양을 정해요'), exports.store.fields))
    .addSubcommand(s => s.setName('미리보기').setDescription('인사 글이 어떻게 보이는지 나만 봐요'));
const command = {
    data, execute: (i) => (0, kit_1.answer)(i, async () => {
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'welcome');
        if (i.options.getSubcommand() === '설정')
            return (0, kit_1.settingsReply)(i, 'greet', exports.store);
        const s = exports.store.settings(i.guildId), m = i.member, files = s.look === 'picture' ? await picture(m) : [];
        return { ...body(i.guild, compose(s, m), { button: s.button, preview: true }), ...(files.length ? { files } : {}) };
    }),
};
exports.greetFeature = {
    id: 'greet', store: exports.store, commands: [command],
    interact: (i, [what]) => (0, kit_1.answer)(i, () => (0, lock_1.inOrder)('greethi:' + i.message?.id, async () => {
        const guild = i.guild, id = i.user.id, h = exports.store.get(guild.id).hellos.find(x => x.m === i.message?.id);
        if (what !== 'hi' || !h)
            throw new Error('오래된 인사 글이에요. 채팅으로 인사를 건네 주세요.');
        if (h.u === id)
            throw new Error('나를 반기는 글이에요. 채팅으로 첫인사를 남겨 보세요!');
        if (h.by.includes(id))
            throw new Error('이미 인사했어요. 채팅으로도 말을 걸어 보세요!');
        const next = { ...h, by: [...h.by, id] };
        exports.store.update(guild.id, d => { d.hellos = d.hellos.map(x => x.m === h.m ? next : x); });
        await i.editReply({ ...body(guild, next, { button: true }), allowedMentions: { parse: [] } });
    }), { update: true }),
    on: { guildMemberAdd: onJoin, guildMemberUpdate: onUpdate, guildMemberRemove: (m) => stopWaiting(m.guild.id, m.id) },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), { hellos, waiting, total } = exports.store.get(guild.id), recent = hellos.slice(0, 20);
        await (0, kit_1.loadPeople)(guild, recent.map(h => h.u));
        const bad = s.enabled ? trouble(guild, s.channelId, s.look) : null, wait = Object.keys(waiting).length;
        return [
            { kind: 'intro', on: s.enabled, text: '새 멤버가 오면 사람들이 이야기하는 채널에 알려요. 멤버들은 버튼을 누르거나 채팅으로 바로 인사할 수 있어요.', commands: ['/환영인사 설정', '/환영인사 미리보기'], warn: bad ? [bad] : [], buttons: [{ label: '환영 메시지 꾸미기', go: 'welcome' }] },
            { kind: 'stats', items: [{ label: '올린 인사 글', value: `${total}개` }, { label: '최근 글에서 받은 인사', value: `${hellos.reduce((a, h) => a + h.by.length, 0)}번` }, ...(s.waitRole ? [{ label: '역할을 기다리는 멤버', value: `${wait}명` }] : [])] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'greet.save' }),
            { kind: 'list', title: '최근에 반긴 멤버', empty: '아직 없어요.', items: recent.map(h => ({ title: (0, kit_1.nameOf)(guild, h.u), sub: (0, kit_1.kstText)(h.at), avatar: (0, kit_1.avatarOf)(guild, h.u), badge: h.by.length ? `${h.by.length}명이 인사했어요` : '아직 인사가 없어요', tone: h.by.length ? 'ok' : 'off' })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('환영 인사 기록', (guildId, userId) => {
    const d = exports.store.get(guildId);
    if (!(userId in d.waiting) && !d.hellos.some(h => h.u === userId || h.by.includes(userId)))
        return false;
    exports.store.update(guildId, x => { delete x.waiting[userId]; x.hellos = x.hellos.filter(h => h.u !== userId).map(h => ({ ...h, by: h.by.filter(y => y !== userId) })); });
    return true;
});
