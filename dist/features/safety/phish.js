"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.phish = exports.contentOf = exports.store = void 0;
exports.foldLatin = foldLatin;
exports.distance = distance;
exports.detectPhish = detectPhish;
const node_url_1 = require("node:url");
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const serverLog_1 = require("../../services/serverLog");
const moderation_1 = require("../../services/moderation");
const kit_1 = require("../kit");
const practiceState_1 = require("../sanction/practiceState");
const shared_1 = require("./shared");
const OFFICIAL = ('discord.com discord.gg discord.gift discord.gifts discord.media discord.new discord.dev discord.co discord.design discord.store discord.tools discordapp.com discordapp.net discordapp.io discordcdn.com discordstatus.com discordmerch.com '
    + 'discordquests.com discordpartygames.com discord-activities.com discordactivities.com discordsays.com discordsez.com discordvibeapps.com dis.gd airhorn.solutions airhornbot.com bigbeans.solutions daveprotocol.com watchanimeattheoffice.com '
    + 'steamcommunity.com steampowered.com steamgames.com steamusercontent.com steamcontent.com steamstatic.com s.team steam.tv steamchina.com steamdeck.com').split(' ');
const KNOWN_GOOD = ('discords.com disboard.org top.gg discordjs.guide koreanbots.dev discord.me discordservers.com discordbotlist.com discordlist.space discordextremelist.xyz discordlookup.com discordtemplates.me discord.bots.gg discord.boats discord.id '
    + 'steamdb.info steamcharts.com steamgifts.com steamtrades.com steamrep.com steamid.io steamladder.com steamspy.com steamgriddb.com steamcardexchange.net isthereanydeal.com').split(' ');
const EVERYDAY = ('youtube.com youtu.be tenor.com giphy.com x.com twitter.com naver.com naver.me kakao.com daum.net google.com goo.gl github.com twitch.tv sooplive.co.kr afreecatv.com instagram.com threads.net facebook.com tiktok.com imgur.com reddit.com '
    + 'namu.wiki wikipedia.org spotify.com dcinside.com inven.co.kr fmkorea.com ruliweb.com arca.live theqoo.net apple.com microsoft.com epicgames.com riotgames.com nexon.com').split(' ');
const under = (host, list) => list.some(d => host === d || host.endsWith('.' + d));
const HOSTING = 'vercel.app netlify.app pages.dev workers.dev web.app firebaseapp.com github.io herokuapp.com glitch.me repl.co replit.app replit.dev weebly.com wixsite.com blogspot.com 000webhostapp.com onrender.com surge.sh fly.dev ngrok.io ngrok-free.app'.split(' ');
const SECOND = new Set('co com net org or ne go ac re pe gov edu'.split(' '));
const RISKY = new Set('ru su xyz top click link gift gifts info site online shop store club live pro fun space website tk ml ga cf gq icu cyou buzz rest monster cfd sbs bond quest pw cc ws best lol beauty hair skin makeup autos life today win vip world'.split(' '));
const LOOK = {
    а: 'a', ạ: 'a', α: 'a', '4': 'a', '@': 'a', в: 'b', ь: 'b', '8': 'b', с: 'c', ϲ: 'c', ԁ: 'd', đ: 'd', е: 'e', ё: 'e', ε: 'e', є: 'e', '3': 'e', ɡ: 'g', '9': 'g', һ: 'h', н: 'h', і: 'i', ї: 'i', ι: 'i', l: 'i', '1': 'i', '|': 'i', ӏ: 'i', ı: 'i', ј: 'j', к: 'k', κ: 'k',
    м: 'm', п: 'n', ո: 'n', η: 'n', о: 'o', ο: 'o', σ: 'o', '0': 'o', р: 'p', ρ: 'p', ԛ: 'q', г: 'r', ѕ: 's', '5': 's', $: 's', т: 't', τ: 't', '7': 't', υ: 'u', ц: 'u', ν: 'v', ѵ: 'v', ѡ: 'w', ω: 'w', х: 'x', χ: 'x', у: 'y', γ: 'y', ᴢ: 'z', '2': 'z',
};
function foldLatin(s, digraphs = false) {
    let t = s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f\u2060-\u2064\ufeff\u00ad\u034f\u180e]/g, '');
    if (digraphs)
        t = t.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/c[l1]/g, 'd');
    return [...t].map(c => LOOK[c] ?? c).join('').normalize('NFC');
}
function distance(a, b) {
    if (Math.abs(a.length - b.length) > 3)
        return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++)
        d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++) {
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    return d[a.length][b.length];
}
const f = (s) => foldLatin(s);
const brand = (raw) => ({ raw, fold: f(raw) });
const DISCORD = brand('discord'), COMMUNITY = brand('steamcommunity'), POWERED = brand('steampowered'), STEAM = f('steam'), NITRO = f('nitro');
const STRONG = 'nitro gift free promo airdrop claim giveaway reward bonus hypesquad verif login signin'.split(' ').map(f);
const WEAK = 'app event boost support get give partner account security team store shop official web update download trade card skin market offer game'.split(' ').map(f);
const REAL_WORDS = new Set(['discard', 'discards', 'discarded']);
function misspelled(raw, b, max) {
    if (REAL_WORDS.has(raw))
        return false;
    for (const x of new Set([foldLatin(raw), foldLatin(raw, true)])) {
        if (x === b.fold) {
            if (raw.normalize('NFKC') !== b.raw)
                return true;
            continue;
        }
        if (!x.includes(b.fold) && !b.fold.includes(x) && distance(x, b.fold) <= max)
            return true;
    }
    return false;
}
function judgeHost(host) {
    host = host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    const shown = (0, node_url_1.domainToUnicode)(host) || host;
    if (under(host, OFFICIAL) || under(host, KNOWN_GOOD))
        return null;
    if (/(^|[.-])(discord\.(com|gg|gift)|discordapp\.com|steamcommunity\.com|steampowered\.com)([.-]|$)/.test(shown))
        return '진짜 주소를 앞에 붙여서 속이는 주소예요';
    const labels = shown.split('.'), own = HOSTING.find(h => shown.endsWith('.' + h));
    const n = labels.length, tld = labels[n - 1];
    const tail = own ? own.split('.').length : n > 2 && SECOND.has(labels[n - 2]) && tld.length === 2 ? 2 : 1;
    const name = labels[n - tail - 1] ?? '', risky = !own && RISKY.has(tld);
    if (!name)
        return null;
    const parts = name.split('-').filter(Boolean), whole = parts.join('');
    const bare = STRONG.flatMap(w => { const x = f(whole); return x.length > w.length + 4 ? [x.startsWith(w) ? whole.slice(w.length) : '', x.endsWith(w) ? whole.slice(0, whole.length - w.length) : ''] : []; }).filter(Boolean);
    const pieces = [...new Set([...parts, whole, ...bare])];
    const like = (b, max) => pieces.some(p => misspelled(p, b, max));
    if (like(DISCORD, 1))
        return '디스코드 주소를 흉내 냈어요';
    if (like(COMMUNITY, 3) || like(POWERED, 2))
        return '스팀 주소를 흉내 냈어요';
    if (pieces.some(p => p === COMMUNITY.raw || p === POWERED.raw))
        return '스팀이 쓰지 않는 주소예요';
    const x = f(whole), x2 = foldLatin(whole, true), strong = STRONG.filter(w => x.includes(w)), weak = WEAK.some(w => x.includes(w));
    if (x.includes(DISCORD.fold) || x2.includes(DISCORD.fold)) {
        if (!whole.normalize('NFKC').includes(DISCORD.raw))
            return '디스코드 주소를 흉내 냈어요';
        if (whole === 'discordapp')
            return '디스코드가 쓰지 않는 주소예요';
        if (strong.length)
            return '디스코드 이름과 미끼 말(니트로, 선물, 로그인 등)을 같이 쓴 주소예요';
        if (risky && (weak || x.length <= DISCORD.raw.length + 2))
            return '디스코드 이름을 쓴 수상한 주소예요';
        return null;
    }
    if (x.includes(STEAM) || x2.includes(STEAM)) {
        if (!x.includes(STEAM) && (strong.length || weak))
            return '스팀 주소를 흉내 냈어요';
        if (strong.length)
            return '스팀 이름과 미끼 말(선물, 무료, 로그인 등)을 같이 쓴 주소예요';
        if (risky && weak && parts.some(p => f(p) === STEAM))
            return '스팀 이름을 쓴 수상한 주소예요';
        return null;
    }
    if (strong.includes(NITRO) && (strong.length > 1 || (risky && weak)))
        return '무료 니트로를 내세운 주소예요';
    return null;
}
const URL_RE = /https?:[\\/]+[^\s<>"'`)\]]+/gi;
const BARE_RE = /(?<![@\w.\-/])((?:[a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u052f-]{1,63}\.)+[a-z]{2,24})(?![\w-])((?:\/[^\s<>"'`)\]]*)?)/giu;
const MASKED_RE = /\[([^\]\n]{1,300})\]\(\s*<?(https?:[\\/]+[^\s<>)]+)>?[^)]*\)/gi;
const parse = (u) => { try {
    return new URL(u.replace(/^(https?:)[\\/]+/i, '$1//'));
}
catch {
    return null;
} };
const isInvite = (host, p) => /^(www\.)?discord\.gg$/.test(host) || (/(^|\.)discord(app)?\.com$/.test(host) && /^\/invite\//.test(p));
function detectPhish(content, o = {}) {
    if (!content.includes('.'))
        return null;
    const text = content.replace(/[\u200b-\u200f\u2060-\u2064\ufeff\u00ad]/g, '').slice(0, 6000), allowed = o.allowed ?? [], blocked = o.blocked ?? [];
    const links = [];
    for (const m of text.match(URL_RE)?.slice(0, 30) ?? []) {
        const u = parse(m);
        if (u?.hostname)
            links.push({ host: u.hostname, path: u.pathname, user: decodeURIComponentSafe(u.username) });
    }
    for (const m of [...text.replace(URL_RE, ' ').matchAll(BARE_RE)].slice(0, 30)) {
        const u = parse('https://' + m[1] + m[2]);
        if (u?.hostname)
            links.push({ host: u.hostname, path: u.pathname, user: '' });
    }
    if (!links.length)
        return null;
    const free = (h) => under(h, allowed);
    for (const [, label, target] of text.matchAll(MASKED_RE)) {
        const to = parse(target)?.hostname;
        if (!to || free(to) || under(to, OFFICIAL))
            continue;
        const shown = [...label.matchAll(BARE_RE)].map(x => x[1].toLowerCase()).concat((label.match(URL_RE) ?? []).map(x => parse(x)?.hostname ?? ''));
        if (shown.some(h => under(h, OFFICIAL)))
            return { kind: 'domain', domain: to, why: '보이는 주소와 실제로 열리는 주소가 달라요' };
    }
    for (const { host, user } of links) {
        if (free(host))
            continue;
        const domain = (0, node_url_1.domainToUnicode)(host) || host;
        if (under(host, blocked))
            return { kind: 'domain', domain, why: '서버에서 막기로 한 주소예요' };
        if (user && !under(host, OFFICIAL) && OFFICIAL.some(d => user.toLowerCase().includes(d)))
            return { kind: 'domain', domain, why: '진짜 주소를 앞에 붙여서 속이는 주소예요' };
        const why = judgeHost(host);
        if (why)
            return { kind: 'domain', domain, why };
    }
    if (o.nitroText !== false) {
        const t = f(text).replace(/\s+/g, ' '), nitro = `(${NITRO}|니트로)`, bait = `(무료|공짜|나눔|${f('free')}|${f('giveaway')})`;
        if (new RegExp(`${nitro}.{0,15}${bait}|${bait}.{0,15}${nitro}`).test(t)) {
            const odd = links.find(l => !free(l.host) && (isInvite(l.host, l.path) || !(under(l.host, OFFICIAL) || under(l.host, EVERYDAY) || under(l.host, KNOWN_GOOD))));
            if (odd)
                return { kind: 'text', domain: (0, node_url_1.domainToUnicode)(odd.host) || odd.host, why: '무료 니트로라고 속이는 글이에요' };
        }
    }
    return null;
}
function decodeURIComponentSafe(s) { try {
    return decodeURIComponent(s);
}
catch {
    return s;
} }
exports.store = (0, kit_1.featureStore)('phish', {
    enabled: kit_1.F.toggle(false, '피싱 차단 사용', { slash: '사용' }),
    action: kit_1.F.select('delete', shared_1.ACTION_NAMES, '올린 사람 처리', { slash: '처리', hint: '메시지는 어느 쪽이든 지워요' }),
    minutes: kit_1.F.int(60, 1, 40320, '타임아웃 시간', { slash: '시간', unit: '분' }),
    nitroText: kit_1.F.toggle(true, '무료 니트로 글도 막기', { slash: '니트로글', hint: '수상한 링크가 함께 있을 때만 지워요' }),
    staffToo: kit_1.F.toggle(true, '관리진이 올린 피싱 주소도 지우기', { hint: '관리진 계정이 해킹됐을 때를 위해서예요. 제재는 하지 않아요' }),
    ignored: kit_1.F.channels('검사하지 않을 채널'),
    allowed: kit_1.F.words(50, 100, '괜찮은 주소', { ph: 'example.com', norm: moderation_1.normalizeDomain, hint: '여기 적은 주소는 지우지 않아요' }),
    blocked: kit_1.F.words(100, 100, '꼭 막을 주소', { ph: 'bad-site.com', norm: moderation_1.normalizeDomain }),
}, () => ({}), { check: (n, guild, b) => n.enabled && !b.enabled ? (0, shared_1.readyAlerts)(guild) : undefined });
const contentOf = (m) => [m.content, ...(m.messageSnapshots?.map?.((s) => s.content) ?? [])].filter(Boolean).join('\n');
exports.contentOf = contentOf;
const lastAlert = new Map();
function check(m) {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system)
        return undefined;
    const s = exports.store.settings(m.guild.id);
    if (!s.enabled)
        return undefined;
    if (s.ignored.includes(m.channelId) || s.ignored.includes(m.channel?.parentId))
        return undefined;
    const hit = detectPhish((0, exports.contentOf)(m), s);
    if (!hit)
        return undefined;
    const staff = (0, shared_1.isTrusted)(m.member);
    if (staff && (!s.staffToo || hit.kind === 'text'))
        return undefined;
    if ((0, practiceState_1.practising)(m.guild.id, true)) {
        (0, practiceState_1.note)(m, hit.why, `글 지움${!staff && s.action !== 'delete' ? ` · ${shared_1.ACTION_NAMES[s.action]}` : ''}`);
        return undefined;
    }
    (0, serverLog_1.quietDelete)(m.id);
    return handle(m, m.guild, hit, staff).then(() => true);
}
async function handle(m, guild, hit, staff) {
    const s = exports.store.settings(guild.id), gone = await m.delete().then(() => true, e => e?.code === 10008);
    const member = m.member ?? await guild.members.fetch(m.author.id).catch(() => null);
    const r = !staff && member ? await (0, shared_1.autoPunish)(member, s.action, s.minutes, `피싱 링크: ${hit.domain}`) : {};
    if (gone)
        void (0, shared_1.flash)(m.channel, `⚠️ <@${m.author.id}> 님의 메시지에 피싱으로 보이는 주소가 있어서 지웠어요. 링크를 눌렀다면 비밀번호를 바꿔 주세요.`, m.author.id);
    const key = `${guild.id}:${m.author.id}`, now = Date.now();
    if ((lastAlert.get(key) ?? 0) > now - 60000 && !r.done)
        return;
    lastAlert.set(key, now);
    if (lastAlert.size > 500)
        for (const [k, at] of lastAlert)
            if (at < now - 60000)
                lastAlert.delete(k);
    const did = [gone ? '메시지를 지웠어요' : '메시지를 지우지 못했어요(메시지 관리 권한 필요)', r.done && `${r.done}했어요`, r.problem && `제재는 하지 못했어요: ${r.problem}`, staff && '관리진이라서 제재하지 않았어요. 계정이 해킹됐는지 확인해 주세요'].filter(Boolean).join('\n• ');
    const name = member?.displayName ?? m.author.username;
    (0, shared_1.record)(guild, 'phish', `${hit.domain}: ${hit.why}${r.done ? ` (${r.done})` : ''}`, { id: m.author.id, name });
    const ok = `phish:ok:${hit.domain}`;
    await (0, shared_1.sendAlert)(guild, (0, kit_1.card)('alarm', '🎣 피싱으로 보이는 메시지를 지웠어요', `<@${m.author.id}> 님이 <#${m.channelId}>에 올렸어요.\n${(0, shared_1.defang)((0, exports.contentOf)(m))}\n• ${did}`, [['수상한 주소', '`' + hit.domain.replace(/\./g, '[.]') + '`', true], ['이유', hit.why, true]]), [(0, kit_1.row)(...(staff || r.done ? [] : [(0, kit_1.btn)(`phish:to:${m.author.id}`, `${(0, kit_1.minutesLabel)(s.minutes)} 타임아웃`, 'red'), (0, kit_1.btn)(`phish:kick:${m.author.id}`, '추방', 'red')]), ...(ok.length <= 100 ? [(0, kit_1.btn)(ok, '이 주소는 괜찮아요')] : []))].filter(x => x.components.length));
}
const allow = (guildId, domain) => { const d = (0, moderation_1.normalizeDomain)(domain), a = exports.store.settings(guildId).allowed; if (a.includes(d))
    throw new Error('이미 괜찮은 주소로 등록했어요.'); if (a.length >= 50)
    throw new Error('괜찮은 주소는 50개까지 넣을 수 있어요.'); exports.store.patch(guildId, { allowed: [...a, d], blocked: exports.store.settings(guildId).blocked.filter(x => x !== d) }); return d; };
exports.phish = {
    id: 'phish', store: exports.store,
    on: { messageCreate: check, messageUpdate: (o, n) => n.content && o?.content !== n.content ? check(n) : undefined },
    interact: (i, [what, arg]) => (0, kit_1.answer)(i, async () => {
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'safety');
        const guild = i.guild;
        if (what === 'ok')
            return `✅ ${allow(guild.id, arg)} 주소는 이제 지우지 않을게요.`;
        const m = await guild.members.fetch(arg).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); });
        const a = (0, kit_1.actorOf)(i);
        (0, opsShared_1.needPerm)(a, what === 'kick' ? discord_js_1.PermissionFlagsBits.KickMembers : discord_js_1.PermissionFlagsBits.ModerateMembers, what === 'kick' ? '멤버 추방' : '멤버 타임아웃', what === 'kick' ? ['kickban'] : ['safety', 'members']);
        (0, opsShared_1.checkAbove)(a, m);
        const r = await (0, shared_1.autoPunish)(m, what === 'kick' ? 'kick' : 'timeout', exports.store.settings(guild.id).minutes, '피싱 링크', { by: i.user });
        if (r.problem)
            throw new Error(r.problem);
        return `${m.displayName} 님을 ${r.done}했어요.`;
    }),
    actions: {
        test: c => {
            const text = String(c.b.text ?? '').trim();
            if (!text)
                throw new Error('검사할 주소나 글을 적어 주세요.');
            const hit = detectPhish(text, exports.store.settings(c.guild.id));
            return { title: '검사 결과', show: [hit ? { kind: 'note', tone: 'warn', title: '피싱으로 보여서 지워요', text: `${hit.domain}\n${hit.why}` } : { kind: 'note', tone: 'ok', title: '그대로 둬요', text: '피싱으로 보이는 주소나 글이 없어요.' }] };
        },
        allow: c => { allow(c.guild.id, String(c.b.domain ?? '')); },
    },
    sections: c => {
        const s = exports.store.settings(c.guild.id), log = (0, shared_1.recordsOf)(c.guild.id, 'phish').slice(0, 15);
        return [
            { kind: 'intro', on: s.enabled, text: '디스코드나 스팀을 흉내 낸 주소, 무료 니트로라고 속이는 글이 올라오면 바로 지우고 관리진에게 알려요. 올린 뒤에 고쳐 쓴 글도 봐요.', commands: ['/보안 피싱'], warn: (0, kit_1.missingPerms)(c.guild, 'ManageMessages', ...(s.action === 'timeout' ? ['ModerateMembers'] : s.action === 'kick' ? ['KickMembers'] : s.action === 'ban' ? ['BanMembers'] : [])) },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'phish.save' }),
            { kind: 'form', title: '주소 검사해 보기', note: '메시지에 올리지 않고 지금 설정으로 어떻게 처리하는지 봐요.', action: 'phish.test', button: '검사하기', fields: [{ key: 'text', t: 'area', label: '주소나 글', value: '', max: 2000, ph: 'https://dlscord.com/nitro' }] },
            { kind: 'list', title: '최근에 지운 메시지', empty: '아직 지운 메시지가 없어요.', items: log.map(r => ({ title: r.name ?? '알 수 없음', sub: (0, kit_1.kstText)(r.at), text: r.text })) },
        ];
    },
};
