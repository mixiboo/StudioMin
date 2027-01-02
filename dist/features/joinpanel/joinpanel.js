"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GROUPED = exports.startPanels = exports.joinpanel = void 0;
exports.panelSection = panelSection;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const kit_1 = require("../kit");
const table_1 = require("./table");
const core_1 = require("./core");
const nameOfCh = (g, id) => id ? `#${g.channels.cache.get(id)?.name ?? '지워진 채널'}` : '';
const mine = (c) => (0, core_1.panels)().filter(p => (0, opsShared_1.isStaff)(c.member, p.cat));
const fields = (g, p, home = true) => (0, kit_1.fieldViews)({ channelId: kit_1.F.channel('버튼을 올릴 채널', { hint: '비우고 저장하면 패널을 내려요' }), ...(home && p.home ? { homeId: kit_1.F.channel(p.home.label, { hint: '비우면 올리지 않아요' }) } : {}) }, { channelId: (0, core_1.placedAt)(g, p.id)?.channelId ?? '', homeId: p.home?.get(g.id) ?? '' }, g);
const makeBtn = (g, p, parentId = '') => ({ label: '새 채널 만들기', action: 'joinpanel.make', data: { id: p.id }, askTitle: `${p.name} 채널 만들기`, ask: (0, kit_1.fieldViews)({
        name: kit_1.F.text('', 100, '채널 이름', { min: 1, hint: '원하는 이름으로 바꿔도 돼요' }), parentId: kit_1.F.channel('넣을 카테고리', { kind: 'category', hint: '비우면 맨 위에 만들어요. 카테고리의 권한을 그대로 따라요' }),
        chat: kit_1.F.toggle(false, '멤버가 채팅도 할 수 있게 하기', { hint: '끄면 버튼만 누를 수 있는 채널이 돼요' }),
    }, { name: (0, core_1.roomName)(p), parentId, chat: core_1.CHATTY.has(p.id) }, g) });
const boxOf = (g, id) => g.channels.cache.get((0, core_1.placedAt)(g, id)?.channelId ?? '')?.parentId ?? '';
async function save(c) {
    const g = c.guild, p = (0, core_1.panelOf)(c.b.id), a = (0, kit_1.actorOf)(c), now = (0, core_1.placedAt)(g, p.id)?.channelId ?? '', notes = [];
    if (c.b.homeId !== undefined)
        (0, core_1.setHome)(g, p.id, c.b.homeId, a);
    if (c.b.channelId !== undefined) {
        const to = String(c.b.channelId ?? '');
        if (to && to !== now)
            notes.push(...await (0, core_1.put)(g, p.id, to, a));
        else if (!to && now)
            await (0, core_1.drop)(g, p.id, a);
    }
    return { toast: '저장했어요.', notes };
}
function panelSection(c, id) {
    const p = (0, core_1.panelOf)(id);
    if (!(0, opsShared_1.isStaff)(c.member, p.cat))
        return [];
    const at = (0, core_1.placedAt)(c.guild, id);
    return [{ kind: 'form', title: '디스코드 채널에 패널 올리기', note: at ? `지금 ${nameOfCh(c.guild, at.channelId)} 채널에 있어요. 멤버는 그 채널에서 버튼만 눌러 참여해요.` : '채널을 고르면 버튼이 달린 패널을 올려요. 멤버는 명령어 없이 버튼으로 참여할 수 있어요.', fields: fields(c.guild, p, false), action: 'joinpanel.set', data: { id }, button: '저장', ok: '저장했어요.', ...((0, core_1.mayMake)(c.member) ? { buttons: [makeBtn(c.guild, p, boxOf(c.guild, id))] } : {}) }];
}
const GROUPS = [
    ['친구·생일', ['birthdays', 'confess', 'friends', 'findfriend', 'movies']], ['추억 상자', ['capsule', 'diary', 'petalbum', 'dday', 'hall']], ['포인트', ['points', 'shop', 'goal', 'stamps', 'bank', 'auction']],
    ['게임·채팅 놀이', ['games', 'emojiquiz', 'typing', 'story', 'topic']], ['레벨·기록', ['levels', 'missions', 'badges', 'profile', 'activity']], ['음성방', ['entrance', 'voicefav', 'soundboard']],
];
const OTHER = [['tts', 'TTS 채널', 'tts'], ['tempvoice', '내 음성채널 관리', 'tempvoice'], ['recruit', '게임 모집', 'games'], ['tiers', '게임 티어', 'games'], ['pet', '펫 키우기', 'pet'], ['ranking', '실시간 랭킹', 'levels'], ['together', '깜짝 상자', 'fun']];
const data = new discord_js_1.SlashCommandBuilder().setName('참여패널').setDescription('버튼으로 참여하는 패널을 채널에 올려요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('올리기').setDescription('기능을 골라 패널을 올리거나 다른 채널로 옮겨요').addStringOption(o => o.setName('기능').setDescription('예: 생일, 익명 고민함, 타임캡슐').setRequired(true).setAutocomplete(true)).addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('만들기').setDescription('새 채널을 만들고 그 채널에 패널을 올려요').addStringOption(o => o.setName('기능').setDescription('예: 생일, 익명 고민함, 타임캡슐').setRequired(true).setAutocomplete(true)).addStringOption(o => o.setName('이름').setDescription('채널 이름 (비우면 기능 이름)').setMaxLength(100)).addChannelOption(o => o.setName('카테고리').setDescription('비우면 맨 위에 만들어요').addChannelTypes(4)).addBooleanOption(o => o.setName('채팅').setDescription('멤버가 채팅도 할 수 있게 할까요?')))
    .addSubcommand(s => s.setName('내리기').setDescription('올려 둔 패널을 지워요').addStringOption(o => o.setName('기능').setDescription('내릴 패널').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('목록').setDescription('어느 채널에 무엇이 있는지 봐요'));
const find = (raw) => { const q = raw.replace(/\s/g, ''), p = (0, core_1.panels)().find(x => x.id === q || x.name.replace(/\s/g, '') === q); if (!p)
    throw new Error('목록에서 기능을 골라 주세요.'); return p; };
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()).replace(/\s/g, ''), up = i.options.getSubcommand() === '내리기'; await i.respond((0, core_1.panels)().filter(p => (!up || (0, core_1.placedAt)(i.guild, p.id)) && p.name.replace(/\s/g, '').includes(q)).slice(0, 25).map(p => ({ name: p.name, value: p.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const g = i.guild, a = (0, kit_1.actorOf)(i), sub = i.options.getSubcommand();
        if (sub === '목록')
            return (0, kit_1.card)('info', '📌 올려 둔 참여 패널', (0, core_1.panels)().map(p => [p, (0, core_1.placedAt)(g, p.id)]).filter(x => x[1]).map(([p, x]) => `• ${p.name} · <#${x.channelId}>`).join('\n') || '아직 올린 패널이 없어요. `/참여패널 올리기`로 올려 보세요.');
        const p = find(i.options.getString('기능', true));
        if (sub === '내리기') {
            await (0, core_1.drop)(g, p.id, a);
            return `**${p.name}** 패널을 내렸어요.`;
        }
        if (sub === '만들기') {
            const r = await (0, core_1.make)(g, p.id, { name: i.options.getString('이름'), parentId: i.options.getChannel('카테고리')?.id, chat: i.options.getBoolean('채팅') }, a);
            return [`<#${r.channel.id}> 채널을 만들고 **${p.name}** 패널을 올렸어요.`, ...r.notes].join('\n');
        }
        const ch = i.options.getChannel('채널')?.id ?? i.channelId;
        return [`<#${ch}> 채널에 **${p.name}** 패널을 올렸어요.`, ...await (0, core_1.put)(g, p.id, ch, a)].join('\n');
    }),
};
exports.joinpanel = {
    id: 'joinpanel', store: core_1.store, commands: [command], isOn: () => null,
    on: { messageDelete: (m) => { if (m.guildId)
            (0, core_1.forget)(m.guildId, m.id); } },
    tick: (client, now) => (0, kit_1.paused)('joinpanel') ? undefined : (0, kit_1.eachGuild)(core_1.store, 'member', client, g => (0, core_1.tick)(g, now)),
    actions: {
        set: save,
        make: async (c) => { const r = await (0, core_1.make)(c.guild, c.b.id, c.b, (0, kit_1.actorOf)(c)); return { toast: `#${r.channel.name} 채널을 만들고 패널을 올렸어요.`, notes: r.notes, channelId: r.channel.id }; },
        again: async (c) => { const at = (0, core_1.placedAt)(c.guild, (0, core_1.panelOf)(c.b.id).id); if (!at)
            throw new Error('아직 올린 패널이 없어요.'); return { toast: '맨 아래에 다시 올렸어요.', notes: await (0, core_1.put)(c.guild, c.b.id, at.channelId, (0, kit_1.actorOf)(c)) }; },
        'one.info': c => { const p = (0, core_1.panelOf)(c.b.id), at = (0, core_1.placedAt)(c.guild, p.id); if (!(0, opsShared_1.isStaff)(c.member, p.cat))
            throw new Error('이 기능을 맡은 사람만 볼 수 있어요.'); return { id: p.id, name: p.name, channelId: at?.channelId ?? '', home: p.home ? { label: p.home.label, channelId: p.home.get(c.guild.id) ?? '' } : null, make: (0, core_1.mayMake)(c.member) ? makeBtn(c.guild, p, boxOf(c.guild, p.id)) : null }; },
    },
    sections: c => {
        const ok = mine(c), g = c.guild, on = ok.filter(p => (0, core_1.placedAt)(g, p.id)).length, makes = (0, core_1.mayMake)(c.member);
        const item = (p) => {
            const at = (0, core_1.placedAt)(g, p.id), home = p.home?.get(g.id);
            return { title: p.name, sub: [at ? `패널 ${nameOfCh(g, at.channelId)}` : '', home ? `${p.home.label} ${nameOfCh(g, home)}` : ''].filter(Boolean).join(' · ') || '아직 채널을 정하지 않았어요', ...(at ? { badge: '올려 둠', tone: 'ok' } : {}),
                buttons: [{ label: at ? '채널 바꾸기' : '채널 정하기', ...(at ? {} : { tone: 'primary' }), action: 'joinpanel.set', data: { id: p.id }, ask: fields(g, p), askTitle: `${p.name} 채널 정하기` }, ...(makes ? [makeBtn(g, p, boxOf(g, p.id))] : []), ...(at ? [{ label: '맨 아래에 다시 올리기', action: 'joinpanel.again', data: { id: p.id } }] : []), { label: '화면 열기', go: p.page, tab: p.id }] };
        };
        return [
            { kind: 'intro', text: '참여 기능마다 채널을 정하면 버튼이 달린 패널을 올려 드려요. 알맞은 채널이 없으면 새 채널 만들기를 눌러 채널까지 한 번에 만들 수 있어요. 멤버는 명령어를 몰라도 버튼만 눌러서 참여할 수 있고, 생일이나 영화 목록처럼 바뀌는 내용은 저절로 고쳐져요.', commands: ['/참여패널 만들기', '/참여패널 올리기', '/참여패널 목록'], warn: (0, kit_1.missingPerms)(g, 'SendMessages', 'EmbedLinks') },
            { kind: 'stats', items: [{ label: '올려 둔 패널', value: `${on}개` }, { label: '올릴 수 있는 패널', value: `${ok.length}개` }] },
            ...GROUPS.map(([title, ids]) => ({ kind: 'list', title, empty: '', items: ids.map(id => ok.find(p => p.id === id)).filter((p) => !!p).map(item) })).filter(s => s.items.length),
            ...(OTHER.some(x => (0, opsShared_1.isStaff)(c.member, x[2])) ? [{ kind: 'list', title: '자기 화면에서 정하는 패널', note: '이 기능들은 설정이 많아서 각 화면에서 채널을 정해요.', empty: '', items: OTHER.filter(x => (0, opsShared_1.isStaff)(c.member, x[2])).map(([go, title]) => ({ title, buttons: [{ label: '화면 열기', go }] })) }] : []),
        ];
    },
};
const startPanels = (list) => (0, core_1.usePanels)({ ...table_1.TABLE, ...Object.fromEntries(list.filter(f => f.panel).map(f => [f.id, f.panel])) });
exports.startPanels = startPanels;
exports.GROUPED = GROUPS.flatMap(x => x[1]);
