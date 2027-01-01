import { AttachmentBuilder, EmbedBuilder, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message, type TextChannel } from 'discord.js';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete } from '../../utils/jsonStore';
import { ticketSystem } from '../../utils/ticketSystem';
import { F, actorOf, addOptions, answer, avatarOf, card, eachGuild, featureStore, formSection, kstText, loadPeople, nameOf, needStaff, settingsReply, stamp, type Command, type Feature, type Section } from '../kit';
import { store as types, typeName } from './tickettype';
import { askRating } from './rating';

// 문의 대화 보관: 닫힌 문의의 대화를 처음부터 끝까지 파일로 만들어 로그 채널에 올려요. 대화 내용은 봇 서버에 저장하지 않고, 어디에 올렸는지만 기억해요.

const MAX = 3000;
const FORMATS = { both: '웹 문서와 글 파일 둘 다', html: '웹 문서(HTML)', txt: '글 파일(TXT)' };
export interface Kept { id: string; name: string; type: string; userId: string; by: string; closer: string; count: number; at: number; channelId: string; msgId: string }
export const store = featureStore('transcript', {
    enabled: F.toggle(true, '닫힌 문의 대화 보관', { slash: '켜기', hint: '끄면 누가 닫았는지만 로그 채널에 남겨요' }),
    format: F.select<keyof typeof FORMATS>('both', FORMATS, '파일 모양', { slash: '모양', hint: '웹 문서는 내려받아 열면 대화처럼 보여요' }),
    channelId: F.channel('파일을 올릴 채널', { slash: '채널', hint: '비우면 티켓 설치에서 정한 로그 채널에 올려요' }),
    send: F.toggle(false, '문의한 사람에게도 DM으로 보내기', { slash: '개인메시지' }),
    keep: F.int(0, 0, 365, '파일을 남겨 둘 기간', { unit: '일', slash: '보관기간', hint: '지나면 로그 채널의 파일도 지워요. 0이면 지우지 않아요' }),
}, () => ({ list: [] as Kept[] }));

/** 오래된 글부터 차례로 모두 불러와요. */
async function readAll(ch: TextChannel): Promise<Message[]> {
    const out: Message[] = []; let before: string | undefined;
    while (out.length < MAX) { const page = [...(await ch.messages.fetch({ limit: 100, ...(before ? { before } : {}) })).values()]; out.push(...page); if (page.length < 100) break; before = page[page.length - 1].id; }
    return out.slice(0, MAX).reverse();
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const time = (ms: number) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
interface Line { who: string; bot: boolean; at: number; text: string; files: { name: string; url: string }[] }
function lineOf(guild: Guild, m: Message): Line {
    const plain = (s: string) => s.replace(/<@!?(\d+)>/g, (_, id) => `@${nameOf(guild, id)}`).replace(/<@&(\d+)>/g, (_, id) => `@${guild.roles.cache.get(id)?.name ?? '없는 역할'}`).replace(/<#(\d+)>/g, (_, id) => `#${guild.channels.cache.get(id)?.name ?? '없는 채널'}`);
    const embeds = m.embeds.map(e => [e.title, e.description, ...(e.fields ?? []).map(f => `${f.name}: ${f.value}`)].filter(Boolean).join('\n')).filter(Boolean);
    return { who: m.member?.displayName ?? m.author?.globalName ?? m.author?.username ?? '알 수 없음', bot: !!m.author?.bot, at: m.createdTimestamp, text: plain([m.content, ...embeds].filter(Boolean).join('\n')), files: [...m.attachments.values()].map(a => ({ name: a.name ?? '파일', url: a.url })) };
}
export function toText(head: string[], lines: Line[]) {
    return '\ufeff' + [...head, '='.repeat(40), '', ...lines.flatMap(l => [`[${time(l.at)}] ${l.who}: ${l.text || (l.files.length ? '' : '(내용 없음)')}`, ...l.files.map(f => `  첨부: ${f.name} ${f.url}`)])].join('\n') + '\n';
}
export function toHtml(title: string, head: string[], lines: Line[]) {
    const safe = (u: string) => /^https:\/\//.test(u) ? esc(u) : '#';
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>body{margin:0;background:#313338;color:#dbdee1;font:15px/1.5 "Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif}main{max-width:820px;margin:0 auto;padding:24px 16px}h1{font-size:20px;color:#fff}header p{margin:2px 0;color:#b5bac1}article{padding:10px 0;border-top:1px solid #3f4147}b{color:#fff}small{color:#949ba4;margin-left:8px}i{font-style:normal;font-size:11px;background:#5865f2;color:#fff;border-radius:4px;padding:1px 5px;margin-left:6px}div{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#00a8fc}</style></head><body><main><header><h1>${esc(title)}</h1>${head.map(h => `<p>${esc(h)}</p>`).join('')}</header>${lines.map(l => `<article><b>${esc(l.who)}</b>${l.bot ? '<i>봇</i>' : ''}<small>${esc(time(l.at))}</small><div>${esc(l.text)}</div>${l.files.map(f => `<div><a href="${safe(f.url)}" rel="noreferrer">${esc(f.name)}</a></div>`).join('')}</article>`).join('')}</main></body></html>`;
}
const ending = new Set<string>();
/** 지금 닫고 있는 티켓인가요? 버튼을 두 번 눌러도 기록이 두 번 남지 않게 봐요. */
export const isEnding = (channelId: string) => ending.has(channelId);
/** 티켓을 닫기 직전에 한 번 불러요. 대화를 보관하고 만족도를 물어봐요. 실패해도 티켓은 닫혀요. */
export async function ticketEnding(g: Guild, channelId: string, closer: string, now = Date.now()): Promise<boolean> {
    if (ending.has(channelId)) return false; ending.add(channelId); setTimeout(() => ending.delete(channelId), 60_000).unref();
    const guild = managerGuild(g), ch = textChannelOf(guild, channelId), ticket = ticketSystem.getTicketByChannel(guild.id, channelId), open = types.get(guild.id).open[channelId];
    const info = { userId: ticket?.userId ?? open?.userId ?? '', by: open?.by ?? '', type: open?.type ?? typeName(ticket?.category ?? '문의') };
    if (ch) await keep(guild, ch, info, closer, now).catch(e => console.error('[문의 대화 보관] 기록을 남기지 못함:', (e as Error)?.message));
    if (info.userId) await askRating(guild, info, now).catch(e => console.error('[문의 만족도] 물어보지 못함:', (e as Error)?.message));
    return true;
}
async function keep(guild: Guild, ch: TextChannel, info: { userId: string; by: string; type: string }, closer: string, now: number) {
    const s = store.settings(guild.id), log = textChannelOf(guild, s.channelId) ?? textChannelOf(guild, ticketSystem.getSetup(guild.id)?.logChannel);
    const embed = new EmbedBuilder().setColor(0xFF0000).setTitle('📋 티켓 종료').setDescription(`티켓 **${ch.name}**이(가) 종료되었습니다.`).setTimestamp(now)
        .addFields([['문의한 사람', info.userId ? `<@${info.userId}>` : '-'], ['문의 종류', info.type], ['담당', info.by ? `<@${info.by}>` : '정하지 않음'], ['종료자', `<@${closer}>`]].map(([name, value]) => ({ name, value, inline: true })));
    if (!s.enabled) { await log?.send({ embeds: [embed], allowedMentions: { parse: [] } }); return; }
    if (!log && !s.send) return;
    const all = await readAll(ch), lines = all.map(m => lineOf(guild, m)), title = `${guild.name} · ${ch.name}`;
    const head = [`문의한 사람: ${info.userId ? nameOf(guild, info.userId) : '-'}`, `문의 종류: ${info.type}`, `닫은 시각: ${time(now)}`, `글 ${lines.length}개${lines.length >= MAX ? ` (최근 ${MAX}개까지만 담았어요)` : ''}`];
    const file = `문의-${ch.name}`.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 80), files = () => [
        ...(s.format !== 'txt' ? [new AttachmentBuilder(Buffer.from(toHtml(title, head, lines)), { name: `${file}.html` })] : []),
        ...(s.format !== 'html' ? [new AttachmentBuilder(Buffer.from(toText([title, ...head], lines)), { name: `${file}.txt` })] : []),
    ];
    embed.addFields({ name: '대화', value: `글 ${lines.length}개`, inline: true });
    if (log) {
        const m = await log.send({ embeds: [embed], files: files(), components: withDashboard([], 'support', guild.id), allowedMentions: { parse: [] } });
        store.update(guild.id, d => { d.list = [{ id: ch.id, name: ch.name, ...info, closer, count: lines.length, at: now, channelId: log.id, msgId: m.id }, ...d.list].slice(0, 500); });
    }
    if (s.send && info.userId) await guild.client.users.fetch(info.userId).then(u => u.send({ embeds: [card('info', '📁 문의 대화를 보내 드려요', `**${guild.name}** 서버에서 나눈 ${info.type} 대화예요.`)], files: files() })).catch(() => {});
}
async function drop(guild: Guild, k: Kept) {
    await textChannelOf(guild, k.channelId)?.messages.delete(k.msgId).catch(e => { if ((e as { code?: number })?.code !== 10008) throw new Error('로그 채널의 파일을 지우지 못했어요. 봇의 메시지 관리 권한을 확인해 주세요.'); });
    store.update(guild.id, d => { d.list = d.list.filter(x => x.id !== k.id); });
}
const link = (guildId: string, k: Kept) => `https://discord.com/channels/${guildId}/${k.channelId}/${k.msgId}`;
const data = new SlashCommandBuilder().setName('문의기록').setDescription('닫힌 문의의 대화 파일을 찾아요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('찾기').setDescription('최근에 닫힌 문의를 봐요').addUserOption(o => o.setName('멤버').setDescription('이 멤버가 한 문의만 봐요')))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('파일 모양과 올릴 채널을 정해요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        needStaff(actorOf(i as any), 'tickets'); if (i.options.getSubcommand() === '설정') return settingsReply(i, 'transcript', store);
        const u = i.options.getUser('멤버'), l = store.get(i.guildId!).list.filter(k => !u || k.userId === u.id).slice(0, 15);
        return { embeds: [card('info', '📁 닫힌 문의 대화', l.map(k => `• [${k.name}](${link(i.guildId!, k)}) · <@${k.userId}> · ${k.type} · 글 ${k.count}개 · ${stamp(k.at)}`).join('\n') || '아직 보관한 대화가 없어요.')], components: withDashboard([], 'support', i.guildId!) };
    }),
};
export const transcript: Feature = {
    id: 'transcript', store, commands: [command],
    tick: (client, now) => eachGuild(store, 'manager', client, async g => {
        const days = store.settings(g.id).keep; if (!days) return;
        for (const k of store.get(g.id).list.filter(x => now - x.at > days * 86_400_000).slice(0, 5)) await drop(g, k).catch(() => store.update(g.id, d => { d.list = d.list.filter(x => x.id !== k.id); }));
    }),
    actions: { remove: async c => { const k = store.get(c.guild.id).list.find(x => x.id === c.b.id); if (!k) throw new Error('기록을 찾지 못했어요.'); await drop(managerGuild(c.guild), k); } },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), l = store.get(guild.id).list, setup = ticketSystem.getSetup(guild.id); await loadPeople(guild, l.slice(0, 50).flatMap(k => [k.userId, k.closer]));
        return [
            { kind: 'intro', on: s.enabled, text: '문의를 닫으면 대화를 처음부터 끝까지 파일로 만들어 로그 채널에 올려요. 대화 내용은 디스코드에만 남고 봇은 어디에 올렸는지만 기억해요.', commands: ['/문의기록 찾기', '/문의기록 설정'], warn: !setup ? ['아직 티켓을 설치하지 않았어요. 티켓 메뉴에서 먼저 설치해 주세요.'] : !textChannelOf(guild, s.channelId) && !textChannelOf(guild, setup.logChannel) ? ['파일을 올릴 채널이 없어졌어요. 아래에서 다시 골라 주세요.'] : [] },
            formSection('설정', store.fields, s, guild, { action: 'transcript.save', note: '사진 링크는 디스코드에서 티켓 채널이 지워지면 시간이 지나 열리지 않을 수 있어요.' }),
            { kind: 'list', title: '닫힌 문의', empty: '아직 보관한 대화가 없어요.', items: l.slice(0, 50).map(k => ({ title: k.name, avatar: avatarOf(guild, k.userId), sub: `${nameOf(guild, k.userId)} · ${k.type} · ${kstText(k.at)}`, text: `글 ${k.count}개 · 닫은 사람 ${nameOf(guild, k.closer)}${k.by ? ` · 담당 ${nameOf(guild, k.by)}` : ''}`, buttons: [{ label: '파일 보기', href: link(guild.id, k) }, { label: '지우기', tone: 'danger' as const, action: 'transcript.remove', data: { id: k.id }, confirm: '로그 채널에 올린 대화 파일도 함께 지울까요? 되돌릴 수 없어요.', ok: '지웠어요' }] })) },
        ] as Section[];
    },
};
onUserDelete('닫힌 문의 대화 목록', (guildId, userId) => {
    const l = store.get(guildId).list; if (!l.some(k => k.userId === userId)) return false;
    store.update(guildId, d => { d.list = d.list.filter(k => k.userId !== userId); }); return true;
});
