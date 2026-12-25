const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P, DAY, Collection, ChannelType } = require('./도우미/가짜서버.cjs');
tempData('safety');
const { features } = load('features/index');
const admin = { id: '1', member: null };
const send = (g, uid, text, o = {}) => (g.guild.channels.cache.get(o.ch ?? 'c-chat')).message({ member: g.guild.members.cache.get(uid), content: text, ...o });
const run = (g, event, ...args) => Promise.resolve(features.dispatch('manager', event, args));
const act = (g, name, b, userId = '1') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level: 'admin', b });
const alerts = g => [...g.guild.channels.cache.values()].filter(c => c.name === '🛡️보안알림').flatMap(c => c.sent);

// ── 21 피싱 링크 차단 ──
const H = load('features/safety/phish');
test('피싱: 흉내 낸 주소를 찾아요', () => {
    const bad = [
        'https://dlscord.com/nitro', 'https://discrod.gift/abc', 'http://discorcl.gg/x', 'https://dicsord-nitro.com/gift', 'https://discord-nitro.ru', 'https://discordgift.site/a', 'https://disc0rd.com/login',
        'https://discord.com.gift-event.ru/x', 'https://discord.com-promo.xyz', 'https://free-nitro.com/claim', 'https://discord-gift.vercel.app/a', 'https://discord.com@evil.ru/a', 'https:/\\discord-app.ru/x',
        'https://steamcomunity.com/tradeoffer/new', 'https://stearncommunity.com/id/a', 'https://steamcommunlty.com/x', 'https://steamcommunity.ru/x', 'https://store.steampowerd.com/app', 'https://steam-gift.xyz/50',
        'https://disсord.com/x', 'https://xn--disord-krf.com/x', '[https://discord.com/nitro](https://nitro-claim.ru/a)', '[steamcommunity.com/gift/50](https://steamcoomunity.com/1)', '[discord.gift/abc](https://abc-site.com/x)', 'dlscord-gift.com 들어가 봐', 'https://ｄiscord-nitro.com',
    ];
    for (const t of bad) assert.ok(H.detectPhish(t), `잡아야 해요: ${t}`);
});
test('피싱: 평소에 쓰는 주소는 그대로 둬요', () => {
    const ok = [
        'https://discord.com/channels/1/2', 'https://discord.gg/abcd', 'https://discord.gift/abcdef', 'https://cdn.discordapp.com/attachments/1/2/a.png', 'https://media.discordapp.net/a', 'https://support.discord.com/hc', 'https://canary.discord.com/x', 'https://discordstatus.com',
        'https://discord.js.org/docs', 'https://discordjs.guide/', 'discord.py 배우는 중', 'discord.js 쓰는 법', 'https://discords.com/bots', 'https://top.gg/bot/1', 'https://disboard.org/', 'https://koreanbots.dev/', 'https://discordservers.com', 'https://discordbotlist.com', 'https://discord.fandom.com/wiki', 'https://discardedcards.com', 'https://discard.email',
        'https://store.steampowered.com/app/730', 'https://steamcommunity.com/id/a', 'https://steamdb.info', 'https://www.steamgifts.com', 'https://s.team/p/abc', 'https://steampunk.shop/x', 'https://livestream.com/a', 'https://steamdeck.com',
        'https://youtube.com/watch?v=discord', 'https://youtu.be/nitro', 'https://github.com/discord/discord-api-docs', 'https://namu.wiki/w/디스코드', 'https://naver.com', 'https://nitrotype.com', '[내 블로그](https://blog.naver.com/a)', '[디스코드](https://discord.com)', '안녕하세요. 오늘 뭐 해요?', '3.5점이에요', 'a.b.c', 'https://', 'https://%zz', '...',
        '무료 니트로 준대', '니트로 무료로 받는 법 https://www.youtube.com/watch?v=1', 'nitro free https://tenor.com/view/nitro-gif-1', '니트로 샀어 https://discord.com/nitro', '무료 나눔해요 https://discord.gg/abc',
    ];
    for (const t of ok) assert.equal(H.detectPhish(t), null, `그대로 둬야 해요: ${t}`);
});
test('피싱: 무료 니트로 글은 수상한 링크가 있을 때만 잡아요', () => {
    for (const t of ['무료 니트로 받아가세요 https://abc-party.com/x', 'Free Discord Nitro for 3 months! https://dsc-party.info', '니트로 무료 나눔 discord.gg/scam', 'FREE  N1TRO @everyone https://bit.ly/xx']) assert.equal(H.detectPhish(t)?.kind, 'text', t);
    assert.equal(H.detectPhish('무료 니트로 https://abc-party.com/x', { nitroText: false }), null);
});
test('피싱: 허용·차단 주소를 직접 정해요', () => {
    assert.equal(H.detectPhish('https://dlscord.com', { allowed: ['dlscord.com'] }), null);
    assert.ok(H.detectPhish('https://sub.bad-site.com/a', { blocked: ['bad-site.com'] }));
    assert.equal(H.detectPhish('https://notbad-site.com/a', { blocked: ['bad-site.com'] }), null, '끝만 같은 다른 주소는 아니에요');
});
test('피싱: 꺼져 있으면 두고, 켜면 지우고 관리진에게 알려요', async () => {
    const g = fakeGuild('900000000000000021'); g.guild.member('10001', { username: '낚인사람' });
    const m = send(g, '10001', 'https://dlscord.com/nitro');
    assert.equal(features.dispatch('manager', 'messageCreate', [m]), undefined); assert.equal(g.of('delete').length, 0, '처음에는 꺼져 있어요');
    const r = await act(g, 'phish.save', { enabled: true }); assert.match(r.notes.join(), /보안알림/);
    g.clear(); const { isQuietDeleted } = load('services/serverLog');
    const done = run(g, 'messageCreate', m); assert.ok(isQuietDeleted(m.id), '자동 관리가 같은 메시지로 경고하지 않게 바로 표시해요');
    assert.equal(await done, true); assert.equal(g.of('delete').length, 1); assert.equal(g.of('timeout').length, 0, '기본은 지우기만 해요');
    assert.equal(alerts(g).length, 1); const a = textOf(alerts(g)[0]); assert.match(a, /dlscord/); assert.doesNotMatch(a, /https:\/\/dlscord\.com/, '알림에서 눌러지지 않게 바꿔 써요');
    await run(g, 'messageCreate', send(g, '10001', 'https://dlscord.com/nitro')); assert.equal(alerts(g).length, 1, '같은 사람 알림은 1분에 한 번이에요'); assert.equal(g.of('delete').length, 2);
    // 나중에 고쳐 쓴 글도 봐요
    const e = send(g, '10001', 'https://steamcomunity.com/a'); await run(g, 'messageUpdate', { ...e, content: '안녕' }, e); assert.equal(g.of('delete').length, 3);
    // 봇, 제외한 채널은 보지 않아요
    g.guild.member('10002', { bot: true }); await run(g, 'messageCreate', send(g, '10002', 'https://dlscord.com')); assert.equal(g.of('delete').length, 3);
    await act(g, 'phish.save', { ignored: ['c-game'] }); await run(g, 'messageCreate', send(g, '10001', 'https://dlscord.com', { ch: 'c-game' })); assert.equal(g.of('delete').length, 3);
});
test('피싱: 제재는 정한 대로 하고, 관리진은 지우기만 해요', async () => {
    const g = fakeGuild('900000000000000022'); g.guild.role('r-staff', '스태프', 10, P.ManageGuild | P.ManageMessages);
    g.guild.member('10011'); g.guild.member('10012', { roles: ['r-staff'] }); g.guild.member('10013');
    await act(g, 'phish.save', { enabled: true, action: 'timeout', minutes: 30 });
    await run(g, 'messageCreate', send(g, '10011', 'https://dlscord.com')); assert.deepEqual(g.of('timeout')[0].slice(1, 3), ['10011', 1800000]);
    await run(g, 'messageCreate', send(g, '10012', 'https://dlscord.com')); assert.equal(g.of('timeout').length, 1); assert.equal(g.of('delete').length, 2);
    await run(g, 'messageCreate', send(g, '10012', '무료 니트로 이벤트해요 https://discord.gg/ours')); assert.equal(g.of('delete').length, 2, '관리진의 이벤트 글은 지우지 않아요');
    await act(g, 'phish.save', { action: 'ban' }); await run(g, 'messageCreate', send(g, '10013', 'https://dlscord.com')); assert.equal(g.of('ban')[0][1], '10013');
    // 버튼: 이 주소는 괜찮아요
    const i = fakeInteraction(g.guild, g.guild.members.cache.get('10012'), { customId: 'phish:ok:dlscord.com', message: { edit: async () => {} } });
    await features.interact(i); assert.deepEqual(H.store.settings(g.guild.id).allowed, ['dlscord.com']);
    const no = fakeInteraction(g.guild, g.guild.members.cache.get('10011'), { customId: 'phish:ok:evil.ru', message: { edit: async () => {} } });
    await features.interact(no); assert.match(textOf(no.last()), /매니저 이상/); assert.deepEqual(H.store.settings(g.guild.id).allowed, ['dlscord.com']);
    const t = await act(g, 'phish.test', { text: 'https://discord-nitro.ru' }); assert.match(JSON.stringify(t), /피싱/);
});

// ── 22 해킹된 계정 멈추기 ──
const X = load('features/safety/hacked');
const file = (size = 1000, w = 10, h = 10) => new Collection([['f' + Math.random(), { size, width: w, height: h, contentType: 'image/png', name: Math.random() + '.png', url: 'https://cdn.discordapp.com/x.png' }]]);
test('해킹 계정: 여러 채널에 같은 글을 뿌리면 멈추고 모두 지워요', async () => {
    const g = fakeGuild('900000000000000031'); g.guild.channel('c-3', '셋'); g.guild.channel('c-4', '넷'); const u = g.guild.member('10021');
    const spam = ch => send(g, '10021', '지금 가입하면 5만원을 드려요 https://abc.com', { ch });
    for (const c of ['c-chat', 'c-game', 'c-3']) await run(g, 'messageCreate', spam(c)); assert.equal(g.of('timeout').length, 0, '처음에는 꺼져 있어요');
    await act(g, 'hacked.save', { enabled: true, dm: true }); g.clear();
    await run(g, 'messageCreate', spam('c-chat')); await run(g, 'messageCreate', spam('c-chat')); await run(g, 'messageCreate', spam('c-game')); assert.equal(g.of('delete').length, 0, '채널 수로 세요');
    const { isQuietDeleted } = load('services/serverLog'), last = spam('c-3'), done = run(g, 'messageCreate', last); assert.ok(isQuietDeleted(last.id)); await done;
    assert.equal(g.of('delete').length, 4, '먼저 올린 것까지 지워요'); assert.deepEqual(g.of('timeout')[0].slice(1, 3), ['10021', 86400000]);
    assert.match(textOf(u.user.dms[0]), /비밀번호/); assert.equal(alerts(g).length, 1); assert.match(textOf(alerts(g)[0]), /풀어주기/);
    await run(g, 'messageCreate', spam('c-4')); assert.equal(g.of('delete').length, 5, '멈춘 뒤에 늦게 온 것도 지워요'); assert.equal(alerts(g).length, 1);
    // 버튼으로 풀어 줘요
    await features.interact(fakeInteraction(g.guild, g.guild.members.cache.get('1'), { customId: 'hacked:free:10021', message: { edit: async () => {} } }));
    assert.equal(g.of('timeout').at(-1)[2], null);
});
test('해킹 계정: 같은 사진도 찾고, 짧은 인사나 시간이 지난 글, 관리진은 두어요', async () => {
    const g = fakeGuild('900000000000000032'); g.guild.channel('c-3', '셋'); g.guild.role('r-staff', '스태프', 10, P.ManageMessages);
    for (const id of ['10031', '10032', '10033', '10034']) g.guild.member(id); g.guild.member('10035', { roles: ['r-staff'] });
    await act(g, 'hacked.save', { enabled: true }); g.clear(); const chans = ['c-chat', 'c-game', 'c-3'];
    for (const ch of chans) await run(g, 'messageCreate', send(g, '10031', '안녕!', { ch })); assert.equal(g.of('delete').length, 0, '짧은 인사');
    for (const ch of chans) await run(g, 'messageCreate', send(g, '10035', '오늘 저녁 9시에 점검이 있어요', { ch })); assert.equal(g.of('delete').length, 0, '관리진');
    for (const ch of chans) await run(g, 'messageCreate', send(g, '10032', '', { ch, attachments: file() })); assert.equal(g.of('delete').length, 3, '파일 이름이 달라도 같은 사진이에요');
    for (const [n, ch] of chans.entries()) await run(g, 'messageCreate', send(g, '10033', '', { ch, attachments: file(1000 + n) })); assert.equal(g.of('delete').length, 3, '다른 사진');
    const old = Date.now; let t = old(); Date.now = () => t;
    try { for (const ch of chans) { await run(g, 'messageCreate', send(g, '10034', '같이 게임할 사람 구해요 지금요', { ch })); t += 40000; } } finally { Date.now = old; }
    assert.equal(g.of('delete').length, 3, '1분이 넘게 걸리면 세지 않아요');
});
test('해킹 계정: 관리자라서 타임아웃하지 못하면 알림에 적어요', async () => {
    const g = fakeGuild('900000000000000033'); g.guild.channel('c-3', '셋'); g.guild.role('r-adm', '관리자', 20, P.Administrator); g.guild.member('10041', { roles: ['r-adm'] });
    await act(g, 'hacked.save', { enabled: true, staffToo: true });
    for (const ch of ['c-chat', 'c-game', 'c-3']) await run(g, 'messageCreate', send(g, '10041', '무료로 코인 받아가세요 여러분', { ch }));
    assert.equal(g.of('delete').length, 3); assert.equal(g.of('timeout').length, 0); assert.match(textOf(alerts(g)[0]), /관리자 권한/);
});

// ── 23 관리자 사고 방지 ──
const { AuditLogEvent } = require('discord.js');
const Guard = load('features/safety/adminguard');
const audit = (g, action, executorId, name = '채널') => run(g, 'guildAuditLogEntryCreate', { action, executorId, targetId: String(Math.random()), target: { name }, changes: [] }, g.guild);
test('관리자 보호: 채널을 줄줄이 지우면 관리 권한이 있는 역할만 빼고 알려요', async () => {
    const g = fakeGuild('900000000000000041'); g.guild.role('r-adm', '부방장', 20, P.Administrator); g.guild.role('r-fan', '회원', 2); g.guild.role('r-high', '최고', 60, P.ManageChannels);
    const bad = g.guild.member('10051', { roles: ['r-adm', 'r-fan'], username: '부방장' }); const mod = g.guild.member('10052', { roles: ['r-adm'] });
    for (let n = 0; n < 5; n++) await audit(g, AuditLogEvent.ChannelDelete, '10051'); assert.equal(g.of('roleRemove').length, 0, '처음에는 꺼져 있어요');
    await act(g, 'adminguard.save', { enabled: true }); g.clear();
    await audit(g, AuditLogEvent.ChannelDelete, '10051', '공지'); await audit(g, AuditLogEvent.RoleDelete, '10051'); await audit(g, AuditLogEvent.ChannelCreate, '10051'); assert.equal(g.of('roleRemove').length, 0);
    await audit(g, AuditLogEvent.ChannelDelete, '10051', '일반');
    assert.deepEqual(g.of('roleRemove').map(x => x[2]), ['r-adm']); assert.ok(bad.roles.cache.has('r-fan'));
    assert.equal(alerts(g).length, 1); assert.match(textOf(alerts(g)[0]), /부방장[\s\S]*3번/); const owner = g.guild.members.cache.get('1'); assert.equal(owner.user.dms.length, 1);
    await audit(g, AuditLogEvent.ChannelDelete, '10051'); assert.equal(alerts(g).length, 1, '알림은 한 번만');
    const id = Guard.store.get(g.guild.id).cases[0].id, press = async (m, what) => { const i = fakeInteraction(g.guild, m, { customId: `adminguard:${what}:${id}`, message: { edit: async () => {} } }); await features.interact(i); return textOf(i.last()); };
    g.guild.role('r-adm2', '관리자2', 21, P.Administrator); bad.roles.cache.set('r-adm2', g.guild.roles.cache.get('r-adm2'));
    assert.match(await press(bad, 'back'), /본인/); g.guild.member('10053'); assert.match(await press(g.guild.members.cache.get('10053'), 'back'), /어드민/);
    assert.match(await press(mod, 'back'), /돌려줬어요/); assert.ok(bad.roles.cache.has('r-adm')); assert.match(await press(mod, 'back'), /이미/);
});
test('관리자 보호: 차단·추방을 세고, 주인·우리 봇·믿는 역할·느린 삭제는 두어요', async () => {
    const g = fakeGuild('900000000000000042'); g.guild.role('r-ban', '경찰', 10, P.BanMembers | P.KickMembers); g.guild.role('r-trust', '믿음', 11, P.ManageChannels);
    g.guild.member('10061', { roles: ['r-ban'] }); g.guild.member('10062', { roles: ['r-trust'] }); g.guild.member('10063', { roles: ['r-trust'] });
    await act(g, 'adminguard.save', { enabled: true, trusted: ['r-trust'] }); g.clear();
    for (const who of ['1', '2', '10062']) for (let n = 0; n < 10; n++) await audit(g, AuditLogEvent.ChannelDelete, who); assert.equal(g.of('roleRemove').length, 0);
    for (let n = 0; n < 4; n++) await audit(g, AuditLogEvent.MemberBanAdd, '10061'); assert.equal(g.of('roleRemove').length, 0); await audit(g, AuditLogEvent.MemberKick, '10061'); assert.equal(g.of('roleRemove').length, 1);
    await act(g, 'adminguard.save', { trusted: [] }); const old = Date.now; let t = old(); Date.now = () => t;
    try { for (let n = 0; n < 5; n++) { await audit(g, AuditLogEvent.ChannelDelete, '10063'); t += 40000; } } finally { Date.now = old; } assert.equal(g.of('roleRemove').length, 1);
});
test('관리자 보호: 봇은 봇 역할의 권한을 줄이고, 더 높은 사람은 막지 못한다고 알려요', async () => {
    const g = fakeGuild('900000000000000043'); g.guild.role('r-app', '남의봇', 30, P.Administrator | P.SendMessages, { managed: true }); g.guild.role('r-high', '최고', 60, P.Administrator);
    g.guild.member('10071', { bot: true, roles: ['r-app'], username: '남의봇' }); g.guild.member('10072', { roles: ['r-high'] });
    await act(g, 'adminguard.save', { enabled: true, deletes: 2 }); g.clear();
    await audit(g, AuditLogEvent.ChannelDelete, '10071'); await audit(g, AuditLogEvent.ChannelDelete, '10071');
    assert.equal(g.guild.roles.cache.get('r-app').permissions.bitfield, P.SendMessages); await act(g, 'adminguard.back', { id: Guard.store.get(g.guild.id).cases[0].id }); assert.equal(g.guild.roles.cache.get('r-app').permissions.bitfield, P.Administrator | P.SendMessages);
    await audit(g, AuditLogEvent.ChannelDelete, '10072'); await audit(g, AuditLogEvent.ChannelDelete, '10072'); assert.match(textOf(alerts(g).at(-1)), /봇 역할보다 높/);
});

// ── 24 수상한 이름 잡기 ──
const Imp = load('features/safety/impersonate');
test('사칭: 꾸밈 글자, 직함, 비슷하게 생긴 글자를 빼고 이름을 비교해요', () => {
    for (const [a, b] of [['민준', '민준'], ['민준.', '민준'], ['『민준』✨', '민준'], ['민 준', '민준'], ['[관리자] 민준', '민준'], ['민준 공식', '민준'], ['관리자민준', '민준'], ['민준', '민준ㅣ관리자'], ['Minjun', 'minjun'], ['mïnjun', 'minjun'], ['m1njun', 'minjun'], ['rninjun', 'minjun'], ['minjun_', 'minjun'], ['minjuunn', 'minjun'], ['мinjun', 'minjun'], ['Admin | minjun', 'minjun'], ['만준봇 공식', '만준봇'], ['Discord Support', 'Discord']]) assert.ok(Imp.sameName(a, b), `같게 봐야 해요: ${a} / ${b}`);
    for (const [a, b] of [['민준이 친구', '민준'], ['김민준', '민준'], ['민지', '민준'], ['minjung', 'minjun'], ['min', 'minjun'], ['modern', 'ern'], ['준', '준'], ['✨✨', '✨✨'], ['관리자', '운영자'], ['', '']]) assert.ok(!Imp.sameName(a, b), `다르게 봐야 해요: ${a} / ${b}`);
    for (const t of ['관리자', '[운영진]', 'Admin', '서버 관리자', 'STAFF ✅', '공식 관리자']) assert.ok(Imp.titleOnly(t), t);
    for (const t of ['민준', '관리자 싫어', 'modern', '매니저님 팬', '✨']) assert.ok(!Imp.titleOnly(t), t);
});
test('사칭: 새로 들어오거나 이름을 바꾸면 찾아서 한 번만 알려요', async () => {
    const g = fakeGuild('900000000000000051'); g.guild.role('r-adm', '어드민', 20, P.Administrator); g.guild.member('10081', { roles: ['r-adm'], username: 'minjun', globalName: '민준' });
    const bad = g.guild.member('10082', { globalName: '민준.' }); await run(g, 'guildMemberAdd', bad); assert.equal(alerts(g).length, 0, '처음에는 꺼져 있어요');
    await act(g, 'impersonate.save', { enabled: true }); g.clear();
    await run(g, 'guildMemberAdd', bad); assert.equal(alerts(g).length, 1); assert.match(textOf(alerts(g)[0]), /민준/); assert.equal(g.of('nick').length, 0, '이름은 그대로 두고 알리기만 해요');
    await run(g, 'guildMemberAdd', bad); assert.equal(alerts(g).length, 1, '같은 이름은 한 번만');
    const late = g.guild.member('10083', { globalName: '착한사람' }); await run(g, 'guildMemberAdd', late); assert.equal(alerts(g).length, 1);
    late.nickname = '관리자 민준'; await run(g, 'guildMemberUpdate', { displayName: '착한사람' }, late); assert.equal(alerts(g).length, 2);
    await run(g, 'guildMemberUpdate', { displayName: late.displayName }, late); assert.equal(alerts(g).length, 2, '이름이 그대로면 보지 않아요');
    const third = g.guild.member('10084', { globalName: '평범' }); third.user.globalName = 'Minjun'; await run(g, 'userUpdate', { globalName: '평범', username: third.user.username }, third.user); assert.equal(alerts(g).length, 3);
    // 관리진과 봇은 보지 않아요
    g.guild.member('10085', { roles: ['r-adm'], globalName: '민준' }); await run(g, 'guildMemberAdd', g.guild.members.cache.get('10085')); await run(g, 'guildMemberAdd', g.guild.member('10086', { bot: true, username: '민준' })); assert.equal(alerts(g).length, 3);
    // 봇 이름과 직접 적은 이름, 직함만 쓴 이름
    await act(g, 'impersonate.save', { names: ['서준'] });
    for (const [id, n] of [['10087', '만준봇'], ['10088', '서준'], ['10089', '운영자']]) await run(g, 'guildMemberAdd', g.guild.member(id, { globalName: n })); assert.equal(alerts(g).length, 6);
    await run(g, 'guildMemberAdd', g.guild.member('10090', { globalName: '디스코드 공식' })); assert.equal(alerts(g).length, 6, '이름 목록을 바꾸면 처음 목록은 쓰지 않아요');
});
test('사칭: 버튼으로 이름을 바꾸고, 괜찮다고 하면 기억하고, 지금 있는 멤버도 확인해요', async () => {
    const g = fakeGuild('900000000000000052'); g.guild.role('r-adm', '어드민', 20, P.Administrator); g.guild.member('10101', { roles: ['r-adm'], globalName: '민준' });
    const a = g.guild.member('10102', { globalName: '민준' }), b = g.guild.member('10103', { globalName: '민준!' }), plain = g.guild.member('10104');
    await act(g, 'impersonate.save', { enabled: true }); g.clear();
    const r = await act(g, 'impersonate.scan', {}); assert.match(JSON.stringify(r.show), /민준!/); assert.equal(alerts(g).length, 0, '지금 확인하기는 화면에만 보여 줘요');
    const press = async (m, id) => { const i = fakeInteraction(g.guild, m, { customId: id }); await features.interact(i); return textOf(i.last()); }, owner = g.guild.members.cache.get('1');
    assert.match(await press(plain, 'impersonate:name:10102'), /매니저/); assert.equal(a.nickname, null);
    assert.match(await press(owner, 'impersonate:name:10102'), /바꿨어요/); assert.equal(a.nickname, '이름 확인 필요');
    assert.match(await press(owner, 'impersonate:ok:10103'), /괜찮은/); await run(g, 'guildMemberAdd', b); assert.equal(alerts(g).length, 0); assert.doesNotMatch(JSON.stringify((await act(g, 'impersonate.scan', {})).show), /민준!/);
    b.nickname = '민준 관리자'; await run(g, 'guildMemberUpdate', { displayName: '민준!' }, b); assert.equal(alerts(g).length, 0, '같은 이름에 꾸밈만 바뀐 것은 이미 괜찮다고 했어요');
    // 저절로 바꾸기를 켜면
    await act(g, 'impersonate.save', { rename: true, renameTo: '이름을 바꿔 주세요' }); const c = g.guild.member('10105', { globalName: '민준' }); await run(g, 'guildMemberAdd', c); assert.equal(c.nickname, '이름을 바꿔 주세요'); assert.match(textOf(alerts(g)[0]), /바꿨어요/);
});

// ── 느린 모드를 같이 쓰기 + 25 야간 모드 ──
const Slow = load('features/slowmode'), Night = load('features/safety/night');
/** 2026년 12월 어느 날의 한국 시각 */
const at = (h, m = 0, day = 24) => Date.UTC(2026, 11, day, h - 9, m);
const clock = async (t, fn) => { const old = Date.now; Date.now = () => t; try { return await fn(); } finally { Date.now = old; } };
test('느린 모드: 여러 기능이 걸어도 가장 센 값을 쓰고, 다 풀리면 원래 값으로 돌려요', async () => {
    const g = fakeGuild('900000000000000061'), a = g.guild.channel('c-a', 'a', { slow: 5 }), b = g.guild.channel('c-b', 'b', { slow: 20 });
    await Slow.hold(a, 'night', 10); assert.equal(a.rateLimitPerUser, 10); await Slow.hold(a, 'auto', 30); assert.equal(a.rateLimitPerUser, 30);
    await Slow.release(a, 'auto'); assert.equal(a.rateLimitPerUser, 10); await Slow.release(a, 'night'); assert.equal(a.rateLimitPerUser, 5); g.clear();
    await Slow.hold(b, 'night', 10); assert.equal(b.rateLimitPerUser, 20, '원래 값이 더 세면 그대로'); await Slow.release(b, 'night'); assert.equal(g.of('slow').length, 0);
    // 그사이 관리진이 직접 바꾸면 그 값을 따라요
    await Slow.hold(a, 'night', 10); a.rateLimitPerUser = 3; await Slow.release(a, 'night'); assert.equal(a.rateLimitPerUser, 3);
    await Slow.hold(a, 'night', 10); a.rateLimitPerUser = 2; await Slow.hold(a, 'auto', 5); assert.equal(a.rateLimitPerUser, 5); await Slow.release(a, 'auto'); assert.equal(a.rateLimitPerUser, 2);
    const no = g.guild.channel('c-n', 'n', { fail: true }); await assert.rejects(Slow.hold(no, 'night', 10)); await Slow.release(no, 'night'); assert.equal(no.rateLimitPerUser, 0);
});
test('야간 모드: 정한 시각에 켜고, 그동안 링크와 멘션 도배를 지우고, 아침에 되돌려요', async () => {
    const g = fakeGuild('900000000000000062'), ch = g.guild.channels.cache.get('c-chat'), game = g.guild.channel('c-slow', '느린방', { slow: 15 }); g.guild.channel('v-1', '음성', { type: ChannelType.GuildVoice });
    g.guild.role('r-staff', '스태프', 10, P.ManageMessages); g.guild.member('10111'); g.guild.member('10112', { roles: ['r-staff'] });
    const link = (uid, t = 'https://naver.com') => run(g, 'messageCreate', send(g, uid, t));
    await clock(at(21), () => act(g, 'night.save', { enabled: true, start: '01:00', end: '08:00', slow: 10, notice: 'c-game' })); g.clear();
    await features.tick(g.client, at(0, 59, 25)); assert.equal(g.of('slow').length, 0); await link('10111'); assert.equal(g.of('delete').length, 0);
    await features.tick(g.client, at(1, 0, 25)); assert.equal(ch.rateLimitPerUser, 10); assert.equal(game.rateLimitPerUser, 15); assert.match(textOf(g.guild.channels.cache.get('c-game').sent[0]), /야간 모드/); const n = g.of('slow').length;
    await features.tick(g.client, at(3, 0, 25)); assert.equal(g.of('slow').length, n, '이미 켰으면 또 하지 않아요');
    await link('10111'); assert.equal(g.of('delete').length, 1); await link('10111', '놀러 와 discord.gg/abc'); assert.equal(g.of('delete').length, 2); await link('10112'); assert.equal(g.of('delete').length, 2, '관리진은 괜찮아요'); await link('10111', '잘 자'); assert.equal(g.of('delete').length, 2);
    await run(g, 'messageCreate', send(g, '10111', '', { attachments: file() })); assert.equal(g.of('delete').length, 2, '사진은 처음에는 막지 않아요');
    await run(g, 'messageCreate', send(g, '10111', '얘들아', { mentions: { users: new Collection(['a', 'b', 'c'].map(x => [x, { id: x }])) } })); assert.equal(g.of('delete').length, 3);
    await features.tick(g.client, at(8, 0, 25)); assert.equal(ch.rateLimitPerUser, 0); assert.equal(game.rateLimitPerUser, 15); await link('10111'); assert.equal(g.of('delete').length, 3);
});
test('야간 모드: 지금 켜고 끄기, 설정을 바꾸면 바로 따라가기', async () => {
    const g = fakeGuild('900000000000000063'), ch = g.guild.channels.cache.get('c-chat'), other = g.guild.channels.cache.get('c-game');
    await assert.rejects(act(g, 'night.save', { start: '08:00', end: '08:00' }), /같아요/);
    await clock(at(22), () => act(g, 'night.now', { on: true })); assert.equal(ch.rateLimitPerUser, 10); await features.tick(g.client, at(23)); assert.equal(ch.rateLimitPerUser, 10);
    await clock(at(23, 5), () => act(g, 'night.save', { slow: 30, channels: ['c-chat'] })); assert.equal(ch.rateLimitPerUser, 30); assert.equal(other.rateLimitPerUser, 0);
    await features.tick(g.client, at(8, 1, 25)); assert.equal(ch.rateLimitPerUser, 0, '직접 켠 것도 아침에는 꺼져요');
    // 밤에 끄면 다음 시작 시각까지 꺼져 있어요
    await clock(at(2, 0, 26), () => act(g, 'night.save', { enabled: true })); assert.equal(ch.rateLimitPerUser, 30); await clock(at(2, 5, 26), () => act(g, 'night.now', { on: false })); assert.equal(ch.rateLimitPerUser, 0);
    await features.tick(g.client, at(3, 0, 26)); assert.equal(ch.rateLimitPerUser, 0); await features.tick(g.client, at(1, 0, 27)); assert.equal(ch.rateLimitPerUser, 30);
    await clock(at(2, 0, 27), () => act(g, 'night.save', { enabled: false })); assert.equal(ch.rateLimitPerUser, 0, '기능을 끄면 바로 풀어요');
});

// ── 알림과 기록, /보안 명령어 ──
test('/보안: 상태를 보여 주고, 옵션을 적으면 저장하고, 안 적으면 지금 설정을 보여 줘요', async () => {
    const g = fakeGuild('900000000000000071'), me = g.guild.members.cache.get('1'), cmd = features.commands['보안'];
    const use = async o => { const i = fakeInteraction(g.guild, me, { commandName: '보안', options: o }); await cmd.execute(i); return i.last(); };
    const st = await use({ _sub: '상태' }); for (const n of ['피싱 차단', '해킹 계정', '관리자 보호', '사칭 찾기', '야간 모드']) assert.match(textOf(st), new RegExp(`${n}[^\\n]*꺼짐`));
    assert.match(JSON.stringify(st.components.map(x => x.toJSON())), /guild=900000000000000071#security/);
    assert.match(textOf(await use({ _sub: '피싱', 사용: true, 처리: 'timeout', 시간: 30 })), /저장했어요[\s\S]*보안알림/); const s = H.store.settings(g.guild.id); assert.deepEqual([s.enabled, s.action, s.minutes], [true, 'timeout', 30]);
    assert.match(textOf(await use({ _sub: '상태' })), /피싱 차단[^\n]*켜짐/); assert.match(textOf(await use({ _sub: '해킹' })), /몇 개 채널에 올리면: \*\*3개/);
    assert.match(textOf(await use({ _sub: '야간', 시작: '25시' })), /23:30처럼/);
    assert.match(textOf(await use({ _sub: '야간', 지금: 'on' })), /야간 모드를 켰어요/); assert.equal(g.guild.channels.cache.get('c-chat').rateLimitPerUser, 10); assert.match(textOf(await use({ _sub: '야간', 지금: 'off' })), /껐어요/);
    assert.match(textOf(await use({ _sub: '알림', 채널: { id: 'c-game' } })), /<#c-game>/);
    assert.equal(cmd.data.toJSON().default_member_permissions, String(P.ManageGuild));
});
test('알림과 기록: 시험 알림을 보내고 모든 기록을 모아서 보여 줘요', async () => {
    const g = fakeGuild('900000000000000072'); g.guild.role('r-staff', '스태프', 10, P.ManageGuild);
    await assert.rejects(act(g, 'seclog.test', {}), /알림 채널/);
    await act(g, 'seclog.save', { channelId: 'c-game', pingRoleId: 'r-staff' }); await act(g, 'seclog.test', {}); const m = g.guild.channels.cache.get('c-game').sent[0]; assert.match(m.content, /r-staff/); assert.deepEqual(m.allowedMentions, { roles: ['r-staff'] });
    await act(g, 'phish.save', { enabled: true }); assert.equal(alerts(g).length, 0); g.guild.member('10121', { globalName: '낚인사람' }); await run(g, 'messageCreate', send(g, '10121', 'https://dlscord.com')); assert.equal(g.guild.channels.cache.get('c-game').sent.length, 2, '정한 채널에 올려요');
    const { sections } = await act(g, 'seclog.info', {}); assert.match(JSON.stringify(sections), /낚인사람[\s\S]*피싱 링크/);
});
