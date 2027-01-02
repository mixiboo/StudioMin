import { AttachmentBuilder, PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import { db } from '../../services/database';
import { renderMtplCard } from '../../services/mtplCard';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { raidLock } from '../../services/raidGuard';
import { verifySettings } from '../../services/verification';
import { onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, featureStore, formSection, kstText, loadPeople, nameOf, needStaff, row, settingsReply, type Command, type Feature, type Section } from '../kit';
import { inOrder } from '../lock';

// 환영 인사: 새 멤버가 오면 사람들이 이야기하는 채널에 알리고, 버튼 하나로 다 같이 인사할 수 있게 해요.
// 환영·퇴장 화면의 환영 메시지는 안내용이고, 이 글은 멤버들이 인사를 건네게 하는 글이에요. 둘을 함께 써도 돼요.

const LOOKS = { chat: '한 줄 채팅', headline: '큰 글씨', card: '프로필 카드', picture: '그림 카드', question: '첫 질문 함께' } as const;
type Look = keyof typeof LOOKS;
const LINES = '{user} 님이 왔어요! 반갑게 인사해 주세요.\n새 친구 {user} 님이 들어왔어요. 다 같이 인사해요!\n{user} 님, 어서 와요! 모두 기다리고 있었어요.';
const QUESTIONS = ['요즘 제일 재미있게 하는 게임은 뭐예요?', '요즘 자주 듣는 노래가 있어요?', '주로 몇 시쯤 접속해요?', '좋아하는 음식은 뭐예요?', '최근에 재미있게 본 영화나 영상이 있어요?', '우리 서버는 어떻게 알고 왔어요?'];
const KEEP = 100, WAIT_MAX = 30 * 86_400_000, AGAIN = 10 * 60_000, BURST = 5, NAMES = 10;

/** m 메시지, u 새 멤버, by 인사한 사람들 */
interface Hello { m: string; c: string; u: string; text: string; look: Look; ask?: string; at: number; by: string[] }
export const store = featureStore('greet', {
    enabled: F.toggle(false, '환영 인사 사용', { slash: '켜기' }),
    channelId: F.channel('인사를 올릴 주요 채팅 채널', { slash: '채널', hint: '비우고 켜면 수다방 같은 채널을 찾아 드려요' }),
    look: F.select<Look>('chat', LOOKS, '인사 글 모양', { slash: '모양' }),
    lines: F.area(LINES, 1500, '인사말', { min: 1, hint: '줄마다 하나씩 적으면 돌아가며 나와요. {user} 새 멤버, {server} 서버 이름, {memberCount} 멤버 수' }),
    button: F.toggle(true, '인사하기 버튼 붙이기', { slash: '버튼' }),
    callRole: F.role('함께 부를 역할', { slash: '부를역할', hint: '새 멤버가 올 때마다 이 역할에 알림이 가요' }),
    waitRole: F.role('이 역할을 받으면 인사하기', { slash: '기다릴역할', hint: '비우면 들어오자마자 인사해요. 입장 인증을 쓰면 인증 역할을 골라 주세요' }),
}, () => ({ hellos: [] as Hello[], waiting: {} as Record<string, number>, total: 0 }), {
    check: async (next, guild) => {
        if (!next.enabled) return;
        const g = managerGuild(guild), notes: string[] = [];
        if (!next.channelId) { const c = mainChat(g); if (!c) throw new Error('인사를 올릴 채팅 채널을 골라주세요.'); next.channelId = c.id; notes.push(`인사는 #${c.name} 채널에 올릴게요.`); }
        const bad = trouble(g, next.channelId, next.look); if (bad) throw new Error(bad);
        const v = verifySettings(g.id); if (v.enabled && v.roleId && !next.waitRole) notes.push('입장 인증을 쓰고 있어요. 인증을 마친 뒤에 인사하려면 "이 역할을 받으면 인사하기"에 인증 역할을 골라 주세요.');
        if ((await db.guild.findUnique({ where: { id: g.id } }))?.welcomeChannelId === next.channelId) notes.push('환영 메시지도 같은 채널에 올라가서 글이 두 개 보여요.');
        return notes;
    },
});
type Settings = ReturnType<typeof store.settings>;

/** 이름으로 사람들이 이야기하는 채널을 찾아요. 없으면 디스코드의 시스템 메시지 채널을 써요. */
export function mainChat(guild: Guild): TextChannel | null {
    const list = [...guild.channels.cache.values()].map(c => textChannelOf(guild, c.id)).filter((c): c is TextChannel => !!c && !trouble(guild, c.id, 'chat')).sort((a, b) => a.rawPosition - b.rawPosition);
    const not = /공지|규칙|봇|명령|음악|tts|로그|관리|문의|안내|인증|notice|rule|bot|log|admin/i;
    for (const re of [/수다|잡담/, /자유|일반|메인|general|main/i, /채팅|대화|chat|talk|lounge/i]) { const c = list.find(x => re.test(x.name) && !not.test(x.name)); if (c) return c; }
    return list.find(c => c.id === guild.systemChannelId) ?? null;
}
/** 이 채널에 글을 올릴 수 없는 까닭 */
function trouble(guild: Guild, channelId: string, look: Look): string | null {
    const c = textChannelOf(guild, channelId), me = guild.members.me; if (!c) return '인사를 올릴 채널이 없어졌어요. 다시 골라 주세요.';
    const p = me && c.permissionsFor(me); if (!p) return null;
    const miss = [[PermissionFlagsBits.ViewChannel, '채널 보기'], [PermissionFlagsBits.SendMessages, '메시지 보내기'], ...(look === 'card' ? [[PermissionFlagsBits.EmbedLinks, '링크 첨부']] : []), ...(look === 'picture' ? [[PermissionFlagsBits.AttachFiles, '파일 첨부']] : [])].filter(([bit]) => !p.has(bit as bigint)).map(x => `'${x[1]}'`);
    return miss.length ? `#${c.name} 채널에서 봇에 ${miss.join(', ')} 권한이 필요해요.` : null;
}
const pickOne = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
function lineFor(s: Settings, m: GuildMember) {
    const line = pickOne(s.lines.split('\n').map(x => x.trim()).filter(Boolean)), full = line.includes('{user}') ? line : `{user} ${line}`;
    const v: Record<string, string> = { user: `<@${m.id}>`, server: m.guild.name, memberCount: m.guild.memberCount.toLocaleString('ko-KR') };
    return full.replace(/\{(user|server|memberCount)\}/g, (_, k) => v[k]).slice(0, 1000);
}
/** 인사 글의 모양. 누가 인사하면 같은 함수로 다시 그려요. 그림은 처음 올릴 때만 붙여요. */
function body(guild: Guild, h: Hello, o: { button: boolean; role?: string; preview?: boolean }) {
    const shown = h.by.slice(0, NAMES).map(id => `<@${id}>`).join(', '), more = h.by.length - NAMES;
    const said = h.by.length ? `\n-# 👋 ${shown}${more > 0 ? ` 외 ${more}명` : ''} 님이 인사했어요` : '', call = o.role ? `<@&${o.role}> ` : '';
    const out: any = { components: o.button ? [row(btn('greet:hi', h.by.length ? `인사하기 ${h.by.length}` : '인사하기', 'green', { emoji: '👋', off: o.preview }))] : [] };
    if (h.look === 'card') {
        // 임베드 안의 멘션은 알림이 가지 않아서 새 멤버와 역할은 글로도 불러요.
        const e = card('ok', '👋 새 친구가 왔어요', h.text + said), face = avatarOf(guild, h.u); if (face) e.setThumbnail(face);
        return { ...out, content: `${call}<@${h.u}>`, embeds: [e] };
    }
    const text = h.look === 'headline' ? `# 🎉 새 친구가 왔어요\n${h.text}` : h.look === 'question' ? `👋 ${h.text}\n> 💬 **첫 질문** ${h.ask}` : `👋 ${h.text}`;
    return { ...out, content: call + (call && h.look === 'headline' ? '\n' : '') + text + said };
}
const compose = (s: Settings, m: GuildMember, c = ''): Hello => ({ m: '', c, u: m.id, text: lineFor(s, m), look: s.look, ...(s.look === 'question' ? { ask: pickOne(QUESTIONS) } : {}), at: Date.now(), by: [] });
async function picture(m: GuildMember) {
    const png = await renderMtplCard({ bg: 'clover', layout: 'left', title: `${m.displayName} 님, 반가워요`, sub: `${m.guild.name}의 ${m.guild.memberCount.toLocaleString('ko-KR')}번째 멤버`, picture: true, panel: true }, { url: m.displayAvatarURL({ extension: 'png', size: 256 }), name: m.displayName }).catch(() => null);
    return png ? [new AttachmentBuilder(png, { name: 'hello.png' })] : [];
}

async function greet(m: GuildMember) {
    const guild = m.guild, s = store.settings(guild.id), now = Date.now(), { hellos } = store.get(guild.id); if (!s.enabled) return;
    // 레이드로 잠긴 동안과, 1분에 다섯 명 넘게 몰릴 때는 대화방이 인사 글로 덮이지 않게 쉬어요. 나갔다 바로 다시 온 사람도 건너뛰어요.
    if (raidLock(guild.id) || hellos.filter(h => now - h.at < 60_000).length >= BURST || hellos.some(h => h.u === m.id && now - h.at < AGAIN)) return;
    const ch = textChannelOf(guild, s.channelId); if (!ch) return;
    const h = compose(s, m, ch.id), files = s.look === 'picture' ? await picture(m) : [];
    const sent = await ch.send({ ...body(guild, h, { button: s.button, role: s.callRole }), ...(files.length ? { files } : {}), allowedMentions: { users: [m.id], roles: s.callRole ? [s.callRole] : [] } });
    store.update(guild.id, d => { d.hellos = [{ ...h, m: sent.id }, ...d.hellos].slice(0, KEEP); d.total++; });
}
const greetInOrder = (m: GuildMember) => inOrder('greet:' + m.guild.id, () => greet(m));
const stopWaiting = (guildId: string, id: string) => { if (id in store.get(guildId).waiting) store.update(guildId, d => { const { [id]: _, ...rest } = d.waiting; d.waiting = rest; }); };
function onJoin(m: GuildMember) {
    const s = store.settings(m.guild.id); if (!s.enabled || m.user.bot) return;
    // 기다릴 역할이 지워졌으면 들어오자마자 인사해요.
    if (!s.waitRole || !m.guild.roles.cache.has(s.waitRole) || m.roles.cache.has(s.waitRole)) return greetInOrder(m);
    const now = Date.now(); store.update(m.guild.id, d => { d.waiting = { ...Object.fromEntries(Object.entries(d.waiting).filter(([, at]) => now - at < WAIT_MAX)), [m.id]: now }; });
}
function onUpdate(_: unknown, m: GuildMember) {
    // 켠 뒤에 들어온 사람만 기다려요. 오래 있던 멤버가 역할을 받아도 인사하지 않아요.
    if (!(m.id in store.get(m.guild.id).waiting)) return; const s = store.settings(m.guild.id);
    if (!s.enabled || !s.waitRole || !m.roles.cache.has(s.waitRole)) return;
    stopWaiting(m.guild.id, m.id); return greetInOrder(m);
}

const data = new SlashCommandBuilder().setName('환영인사').setDescription('새 멤버가 오면 주요 채팅 채널에서 다 같이 인사해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('환영 인사를 켜고 채널과 모양을 정해요'), store.fields))
    .addSubcommand(s => s.setName('미리보기').setDescription('인사 글이 어떻게 보이는지 나만 봐요'));
const command: Command = {
    data, execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        needStaff(actorOf(i as any), 'welcome'); if (i.options.getSubcommand() === '설정') return settingsReply(i, 'greet', store);
        const s = store.settings(i.guildId!), m = i.member as GuildMember, files = s.look === 'picture' ? await picture(m) : [];
        return { ...body(i.guild!, compose(s, m), { button: s.button, preview: true }), ...(files.length ? { files } : {}) };
    }),
};
export const greetFeature: Feature = {
    id: 'greet', store, commands: [command],
    interact: (i, [what]) => answer(i, () => inOrder('greethi:' + i.message?.id, async () => {
        const guild: Guild = i.guild, id: string = i.user.id, h = store.get(guild.id).hellos.find(x => x.m === i.message?.id);
        if (what !== 'hi' || !h) throw new Error('오래된 인사 글이에요. 채팅으로 인사를 건네 주세요.');
        if (h.u === id) throw new Error('나를 반기는 글이에요. 채팅으로 첫인사를 남겨 보세요!');
        if (h.by.includes(id)) throw new Error('이미 인사했어요. 채팅으로도 말을 걸어 보세요!');
        const next = { ...h, by: [...h.by, id] }; store.update(guild.id, d => { d.hellos = d.hellos.map(x => x.m === h.m ? next : x); });
        await i.editReply({ ...body(guild, next, { button: true }), allowedMentions: { parse: [] } });
    }), { update: true }),
    on: { guildMemberAdd: onJoin, guildMemberUpdate: onUpdate, guildMemberRemove: (m: GuildMember) => stopWaiting(m.guild.id, m.id) },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), { hellos, waiting, total } = store.get(guild.id), recent = hellos.slice(0, 20); await loadPeople(guild, recent.map(h => h.u));
        const bad = s.enabled ? trouble(guild, s.channelId, s.look) : null, wait = Object.keys(waiting).length;
        return [
            { kind: 'intro', on: s.enabled, text: '새 멤버가 오면 사람들이 이야기하는 채널에 알려요. 멤버들은 버튼을 누르거나 채팅으로 바로 인사할 수 있어요.', commands: ['/환영인사 설정', '/환영인사 미리보기'], warn: bad ? [bad] : [], buttons: [{ label: '환영 메시지 꾸미기', go: 'welcome' }] },
            { kind: 'stats', items: [{ label: '올린 인사 글', value: `${total}개` }, { label: '최근 글에서 받은 인사', value: `${hellos.reduce((a, h) => a + h.by.length, 0)}번` }, ...(s.waitRole ? [{ label: '역할을 기다리는 멤버', value: `${wait}명` }] : [])] },
            formSection('설정', store.fields, s, guild, { action: 'greet.save' }),
            { kind: 'list', title: '최근에 반긴 멤버', empty: '아직 없어요.', items: recent.map(h => ({ title: nameOf(guild, h.u), sub: kstText(h.at), avatar: avatarOf(guild, h.u), badge: h.by.length ? `${h.by.length}명이 인사했어요` : '아직 인사가 없어요', tone: h.by.length ? 'ok' as const : 'off' as const })) },
        ] as Section[];
    },
};

onUserDelete('환영 인사 기록', (guildId, userId) => {
    const d = store.get(guildId); if (!(userId in d.waiting) && !d.hellos.some(h => h.u === userId || h.by.includes(userId))) return false;
    store.update(guildId, x => { delete x.waiting[userId]; x.hellos = x.hellos.filter(h => h.u !== userId).map(h => ({ ...h, by: h.by.filter(y => y !== userId) })); }); return true;
});
