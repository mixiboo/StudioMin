import { PermissionFlagsBits as P, type Guild, type GuildMember, type Message } from 'discord.js';
import { checkAbove, needPerm, type Actor } from '../../services/opsShared';
import { quietDelete } from '../../services/serverLog';
import { F, actorOf, answer, btn, card, featureStore, formSection, kstText, linkRow, minutesLabel, missingPerms, needStaff, row, type Feature, type Section } from '../kit';
import { note, practising } from '../sanction/practiceState';
import { contentOf } from './phish';
import { autoPunish, defang, isTrusted, readyAlerts, record, recordsOf, sendAlert } from './shared';

// 22. 해킹된 계정 멈추기: 한 사람이 짧은 시간에 여러 채널에 같은 글이나 사진을 올리면 타임아웃하고, 올린 것을 모두 지워요.
// 최근 메시지는 메모리에만 잠깐 두고, 글 내용은 저장하지 않아요.

export const store = featureStore('hacked', {
    enabled: F.toggle(false, '해킹 계정 멈추기 사용', { slash: '사용' }),
    channels: F.int(3, 2, 10, '몇 개 채널에 올리면', { slash: '채널수', unit: '개', hint: '같은 글이나 사진이 올라온 채널 수예요' }),
    seconds: F.int(60, 10, 600, '몇 초 안에', { slash: '초', unit: '초' }),
    minutes: F.int(1440, 1, 40320, '타임아웃 시간', { slash: '시간', unit: '분', hint: '1440분이 하루예요' }),
    dm: F.toggle(false, '본인에게 계정 되찾는 방법 보내기'),
    staffToo: F.toggle(false, '관리진도 검사하기', { hint: '관리진이 같은 공지를 여러 채널에 올린다면 꺼 두세요' }),
    ignored: F.channels('세지 않을 채널'),
}, () => ({}), { check: (n, guild, b) => n.enabled && !b.enabled ? readyAlerts(guild) : undefined });

interface Copy { key: string; channelId: string; messageId: string; at: number }
const recent = new Map<string, Copy[]>();
/** 방금 멈춘 계정. 늦게 도착한 같은 메시지도 1분 동안 지워요. */
const caught = new Map<string, { until: number; key: string }>();
let pruned = 0;

/** 같은 메시지인지 비교할 이름표. 사진은 이름을 바꿔 올리는 일이 많아서 크기로 비교해요. */
export function keysOf(m: Message): string[] {
    const raw = contentOf(m), text = raw.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f\u2060-\u2064\ufeff]/g, ''), keys: string[] = [];
    if (text.length >= 10 || (text && /https?:|discord\.gg\/|@everyone|@here/i.test(raw))) keys.push('t:' + text.slice(0, 300));
    const files = [...m.attachments.values()].map(a => `${a.size}/${a.width ?? 0}x${a.height ?? 0}`).sort();
    if (files.length) keys.push('f:' + files.join('|'));
    return keys;
}
function check(m: Message): Promise<true> | undefined {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system) return undefined;
    const s = store.settings(m.guild.id); if (!s.enabled || s.ignored.includes(m.channelId)) return undefined;
    const keys = keysOf(m); if (!keys.length || (!s.staffToo && isTrusted(m.member))) return undefined;
    const id = `${m.guild.id}:${m.author.id}`, now = Date.now(), c = caught.get(id);
    if (c && c.until > now && keys.includes(c.key)) { quietDelete(m.id); return m.delete().then(() => true as const, () => true as const); }
    const list = [...(recent.get(id) ?? []).filter(x => x.at > now - s.seconds * 1000), ...keys.map(key => ({ key, channelId: m.channelId, messageId: m.id, at: now }))].slice(-80);
    recent.set(id, list);
    if (now - pruned > 60_000) { pruned = now; for (const [k, v] of recent) if (v[v.length - 1].at < now - 600_000) recent.delete(k); for (const [k, v] of caught) if (v.until < now) caught.delete(k); }
    const hit = keys.find(k => new Set(list.filter(x => x.key === k).map(x => x.channelId)).size >= s.channels);
    if (!hit) return undefined;
    const copies = list.filter(x => x.key === hit);
    if (practising(m.guild.id, true)) { recent.delete(id); note(m, '여러 채널에 같은 내용', `글 ${copies.length}개 지움 · ${minutesLabel(s.minutes)} 타임아웃`); return undefined; }
    recent.delete(id); caught.set(id, { until: now + 60_000, key: hit });
    for (const x of copies) quietDelete(x.messageId);
    return stop(m, m.guild, copies, hit).then(() => true as const);
}
async function stop(m: Message, guild: Guild, copies: Copy[], key: string) {
    const s = store.settings(guild.id), member = m.member ?? await guild.members.fetch(m.author.id).catch(() => null);
    const r = member ? await autoPunish(member, 'timeout', s.minutes, '해킹된 계정으로 보임: 여러 채널에 같은 내용', { quiet: s.dm }) : { problem: '이미 서버를 나갔어요.' };
    let gone = 0;
    await Promise.all(copies.map(async x => { const ch = guild.channels.cache.get(x.channelId); if (ch?.isTextBased()) await ch.messages.delete(x.messageId).then(() => { gone++; }, e => { if ((e as any)?.code === 10008) gone++; }); }));
    if (s.dm && r.done) await m.author.send({ embeds: [card('warn', '계정이 해킹된 것 같아요', `**${guild.name}** 서버의 여러 채널에 같은 내용이 짧은 시간에 올라와서 ${r.done}했어요.\n직접 올린 게 아니라면 아래 순서대로 계정을 되찾아 주세요.\n\n1. 디스코드 비밀번호를 바꿔요. 다른 기기는 모두 로그아웃돼요.\n2. 사용자 설정 → 내 계정에서 2단계 인증을 켜요.\n3. 사용자 설정 → 승인한 앱에서 모르는 앱을 지워요.\n4. 최근에 받은 파일이나 프로그램이 있으면 지우고 백신으로 검사해요.\n\n다 했으면 서버 관리진에게 알려 주세요. 타임아웃을 풀어 드려요.`)], components: linkRow('이의 제기하기', 'url' in r ? r.url : null) }).catch(() => {});
    const name = member?.displayName ?? m.author.username, where = [...new Set(copies.map(x => x.channelId))];
    record(guild, 'hacked', `${where.length}개 채널에 같은 ${key.startsWith('f:') ? '사진·파일' : '글'} · ${gone}개 지움${r.done ? ` · ${r.done}` : ''}`, { id: m.author.id, name });
    const done = [`올린 메시지 ${copies.length}개 중 ${gone}개를 지웠어요`, r.done ? `${r.done}했어요` : `타임아웃하지 못했어요: ${r.problem}`].map(x => '• ' + x).join('\n');
    await sendAlert(guild, card('alarm', '🚨 해킹된 것으로 보이는 계정을 멈췄어요', `<@${m.author.id}> 님이 ${s.seconds}초 안에 ${where.map(x => `<#${x}>`).join(' ')}에 같은 ${key.startsWith('f:') ? '사진이나 파일' : '글'}을 올렸어요.\n${defang(contentOf(m))}\n${done}\n\n계정을 되찾았다고 하면 풀어 주세요.`),
        [row(btn(`hacked:free:${m.author.id}`, '풀어주기', 'green'), btn(`hacked:kick:${m.author.id}`, '추방', 'red'), btn(`hacked:ban:${m.author.id}`, '차단', 'red'))]);
}
export async function free(guild: Guild, userId: string, actor: Actor) {
    needPerm(actor, P.ModerateMembers, '멤버 타임아웃', ['safety', 'members']);
    const m: GuildMember = await guild.members.fetch(userId).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); });
    if (!m.isCommunicationDisabled()) throw new Error('타임아웃 중이 아니에요.');
    await m.timeout(null, `해킹 계정 풀어주기 (처리: ${actor.id})`); caught.delete(`${guild.id}:${userId}`);
    record(guild, 'hacked', `타임아웃을 풀었어요 (처리: <@${actor.id}>)`, { id: m.id, name: m.displayName });
    return m.displayName;
}

export const hacked: Feature = {
    id: 'hacked', store,
    on: { messageCreate: check },
    interact: (i, [what, userId]) => answer(i, async () => {
        const a = actorOf(i), guild: Guild = i.guild; needStaff(a, 'safety');
        if (what === 'free') return `🔓 ${await free(guild, userId, a)} 님의 타임아웃을 풀었어요.`;
        const m: GuildMember = await guild.members.fetch(userId).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); });
        needPerm(a, what === 'kick' ? P.KickMembers : P.BanMembers, what === 'kick' ? '멤버 추방' : '멤버 차단', ['kickban']); checkAbove(a, m);
        const r = await autoPunish(m, what === 'kick' ? 'kick' : 'ban', 0, '해킹된 계정으로 보임', { by: i.user }); if (r.problem) throw new Error(r.problem);
        return `${m.displayName} 님을 ${r.done}했어요.`;
    }),
    actions: { free: async c => { await free(c.guild, String(c.b.userId ?? ''), actorOf(c)); } },
    sections: c => {
        const s = store.settings(c.guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: `한 사람이 ${s.seconds}초 안에 채널 ${s.channels}곳 이상에 같은 글이나 사진을 올리면 ${minutesLabel(s.minutes)} 동안 타임아웃하고, 올린 것을 모두 지워요. 짧은 인사말은 세지 않아요.`, commands: ['/보안 해킹'], warn: missingPerms(c.guild, 'ModerateMembers', 'ManageMessages') },
            formSection('설정', store.fields, s, c.guild, { action: 'hacked.save' }),
            { kind: 'list', title: '최근에 멈춘 계정', empty: '아직 멈춘 계정이 없어요.', items: recordsOf(c.guild.id, 'hacked').slice(0, 15).map((r, n, all) => ({ title: r.name ?? '알 수 없음', sub: kstText(r.at), text: r.text.replace(/<@(\d+)>/g, (_, x) => c.guild.members.cache.get(x)?.displayName ?? '관리진'), buttons: r.userId && all.findIndex(y => y.userId === r.userId) === n && c.guild.members.cache.get(r.userId)?.isCommunicationDisabled?.() ? [{ label: '타임아웃 풀기', action: 'hacked.free', data: { userId: r.userId }, confirm: '계정을 되찾은 게 맞는지 확인했나요?', ok: '타임아웃을 풀었어요' }] : [] })) },
        ] as Section[];
    },
};
