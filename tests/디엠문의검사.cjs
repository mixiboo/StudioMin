const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inquiry-')), root = path.join(__dirname, '..');
process.chdir(tmp); process.env.DASHBOARD_DEVELOPER_IDS = '900000'; delete process.env.PUBLIC_DASHBOARD_URL; delete process.env.INQUIRY_FILE;
const load = f => require(path.join(root, 'dist', f)), Q = load('services/inquiry'), { setBots } = load('bots'), { deleteUserData } = load('services/dataCleanup'), DAY = 86400000;
const file = path.join(tmp, 'data/inquiries.json'), saved = () => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', tick = () => new Promise(r => setTimeout(r, 5));

// 사람마다 DM 채널 하나인 가짜 디스코드예요.
function bot(closed = new Set()) {
    let seq = 1000n; const rooms = new Map(), users = new Map();
    const room = id => rooms.get(id) ?? rooms.set(id, { id: 'dm' + id, log: [], gone: [], isTextBased: () => true, messages: {
        fetch: async ({ after, limit }) => new Map(room(id).log.filter(m => BigInt(m.id) > BigInt(after)).slice(0, limit).map(m => [m.id, m])), delete: async x => { room(id).gone.push(x); } } }).get(id);
    const user = id => users.get(id) ?? users.set(id, { id, bot: id === '777777', username: 'u' + id, globalName: '이름' + id, displayAvatarURL: () => 'https://cdn.discordapp.com/a.png',
        send: async p => { if (closed.has(id)) throw Object.assign(new Error('Cannot send'), { code: 50007 }); const m = { id: String(++seq), channelId: 'dm' + id, author: { id: 'bot', bot: true }, attachments: new Map(), createdTimestamp: Number(seq), ...p }; m.delete = async () => { room(id).gone.push(m.id); }; room(id).log.push(m); return m; } }).get(id);
    const c = { isReady: () => true, user: { id: 'bot' }, guilds: { cache: new Map() }, users: { fetch: async id => user(id), cache: users }, channels: { fetch: async id => room(id.slice(2)) } };
    const write = async (id, content, o = {}) => {
        const m = { id: String(++seq), guildId: null, author: user(id), content, channelId: 'dm' + id, attachments: new Map((o.files || []).map((f, n) => [n, f])), createdTimestamp: Number(seq), system: false, reactions: [], replies: [], reference: o.ref ? { messageId: o.ref } : null, react: async e => { m.reactions.push(e); }, reply: async p => { m.replies.push(p); return p; } };
        room(id).log.push(m); await Q.handleDm(m, o.role || 'member', o.now); return m;
    };
    const press = async (id, customId, o = {}) => {
        const out = [], i = { client: c, customId, user: user(id), channelId: 'dm' + id, channel: room(id), message: { reference: o.ref ? { messageId: o.ref } : null }, isButton: () => !o.text, isModalSubmit: () => !!o.text, fields: { getTextInputValue: () => o.text } };
        for (const k of ['deferUpdate', 'deferReply', 'editReply', 'update', 'reply', 'followUp', 'showModal']) i[k] = async p => { out.push([k, p]); };
        assert.equal(await Q.handleInquiryInteraction(i, o.now), true); return out;
    };
    return { c, room, write, press, closed };
}
const text = p => JSON.stringify([p.content, ...(p.embeds || []).map(e => e.toJSON()), ...(p.components || []).map(r => r.toJSON())]);
const fresh = () => { Q.resetInquiryMemory(); const b = bot(); setBots(b.c, null); return b; };
const first = id => Q.inquiryBoard().list.find(q => q.userId === id);

test('먼저 개발자가 볼 수 있다고 알리고, 동의하기 전에는 저장도 전달도 하지 않아요', async () => {
    const b = fresh(), m = await b.write('100001', '비밀스러운 질문');
    assert.match(text(m.replies[0]), /개발자가 대화 내용을 볼 수 있어요/); assert.match(text(m.replies[0]), /30일/); assert.match(text(m.replies[0]), /dm:start/);
    assert.equal(saved(), ''); assert.equal(b.room('900000').log.length, 0);
    const m2 = await b.write('100001', '하나 더'); assert.equal(m2.replies.length, 0);
    const no = await b.press('100001', 'dm:no', { ref: m.id }); assert.match(text(no[0][1]), /저장하지 않았어요/); assert.equal(saved(), '');
    const again = await b.write('100001', '다시'); assert.equal(again.replies.length, 1);
});
test('동의하면 방금 쓴 글부터 전달하고, 답장은 그 사람 DM으로 가요', async () => {
    const b = fresh(), m = await b.write('100002', '첫 글'); await b.write('100002', '둘째 글');
    const out = await b.press('100002', 'dm:start', { ref: m.id }); assert.match(text(out.at(-1)[1]), /글 2개를 전달/);
    const dev = b.room('900000').log; assert.equal(dev.length, 1); assert.match(text(dev[0]), /첫 글.*둘째 글/); assert.match(text(dev[0]), /100002/);
    await b.press('100002', 'dm:start', { ref: m.id }); assert.equal(dev.length, 1, '두 번 눌러도 한 번만 전달해요');
    const m3 = await b.write('100002', '', { files: [{ name: 'a.png', url: 'https://x/a.png', size: 10 }, { name: 'big.zip', url: 'https://x/big', size: 2e7 }] });
    assert.deepEqual(m3.reactions, ['✅']); assert.equal(dev[1].files.length, 1); assert.match(text(dev[1]), /big\.zip/); assert.doesNotMatch(saved(), /https:\/\/x/);
    // 버튼으로, 디스코드 답장으로, 대시보드로
    const id = first('100002').id; assert.equal((await b.press('900000', 'dm:reply:' + id))[0][0], 'showModal');
    await b.press('900000', 'dm:send:' + id, { text: '버튼 답' }); const r = await b.write('900000', '답장 답', { ref: dev[0].id }); assert.deepEqual(r.reactions, ['✅']); await Q.answerInquiry(id, '웹 답');
    assert.deepEqual(b.room('100002').log.filter(x => x.author.bot).map(x => x.embeds[0].toJSON().description), ['버튼 답', '답장 답', '웹 답']);
    assert.equal(first('100002').unread, 0); assert.equal(Q.inquiryBoard(id).lines.length, 6);
});
test('개발자가 아닌 사람은 답장 버튼을 쓸 수 없고, 남의 문의를 끝낼 수 없어요', async () => {
    const b = fresh(), id = first('100002').id; assert.match((await b.press('100009', 'dm:reply:' + id))[0][1].content, /개발자 계정만/);
    await b.press('100009', 'dm:send:' + id, { text: '가짜' }); await b.press('100009', 'dm:end:' + id); assert.equal(first('100002').closedAt, null); assert.doesNotMatch(saved(), /가짜/);
    await b.press('100002', 'dm:end:' + id); assert.ok(first('100002').closedAt);
    const m = await b.write('100002', '새 질문'); assert.match(text(m.replies[0]), /개발자가 대화 내용을 볼 수 있어요/, '끝난 뒤에는 다시 안내해요');
});
test('개발자가 먼저 보내면, 받은 사람의 답장은 동의한 뒤에만 와요. 그만 받기도 돼요', async () => {
    const b = fresh(), id = await Q.writeFirst('member', '100003', '안녕하세요'); const got = b.room('100003').log[0]; assert.match(text(got), /개발자가 보낸 메시지/); assert.match(text(got), /dm:mute/);
    const m = await b.write('100003', '누구세요'); assert.equal(m.replies.length, 1); assert.equal(b.room('900000').log.length, 0); assert.doesNotMatch(saved(), /누구세요/);
    await b.press('100003', 'dm:start', { ref: m.id }); assert.equal(first('100003').id, id); assert.match(text(b.room('900000').log[0]), /누구세요/);
    await Q.writeFirst('member', '100004', '안녕'); await b.press('100004', 'dm:mute'); await assert.rejects(Q.writeFirst('member', '100004', '또'), /받지 않기로/); await assert.rejects(Q.answerInquiry(first('100004').id, '또'), /받지 않기로/);
    b.closed.add('100005'); await assert.rejects(Q.writeFirst('member', '100005', '안녕'), /DM을 막아/); assert.equal(first('100005'), undefined);
    await assert.rejects(Q.writeFirst('member', '777777', '안녕'), /봇에게는/); await assert.rejects(Q.writeFirst('member', '100006', ' '), /2000자/);
    for (let n = 0; n < 8; n++) await Q.writeFirst('member', String(200000 + n), '안녕'); await assert.rejects(Q.writeFirst('member', '200099', '안녕'), /한 시간에 10명/);
});
test('막은 사람의 글은 전달하지 않고, 너무 빠른 글도 걸러요', async () => {
    const b = fresh(), id = first('100003').id; for (let n = 0; n < 12; n++) await b.write('100003', '글' + n, { now: 5e12 }); assert.equal(b.room('900000').log.length, 10);
    Q.blockPerson(id, true); const m = await b.write('100003', '막힌 글', { now: 6e12 }); assert.match(m.replies[0].content, /받지 않아요/); assert.doesNotMatch(saved(), /막힌 글/); Q.blockPerson(id, false);
});
test('오래 조용하면 끝나고 30일 뒤 카드까지 지워요. /내정보삭제는 바로 지워요', async () => {
    const b = fresh(), m = await b.write('100007', '지울 글'); await b.press('100007', 'dm:start', { ref: m.id, now: Date.now() }); const card = b.room('900000').log[0].id, last = first('100007').last;
    Q.sweepInquiries(last + 13 * DAY); assert.equal(first('100007').closedAt, null); Q.sweepInquiries(last + 15 * DAY); assert.ok(first('100007').closedAt);
    Q.sweepInquiries(last + 44 * DAY); assert.ok(first('100007')); Q.sweepInquiries(last + 46 * DAY); assert.equal(first('100007'), undefined); await tick(); assert.ok(b.room('900000').gone.includes(card));
    const m2 = await b.write('100008', '내 글', { now: Date.now() + DAY }); await b.press('100008', 'dm:start', { ref: m2.id }); assert.ok(deleteUserData('1', '100008').deleted.some(x => x.includes('DM 문의')));
    assert.doesNotMatch(saved(), /100008|내 글/); await tick(); assert.ok(b.room('900000').gone.includes(b.room('900000').log[1].id));
});
test('두 봇의 문의는 따로 이어지고, 문의한 봇이 답해요', async () => {
    Q.resetInquiryMemory(); const a = bot(), b = bot(); setBots(a.c, b.c);
    const m = await b.write('100010', '만준봇 질문', { role: 'manager' }); await b.press('100010', 'dm:start', { ref: m.id }); assert.equal(first('100010').bot, 'manager'); assert.equal(a.room('900000').log.length, 0); assert.equal(b.room('900000').log.length, 1);
    await Q.answerInquiry(first('100010').id, '답'); assert.ok(b.room('100010').log.some(x => x.author.bot)); assert.equal(a.room('100010').log.length, 0);
    const other = await a.write('100010', '민쭌봇 질문'); assert.equal(other.replies.length, 1, '다른 봇에서는 새로 동의해요');
});
test('문의함은 개발자만 쓰고, 처리방침에 적혀 있어요', () => {
    const { developerActions, actions } = load('web/api'), { inquiryDevActions } = load('web/apiInquiry'); for (const k of inquiryDevActions) assert.ok(developerActions.has(k) && actions[k], k);
    for (const f of ['public/privacy.html', 'docs/개인정보처리방침.md']) { const t = fs.readFileSync(path.join(root, f), 'utf8'); assert.match(t, /봇 DM 개발자 문의/); assert.match(t, /14일 동안 대화가 없으면/); }
});
