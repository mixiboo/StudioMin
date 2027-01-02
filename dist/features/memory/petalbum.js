"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.petalbum = exports.store = exports.MAX = void 0;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const opsShared_1 = require("../../services/opsShared");
const petHouse_1 = require("../../services/petHouse");
const petRoom_1 = require("../../services/petRoom");
const playPets_1 = require("../../services/playPets");
const profanity_1 = require("../../services/profanity");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
exports.MAX = 30;
const MEMO = 100;
exports.store = (0, kit_1.featureStore)('petalbum', {}, () => ({ albums: {} }));
const album = (guildId, userId) => exports.store.get(guildId).albums[userId] ?? [];
const indexOf = (guildId, userId, id) => { const k = album(guildId, userId).findIndex(x => x.id === id); if (k < 0)
    throw new Error('이미 지운 사진이에요.'); return k; };
function readMemo(guildId, raw) { const t = String(raw ?? '').trim().replace(/\s+/g, ' '); if (t.length > MEMO)
    throw new Error(`한마디는 ${MEMO}자까지 적을 수 있어요.`); if (t && (0, profanity_1.findProfanity)(t, guildId, true))
    throw new Error('욕설이 들어 있어요. 다른 말로 써 주세요.'); return t; }
function shoot(guildId, userId, memo) {
    if (!(0, playPets_1.petOf)(guildId, userId))
        throw new Error('아직 펫이 없어요. `/펫`에서 먼저 데려와 주세요.');
    const { owner: _, ...room } = (0, petHouse_1.roomOf)(guildId, userId, ''), p = { id: (0, jsonStore_1.shortId)(), at: Date.now(), memo: readMemo(guildId, memo), room: structuredClone(room) };
    exports.store.update(guildId, d => { const a = d.albums[userId] ?? []; if (a.length >= exports.MAX)
        throw new Error(`사진은 ${exports.MAX}장까지 모을 수 있어요. 안 보는 사진을 지워 주세요.`); d.albums[userId] = [p, ...a]; });
    return p;
}
function setMemo(guildId, userId, id, raw) { const t = readMemo(guildId, raw), k = indexOf(guildId, userId, id); exports.store.update(guildId, d => { d.albums[userId][k].memo = t; }); }
function drop(guildId, userId, id) { const k = indexOf(guildId, userId, id); exports.store.update(guildId, d => { d.albums[userId].splice(k, 1); if (!d.albums[userId].length)
    delete d.albums[userId]; }); return k; }
const petsText = (p) => p.room.pets.map(x => `${x.emoji} ${x.name} 레벨 ${x.level}`).join(' · ');
const draw = (g, userId, p) => (0, petRoom_1.renderRoom)({ ...p.room, owner: (0, kit_1.nameOf)(g, userId) }).catch(e => { console.error('펫 사진을 그리지 못했어요:', e?.message ?? e); return null; });
async function photoCard(g, userId, p, title) { const img = await draw(g, userId, p), e = (0, kit_1.card)('pink', title, [p.memo && `**${p.memo}**`, petsText(p), `-# ${(0, kit_1.kstText)(p.at)}`].filter(Boolean).join('\n')); if (img)
    e.setImage('attachment://photo.webp'); return { embeds: [e], files: img ? [new discord_js_1.AttachmentBuilder(img, { name: 'photo.webp' })] : [], attachments: [] }; }
async function view(g, userId, at = 0) {
    const a = album(g.id, userId);
    if (!a.length)
        return { embeds: [(0, kit_1.card)('info', '📷 펫 사진첩', '아직 찍은 사진이 없어요. 펫 집을 꾸미고 한 장 찍어 보세요.')], files: [], attachments: [], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)('petalbum:shoot', '지금 찍기', 'blue'))], 'memories', g.id) };
    const k = Math.min(Math.max(at, 0), a.length - 1), p = a[k];
    return { ...await photoCard(g, userId, p, `📷 내 펫 사진 ${k + 1}/${a.length}`), components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`petalbum:go:${k - 1}:p`, '더 최근 사진', 'gray', { off: !k }), (0, kit_1.btn)(`petalbum:go:${k + 1}:n`, '더 예전 사진', 'gray', { off: k === a.length - 1 }), (0, kit_1.btn)('petalbum:shoot', '지금 찍기', 'blue')), (0, kit_1.row)((0, kit_1.btn)(`petalbum:memo:${p.id}`, '한마디 적기'), (0, kit_1.btn)(`petalbum:show:${p.id}`, '채널에 자랑하기', 'green'), (0, kit_1.btn)(`petalbum:drop:${p.id}`, '지우기', 'red'))], 'memories', g.id) };
}
async function show(g, a, id, channelId) {
    const guild = (0, bots_1.guildFor)('member', g.id, g.client) ?? g, ch = (0, opsShared_1.textChannelOf)(guild, String(channelId ?? '')), p = album(g.id, a.id)[indexOf(g.id, a.id, id)];
    if (!ch)
        throw new Error('자랑할 채팅 채널을 골라주세요.');
    (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', ['play']);
    const { attachments: _, ...m } = await photoCard(guild, a.id, p, `📷 ${(0, kit_1.nameOf)(guild, a.id)}님의 펫 사진`);
    await ch.send({ ...m, components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id), allowedMentions: { parse: [] } });
}
const data = new discord_js_1.SlashCommandBuilder().setName('펫사진첩').setDescription('펫 집의 지금 모습을 찍어서 모아요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('찍어 둔 사진을 넘겨 봐요'))
    .addSubcommand(s => s.setName('찍기').setDescription('지금 모습을 찍어요').addStringOption(o => o.setName('한마디').setDescription('사진에 적어 둘 말').setMaxLength(MEMO)));
const command = { data, execute: (i) => (0, kit_1.answer)(i, () => { if (i.options.getSubcommand() === '찍기')
        shoot(i.guildId, i.user.id, i.options.getString('한마디')); return view(i.guild, i.user.id); }) };
const JOIN = {
    view: g => ({ embeds: [(0, kit_1.card)('pink', '📷 펫 사진첩', `펫 집의 지금 모습을 찍어 두세요. ${exports.MAX}장까지 모을 수 있고, 마음에 드는 사진은 채널에 자랑할 수 있어요.`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('petalbum', 'shoot', '지금 찍기', '📸', 'blue'), (0, kit_1.pbtn)('petalbum', 'mine', '내 사진첩', '📷'))], 'memories', g.id) }),
    press: { shoot: i => (0, kit_1.answer)(i, () => { shoot(i.guildId, i.user.id, ''); return view(i.guild, i.user.id); }), mine: i => (0, kit_1.answer)(i, () => view(i.guild, i.user.id)) },
};
exports.petalbum = {
    id: 'petalbum', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    interact: async (i, [what, id]) => {
        const g = i.guild, u = i.user.id;
        if (what === 'memo') {
            const p = album(g.id, u).find(x => x.id === id);
            if (p)
                return i.showModal((0, kit_1.modal)(`petalbum:memoset:${p.id}`, '사진에 한마디 적기', [{ id: 't', label: '한마디', value: p.memo, max: MEMO, optional: true }]));
            return (0, kit_1.answer)(i, () => { indexOf(g.id, u, id); });
        }
        if (what === 'show')
            return (0, kit_1.answer)(i, async () => { await show(g, (0, kit_1.actorOf)(i), id, i.channelId); return '채널에 올렸어요.'; });
        return (0, kit_1.answer)(i, () => { if (what === 'shoot') {
            shoot(g.id, u, '');
            return view(g, u);
        } if (what === 'drop')
            return view(g, u, drop(g.id, u, id)); if (what === 'memoset') {
            setMemo(g.id, u, id, i.fields.getTextInputValue('t'));
            return view(g, u, indexOf(g.id, u, id));
        } return view(g, u, Number(id) || 0); }, { update: true });
    },
    userActions: {
        shoot: c => { shoot(c.guild.id, c.userId, c.b.memo); }, memo: c => { setMemo(c.guild.id, c.userId, c.b.id, c.b.t); }, drop: c => { drop(c.guild.id, c.userId, c.b.id); }, show: async (c) => { await show(c.guild, (0, kit_1.actorOf)(c), c.b.id, c.b.channelId); },
        open: async (c) => { const p = album(c.guild.id, c.userId)[indexOf(c.guild.id, c.userId, c.b.id)], img = await draw(c.guild, c.userId, p); return { title: p.memo || (0, kit_1.kstText)(p.at), show: [img ? { kind: 'image', src: `data:image/webp;base64,${img.toString('base64')}`, alt: `펫 사진: ${petsText(p)}`, note: petsText(p) } : { kind: 'note', text: petsText(p) }] }; },
    },
    sections: async (c) => {
        const g = c.guild.id, a = album(g, c.userId), has = !!(0, playPets_1.petOf)(g, c.userId), top = a[0], img = top ? await draw(c.guild, c.userId, top) : null;
        return [
            { kind: 'intro', text: `펫 집의 지금 모습을 찍어 둬요. 나중에 집을 바꿔도 사진은 그대로예요. ${exports.MAX}장까지 모을 수 있어요.`, commands: ['/펫사진첩 찍기', '/펫사진첩 보기'], buttons: [{ label: has ? '펫 집 꾸미러 가기' : '펫 데려오러 가기', go: 'pet' }] },
            ...(img ? [{ kind: 'image', title: '가장 최근 사진', src: `data:image/webp;base64,${img.toString('base64')}`, alt: `펫 사진: ${petsText(top)}`, note: [top.memo, petsText(top)].filter(Boolean).join(' · ') }] : []),
            ...(has ? [{ kind: 'form', title: '지금 모습 찍기', fields: (0, kit_1.fieldViews)({ memo: kit_1.F.text('', MEMO, '한마디', { ph: '비워도 돼요' }) }, {}, c.guild), action: 'petalbum.shoot', button: '찍기', ok: '찍었어요', fresh: true }] : []),
            { kind: 'list', title: `내 사진 ${a.length}장`, grid: true, empty: has ? '아직 찍은 사진이 없어요.' : '펫을 데려오면 사진을 찍을 수 있어요.', items: a.map((p) => ({ title: p.memo || '한마디 없는 사진', sub: (0, kit_1.kstText)(p.at), text: petsText(p), buttons: [{ label: '사진 보기', tone: 'primary', action: 'petalbum.open', data: { id: p.id } }, { label: '한마디 고치기', action: 'petalbum.memo', data: { id: p.id }, ask: (0, kit_1.fieldViews)({ t: kit_1.F.text('', MEMO, '한마디') }, { t: p.memo }, c.guild), askTitle: '사진에 한마디 적기', ok: '고쳤어요' }, { label: '채널에 자랑하기', action: 'petalbum.show', data: { id: p.id }, ask: (0, kit_1.fieldViews)({ channelId: kit_1.F.channel('올릴 채널', { must: true }) }, {}, c.guild), askTitle: '어디에 올릴까요', ok: '올렸어요' }, { label: '지우기', tone: 'danger', action: 'petalbum.drop', data: { id: p.id }, confirm: '이 사진을 지울까요?', ok: '지웠어요' }] })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('펫 사진첩', (guildId, userId) => { if (!exports.store.get(guildId).albums[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.albums, userId); }); return true; });
