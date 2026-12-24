import { ChannelType, PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { logOps, managerGuild, needPermIn, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, answer, btn, card, defaults, featureStore, fieldViews, friendly, kstText, loadPeople, missingPerms, nameOf, readFields, row, type Command, type Feature, type Section } from '../kit';
import { contentOf } from '../safety/phish';
import { unlink } from '../safety/shared';

// 29. 골라 지우기: 사람, 종류(링크·사진 등), 단어에 모두 맞는 메시지만 지워요. 먼저 몇 개인지 보여 주고, 확인하면 지워요.

const KINDS = { any: '무엇이든', link: '링크가 있는 글', file: '사진·파일', invite: '디스코드 초대 주소', mention: '멘션이 있는 글', bot: '봇이 쓴 글' };
type Kind = keyof typeof KINDS;
const files = (m: Message) => m.attachments.size > 0 || !!(m as any).messageSnapshots?.some?.((x: any) => x.attachments?.size > 0);
const TEST: Record<Kind, (m: Message) => boolean> = {
    any: () => true, link: m => /https?:\/\/\S/i.test(contentOf(m)), file: files, invite: m => /(discord\.gg|discord(app)?\.com\/invite)\/\S/i.test(contentOf(m)),
    mention: m => /<@[!&]?\d+>|@everyone|@here/.test(contentOf(m)), bot: m => m.author.bot || !!m.webhookId,
};
const FILTER = {
    channelId: F.channel('채널', { must: true }), userId: F.member('누가 쓴 글', { byId: true, hint: '비우면 모두 살펴봐요' }), kind: F.select<Kind>('any', KINDS, '종류'),
    word: F.text('', 50, '들어간 단어', { ph: '이 단어가 있는 글만' }), scan: F.int(200, 10, 1000, '최근 몇 개를 살펴볼까요?', { unit: '개' }),
};
interface Filter { channelId: string; userId: string; kind: Kind; word: string; scan: number }
interface Done { at: number; by: string; channelId: string; count: number; what: string }
export const store = featureStore('pick', {}, () => ({ log: [] as Done[] }));

// 찾은 결과는 10분 동안만 기억해요. 지우기는 찾은 사람만 할 수 있어요.
interface Found { guildId: string; userId: string; channelId: string; ids: string[]; what: string; at: number }
const found = new Map<string, Found>(), KEEP = 600_000, OLD = 14 * 86_400_000 - 60_000;

async function find(g: Guild, f: Filter, actor: Actor): Promise<{ key: string; count: number; text: string }> {
    const guild = managerGuild(g), c = guild.channels.cache.get(f.channelId) as any;
    if (!c?.isTextBased?.()) throw new Error('채팅을 쓸 수 있는 채널을 골라주세요.');
    needPermIn(actor, c, P.ManageMessages, '메시지 관리', ['automod']);
    if (!f.userId && f.kind === 'any' && !f.word) throw new Error('사람, 종류, 단어 가운데 하나는 골라 주세요. 가리지 않고 지우려면 /메시지삭제를 써 주세요.');
    const word = f.word.toLowerCase(), limit = Date.now() - OLD, ids: string[] = [], sample: string[] = []; let before: string | undefined, seen = 0, old = false, pinned = 0;
    while (seen < f.scan && !old) {
        const want = Math.min(100, f.scan - seen), page = await c.messages.fetch({ limit: want, ...(before ? { before } : {}) });
        for (const m of page.values() as Iterable<Message>) {
            if (m.createdTimestamp < limit) { old = true; break; }
            seen++; before = m.id;
            if ((f.userId && m.author.id !== f.userId) || !TEST[f.kind](m) || (word && !contentOf(m).toLowerCase().includes(word))) continue;
            if (m.pinned) { pinned++; continue; }
            ids.push(m.id); if (sample.length < 5) sample.push(`• ${m.member?.displayName ?? m.author.username}: ${unlink(contentOf(m)).replace(/\s+/g, ' ').slice(0, 60) || (files(m) ? '(사진·파일)' : '(내용 없음)')}`);
        }
        if (page.size < want) break;
    }
    const what = [f.userId && `${nameOf(guild, f.userId)} 님`, f.kind !== 'any' && KINDS[f.kind], f.word && `'${f.word}'`].filter(Boolean).join(' · '), key = Math.random().toString(36).slice(2, 12), now = Date.now();
    for (const [k, v] of found) if (v.at < now - KEEP) found.delete(k);
    if (ids.length) found.set(key, { guildId: guild.id, userId: actor.id, channelId: c.id, ids, what, at: now });
    const text = [`#${c.name}에서 최근 ${seen}개를 살펴봤어요. (${what})`, sample.length ? sample.join('\n') + (ids.length > sample.length ? `\n… 그리고 ${ids.length - sample.length}개 더` : '') : '맞는 메시지가 없어요.', [old && '14일이 지난 메시지는 디스코드 규칙 때문에 한꺼번에 지울 수 없어서 뺐어요.', pinned && `고정한 메시지 ${pinned}개는 남겨 둬요.`].filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
    return { key, count: ids.length, text };
}
async function remove(g: Guild, key: unknown, actor: Actor): Promise<string> {
    const guild = managerGuild(g), f = found.get(String(key ?? '')); if (!f || f.guildId !== guild.id || f.userId !== actor.id || f.at < Date.now() - KEEP) throw new Error('찾은 결과가 없어졌어요. 다시 찾아 주세요.');
    const c = guild.channels.cache.get(f.channelId) as any; if (!c) throw new Error('채널이 지워졌어요.');
    needPermIn(actor, c, P.ManageMessages, '메시지 관리', ['automod']); found.delete(String(key));
    let count = 0, stop: unknown;
    try { for (let k = 0; k < f.ids.length; k += 100) count += (await c.bulkDelete(f.ids.slice(k, k + 100), true)).size; } catch (e) { if (!count) throw e; stop = e; }
    store.update(guild.id, d => { d.log = [{ at: Date.now(), by: actor.id, channelId: c.id, count, what: f.what }, ...d.log].slice(0, 30); });
    void logOps(guild, 'opsSanction', '🧹 골라 지우기', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }, { name: '내용', value: `${f.what} · ${count}개` }]);
    return `메시지 ${count}개를 지웠어요.${stop ? ` 나머지 ${f.ids.length - count}개는 지우지 못했어요. ${friendly(stop)}` : ''}`;
}

const TALK = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice, ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread] as const;
const command: Command = {
    data: new SlashCommandBuilder().setName('골라지우기').setDescription('사람, 링크, 사진, 단어를 골라서 맞는 메시지만 지워요').setDMPermission(false).setDefaultMemberPermissions(P.ManageMessages)
        .addUserOption(o => o.setName('유저').setDescription('이 사람이 쓴 글만(나간 사람은 ID)'))
        .addStringOption(o => o.setName('종류').setDescription('이런 글만').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value }))))
        .addStringOption(o => o.setName('단어').setDescription('이 단어가 들어간 글만').setMaxLength(50))
        .addIntegerOption(o => o.setName('개수').setDescription('최근 몇 개를 살펴볼까요? 비우면 200개').setMinValue(10).setMaxValue(1000))
        .addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...TALK)),
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const f: Filter = { channelId: i.options.getChannel('채널')?.id ?? i.channelId, userId: i.options.getUser('유저')?.id ?? '', kind: (i.options.getString('종류') ?? 'any') as Kind, word: (i.options.getString('단어') ?? '').trim(), scan: i.options.getInteger('개수') ?? 200 };
        const r = await find(i.guild!, f, actorOf(i as any));
        return { embeds: [card(r.count ? 'warn' : 'info', r.count ? `🧹 ${r.count}개를 찾았어요` : '🧹 찾은 메시지가 없어요', r.text)], components: withDashboard(r.count ? [row(btn(`pick:go:${r.key}`, `${r.count}개 지우기`, 'red'), btn(`pick:no:${r.key}`, '그만두기'))] : [], 'sanctions', i.guildId!) };
    }),
};

export const pick: Feature = {
    id: 'pick', store, commands: [command],
    interact: (i, [what, key]) => answer(i, async () => {
        if (what !== 'go') { found.delete(key); return { content: '그대로 두었어요.', embeds: [], components: [] }; }
        return { content: `🧹 ${await remove(i.guild, key, actorOf(i))}`, embeds: [], components: [] };
    }, { update: true }),
    actions: {
        find: async c => {
            const a = actorOf(c), r = await find(c.guild, readFields(FILTER, c.b, c.guild, a, true) as Filter, a);
            return { title: r.count ? `${r.count}개를 찾았어요` : '찾은 메시지가 없어요', show: [{ kind: 'note', tone: r.count ? 'warn' : undefined, text: r.text, buttons: r.count ? [{ label: `${r.count}개 지우기`, action: 'pick.run', data: { key: r.key }, tone: 'danger', ok: '지웠어요' }] : [] }] };
        },
        run: async c => ({ notes: [await remove(c.guild, c.b.key, actorOf(c))] }),
    },
    sections: async c => {
        const { log } = store.get(c.guild.id); await loadPeople(c.guild, log.map(x => x.by));
        return [
            { kind: 'intro', text: '사람, 종류, 단어에 모두 맞는 메시지만 골라서 지워요. 먼저 몇 개인지 보여 주고, 확인하면 지워요. 고정한 메시지는 지우지 않아요.', commands: ['/골라지우기'], warn: missingPerms(c.guild, 'ManageMessages') },
            { kind: 'form', title: '지울 메시지 찾기', fields: fieldViews(FILTER, defaults(FILTER), c.guild), action: 'pick.find', button: '찾아보기', note: '찾기만 하고 바로 지우지는 않아요. 14일이 지난 메시지는 디스코드 규칙 때문에 한꺼번에 지울 수 없어요.' },
            { kind: 'table', title: '최근에 지운 기록', head: ['언제', '채널', '고른 것', '개수', '처리한 사람'], rows: log.map(x => [kstText(x.at), '#' + (c.guild.channels.cache.get(x.channelId)?.name ?? '지워진 채널'), x.what, `${x.count}개`, nameOf(c.guild, x.by)]), empty: '아직 없어요.' },
        ] as Section[];
    },
};
