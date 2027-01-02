"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.voicefav = exports.store = exports.MAX = void 0;
const discord_js_1 = require("discord.js");
const ttsSettings_1 = require("../../services/ttsSettings");
const voteUnlock_1 = require("../../services/voteUnlock");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
exports.MAX = 5;
exports.store = (0, kit_1.featureStore)('voicefav', {}, () => ({ favs: {} }));
const mine = (guildId, userId) => exports.store.get(guildId).favs[userId] ?? [];
const labelOf = (v) => `${ttsSettings_1.presets.find(p => p.id === v.preset)?.label ?? '없어진 목소리'} · 속도 ${v.speed}배 · 높낮이 ${v.pitch > 0 ? '+' : ''}${v.pitch} · 음량 ${v.volume}${(0, ttsSettings_1.detailTexts)(v).map(x => ` · ${x}`).join('')}`;
const same = (a, b) => { const x = (0, ttsSettings_1.voiceOf)(a), y = (0, ttsSettings_1.voiceOf)(b); return ttsSettings_1.VOICE_KEYS.every(k => x[k] === y[k]); };
const voiceNow = (guildId, userId) => (0, ttsSettings_1.voiceOf)((0, ttsSettings_1.personal)(guildId, userId));
function add(guildId, userId, raw) {
    const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 20)
        throw new Error('이름은 1~20자로 적어 주세요.');
    const v = voiceNow(guildId, userId);
    exports.store.update(guildId, d => {
        const list = d.favs[userId] ?? [], old = list.find(x => x.name === name);
        if (old)
            Object.assign(old, v);
        else {
            if (list.length >= exports.MAX)
                throw new Error(`즐겨찾기는 ${exports.MAX}개까지 저장할 수 있어요. 안 쓰는 것을 지워 주세요.`);
            list.push({ id: (0, jsonStore_1.shortId)(), name, ...v });
        }
        d.favs[userId] = list;
    });
    return name;
}
const find = (guildId, userId, id) => { const f = mine(guildId, userId).find(x => x.id === id || x.name === id); if (!f)
    throw new Error('이미 지운 즐겨찾기예요.'); return f; };
function use(guildId, userId, id) { const f = find(guildId, userId, id); try {
    (0, ttsSettings_1.presetById)(f.preset);
}
catch {
    throw new Error('이 목소리는 이제 쓸 수 없어요. 지우고 다시 저장해 주세요.');
} const perk = (0, voteUnlock_1.voicePerk)(guildId, userId, (0, ttsSettings_1.voiceOf)(f)); if (perk && !(0, voteUnlock_1.perkOpen)(perk, guildId, userId))
    throw new Error(`${(0, voteUnlock_1.lockedText)(perk)} \`/추천\`에서 열 수 있어요.`); (0, ttsSettings_1.setPersonal)(guildId, userId, (0, ttsSettings_1.voiceOf)(f)); return f; }
function drop(guildId, userId, id) { const f = find(guildId, userId, id); exports.store.update(guildId, d => { d.favs[userId] = d.favs[userId].filter(x => x.id !== f.id); if (!d.favs[userId].length)
    delete d.favs[userId]; }); return f; }
function view(guildId, userId, say = '') {
    const list = mine(guildId, userId), now = voiceNow(guildId, userId);
    return { embeds: [(0, kit_1.card)('info', '🎙️ 내 목소리 즐겨찾기', [say, list.map(f => `**${f.name}**${same(f, now) ? ' (지금 쓰는 중)' : ''}\n-# ${labelOf(f)}`).join('\n') || '아직 저장한 목소리가 없어요. 마음에 드는 목소리로 바꾼 뒤 `/목소리 저장`을 써 주세요.'].filter(Boolean).join('\n\n'))], components: (0, dashboardLink_1.withDashboard)(list.length ? [(0, kit_1.row)(...list.map(f => (0, kit_1.btn)(`voicefav:use:${f.id}`, f.name, same(f, now) ? 'green' : 'gray', { off: same(f, now) })))] : [], 'voiceplay', guildId) };
}
const data = new discord_js_1.SlashCommandBuilder().setName('목소리').setDescription('좋아하는 목소리를 저장해 두고 한 번에 바꿔요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('저장한 목소리를 보고 버튼으로 바꿔요'))
    .addSubcommand(s => s.setName('저장').setDescription('지금 쓰는 내 목소리를 저장해요').addStringOption(o => o.setName('이름').setDescription('예: 밤에 쓰는 목소리').setRequired(true).setMaxLength(20)))
    .addSubcommand(s => s.setName('바꾸기').setDescription('저장한 목소리로 바꿔요').addStringOption(o => o.setName('이름').setDescription('바꿀 목소리').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('지우기').setDescription('저장한 목소리를 지워요').addStringOption(o => o.setName('이름').setDescription('지울 목소리').setRequired(true).setAutocomplete(true)));
const command = {
    data, autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(mine(i.guildId, i.user.id).filter(f => f.name.includes(q)).map(f => ({ name: f.name, value: f.id }))); },
    execute: (i) => (0, kit_1.answer)(i, () => {
        const sub = i.options.getSubcommand(), g = i.guildId, u = i.user.id;
        if (sub === '목록')
            return view(g, u);
        const name = i.options.getString('이름', true);
        return view(g, u, sub === '저장' ? `지금 목소리를 **${add(g, u, name)}**(으)로 저장했어요.` : sub === '바꾸기' ? `**${use(g, u, name).name}** 목소리로 바꿨어요.` : `**${drop(g, u, name).name}**을(를) 지웠어요.`);
    }),
};
const JOIN = {
    view: g => ({ embeds: [(0, kit_1.card)('info', '🎙️ 목소리 즐겨찾기', `마음에 드는 TTS 목소리를 ${exports.MAX}개까지 저장해 두고 버튼 한 번으로 바꿔 보세요.`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('voicefav', 'list', '저장한 목소리로 바꾸기', '🎙️', 'blue'), (0, kit_1.pbtn)('voicefav', 'add', '지금 목소리 저장하기', '💾'))], 'voiceplay', g.id) }),
    press: { list: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id)), add: i => i.showModal((0, kit_1.modal)((0, kit_1.panelId)('voicefav', 'save'), '지금 목소리 저장하기', [{ id: 't', label: '이름', max: 20, ph: '예: 밤에 쓰는 목소리' }])), save: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, `지금 목소리를 **${add(i.guildId, i.user.id, i.fields.getTextInputValue('t'))}**(으)로 저장했어요.`)) },
};
exports.voicefav = {
    id: 'voicefav', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    interact: (i, [, id]) => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, `**${use(i.guildId, i.user.id, id).name}** 목소리로 바꿨어요.`), { update: true }),
    userActions: { add: c => { add(c.guild.id, c.userId, c.b.name); }, use: c => ({ toast: `${use(c.guild.id, c.userId, c.b.id).name} 목소리로 바꿨어요.` }), drop: c => { drop(c.guild.id, c.userId, c.b.id); } },
    sections: c => {
        const g = c.guild.id, list = mine(g, c.userId), now = voiceNow(g, c.userId);
        return [
            { kind: 'intro', text: `지금 쓰는 목소리를 ${exports.MAX}개까지 저장해 두고 한 번에 바꿔요.`, commands: ['/목소리 목록', '/목소리 저장'], buttons: [{ label: '목소리 고르러 가기', go: 'mytts' }] },
            { kind: 'list', title: '저장한 목소리', empty: '아직 저장한 목소리가 없어요.', items: list.map((f) => ({ title: f.name, sub: labelOf(f), ...(same(f, now) ? { badge: '지금 쓰는 중', tone: 'ok' } : {}), buttons: [...(same(f, now) ? [] : [{ label: '이 목소리로 바꾸기', tone: 'primary', action: 'voicefav.use', data: { id: f.id } }]), { label: '지우기', tone: 'danger', action: 'voicefav.drop', data: { id: f.id }, confirm: '이 목소리를 지울까요?', ok: '지웠어요' }] })) },
            { kind: 'form', title: '지금 목소리 저장하기', note: `${labelOf(now)}. 같은 이름으로 저장하면 지금 목소리로 바뀌어요.`, fields: (0, kit_1.fieldViews)({ name: kit_1.F.text('', 20, '이름', { min: 1, ph: '예: 밤에 쓰는 목소리' }) }, {}, c.guild), action: 'voicefav.add', button: '저장하기', ok: '저장했어요', fresh: true },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('목소리 즐겨찾기', (guildId, userId) => { if (!exports.store.get(guildId).favs[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.favs, userId); }); return true; });
