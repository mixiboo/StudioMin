import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { isStaff } from '../../services/opsShared';
import { F, actorOf, answer, card, eachGuild, fieldViews, missingPerms, paused, type Btn, type Command, type FCtx, type Feature, type Item, type Section } from '../kit';
import { TABLE } from './table';
import { CHATTY, drop, forget, make, mayMake, panelOf, panels, placedAt, put, roomName, setHome, store, tick, usePanels, type Panel } from './core';

// 참여 패널 화면과 /참여패널 명령어예요. 올리고 고치는 일은 core.ts가 해요.

const nameOfCh = (g: Guild, id?: string | null) => id ? `#${g.channels.cache.get(id)?.name ?? '지워진 채널'}` : '';
/** 이 사람이 다룰 수 있는 패널 */
const mine = (c: { member: any }) => panels().filter(p => isStaff(c.member, p.cat));
/** 채널 고르기 칸. 패널 채널과, 있으면 그 기능이 글을 올리는 채널 */
const fields = (g: Guild, p: Panel, home = true) => fieldViews({ channelId: F.channel('버튼을 올릴 채널', { hint: '비우고 저장하면 패널을 내려요' }), ...(home && p.home ? { homeId: F.channel(p.home.label, { hint: '비우면 올리지 않아요' }) } : {}) }, { channelId: placedAt(g, p.id)?.channelId ?? '', homeId: p.home?.get(g.id) ?? '' }, g);
/** '새 채널 만들기'를 누르면 뜨는 칸 */
const makeBtn = (g: Guild, p: Panel, parentId = ''): Btn => ({ label: '새 채널 만들기', action: 'joinpanel.make', data: { id: p.id }, askTitle: `${p.name} 채널 만들기`, ask: fieldViews({
    name: F.text('', 100, '채널 이름', { min: 1, hint: '원하는 이름으로 바꿔도 돼요' }), parentId: F.channel('넣을 카테고리', { kind: 'category', hint: '비우면 맨 위에 만들어요. 카테고리의 권한을 그대로 따라요' }),
    chat: F.toggle(false, '멤버가 채팅도 할 수 있게 하기', { hint: '끄면 버튼만 누를 수 있는 채널이 돼요' }),
}, { name: roomName(p), parentId, chat: CHATTY.has(p.id) }, g) });
/** 지금 패널이 있는 카테고리. 옮겨 만들 때 미리 골라 둬요. */
const boxOf = (g: Guild, id: string) => g.channels.cache.get(placedAt(g, id)?.channelId ?? '')?.parentId ?? '';
async function save(c: FCtx) {
    const g = c.guild, p = panelOf(c.b.id), a = actorOf(c), now = placedAt(g, p.id)?.channelId ?? '', notes: string[] = [];
    if (c.b.homeId !== undefined) setHome(g, p.id, c.b.homeId, a);
    if (c.b.channelId !== undefined) { const to = String(c.b.channelId ?? ''); if (to && to !== now) notes.push(...await put(g, p.id, to, a)); else if (!to && now) await drop(g, p.id, a); }
    return { toast: '저장했어요.', notes };
}
/** 기능 화면에 붙는 칸. 관리진이 아니면 없어요. */
export function panelSection(c: FCtx, id: string): Section[] {
    const p = panelOf(id); if (!isStaff(c.member, p.cat)) return []; const at = placedAt(c.guild, id);
    return [{ kind: 'form', title: '디스코드 채널에 패널 올리기', note: at ? `지금 ${nameOfCh(c.guild, at.channelId)} 채널에 있어요. 멤버는 그 채널에서 버튼만 눌러 참여해요.` : '채널을 고르면 버튼이 달린 패널을 올려요. 멤버는 명령어 없이 버튼으로 참여할 수 있어요.', fields: fields(c.guild, p, false), action: 'joinpanel.set', data: { id }, button: '저장', ok: '저장했어요.', ...(mayMake(c.member) ? { buttons: [makeBtn(c.guild, p, boxOf(c.guild, id))] } : {}) }];
}
const GROUPS: [string, string[]][] = [
    ['친구·생일', ['birthdays', 'confess', 'friends', 'findfriend', 'movies']], ['추억 상자', ['capsule', 'diary', 'petalbum', 'dday', 'hall']], ['포인트', ['points', 'shop', 'goal', 'stamps', 'bank', 'auction']],
    ['게임·채팅 놀이', ['games', 'emojiquiz', 'typing', 'story', 'topic']], ['레벨·기록', ['levels', 'missions', 'badges', 'profile', 'activity']], ['음성방', ['entrance', 'voicefav', 'soundboard']],
];
const OTHER: [string, string, string][] = [['tts', 'TTS 채널', 'tts'], ['tempvoice', '내 음성채널 관리', 'tempvoice'], ['recruit', '게임 모집', 'games'], ['tiers', '게임 티어', 'games'], ['pet', '펫 키우기', 'pet'], ['ranking', '실시간 랭킹', 'levels'], ['together', '깜짝 상자', 'fun']];
const data = new SlashCommandBuilder().setName('참여패널').setDescription('버튼으로 참여하는 패널을 채널에 올려요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('올리기').setDescription('기능을 골라 패널을 올리거나 다른 채널로 옮겨요').addStringOption(o => o.setName('기능').setDescription('예: 생일, 익명 고민함, 타임캡슐').setRequired(true).setAutocomplete(true)).addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('만들기').setDescription('새 채널을 만들고 그 채널에 패널을 올려요').addStringOption(o => o.setName('기능').setDescription('예: 생일, 익명 고민함, 타임캡슐').setRequired(true).setAutocomplete(true)).addStringOption(o => o.setName('이름').setDescription('채널 이름 (비우면 기능 이름)').setMaxLength(100)).addChannelOption(o => o.setName('카테고리').setDescription('비우면 맨 위에 만들어요').addChannelTypes(4)).addBooleanOption(o => o.setName('채팅').setDescription('멤버가 채팅도 할 수 있게 할까요?')))
    .addSubcommand(s => s.setName('내리기').setDescription('올려 둔 패널을 지워요').addStringOption(o => o.setName('기능').setDescription('내릴 패널').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('목록').setDescription('어느 채널에 무엇이 있는지 봐요'));
const find = (raw: string) => { const q = raw.replace(/\s/g, ''), p = panels().find(x => x.id === q || x.name.replace(/\s/g, '') === q); if (!p) throw new Error('목록에서 기능을 골라 주세요.'); return p; };
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()).replace(/\s/g, ''), up = i.options.getSubcommand() === '내리기'; await i.respond(panels().filter(p => (!up || placedAt(i.guild, p.id)) && p.name.replace(/\s/g, '').includes(q)).slice(0, 25).map(p => ({ name: p.name, value: p.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const g = i.guild!, a = actorOf(i as any), sub = i.options.getSubcommand();
        if (sub === '목록') return card('info', '📌 올려 둔 참여 패널', panels().map(p => [p, placedAt(g, p.id)] as const).filter(x => x[1]).map(([p, x]) => `• ${p.name} · <#${x!.channelId}>`).join('\n') || '아직 올린 패널이 없어요. `/참여패널 올리기`로 올려 보세요.');
        const p = find(i.options.getString('기능', true)); if (sub === '내리기') { await drop(g, p.id, a); return `**${p.name}** 패널을 내렸어요.`; }
        if (sub === '만들기') { const r = await make(g, p.id, { name: i.options.getString('이름'), parentId: i.options.getChannel('카테고리')?.id, chat: i.options.getBoolean('채팅') }, a); return [`<#${r.channel.id}> 채널을 만들고 **${p.name}** 패널을 올렸어요.`, ...r.notes].join('\n'); }
        const ch = i.options.getChannel('채널')?.id ?? i.channelId; return [`<#${ch}> 채널에 **${p.name}** 패널을 올렸어요.`, ...await put(g, p.id, ch, a)].join('\n');
    }),
};
export const joinpanel: Feature = {
    id: 'joinpanel', store, commands: [command], isOn: () => null,
    on: { messageDelete: (m: any) => { if (m.guildId) forget(m.guildId, m.id); } },
    tick: (client, now) => paused('joinpanel') ? undefined : eachGuild(store, 'member', client, g => tick(g, now)),
    actions: {
        set: save,
        make: async c => { const r = await make(c.guild, c.b.id, c.b, actorOf(c)); return { toast: `#${r.channel.name} 채널을 만들고 패널을 올렸어요.`, notes: r.notes, channelId: r.channel.id }; },
        again: async c => { const at = placedAt(c.guild, panelOf(c.b.id).id); if (!at) throw new Error('아직 올린 패널이 없어요.'); return { toast: '맨 아래에 다시 올렸어요.', notes: await put(c.guild, c.b.id, at.channelId, actorOf(c)) }; },
        /** 예전 화면(생일, 고민함 등)에 붙는 칸의 지금 값 */
        'one.info': c => { const p = panelOf(c.b.id), at = placedAt(c.guild, p.id); if (!isStaff(c.member, p.cat)) throw new Error('이 기능을 맡은 사람만 볼 수 있어요.'); return { id: p.id, name: p.name, channelId: at?.channelId ?? '', home: p.home ? { label: p.home.label, channelId: p.home.get(c.guild.id) ?? '' } : null, make: mayMake(c.member) ? makeBtn(c.guild, p, boxOf(c.guild, p.id)) : null }; },
    } as Feature['actions'],
    sections: c => {
        const ok = mine(c), g = c.guild, on = ok.filter(p => placedAt(g, p.id)).length, makes = mayMake(c.member);
        const item = (p: Panel): Item => {
            const at = placedAt(g, p.id), home = p.home?.get(g.id);
            return { title: p.name, sub: [at ? `패널 ${nameOfCh(g, at.channelId)}` : '', home ? `${p.home!.label} ${nameOfCh(g, home)}` : ''].filter(Boolean).join(' · ') || '아직 채널을 정하지 않았어요', ...(at ? { badge: '올려 둠', tone: 'ok' as const } : {}),
                buttons: [{ label: at ? '채널 바꾸기' : '채널 정하기', ...(at ? {} : { tone: 'primary' as const }), action: 'joinpanel.set', data: { id: p.id }, ask: fields(g, p), askTitle: `${p.name} 채널 정하기` }, ...(makes ? [makeBtn(g, p, boxOf(g, p.id))] : []), ...(at ? [{ label: '맨 아래에 다시 올리기', action: 'joinpanel.again', data: { id: p.id } }] : []), { label: '화면 열기', go: p.page, tab: p.id }] };
        };
        return [
            { kind: 'intro', text: '참여 기능마다 채널을 정하면 버튼이 달린 패널을 올려 드려요. 알맞은 채널이 없으면 새 채널 만들기를 눌러 채널까지 한 번에 만들 수 있어요. 멤버는 명령어를 몰라도 버튼만 눌러서 참여할 수 있고, 생일이나 영화 목록처럼 바뀌는 내용은 저절로 고쳐져요.', commands: ['/참여패널 만들기', '/참여패널 올리기', '/참여패널 목록'], warn: missingPerms(g, 'SendMessages', 'EmbedLinks') },
            { kind: 'stats', items: [{ label: '올려 둔 패널', value: `${on}개` }, { label: '올릴 수 있는 패널', value: `${ok.length}개` }] },
            ...GROUPS.map(([title, ids]) => ({ kind: 'list', title, empty: '', items: ids.map(id => ok.find(p => p.id === id)).filter((p): p is Panel => !!p).map(item) })).filter(s => s.items.length),
            ...(OTHER.some(x => isStaff(c.member, x[2])) ? [{ kind: 'list', title: '자기 화면에서 정하는 패널', note: '이 기능들은 설정이 많아서 각 화면에서 채널을 정해요.', empty: '', items: OTHER.filter(x => isStaff(c.member, x[2])).map(([go, title]) => ({ title, buttons: [{ label: '화면 열기', go }] })) }] : []),
        ] as Section[];
    },
};
/** index.ts가 기능 목록을 다 모은 다음 한 번 불러요. */
export const startPanels = (list: Feature[]) => usePanels({ ...TABLE, ...Object.fromEntries(list.filter(f => f.panel).map(f => [f.id, f.panel!])) });
export const GROUPED = GROUPS.flatMap(x => x[1]);
