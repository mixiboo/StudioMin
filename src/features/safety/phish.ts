import { domainToUnicode } from 'node:url';
import { PermissionFlagsBits as P, type Guild, type GuildMember, type Message } from 'discord.js';
import { checkAbove, needPerm } from '../../services/opsShared';
import { quietDelete } from '../../services/serverLog';
import { normalizeDomain } from '../../services/moderation';
import { F, actorOf, answer, btn, card, featureStore, formSection, kstText, minutesLabel, missingPerms, needStaff, row, type Feature, type Section } from '../kit';
import { note, practising } from '../sanction/practiceState';
import { ACTION_NAMES, autoPunish, defang, flash, isTrusted, readyAlerts, record, recordsOf, sendAlert, type AutoAction } from './shared';

// 21. 피싱 링크 차단: 디스코드·스팀을 흉내 낸 주소와 '무료 니트로' 글을 지워요.
// 공개 피싱 주소 목록은 몇 년째 멈춰 있어서, 목록 대신 주소 모양을 직접 봐요.

// ── 주소 판별 ────────────────────────────────────────────
/** 디스코드와 스팀이 실제로 쓰는 주소(2026-12-24 확인) */
const OFFICIAL = ('discord.com discord.gg discord.gift discord.gifts discord.media discord.new discord.dev discord.co discord.design discord.store discord.tools discordapp.com discordapp.net discordapp.io discordcdn.com discordstatus.com discordmerch.com '
    + 'discordquests.com discordpartygames.com discord-activities.com discordactivities.com discordsays.com discordsez.com discordvibeapps.com dis.gd airhorn.solutions airhornbot.com bigbeans.solutions daveprotocol.com watchanimeattheoffice.com '
    + 'steamcommunity.com steampowered.com steamgames.com steamusercontent.com steamcontent.com steamstatic.com s.team steam.tv steamchina.com steamdeck.com').split(' ');
/** 이름에 디스코드·스팀이 들어가지만 믿을 만한 곳 */
const KNOWN_GOOD = ('discords.com disboard.org top.gg discordjs.guide koreanbots.dev discord.me discordservers.com discordbotlist.com discordlist.space discordextremelist.xyz discordlookup.com discordtemplates.me discord.bots.gg discord.boats discord.id '
    + 'steamdb.info steamcharts.com steamgifts.com steamtrades.com steamrep.com steamid.io steamladder.com steamspy.com steamgriddb.com steamcardexchange.net isthereanydeal.com').split(' ');
/** 무료 니트로 글에 붙어 있어도 괜찮은 링크 */
const EVERYDAY = ('youtube.com youtu.be tenor.com giphy.com x.com twitter.com naver.com naver.me kakao.com daum.net google.com goo.gl github.com twitch.tv sooplive.co.kr afreecatv.com instagram.com threads.net facebook.com tiktok.com imgur.com reddit.com '
    + 'namu.wiki wikipedia.org spotify.com dcinside.com inven.co.kr fmkorea.com ruliweb.com arca.live theqoo.net apple.com microsoft.com epicgames.com riotgames.com nexon.com').split(' ');
const under = (host: string, list: readonly string[]) => list.some(d => host === d || host.endsWith('.' + d));

/** 누구나 무료로 만드는 주소. 앞에 붙은 이름이 그 사람이 정한 이름이에요. */
const HOSTING = 'vercel.app netlify.app pages.dev workers.dev web.app firebaseapp.com github.io herokuapp.com glitch.me repl.co replit.app replit.dev weebly.com wixsite.com blogspot.com 000webhostapp.com onrender.com surge.sh fly.dev ngrok.io ngrok-free.app'.split(' ');
const SECOND = new Set('co com net org or ne go ac re pe gov edu'.split(' '));
const RISKY = new Set('ru su xyz top click link gift gifts info site online shop store club live pro fun space website tk ml ga cf gq icu cyou buzz rest monster cfd sbs bond quest pw cc ws best lol beauty hair skin makeup autos life today win vip world'.split(' '));

/** 비슷하게 생긴 다른 나라 글자와 숫자를 영어 글자 하나로 모아요. i, l, 1은 서로 구분이 안 돼서 모두 i로 봐요. */
const LOOK: Record<string, string> = {
    а: 'a', ạ: 'a', α: 'a', '4': 'a', '@': 'a', в: 'b', ь: 'b', '8': 'b', с: 'c', ϲ: 'c', ԁ: 'd', đ: 'd', е: 'e', ё: 'e', ε: 'e', є: 'e', '3': 'e', ɡ: 'g', '9': 'g', һ: 'h', н: 'h', і: 'i', ї: 'i', ι: 'i', l: 'i', '1': 'i', '|': 'i', ӏ: 'i', ı: 'i', ј: 'j', к: 'k', κ: 'k',
    м: 'm', п: 'n', ո: 'n', η: 'n', о: 'o', ο: 'o', σ: 'o', '0': 'o', р: 'p', ρ: 'p', ԛ: 'q', г: 'r', ѕ: 's', '5': 's', $: 's', т: 't', τ: 't', '7': 't', υ: 'u', ц: 'u', ν: 'v', ѵ: 'v', ѡ: 'w', ω: 'w', х: 'x', χ: 'x', у: 'y', γ: 'y', ᴢ: 'z', '2': 'z',
};
export function foldLatin(s: string, digraphs = false) {
    let t = s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f\u2060-\u2064\ufeff\u00ad\u034f\u180e]/g, '');
    if (digraphs) t = t.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/c[l1]/g, 'd');
    return [...t].map(c => LOOK[c] ?? c).join('').normalize('NFC');
}
/** 글자 몇 개를 고치면 같아지는지(자리 바꿈도 한 번으로 세요). */
export function distance(a: string, b: string) {
    if (Math.abs(a.length - b.length) > 3) return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
}
const f = (s: string) => foldLatin(s);
interface Brand { raw: string; fold: string }
const brand = (raw: string): Brand => ({ raw, fold: f(raw) });
const DISCORD = brand('discord'), COMMUNITY = brand('steamcommunity'), POWERED = brand('steampowered'), STEAM = f('steam'), NITRO = f('nitro');
const STRONG = 'nitro gift free promo airdrop claim giveaway reward bonus hypesquad verif login signin'.split(' ').map(f);
const WEAK = 'app event boost support get give partner account security team store shop official web update download trade card skin market offer game'.split(' ').map(f);
const REAL_WORDS = new Set(['discard', 'discards', 'discarded']);

/** 이름 한 조각이 상표를 살짝 틀리게 쓴 것인가요? 앞뒤에 글자가 더 붙은 것은 흉내가 아니라 '포함'이에요. */
function misspelled(raw: string, b: Brand, max: number) {
    if (REAL_WORDS.has(raw)) return false;
    for (const x of new Set([foldLatin(raw), foldLatin(raw, true)])) {
        if (x === b.fold) { if (raw.normalize('NFKC') !== b.raw) return true; continue; }
        if (!x.includes(b.fold) && !b.fold.includes(x) && distance(x, b.fold) <= max) return true;
    }
    return false;
}

export type PhishHit = { kind: 'domain' | 'text'; domain: string; why: string };
/** 주소 하나가 수상하면 이유를 돌려줘요. */
function judgeHost(host: string): string | null {
    host = host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    const shown = domainToUnicode(host) || host;
    if (under(host, OFFICIAL) || under(host, KNOWN_GOOD)) return null;
    // 진짜 주소를 앞에 붙여 속이는 주소: discord.com.evil.ru, discord.com-gift.ru
    if (/(^|[.-])(discord\.(com|gg|gift)|discordapp\.com|steamcommunity\.com|steampowered\.com)([.-]|$)/.test(shown)) return '진짜 주소를 앞에 붙여서 속이는 주소예요';
    const labels = shown.split('.'), own = HOSTING.find(h => shown.endsWith('.' + h));
    const n = labels.length, tld = labels[n - 1];
    const tail = own ? own.split('.').length : n > 2 && SECOND.has(labels[n - 2]) && tld.length === 2 ? 2 : 1;
    const name = labels[n - tail - 1] ?? '', risky = !own && RISKY.has(tld);
    if (!name) return null;
    const parts = name.split('-').filter(Boolean), whole = parts.join('');
    // 'dicsordnitro'처럼 미끼 말이 붙어 있으면 떼고 나머지도 봐요.
    const bare = STRONG.flatMap(w => { const x = f(whole); return x.length > w.length + 4 ? [x.startsWith(w) ? whole.slice(w.length) : '', x.endsWith(w) ? whole.slice(0, whole.length - w.length) : ''] : []; }).filter(Boolean);
    const pieces = [...new Set([...parts, whole, ...bare])];
    const like = (b: Brand, max: number) => pieces.some(p => misspelled(p, b, max));
    if (like(DISCORD, 1)) return '디스코드 주소를 흉내 냈어요';
    if (like(COMMUNITY, 3) || like(POWERED, 2)) return '스팀 주소를 흉내 냈어요';
    if (pieces.some(p => p === COMMUNITY.raw || p === POWERED.raw)) return '스팀이 쓰지 않는 주소예요';
    const x = f(whole), x2 = foldLatin(whole, true), strong = STRONG.filter(w => x.includes(w)), weak = WEAK.some(w => x.includes(w));
    if (x.includes(DISCORD.fold) || x2.includes(DISCORD.fold)) {
        if (!whole.normalize('NFKC').includes(DISCORD.raw)) return '디스코드 주소를 흉내 냈어요';
        if (whole === 'discordapp') return '디스코드가 쓰지 않는 주소예요';
        if (strong.length) return '디스코드 이름과 미끼 말(니트로, 선물, 로그인 등)을 같이 쓴 주소예요';
        if (risky && (weak || x.length <= DISCORD.raw.length + 2)) return '디스코드 이름을 쓴 수상한 주소예요';
        return null;
    }
    if (x.includes(STEAM) || x2.includes(STEAM)) {
        if (!x.includes(STEAM) && (strong.length || weak)) return '스팀 주소를 흉내 냈어요';
        if (strong.length) return '스팀 이름과 미끼 말(선물, 무료, 로그인 등)을 같이 쓴 주소예요';
        if (risky && weak && parts.some(p => f(p) === STEAM)) return '스팀 이름을 쓴 수상한 주소예요';
        return null;
    }
    if (strong.includes(NITRO) && (strong.length > 1 || (risky && weak))) return '무료 니트로를 내세운 주소예요';
    return null;
}

const URL_RE = /https?:[\\/]+[^\s<>"'`)\]]+/gi;
const BARE_RE = /(?<![@\w.\-/])((?:[a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u052f-]{1,63}\.)+[a-z]{2,24})(?![\w-])((?:\/[^\s<>"'`)\]]*)?)/giu;
const MASKED_RE = /\[([^\]\n]{1,300})\]\(\s*<?(https?:[\\/]+[^\s<>)]+)>?[^)]*\)/gi;
const parse = (u: string) => { try { return new URL(u.replace(/^(https?:)[\\/]+/i, '$1//')); } catch { return null; } };
const isInvite = (host: string, p: string) => /^(www\.)?discord\.gg$/.test(host) || (/(^|\.)discord(app)?\.com$/.test(host) && /^\/invite\//.test(p));

/** 글에서 피싱을 찾아요. 없으면 null이에요. */
export function detectPhish(content: string, o: { allowed?: string[]; blocked?: string[]; nitroText?: boolean } = {}): PhishHit | null {
    if (!content.includes('.')) return null;
    const text = content.replace(/[\u200b-\u200f\u2060-\u2064\ufeff\u00ad]/g, '').slice(0, 6000), allowed = o.allowed ?? [], blocked = o.blocked ?? [];
    const links: { host: string; path: string; user: string }[] = [];
    for (const m of text.match(URL_RE)?.slice(0, 30) ?? []) { const u = parse(m); if (u?.hostname) links.push({ host: u.hostname, path: u.pathname, user: decodeURIComponentSafe(u.username) }); }
    for (const m of [...text.replace(URL_RE, ' ').matchAll(BARE_RE)].slice(0, 30)) { const u = parse('https://' + m[1] + m[2]); if (u?.hostname) links.push({ host: u.hostname, path: u.pathname, user: '' }); }
    if (!links.length) return null;
    const free = (h: string) => under(h, allowed);
    for (const [, label, target] of text.matchAll(MASKED_RE)) {
        const to = parse(target)?.hostname; if (!to || free(to) || under(to, OFFICIAL)) continue;
        const shown = [...label.matchAll(BARE_RE)].map(x => x[1].toLowerCase()).concat((label.match(URL_RE) ?? []).map(x => parse(x)?.hostname ?? ''));
        if (shown.some(h => under(h, OFFICIAL))) return { kind: 'domain', domain: to, why: '보이는 주소와 실제로 열리는 주소가 달라요' };
    }
    for (const { host, user } of links) {
        if (free(host)) continue;
        const domain = domainToUnicode(host) || host;
        if (under(host, blocked)) return { kind: 'domain', domain, why: '서버에서 막기로 한 주소예요' };
        if (user && !under(host, OFFICIAL) && OFFICIAL.some(d => user.toLowerCase().includes(d))) return { kind: 'domain', domain, why: '진짜 주소를 앞에 붙여서 속이는 주소예요' };
        const why = judgeHost(host); if (why) return { kind: 'domain', domain, why };
    }
    if (o.nitroText !== false) {
        const t = f(text).replace(/\s+/g, ' '), nitro = `(${NITRO}|니트로)`, bait = `(무료|공짜|나눔|${f('free')}|${f('giveaway')})`;
        if (new RegExp(`${nitro}.{0,15}${bait}|${bait}.{0,15}${nitro}`).test(t)) {
            const odd = links.find(l => !free(l.host) && (isInvite(l.host, l.path) || !(under(l.host, OFFICIAL) || under(l.host, EVERYDAY) || under(l.host, KNOWN_GOOD))));
            if (odd) return { kind: 'text', domain: domainToUnicode(odd.host) || odd.host, why: '무료 니트로라고 속이는 글이에요' };
        }
    }
    return null;
}
function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }

// ── 설정과 처리 ──────────────────────────────────────────
export const store = featureStore('phish', {
    enabled: F.toggle(false, '피싱 차단 사용', { slash: '사용' }),
    action: F.select<AutoAction>('delete', ACTION_NAMES, '올린 사람 처리', { slash: '처리', hint: '메시지는 어느 쪽이든 지워요' }),
    minutes: F.int(60, 1, 40320, '타임아웃 시간', { slash: '시간', unit: '분' }),
    nitroText: F.toggle(true, '무료 니트로 글도 막기', { slash: '니트로글', hint: '수상한 링크가 함께 있을 때만 지워요' }),
    staffToo: F.toggle(true, '관리진이 올린 피싱 주소도 지우기', { hint: '관리진 계정이 해킹됐을 때를 위해서예요. 제재는 하지 않아요' }),
    ignored: F.channels('검사하지 않을 채널'),
    allowed: F.words(50, 100, '괜찮은 주소', { ph: 'example.com', norm: normalizeDomain, hint: '여기 적은 주소는 지우지 않아요' }),
    blocked: F.words(100, 100, '꼭 막을 주소', { ph: 'bad-site.com', norm: normalizeDomain }),
}, () => ({}), { check: (n, guild, b) => n.enabled && !b.enabled ? readyAlerts(guild) : undefined });

/** 전달한 메시지는 내용이 따로 들어 있어요. */
export const contentOf = (m: Message) => [m.content, ...((m as any).messageSnapshots?.map?.((s: any) => s.content) ?? [])].filter(Boolean).join('\n');
const lastAlert = new Map<string, number>();

function check(m: Message): Promise<true> | undefined {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system) return undefined;
    const s = store.settings(m.guild.id); if (!s.enabled) return undefined;
    if (s.ignored.includes(m.channelId) || s.ignored.includes((m.channel as any)?.parentId)) return undefined;
    const hit = detectPhish(contentOf(m), s); if (!hit) return undefined;
    const staff = isTrusted(m.member); if (staff && (!s.staffToo || hit.kind === 'text')) return undefined;
    if (practising(m.guild.id, true)) { note(m, hit.why, `글 지움${!staff && s.action !== 'delete' ? ` · ${ACTION_NAMES[s.action]}` : ''}`); return undefined; } // 연습 모드면 했을 일만 적어요
    quietDelete(m.id); // 자동 관리와 서버 로그가 같은 메시지를 또 처리하지 않게 먼저 표시해요
    return handle(m, m.guild, hit, staff).then(() => true as const);
}
async function handle(m: Message, guild: Guild, hit: PhishHit, staff: boolean) {
    const s = store.settings(guild.id), gone = await m.delete().then(() => true, e => (e as any)?.code === 10008);
    const member = m.member ?? await guild.members.fetch(m.author.id).catch(() => null);
    const r = !staff && member ? await autoPunish(member, s.action, s.minutes, `피싱 링크: ${hit.domain}`) : {};
    if (gone) void flash(m.channel, `⚠️ <@${m.author.id}> 님의 메시지에 피싱으로 보이는 주소가 있어서 지웠어요. 링크를 눌렀다면 비밀번호를 바꿔 주세요.`, m.author.id);
    const key = `${guild.id}:${m.author.id}`, now = Date.now();
    if ((lastAlert.get(key) ?? 0) > now - 60_000 && !r.done) return;
    lastAlert.set(key, now); if (lastAlert.size > 500) for (const [k, at] of lastAlert) if (at < now - 60_000) lastAlert.delete(k);
    const did = [gone ? '메시지를 지웠어요' : '메시지를 지우지 못했어요(메시지 관리 권한 필요)', r.done && `${r.done}했어요`, r.problem && `제재는 하지 못했어요: ${r.problem}`, staff && '관리진이라서 제재하지 않았어요. 계정이 해킹됐는지 확인해 주세요'].filter(Boolean).join('\n• ');
    const name = member?.displayName ?? m.author.username;
    record(guild, 'phish', `${hit.domain}: ${hit.why}${r.done ? ` (${r.done})` : ''}`, { id: m.author.id, name });
    const ok = `phish:ok:${hit.domain}`;
    await sendAlert(guild, card('alarm', '🎣 피싱으로 보이는 메시지를 지웠어요', `<@${m.author.id}> 님이 <#${m.channelId}>에 올렸어요.\n${defang(contentOf(m))}\n• ${did}`, [['수상한 주소', '`' + hit.domain.replace(/\./g, '[.]') + '`', true], ['이유', hit.why, true]]),
        [row(...(staff || r.done ? [] : [btn(`phish:to:${m.author.id}`, `${minutesLabel(s.minutes)} 타임아웃`, 'red'), btn(`phish:kick:${m.author.id}`, '추방', 'red')]), ...(ok.length <= 100 ? [btn(ok, '이 주소는 괜찮아요')] : []))].filter(x => x.components.length));
}

const allow = (guildId: string, domain: string) => { const d = normalizeDomain(domain), a = store.settings(guildId).allowed; if (a.includes(d)) throw new Error('이미 괜찮은 주소로 등록했어요.'); if (a.length >= 50) throw new Error('괜찮은 주소는 50개까지 넣을 수 있어요.'); store.patch(guildId, { allowed: [...a, d], blocked: store.settings(guildId).blocked.filter(x => x !== d) }); return d; };

export const phish: Feature = {
    id: 'phish', store,
    on: { messageCreate: check, messageUpdate: (o: Message, n: Message) => n.content && o?.content !== n.content ? check(n) : undefined },
    interact: (i, [what, arg]) => answer(i, async () => {
        needStaff(actorOf(i), 'safety'); const guild: Guild = i.guild;
        if (what === 'ok') return `✅ ${allow(guild.id, arg)} 주소는 이제 지우지 않을게요.`;
        const m: GuildMember = await guild.members.fetch(arg).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); });
        const a = actorOf(i); needPerm(a, what === 'kick' ? P.KickMembers : P.ModerateMembers, what === 'kick' ? '멤버 추방' : '멤버 타임아웃', what === 'kick' ? ['kickban'] : ['safety', 'members']); checkAbove(a, m);
        const r = await autoPunish(m, what === 'kick' ? 'kick' : 'timeout', store.settings(guild.id).minutes, '피싱 링크', { by: i.user });
        if (r.problem) throw new Error(r.problem);
        return `${m.displayName} 님을 ${r.done}했어요.`;
    }),
    actions: {
        test: c => {
            const text = String(c.b.text ?? '').trim(); if (!text) throw new Error('검사할 주소나 글을 적어 주세요.');
            const hit = detectPhish(text, store.settings(c.guild.id));
            return { title: '검사 결과', show: [hit ? { kind: 'note', tone: 'warn', title: '피싱으로 보여서 지워요', text: `${hit.domain}\n${hit.why}` } : { kind: 'note', tone: 'ok', title: '그대로 둬요', text: '피싱으로 보이는 주소나 글이 없어요.' }] };
        },
        allow: c => { allow(c.guild.id, String(c.b.domain ?? '')); },
    },
    sections: c => {
        const s = store.settings(c.guild.id), log = recordsOf(c.guild.id, 'phish').slice(0, 15);
        return [
            { kind: 'intro', on: s.enabled, text: '디스코드나 스팀을 흉내 낸 주소, 무료 니트로라고 속이는 글이 올라오면 바로 지우고 관리진에게 알려요. 올린 뒤에 고쳐 쓴 글도 봐요.', commands: ['/보안 피싱'], warn: missingPerms(c.guild, 'ManageMessages', ...(s.action === 'timeout' ? ['ModerateMembers'] as const : s.action === 'kick' ? ['KickMembers'] as const : s.action === 'ban' ? ['BanMembers'] as const : [])) },
            formSection('설정', store.fields, s, c.guild, { action: 'phish.save' }),
            { kind: 'form', title: '주소 검사해 보기', note: '메시지에 올리지 않고 지금 설정으로 어떻게 처리하는지 봐요.', action: 'phish.test', button: '검사하기', fields: [{ key: 'text', t: 'area', label: '주소나 글', value: '', max: 2000, ph: 'https://dlscord.com/nitro' }] },
            { kind: 'list', title: '최근에 지운 메시지', empty: '아직 지운 메시지가 없어요.', items: log.map(r => ({ title: r.name ?? '알 수 없음', sub: kstText(r.at), text: r.text })) },
        ] as Section[];
    },
};
