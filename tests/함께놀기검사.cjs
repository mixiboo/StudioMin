const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-play-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'PROFANITY', 'MAINTENANCE']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
const F = require('../dist/services/fun'), L = require('../dist/services/levels'), D = require('../dist/services/playData');
const P = require('../dist/services/playPets'), Bg = require('../dist/services/playBadges'), Bd = require('../dist/services/playBonds');
const M = require('../dist/services/playMissions'), A = require('../dist/services/playActivity'), C = require('../dist/services/playConfess'), K = require('../dist/services/playCard'), R = require('../dist/services/playRun');
const HOUR = 3_600_000, DAY = 86_400_000, T0 = Date.parse('2026-12-22T03:00:00Z'); // 화요일 한국 12시

test('펫: 입양, 먹이 값, 배부름, 놀기 간격, 자라기', () => {
    assert.throws(() => P.feedPet('g', 'u', 'u', 'basic', T0), /아직 펫이 없어요/);
    P.adoptPet('g', 'u', 'dog', ' 초코 ', T0);
    assert.throws(() => P.adoptPet('g', 'u', 'cat', '나비', T0), /이미 초코와/);
    assert.throws(() => P.adoptPet('g', 'x', '__proto__', '나비', T0), /골라/);
    assert.throws(() => P.feedPet('g', 'u', 'u', 'basic', T0), /모자라요/);
    F.addPoints('g', 'u', 1000, '테스트');
    const r = P.feedPet('g', 'u', 'u', 'basic', T0); assert.equal(r.exp, 160, '사료 30 × 첫날 2배 + 첫 돌봄 100'); assert.equal(r.bonus, 100); assert.equal(r.pet.full, 85); assert.equal(F.funUser('g', 'u').points, 970);
    P.feedPet('g', 'u', 'u', 'basic', T0);
    assert.throws(() => P.feedPet('g', 'u', 'u', 'basic', T0), /배가 불러요/); assert.equal(F.funUser('g', 'u').points, 940);
    assert.equal(P.petOf('g', 'u', T0 + 10 * HOUR).full, 80);
    assert.equal(P.petOf('g', 'u', T0 + 1000 * HOUR).full, 0);
    P.playWithPet('g', 'u', T0); assert.throws(() => P.playWithPet('g', 'u', T0 + 60_000), /2분 뒤에/); assert.equal(F.funUser('g', 'u').points, 950, '놀아 주면 포인트도 받아요');
    F.addPoints('g', 'v', 100, '테스트'); P.feedPet('g', 'v', 'u', 'basic', T0 + 24 * HOUR);
    assert.equal(F.funUser('g', 'v').points, 70); assert.equal(D.peekUser('g', 'v').helped, 1);
    assert.deepEqual([1, 3, 10, 20, 30, 40, 50].map(P.petStage), ['egg', 'baby', 'adult', 'legend', 'star', 'myth', 'cosmos']);
    assert.equal(P.petLevel(59).level, 1); assert.equal(P.petLevel(60).level, 2);
    assert.equal(P.petBoard('g', 10, T0)[0].name, '초코');
});

test('펫 성장: 첫날 2배, 하루 첫 돌봄, 활동 경험치 하루 한도', () => {
    const g = 'grow', u = 'u'; assert.equal(P.growByActivity(g, u, 'chat', T0), null, '펫이 없으면 아무 일도 없어요');
    P.adoptPet(g, u, 'cat', '나비', T0); let r = P.playWithPet(g, u, T0); assert.equal(r.exp, 180); assert.equal(r.doubled, true); assert.equal(r.pet.level, 3, '한 번 놀아 주면 알이 깨져요');
    const T1 = T0 + 2 * DAY; D.peekUser(g, u).pet.full = 100; D.peekUser(g, u).pet.at = T1; assert.equal(P.petOf(g, u, T1).firstCare, true); r = P.playWithPet(g, u, T1); assert.equal(r.exp, 140); assert.equal(r.doubled, false); assert.equal(P.petOf(g, u, T1).firstCare, false);
    assert.equal(P.playWithPet(g, u, T1 + 2 * HOUR).exp, 40);
    let sum = 0; for (let i = 0; i < 200; i++) sum += P.growByActivity(g, u, 'chat', T1)?.exp ?? 0; assert.equal(sum, P.ACTIVITY_CAP); assert.equal(P.growByActivity(g, u, 'voice', T1), null);
    assert.equal(P.growByActivity(g, u, 'checkin', T1).exp, 30, '출석은 한도와 상관없이 받아요'); assert.equal(P.growByActivity(g, u, 'win', T1 + DAY).exp, 15);
    F.addPoints(g, 'friend', 100, 't'); assert.equal(P.feedPet(g, 'friend', u, 'basic', T1 + 3 * DAY).bonus, 0, '친구가 준 밥은 첫 돌봄으로 세지 않아요'); assert.equal(P.petOf(g, u, T1 + 3 * DAY).firstCare, true);
});
test('펫 연결: 출석 소식, 채팅은 1분에 한 번, 펫 데려오기 버튼', () => {
    const { petInvite } = require('../dist/utils/petInvite'), g = 'link', u = 'u', now = Date.now(); assert.equal(petInvite(g, u)[0].toJSON().components[0].custom_id, 'pet:open:home');
    P.adoptPet(g, u, 'dog', '초코', now - 2 * DAY); assert.deepEqual(petInvite(g, u), []); F.checkin(g, u); assert.match(R.takeNews(g, u).join(' '), /초코도 경험치 \*\*\+30/);
    const m = { guildId: g, author: { id: u, bot: false } }, e0 = P.petOf(g, u).exp; R.handlePlayMessage(m, now); R.handlePlayMessage(m, now + 10_000); assert.equal(P.petOf(g, u).exp - e0, 2); R.handlePlayMessage(m, now + 61_000); assert.equal(P.petOf(g, u).exp - e0, 4);
});

test('주간 미션: 주마다 고정, 끝나면 한 번만 보상, 모두 끝내면 보너스', () => {
    const a = M.weekMissions('g', T0); assert.equal(a.length, 5); assert.deepEqual(M.weekMissions('g', T0 + DAY), a);
    assert.equal(new Set(a.map(x => x.kind)).size, 5);
    assert.equal(D.weekStart(Date.parse('2026-12-20T14:59:00Z')), '2026-12-14'); assert.equal(D.weekStart(Date.parse('2026-12-20T15:00:00Z')), '2026-12-21');
    D.setPlaySettings('m', { missionMode: 'custom', missionBonus: 70, customMissions: [{ kind: 'chat', target: 3, reward: 10 }, { kind: 'feed', target: 1, reward: 20 }] });
    assert.deepEqual(M.trackMission('m', 'u', 'chat', 2, T0), []);
    assert.equal(M.trackMission('m', 'u', 'chat', 1, T0)[0].reward, 10); assert.deepEqual(M.trackMission('m', 'u', 'chat', 5, T0), []);
    assert.equal(M.trackMission('m', 'u', 'feed', 1, T0).length, 2); assert.equal(F.funUser('m', 'u').points, 100);
    assert.equal(M.missionView('m', 'u', T0 + 7 * DAY).missions[0].count, 0);
    assert.throws(() => D.setPlaySettings('m', { customMissions: [{ kind: 'chat', target: 0, reward: 1 }] }), /목표/);
    assert.throws(() => D.setPlaySettings('m2', { missionMode: 'custom' }), /하나 이상/);
});

test('뱃지: 쌓인 기록 인정, 한 번만, 퀴즈 연승, 대표 뱃지', () => {
    L.setUserStats('b', 'u', { messages: 1200, voiceMinutes: 700 });
    assert.deepEqual(Bg.checkBadges('b', 'u').map(b => b.id).sort(), ['chat100', 'chat1k', 'voice1', 'voice10']); assert.deepEqual(Bg.checkBadges('b', 'u'), []);
    assert.equal(F.funUser('b', 'u').points, 200);
    for (let i = 0; i < 10; i++) F.logQuiz('b', { at: i, question: 'q', winnerId: 'u', reward: 0 });
    assert.ok(D.peekUser('b', 'u').badges.quiz10);
    F.logQuiz('b', { at: 11, question: 'q', winnerId: null, reward: 0 }); assert.equal(Bg.quizStreak('b', 'u'), 0);
    assert.throws(() => Bg.setFeatured('b', 'u', ['streak100']), /얻은 뱃지만/); Bg.setFeatured('b', 'u', ['chat1k']); assert.equal(Bg.featuredBadges('b', 'u')[0].id, 'chat1k');
    assert.equal(new Set(Bg.BADGES.map(b => b.id)).size, Bg.BADGES.length);
});

test('뱃지 100개: 겹치지 않고, 카드 그림이 있고, 수집·커플·하루 기록을 세요', () => {
    const fs = require('node:fs'), path = require('node:path'), all = Bg.BADGES;
    assert.equal(all.length, 100); for (const k of ['id', 'name', 'emoji']) assert.equal(new Set(all.map(b => b[k])).size, 100, k);
    for (const b of all) { assert.ok(Bg.BADGE_CATS[b.cat], b.id); assert.ok(b.goal > 0 && [...b.name].length <= 12, b.name);
        assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/emoji', [...b.emoji].filter(q => q !== '\ufe0f').map(q => q.codePointAt(0).toString(16)).join('-') + '.png')), b.id); }
    assert.ok(!all.some(b => /고민|익명/.test(b.name + b.desc)));
    // 처음부터 많이 쌓은 사람은 수집 뱃지까지 한 번에 받아요.
    L.setUserStats('bb', 'u', { messages: 60000, voiceMinutes: 70000, level: 50 }); const got = Bg.checkBadges('bb', 'u', T0).map(b => b.id);
    assert.ok(got.includes('badge10') && !got.includes('badge30')); assert.deepEqual(Bg.checkBadges('bb', 'u', T0).filter(b => b.key !== 'earned'), []);
    // 커플 기간은 첫날을 옛날로 바꿔도 늘지 않아요.
    const r = Bd.requestBond('bb', 'couple', 'x', 'y', T0), bond = Bd.acceptBond('bb', r.id, 'y', T0); Bd.setBondDate('bb', bond.id, 'x', '2020-01-01', T0);
    assert.ok(!Bg.checkBadges('bb', 'x', T0).some(b => b.id === 'coupled30')); assert.ok(Bg.checkBadges('bb', 'x', T0 + 30 * DAY).some(b => b.id === 'coupled30'));
    for (let i = 0; i < 180; i++) A.addVoiceMinute('bb', 'z', T0); assert.ok(Bg.checkBadges('bb', 'z', T0).some(b => b.id === 'voiceday3'));
    // 100개를 모두 얻어도 디스코드 글자 수 제한 안에 들어가요.
    const u = D.playUser('bb', 'full'); for (const b of all.slice(1, 99)) u.badges[b.id] = 1; assert.ok(!Bg.checkBadges('bb', 'full', T0).some(b => b.id === 'badge99')); u.badges.checkin1 = 1; assert.ok(Bg.checkBadges('bb', 'full', T0).some(b => b.id === 'badge99'));
    const V = require('../dist/services/playViews'); for (const b of all) u.badges[b.id] = 1; const e = V.badgeMessage({ id: 'bb', members: { cache: new Map() }, client: { users: { cache: new Map() } } }, 'full', true).embeds[0].toJSON(); assert.ok(e.description.length < 4096 && e.description.includes('뱃지 마스터'));
});

test('출석하면 미션과 뱃지가 같이 올라가요', () => {
    F.checkin('c', 'u', T0); assert.ok(D.peekUser('c', 'u').badges.checkin1);
    assert.match(R.newsText('c', 'u'), /첫 발자국/); assert.equal(R.newsText('c', 'u'), '');
});

test('커플·친구: 신청, 수락, 제한, 기념일, 같이 모은 포인트', () => {
    const r = Bd.requestBond('d', 'couple', 'a', 'b', T0);
    assert.throws(() => Bd.acceptBond('d', r.id, 'c', T0), /받은 사람만/); assert.throws(() => Bd.requestBond('d', 'friend', 'b', 'a', T0), /먼저 보낸/);
    F.addPoints('d', 'a', 500, '전에 모은 것'); const b = Bd.acceptBond('d', r.id, 'b', T0);
    F.addPoints('d', 'a', 30, 't'); F.addPoints('d', 'b', 20, 't'); F.addPoints('d', 'a', -100, 't');
    const v = Bd.bondView('d', b, 'a', T0); assert.equal(v.points, 50); assert.equal(v.days, 1); assert.equal(v.partner, 'b'); assert.equal(v.next.name, '100일'); assert.equal(v.next.inDays, 99);
    assert.throws(() => Bd.requestBond('d', 'couple', 'a', 'c', T0), /이미 커플/); assert.throws(() => Bd.requestBond('d', 'couple', 'c', 'b', T0), /이미 커플/);
    const q = Bd.requestBond('d', 'friend', 'c', 'a', T0); Bd.declineBond('d', q.id, 'a', T0); assert.throws(() => Bd.requestBond('d', 'friend', 'c', 'a', T0 + HOUR), /하루/); Bd.requestBond('d', 'friend', 'c', 'a', T0 + DAY);
    assert.equal(Bd.requestsFor('d', 'a', T0 + 5 * DAY).received.length, 0);
    assert.throws(() => Bd.setBondDate('d', b.id, 'a', '2027-01-01', T0), /오늘이나 지난/); assert.throws(() => Bd.setBondDate('d', b.id, 'a', '2026-02-30', T0), /날짜는/);
    Bd.setBondDate('d', b.id, 'a', '2025-12-22', T0); assert.equal(Bd.dueAnniversaries('d', T0)[0].name, '1주년'); Bd.markNoticed('d', b.id, T0); assert.equal(Bd.dueAnniversaries('d', T0).length, 0);
    assert.equal(Bd.anniversaryOn('2024-02-29', '2025-02-28'), '1주년'); assert.equal(Bd.anniversaryOn('2026-01-01', '2026-04-10'), '100일');
    Bd.breakBond('d', b.id, 'b'); assert.equal(Bd.bondsOf('d', 'a').length, 0);
});

test('활동 통계: 이번 주·지난주·순위, 오래된 날짜 정리', () => {
    for (let i = 0; i < 90; i++) A.addVoiceMinute('e', 'u', T0); for (let i = 0; i < 30; i++) A.addVoiceMinute('e', 'u', T0 - 7 * DAY); A.addVoiceMinute('e', 'v', T0);
    const a = A.activityOf('e', 'u', T0); assert.equal(a.total, 90); assert.equal(a.prevTotal, 30); assert.equal(a.today, 1); assert.equal(a.voice[1], 90); assert.equal(a.rank, 1); assert.equal(A.minutesText(90), '1시간 30분');
    A.addVoiceMinute('e', 'u', T0 + 60 * DAY); assert.equal(Object.keys(D.peekUser('e', 'u').days).length, 1);
    const mem = (id, bot = false, deaf = false) => [id, { id, user: { bot }, voice: { selfDeaf: deaf, serverDeaf: false } }], { Collection } = require('discord.js');
    const ch = (id, m) => [id, { id, type: 2, members: new Collection(m) }];
    const people = A.voicePeople({ guilds: { cache: new Map([['e', { id: 'e', afkChannelId: '9', channels: { cache: new Map([ch('1', [mem('a'), mem('b', false, true), mem('x', true)]), ch('2', [mem('c')]), ch('9', [mem('d')])]) } }]]) } });
    assert.deepEqual(people.map(p => [p.userId, p.together]), [['a', true], ['b', false], ['c', false]]);
});

function fakeGuild(see = true) {
    let n = 0; const sent = [], deleted = [];
    const ch = { id: '11111', isTextBased: () => true, send: async o => { sent.push(o); return { id: 'm' + ++n }; }, messages: { delete: async id => { deleted.push(id); } }, permissionsFor: () => ({ has: () => see }) };
    const g = { id: '99999', name: '서버', ownerId: '1', channels: { cache: new Map([['11111', ch]]) }, members: { cache: new Map(['u', 'v', 'w'].map(id => [id, { id, displayName: id, user: { bot: false }, displayAvatarURL: () => '' }])), fetch: async () => { throw new Error('x'); } }, client: { users: { cache: new Map() } } };
    return { g, sent, deleted };
}
test('익명 고민함: 이름이 새지 않고, 번호·차단·삭제·확인 기록', async () => {
    const { g, sent, deleted } = fakeGuild();
    await assert.rejects(C.postConfession(g, 'u', '고민이에요', T0), /채널이 정해지지/);
    D.setPlaySettings(g.id, { confessChannelId: '11111' });
    const p = await C.postConfession(g, 'u', '친구랑 싸웠어요 @everyone', T0); assert.equal(p.id, 1); assert.doesNotMatch(p.message, /109/);
    assert.deepEqual(sent[0].allowedMentions, { parse: [] });
    await assert.rejects(C.postConfession(g, 'u', '또 써요', T0 + 1000), /1분/);
    assert.match((await C.postConfession(g, 'u', '요즘 너무 힘들어서 죽고 싶어요', T0 + 2 * 60_000)).message, /109/);
    await C.replyConfession(g, 'v', 1, '힘내요', T0); await C.replyConfession(g, 'u', 1, '고마워요', T0); await C.replyConfession(g, 'w', 1, '저도요', T0); await C.replyConfession(g, 'v', 1, '또 힘내요', T0 + 20_000);
    assert.deepEqual(sent.slice(2).map(s => s.embeds[0].data.author.name.split(' ·')[0]), ['익명 1', '글쓴이', '익명 2', '익명 1']);
    const { playActions } = require('../dist/web/apiPlay'), ctx = { client: {}, guild: g, member: null, userId: 'v', b: {} };
    const user = await playActions['play.me.info'](ctx), admin = await playActions['play.admin.info'](ctx);
    for (const s of [user.confess, admin.confessions]) assert.doesNotMatch(JSON.stringify(s), /"(uid|author)"|"u"/);
    assert.equal(C.confessAuthor(g.id, 1, 'v', T0).uid, 'u'); assert.equal(D.peekGuild(g.id).confessions[0].viewed[0].by, 'v');
    C.blockConfessor(g.id, 1, true); await assert.rejects(C.postConfession(g, 'u', '다시 써요', T0 + DAY), /쓸 수 없게/); C.blockConfessor(g.id, 1, false);
    await assert.rejects(C.deleteConfession(g, 1, 'v', false), /내가 쓴/); await C.deleteConfession(g, 1, 'u', false); assert.equal(deleted.length, 5); assert.equal(D.peekGuild(g.id).confessions[0].text, '');
    const no = fakeGuild(false).g; no.id = '88888'; D.setPlaySettings('88888', { confessChannelId: '11111' }); await assert.rejects(C.postConfession(no, 'u', '안녕하세요', T0), /볼 수 있는/);
});

test('프로필 카드: 배경 사기, 한마디, 그림', async () => {
    assert.throws(() => K.chooseBg('k', 'u', 'aurora'), /모자라요/); F.addPoints('k', 'u', 2500, 't');
    assert.equal(K.chooseBg('k', 'u', 'aurora').bought, true); K.chooseBg('k', 'u', 'sky'); assert.equal(K.chooseBg('k', 'u', 'aurora').bought, false); assert.equal(F.funUser('k', 'u').points, 500);
    assert.throws(() => K.setBio('k', 'u', '가'.repeat(41)), /40자/); K.setBio('k', 'u', '안녕하세요');
    assert.equal(K.plain('민준💜 min'), '민준 min'); assert.equal(K.plain('💜', '멤버'), '멤버');
    const png = await K.renderCard('k', 'u', { name: '민준💜', avatarUrl: 'https://example.com/a.png' }); assert.ok(png && png.subarray(1, 4).toString() === 'PNG');
    assert.ok(await K.renderActivity('민준', A.activityOf('k', 'u')));
    for (const e of ['🐾', '💕', '🥚', ...Bg.BADGES.map(b => b.emoji), ...Object.values(P.SPECIES).flatMap(s => [s.baby, s.adult])]) assert.ok(K.hasEmojiAsset(e), `${e} 그림이 없어요. scripts/이모지그림만들기.cjs를 실행해 주세요.`);
});

test('디스코드 버튼: 다른 멤버가 먹이를 주고, 신청은 받은 사람만 답해요', async () => {
    const V = require('../dist/services/playViews'), { g } = fakeGuild(); g.id = '77777';
    F.addPoints(g.id, 'v', 500, 't'); P.adoptPet(g.id, 'u', 'cat', '나비');
    const click = async (customId, uid, extra = {}) => { const out = []; const rec = k => async o => { out.push([k, o]); }; await V.handlePlayInteraction({ customId, user: { id: uid }, guildId: g.id, guild: g, client: { guilds: { cache: new Map([[g.id, g]]) } }, message: { flags: { has: () => false } }, isButton: () => true, isStringSelectMenu: () => false, isModalSubmit: () => false, inCachedGuild: () => true, inGuild: () => true, reply: rec('reply'), update: rec('update'), followUp: rec('followUp'), showModal: rec('modal'), deferReply: rec('defer'), editReply: rec('edit'), ...extra }); return out; };
    const o = await click('play:feed:basic:u', 'v'); assert.equal(o[0][0], 'update'); assert.match(o[1][1].content, /나비.*사료를/); assert.equal(F.funUser(g.id, 'v').points, 520);
    assert.match((await click('play:petplay:u', 'v'))[0][1].content, /주인만/);
    const r = Bd.requestBond(g.id, 'friend', 'u', 'v'); assert.match((await click(`play:bond:y:${g.id}:${r.id}`, 'w'))[0][1].content, /받은 사람만/); assert.equal((await click(`play:bond:y:${g.id}:${r.id}`, 'v'))[0][0], 'update'); assert.equal(Bd.bondsOf(g.id, 'u').length, 1);
    for (const m of [V.petMessage(g, 'u'), V.petMessage(g, 'w'), V.badgeMessage(g, 'u', true), V.cardEditor(g.id, 'u'), V.bondListMessage(g, 'u')]) { assert.ok(m.components.length <= 5); for (const c of m.components) c.toJSON(); for (const e of m.embeds || []) e.toJSON(); }
    V.missionEmbed(g.id, 'u').toJSON(); V.confessModal(3).toJSON(); assert.equal((await click('confess:open', 'u'))[0][0], 'modal');
});

test('명령어·웹 작업·점검 모드·대시보드 화면 연결', () => {
    const { commands } = require('../dist/commands'), names = ['펫', '업적', '프로필', '단짝', '미션', '고민', '활동'], S = require('../dist/services/maintenance');
    for (const n of names) { const c = Object.values(commands).find(x => x.data.name === n); assert.ok(c, n); assert.ok(JSON.stringify(c.data.toJSON()).length < 8000); assert.equal(S.featureForCommand(n).feature, n === '고민' ? 'confess' : 'play'); }
    const { actions, actionLevel } = require('../dist/web/api'), W = require('../dist/web/apiPlay');
    for (const a of [...W.playUserActions, ...W.playAdminActions]) assert.equal(typeof actions[a], 'function', a);
    for (const a of Object.keys(W.playActions)) { const me = /^(play|confess)\.me\./.test(a); assert.equal(actionLevel[a], me ? 'user' : a === 'confess.author' ? 'admin' : undefined, a); assert.equal(S.featureForAction(a).feature, a.startsWith('confess') ? 'confess' : 'play'); }
    assert.equal(S.featureForCustomId('play:feed:basic:1').feature, 'play'); assert.equal(S.featureForCustomId('confess:open').feature, 'confess');
    const html = fs.readFileSync(path.join(__dirname, '..', 'public/admin.html'), 'utf8');
    for (const p of ['profile', 'pet', 'badges', 'missions', 'friends', 'activity', 'confess']) { assert.ok(html.includes(`['${p}','`), p); assert.ok(html.includes(`PLV.${p}=`), p); assert.ok(S.PAGE_FEATURE[p], p); }
});
