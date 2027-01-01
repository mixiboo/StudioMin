import type { Guild, Message } from 'discord.js';
import { textChannelOf } from '../../services/opsShared';
import { onUserDelete } from '../../utils/jsonStore';
import { quietDelete } from '../../services/serverLog';
import { F, card, featureStore, formSection, kstText, missingPerms, type Feature, type Section } from '../kit';
import { withDashboard } from '../../utils/dashboardLink';
import { flash } from './shared';

// 개인정보 가리기: 전화번호나 봇 토큰이 올라오면 바로 지우고, 가린 글로 다시 올려요. 찾은 내용은 기록에 남기지 않아요.

export type Found = 'phone' | 'rrn' | 'card' | 'token' | 'email';
const NAMES: Record<Found, string> = { phone: '전화번호', rrn: '주민등록번호', card: '카드 번호', token: '봇 토큰·비밀 키', email: '이메일' };
interface Log { at: number; userId: string; what: Found[] }
export const store = featureStore('privacymask', {
    enabled: F.toggle(false, '개인정보 가리기 사용', { slash: '켜기' }),
    phone: F.toggle(true, '전화번호', { slash: '전화번호', group: '무엇을 가릴까요' }), rrn: F.toggle(true, '주민등록번호', { slash: '주민번호', group: '무엇을 가릴까요' }), card: F.toggle(true, '카드 번호', { slash: '카드', group: '무엇을 가릴까요' }),
    token: F.toggle(true, '봇 토큰·웹훅·비밀 키', { slash: '토큰', group: '무엇을 가릴까요' }), email: F.toggle(false, '이메일 주소', { slash: '이메일', group: '무엇을 가릴까요' }),
    repost: F.toggle(true, '가린 글로 다시 올리기', { slash: '다시올리기', hint: '끄면 지우기만 해요. 첨부한 사진은 다시 올리지 않아요' }),
    skip: F.channels('보지 않을 채널', { hint: '문의 채널처럼 연락처를 적어야 하는 곳' }),
    channelId: F.channel('관리진에게 알릴 채널', { slash: '알림채널', hint: '비우면 알리지 않아요. 가린 내용은 적지 않아요' }),
}, () => ({ count: 0, log: [] as Log[] }));

/** 카드 번호가 맞는지 확인하는 계산(Luhn) */
function luhn(s: string) { let sum = 0; [...s].reverse().forEach((c, i) => { let v = Number(c); if (i % 2) { v *= 2; if (v > 9) v -= 9; } sum += v; }); return sum % 10 === 0; }
const isBotToken = (first: string) => /^\d{17,20}$/.test(Buffer.from(first, 'base64').toString('latin1'));
const RULES: [Found, RegExp, (m: string, ...g: string[]) => string | null][] = [
    ['token', /https?:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]{20,}/gi, () => '[가린 웹훅 주소]'],
    ['token', /(?<![\w.-])([\w-]{23,28})\.[\w-]{5,7}\.[\w-]{27,45}(?![\w-])/g, (_m, first) => isBotToken(first) ? '[가린 봇 토큰]' : null],
    ['token', /(?<![\w-])(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|sk-[\w-]{32,}|xox[abpr]-[\w-]{20,})(?![\w-])/g, () => '[가린 비밀 키]'],
    ['rrn', /(?<!\d)(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))\s?-\s?[1-8]\d{6}(?!\d)/g, () => '******-*******'],
    ['card', /(?<![\d-])\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}(?![\d-])/g, m => { const d = m.replace(/\D/g, ''); return /^[3-69]/.test(d) && luhn(d) ? '****-****-****-****' : null; }],
    ['phone', /(?<![\d-])(?:\+?82[-. ]?0?|0)(1[016789])[-. ]?\d{3,4}[-. ]?\d{4}(?![\d-])/g, (_m, head) => `0${head}-****-****`],
    ['email', /(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+/g, () => '[가린 이메일]'],
];
/** 글에서 개인정보를 찾아 가려요. 없으면 what이 비어 있어요. 멘션과 이모지 안의 숫자는 보지 않아요. */
export function maskText(text: string, use: Partial<Record<Found, boolean>>): { text: string; what: Found[] } {
    const what = new Set<Found>();
    const out = text.split(/(<(?:@[!&]?|#|a?:\w+:|t:)\d+(?::\w)?>)/g).map((part, k) => { if (k % 2) return part; for (const [id, re, fix] of RULES) if (use[id]) part = part.replace(re, (m, ...g) => { const r = fix(m, ...g as string[]); if (r === null) return m; what.add(id); return r; }); return part; }).join('');
    return { text: out, what: [...what] };
}
const josaNames = (w: Found[]) => w.map(x => NAMES[x]).join(', ');
function check(m: Message): undefined | Promise<true> {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || !m.content) return; const s = store.settings(m.guild.id);
    if (!s.enabled || s.skip.includes(m.channelId) || s.skip.includes((m.channel as any).parentId ?? '')) return;
    const r = maskText(m.content, s); if (!r.what.length) return;
    quietDelete(m.id); // 서버 로그에도 지운 글이 그대로 남지 않게 먼저 표시해요
    return hide(m, m.guild, r).then(() => true as const);
}
async function hide(m: Message, guild: Guild, r: { text: string; what: Found[] }) {
    const s = store.settings(guild.id), gone = await m.delete().then(() => true, e => (e as any)?.code === 10008), what = josaNames(r.what), where = textChannelOf(guild, s.channelId);
    store.update(guild.id, d => { d.count++; d.log = [...d.log, { at: Date.now(), userId: m.author.id, what: r.what }].slice(-50); });
    const warn = r.what.includes('token') ? ' 토큰이나 키는 이미 본 사람이 있을 수 있으니 바로 새로 발급해 주세요.' : '';
    if (gone) {
        if (s.repost) await (m.channel as any).send({ embeds: [card('blue', '🙈 개인정보를 가렸어요', r.text.slice(0, 3800)).setAuthor({ name: m.member?.displayName ?? m.author.username, iconURL: m.author.displayAvatarURL?.() ?? undefined })], allowedMentions: { parse: [] } }).catch(() => {});
        void flash(m.channel, `<@${m.author.id}> 님의 글에 ${what} 같은 개인정보가 있어서 가렸어요.${warn}${m.attachments?.size ? ' 사진은 다시 올려 주세요.' : ''}`, m.author.id);
    }
    await where?.send({ embeds: [card(gone ? 'info' : 'alarm', gone ? '🙈 개인정보를 가렸어요' : '🙈 개인정보를 가리지 못했어요', `<@${m.author.id}> 님이 <#${m.channelId}> 채널에 올렸어요.${gone ? '' : ' 봇에게 메시지 관리 권한이 있는지 봐 주세요.'}`, [['찾은 것', what]])], components: withDashboard([], 'security', guild.id), allowedMentions: { parse: [] } } as any).catch(() => {});
}
export const privacymask: Feature = {
    id: 'privacymask', store,
    on: { messageCreate: check, messageUpdate: (o: Message, n: Message) => n.content && o?.content !== n.content ? check(n) : undefined },
    actions: { test: c => { const s = store.settings(c.guild.id), r = maskText(String(c.b.text ?? '').slice(0, 2000), s); return { title: r.what.length ? `${josaNames(r.what)} 가려요` : '가릴 것이 없어요', show: [{ kind: 'note', tone: r.what.length ? 'warn' : 'ok', text: r.what.length ? r.text : '지금 설정으로는 그대로 두는 글이에요.' }] as Section[] }; } },
    sections: c => {
        const s = store.settings(c.guild.id), d = store.get(c.guild.id), name = (id: string) => c.guild.members.cache.get(id)?.displayName ?? '알 수 없음';
        return [
            { kind: 'intro', on: s.enabled, text: '전화번호나 봇 토큰이 올라오면 바로 지우고 가린 글로 다시 올려요. 기록에는 무엇을 가렸는지만 남고 내용은 남지 않아요.', commands: ['/보안 개인정보'], warn: missingPerms(c.guild, 'ManageMessages', 'SendMessages', 'EmbedLinks') },
            formSection('설정', store.fields, s, c.guild, { action: 'privacymask.save' }),
            { kind: 'form', title: '글 검사해 보기', note: '채널에 올리지 않고 어떻게 가려지는지 봐요.', action: 'privacymask.test', button: '검사하기', fields: [{ key: 'text', t: 'area', label: '글', value: '', max: 2000, ph: '제 번호는 010-1234-5678이에요' }] },
            { kind: 'list', title: `최근에 가린 글 (모두 ${d.count.toLocaleString('ko-KR')}번)`, empty: '아직 없어요.', items: [...d.log].reverse().slice(0, 15).map(x => ({ title: name(x.userId), sub: kstText(x.at), text: josaNames(x.what) })) },
        ] as Section[];
    },
};
onUserDelete('개인정보 가린 기록', (guildId, userId) => { if (!store.get(guildId).log.some(x => x.userId === userId)) return false; store.update(guildId, d => { d.log = d.log.filter(x => x.userId !== userId); }); return true; });
