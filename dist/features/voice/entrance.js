"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.entrance = exports.resetEntrance = exports.store = exports.LINE_MAX = void 0;
exports.greet = greet;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const profanity_1 = require("../../services/profanity");
const tts_1 = require("../../services/tts");
const ttsDictionary_1 = require("../../services/ttsDictionary");
const ttsReading_1 = require("../../services/ttsReading");
const ttsSettings_1 = require("../../services/ttsSettings");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.LINE_MAX = 60;
exports.store = (0, kit_1.featureStore)('entrance', {
    enabled: kit_1.F.toggle(true, '입장 멘트 사용', { slash: '켜기' }),
    visit: kit_1.F.toggle(false, '봇이 음성방에 없어도 잠깐 들어와서 읽기', { slash: '잠깐입장', hint: '다 읽으면 바로 나가요. 다른 방에서 읽고 있으면 가지 않아요' }),
    wait: kit_1.F.int(10, 1, 1440, '한 사람이 다시 들릴 때까지', { unit: '분', slash: '간격', hint: '들락날락해도 이 시간 안에는 한 번만 읽어요' }),
}, () => ({ lines: {}, blocked: [] }));
const last = new Map();
const resetEntrance = () => last.clear();
exports.resetEntrance = resetEntrance;
function checkLine(guildId, userId, raw) {
    const text = raw.trim().replace(/\s+/g, ' ');
    if (text.length < 1 || text.length > exports.LINE_MAX)
        throw new Error(`입장 멘트는 1~${exports.LINE_MAX}자로 적어 주세요.`);
    if (exports.store.get(guildId).blocked.includes(userId))
        throw new Error('관리진이 입장 멘트를 쓰지 못하게 해 두었어요.');
    const r = (0, ttsReading_1.prepareReading)(guildId, text);
    if (!r.text)
        throw new Error('읽을 수 있는 글자를 적어 주세요.');
    if ((0, profanity_1.findProfanity)(r.text, guildId) || (0, profanity_1.findProfanity)(r.reading, guildId))
        throw new Error('이 서버는 욕설 필터가 켜져 있어서 그 말은 쓸 수 없어요.');
    return text;
}
function setLine(guildId, userId, raw) {
    const text = raw === null ? null : checkLine(guildId, userId, raw);
    exports.store.update(guildId, d => { if (text)
        d.lines[userId] = text;
    else
        delete d.lines[userId]; });
    return text;
}
async function greet(m, channelId, now = Date.now()) {
    const guild = m.guild, s = exports.store.settings(guild.id), d = exports.store.get(guild.id), line = d.lines[m.id], key = `${guild.id}:${m.id}`;
    if (!s.enabled || !line || d.blocked.includes(m.id) || (0, ttsDictionary_1.isExcluded)(guild.id, m.id) || now - (last.get(key) ?? 0) < s.wait * 60000)
        return false;
    const { text, reading } = (0, ttsReading_1.prepareReading)(guild.id, line);
    if (!text || (0, profanity_1.findProfanity)(text, guild.id) || (0, profanity_1.findProfanity)(reading, guild.id))
        return false;
    let session = tts_1.sessions.get(guild.id);
    if (session && session.voiceChannelId !== channelId)
        return false;
    if (!session) {
        const ch = guild.channels.cache.get(channelId), me = guild.members.me;
        if (!s.visit || !me || !ch?.permissionsFor(me)?.has(tts_1.SPEAK_PERMS))
            return false;
        session = await (0, tts_1.joinTts)(guild, channelId, true).catch(() => undefined);
        if (!session || session.voiceChannelId !== channelId)
            return false;
    }
    try {
        session.add({ text: reading.slice(0, 200), channelId: '', userId: m.id, settings: (0, ttsSettings_1.personal)(guild.id, m.id) });
    }
    catch {
        return false;
    }
    last.set(key, now);
    if (last.size > 2000)
        for (const [k, t] of last)
            if (now - t > 86400000)
                last.delete(k);
    return true;
}
function myText(guild, userId) { const line = exports.store.get(guild.id).lines[userId]; return line ? `지금 내 멘트: **${line}**` : '아직 정하지 않았어요. `/입장멘트 정하기`로 정해 보세요.'; }
const data = new discord_js_1.SlashCommandBuilder().setName('입장멘트').setDescription('음성방에 들어가면 내가 정한 말을 읽어 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('정하기').setDescription('들어갈 때 읽을 말을 정해요').addStringOption(o => o.setName('말').setDescription('예: 오늘도 즐겁게 놀아요').setRequired(true).setMaxLength(exports.LINE_MAX)))
    .addSubcommand(s => s.setName('보기').setDescription('내 입장 멘트를 봐요'))
    .addSubcommand(s => s.setName('지우기').setDescription('내 입장 멘트를 지워요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('서버에서 쓸지 정해요 (관리진)'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, () => {
        const sub = i.options.getSubcommand(), guild = i.guild;
        if (sub === '설정') {
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'tts');
            return (0, kit_1.settingsReply)(i, 'entrance', exports.store);
        }
        if (sub === '정하기')
            setLine(guild.id, i.user.id, i.options.getString('말', true));
        if (sub === '지우기')
            setLine(guild.id, i.user.id, null);
        const s = exports.store.settings(guild.id), off = s.enabled ? s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽어요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.' : '이 서버는 입장 멘트를 꺼 두었어요.';
        return { embeds: [(0, kit_1.card)(sub === '정하기' ? 'ok' : 'info', '🎤 내 입장 멘트', `${myText(guild, i.user.id)}\n\n-# ${off}`)], components: (0, dashboardLink_1.withDashboard)([], 'voiceplay', guild.id), allowedMentions: { parse: [] } };
    }),
};
const MINE = { line: kit_1.F.text('', exports.LINE_MAX, '읽을 말', { ph: '예: 오늘도 즐겁게 놀아요', hint: '비우고 저장하면 지워요. 목소리는 내 TTS 설정을 따라요' }) };
const JOIN = {
    view: g => { const s = exports.store.settings(g.id); return { embeds: [(0, kit_1.card)('info', '🎤 입장 멘트', s.enabled ? `음성방에 들어갈 때 내가 정한 말을 내 TTS 목소리로 읽어 드려요.\n${s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽어요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.'}` : '지금은 입장 멘트를 꺼 두었어요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('entrance', 'set', '내 멘트 정하기', '🎤', 'blue'), (0, kit_1.pbtn)('entrance', 'mine', '내 멘트 보기', '👀'), (0, kit_1.pbtn)('entrance', 'off', '내 멘트 지우기', '🧹'))], 'voiceplay', g.id) }; },
    press: {
        set: i => i.showModal((0, kit_1.modal)((0, kit_1.panelId)('entrance', 'save'), '내 입장 멘트 정하기', [{ id: 't', label: '읽을 말', max: exports.LINE_MAX, ph: '예: 오늘도 즐겁게 놀아요', value: exports.store.get(i.guildId).lines[i.user.id] }])),
        save: i => (0, kit_1.answer)(i, () => { setLine(i.guildId, i.user.id, i.fields.getTextInputValue('t')); return (0, kit_1.card)('ok', '🎤 내 입장 멘트', myText(i.guild, i.user.id)); }),
        mine: i => (0, kit_1.answer)(i, () => (0, kit_1.card)('info', '🎤 내 입장 멘트', exports.store.get(i.guildId).lines[i.user.id] ? myText(i.guild, i.user.id) : '아직 정하지 않았어요. 위의 내 멘트 정하기 버튼을 눌러 주세요.')),
        off: i => (0, kit_1.answer)(i, () => { if (!exports.store.get(i.guildId).lines[i.user.id])
            throw new Error('정해 둔 입장 멘트가 없어요.'); setLine(i.guildId, i.user.id, null); return '내 입장 멘트를 지웠어요.'; }),
    },
};
exports.entrance = {
    id: 'entrance', store: exports.store, panel: JOIN, commands: [command],
    on: {
        voiceStateUpdate: (a, b) => {
            const m = b.member;
            if (!b.channelId || a.channelId === b.channelId || !m || m.user.bot || !exports.store.get(b.guild.id).lines[m.id])
                return;
            const ch = b.channelId;
            setTimeout(() => { if (b.guild.members.cache.get(m.id)?.voice.channelId === ch)
                void greet(m, ch).catch(() => { }); }, 300).unref();
        },
    },
    userActions: { mine: c => { const v = String(c.b.line ?? ''); const t = setLine(c.guild.id, c.userId, v.trim() ? v : null); return { toast: t ? '입장 멘트를 저장했어요.' : '입장 멘트를 지웠어요.' }; } },
    actions: {
        remove: c => { const id = String(c.b.id ?? ''); exports.store.update(c.guild.id, d => { delete d.lines[id]; if (c.b.block === true && !d.blocked.includes(id))
            d.blocked.push(id); }); },
        unblock: c => { exports.store.update(c.guild.id, d => { d.blocked = d.blocked.filter(x => x !== String(c.b.id)); }); },
    },
    sections: async (c) => {
        const s = exports.store.settings(c.guild.id), d = exports.store.get(c.guild.id), staff = (0, opsShared_1.isStaff)(c.member, 'tts'), list = Object.entries(d.lines).slice(-100).reverse();
        if (staff)
            await (0, kit_1.loadPeople)(c.guild, [...list.map(x => x[0]), ...d.blocked]);
        return [
            { kind: 'intro', on: s.enabled, text: '음성방에 들어가면 내가 정한 말을 내 TTS 목소리로 읽어 줘요.', commands: ['/입장멘트 정하기', '/입장멘트 보기'], warn: staff && s.visit ? (0, kit_1.missingPerms)(c.guild, 'Connect', 'Speak') : [], buttons: [{ label: '내 목소리 바꾸기', go: 'mytts' }] },
            (0, kit_1.formSection)('내 입장 멘트', MINE, { line: d.lines[c.userId] ?? '' }, c.guild, { action: 'entrance.mine', ok: '저장했어요' }),
            { kind: 'note', title: '언제 들려요?', text: `${s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽고 나가요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.'} 나갔다가 바로 다시 들어오면 ${s.wait}분 안에는 다시 읽지 않아요.` },
            ...(staff ? [(0, kit_1.formSection)('서버 설정', exports.store.fields, s, c.guild, { action: 'entrance.save' }),
                { kind: 'list', title: '멤버들의 멘트', empty: '아직 없어요.', items: list.map(([id, text]) => ({ title: (0, kit_1.nameOf)(c.guild, id), text, avatar: (0, kit_1.avatarOf)(c.guild, id), buttons: [{ label: '지우기', action: 'entrance.remove', data: { id }, ok: '지웠어요' }, { label: '지우고 막기', tone: 'danger', action: 'entrance.remove', data: { id, block: true }, confirm: '이 멤버가 입장 멘트를 쓰지 못하게 할까요?', ok: '막았어요' }] })) },
                ...(d.blocked.length ? [{ kind: 'list', title: '쓰지 못하게 한 멤버', empty: '', items: d.blocked.map(id => ({ title: (0, kit_1.nameOf)(c.guild, id), avatar: (0, kit_1.avatarOf)(c.guild, id), buttons: [{ label: '다시 쓰게 하기', action: 'entrance.unblock', data: { id }, ok: '풀었어요' }] })) }] : [])] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('입장 멘트', (guildId, userId) => { if (!exports.store.get(guildId).lines[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.lines, userId); }); return true; });
