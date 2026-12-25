const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P, ChannelType } = require('./도우미/가짜서버.cjs');
tempData('support');
const { features } = load('features/index');
const MIN = 60000;
const run = (g, event, ...args) => Promise.resolve(features.dispatch('manager', event, args));
const act = (g, name, b, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const fields = v => ({ fields: { getTextInputValue: k => v[k] ?? '' }, isModalSubmit: () => true });

// ── 31 문의 종류 ──
const Tk = load('features/support/tickettype'), { ticketSystem } = load('utils/ticketSystem'), { handleTicketMenuInteraction } = load('events/ticketInteractions');
const ticketGuild = async id => {
    const g = fakeGuild(id); g.guild.role('r-staff', '스태프', 9); g.guild.role('r-pay', '결제 담당', 8);
    g.guild.channel('c-cat', '문의', { type: ChannelType.GuildCategory }); g.guild.channel('c-log', '티켓로그');
    g.guild.member('20001', { username: '손님' }); g.guild.member('30001', { username: '직원', roles: ['r-pay'] }); g.guild.member('30002', { username: '구경' });
    ticketSystem.setSetup(g.guild.id, { panelChannel: 'c-chat', staffRole: 'r-staff', categoryParent: 'c-cat', logChannel: 'c-log' }); return g;
};
const openTicket = async (g, value, userId = '20001') => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), { customId: 'create-ticket-menu', values: [value] }); await handleTicketMenuInteraction(i); return { i, ch: g.guild.channels.cache.get(ticketSystem.getActiveTickets(g.guild.id).at(-1)?.channelId) }; };
const TYPE = (name, o = {}) => ({ name, emoji: '', desc: '', roleId: '', guide: '', ...o });

test('문의 종류: 정하지 않으면 예전 세 가지 그대로이고, 예전 패널의 값도 알아들어요', async () => {
    const g = await ticketGuild('920000000000000001');
    assert.deepEqual(Tk.ticketPanel(g.guild.id).components[0].toJSON().components[0].options.map(o => o.label), ['일반 문의', '서버 신고 / 제보', '이벤트 / 파트너십']);
    const { ch } = await openTicket(g, 'report'); assert.match(ch.name, /신고/); assert.match(textOf(ch.sent[0]), /서버 신고[\s\S]*r-staff/);
});
test('문의 종류: 새로 만든 종류는 담당 역할과 안내 글을 따라요. 스태프 역할은 볼 수 없어요', async () => {
    const g = await ticketGuild('920000000000000002');
    await act(g, 'tickettype.save', { types: [TYPE('결제 문의', { emoji: '💳', roleId: 'r-pay', guide: '영수증을 올려 주세요' }), TYPE('기타')] });
    assert.deepEqual(Tk.ticketPanel(g.guild.id).components[0].toJSON().components[0].options.map(o => [o.label, o.value]), [['결제 문의', '결제 문의'], ['기타', '기타']]);
    const { ch } = await openTicket(g, '결제 문의'); assert.match(textOf(ch.sent[0]), /영수증/); assert.match(textOf(ch.sent[0]), /r-pay/);
    assert.equal(ch.permissionsFor(g.guild.members.cache.get('30001')).has(P.ViewChannel), true); assert.equal(ch.permissionsFor(g.guild.members.cache.get('30002')).has(P.ViewChannel), false);
    const { i } = await openTicket(g, '없앤 종류', '30002'); assert.match(textOf(i.last()), /바뀌었어요/);
    await assert.rejects(async () => act(g, 'tickettype.save', { types: [] }), /하나 이상/); await assert.rejects(async () => act(g, 'tickettype.save', { types: [TYPE('가'), TYPE('가')] }), /같은 이름/);
    await assert.rejects(async () => act(g, 'tickettype.save', { types: [TYPE('가', { emoji: 'abc' })] }), /이모지/);
});
test('문의 종류: 답이 늦으면 담당을 한 번만 부르고, 답하면 다시 세요', async () => {
    const g = await ticketGuild('920000000000000003'), t0 = Date.now(); await act(g, 'tickettype.save', { late: 30 });
    const { ch } = await openTicket(g, '일반 문의'), n = () => ch.sent.filter(m => /기다리고/.test(textOf(m))).length;
    await features.tick(g.client, t0 + 29 * MIN); assert.equal(n(), 0); await features.tick(g.client, t0 + 31 * MIN); await features.tick(g.client, t0 + 40 * MIN); assert.equal(n(), 1);
    assert.deepEqual(ch.sent.at(-1).allowedMentions.roles, ['r-staff']);
    await run(g, 'messageCreate', ch.message({ member: g.guild.members.cache.get('30001'), content: '네' })); await features.tick(g.client, t0 + 200 * MIN); assert.equal(n(), 1);
    await run(g, 'messageCreate', ch.message({ member: g.guild.members.cache.get('20001'), content: '저기요' })); await features.tick(g.client, Date.now() + 31 * MIN); assert.equal(n(), 2);
});
test('문의 종류: 담당자가 맡고, 채널이 지워지면 다시 문의할 수 있어요', async () => {
    const g = await ticketGuild('920000000000000004'); await act(g, 'tickettype.save', { types: [TYPE('결제', { roleId: 'r-pay' })] });
    const { ch } = await openTicket(g, '결제'), press = u => say(g, u, { customId: 'tickettype:claim', channel: ch, channelId: ch.id });
    assert.match(await press('20001'), /담당/); assert.match(await press('30001'), /맡았어요/); assert.match(JSON.stringify((await act(g, 'tickettype.info', {})).sections), /직원/);
    await ch.delete(); await run(g, 'channelDelete', ch); assert.equal(ticketSystem.hasActiveTicket(g.guild.id, '20001'), false);
});

// ── 32 자동 답변 ──
test('자동 답변: 단어가 맞으면 답하고, 같은 채널에서는 잠시 쉬어요', async () => {
    const g = fakeGuild('920000000000000011'), u = g.guild.member('20001'), ch = g.guild.channels.cache.get('c-chat');
    const chat = async (content, c = ch, m = u) => { await run(g, 'messageCreate', c.message({ member: m, content })); };
    await act(g, 'faq.save', { enabled: true, rows: [{ title: '서버 시간', keys: '서버 시간, 언제+열려', answer: '저녁 7시에 열어요' }] });
    await chat('안녕'); assert.equal(ch.sent.length, 0); await chat('서버시간 알려줘요'); assert.match(textOf(ch.sent[0]), /저녁 7시/);
    await chat('언제쯤 열려요?'); assert.equal(ch.sent.length, 1, '방금 답한 것은 되풀이하지 않아요');
    const c2 = g.guild.channels.cache.get('c-game'); await chat('언제쯤 열려요?', c2); assert.equal(c2.sent.length, 1); assert.deepEqual(c2.sent[0].allowedMentions.parse, []);
    assert.match(JSON.stringify((await act(g, 'faq.info', {})).sections), /2번/);
    await assert.rejects(async () => act(g, 'faq.save', { rows: [{ title: 'ㄱ', keys: ' , ', answer: '답' }] }), /단어/);
});
test('/자동답변: 추가, 시험, 삭제', async () => {
    const g = fakeGuild('920000000000000012'), c = o => say(g, '1', { commandName: '자동답변', options: o });
    assert.match(await c({ _sub: '추가', 질문: '규칙', 단어: '규칙 어디', 답: '#규칙 채널을 봐 주세요' }), /넣었어요[\s\S]*꺼져/); assert.match(await c({ _sub: '시험', 글: '규칙 어디 있어요' }), /채널을 봐/);
    assert.match(await c({ _sub: '목록' }), /규칙/); assert.match(await c({ _sub: '삭제', 질문: '규칙' }), /지웠어요/); assert.match(await c({ _sub: '시험', 글: '규칙 어디' }), /없어요/);
});

// ── 33 건의함 ──
const Sg = load('features/support/suggest');
test('건의함: 올리면 투표가 붙고, 한 사람은 한 표예요. 관리진이 상태를 바꾸면 카드와 본인에게 알려요', async () => {
    const g = fakeGuild('920000000000000021'); const u = g.guild.member('20001', { username: '건의자' }); g.guild.member('20002');
    assert.match(await say(g, '20001', { commandName: '건의함', options: { _sub: '쓰기' } }), /아직/);
    await act(g, 'suggest.save', { enabled: true, channelId: 'c-chat', thread: false, dm: true });
    const i = await as(g, '20001', { commandName: '건의함', options: { _sub: '쓰기' } }); assert.equal(i.out.at(-1)[0], 'modal');
    assert.match(await say(g, '20001', { customId: 'suggest:send:0', ...fields({ title: '게임 채널', text: '더 만들어 주세요' }) }), /올렸어요/);
    const ch = g.guild.channels.cache.get('c-chat'), s = Sg.store.get(g.guild.id).items[0]; assert.match(textOf(ch.sent[0]), /게임 채널[\s\S]*20001/);
    await as(g, '20002', { customId: `suggest:up:${s.id}` }); await as(g, '20002', { customId: `suggest:down:${s.id}` }); const now = () => Sg.store.get(g.guild.id).items[0];
    assert.deepEqual([now().up, now().down], [[], ['20002']]); await as(g, '20002', { customId: `suggest:down:${s.id}` }); assert.deepEqual(now().down, []);
    assert.match(await say(g, '20002', { customId: `suggest:state:${s.id}` }), /맡은 사람/);
    await act(g, 'suggest.set', { id: s.id, status: 'accepted', reply: '다음 주에 만들게요' }); assert.equal(now().status, 'accepted'); assert.match(textOf(g.of('edit').at(-1)[3]), /채택[\s\S]*다음 주/); assert.match(textOf(u.user.dms[0]), /채택/);
    assert.match(await say(g, '20001', { customId: 'suggest:send:0', ...fields({ title: '또', text: '또요' }) }), /뒤에/, '연달아 올리지 못해요');
    assert.match(await say(g, '20002', { customId: `suggest:up:${s.id}` }), /끝난/);
});
test('건의함: 이름을 숨기면 카드에는 안 보이고 관리 화면에만 보여요', async () => {
    const g = fakeGuild('920000000000000022'); g.guild.member('20001', { username: '비밀친구' }); await act(g, 'suggest.save', { enabled: true, channelId: 'c-chat', thread: false });
    assert.match(await say(g, '20001', { customId: 'suggest:anon' }), /꺼져/); await act(g, 'suggest.save', { anon: true });
    await as(g, '20001', { customId: 'suggest:send:1', ...fields({ title: '비밀', text: '내용' }) });
    assert.doesNotMatch(textOf(g.guild.channels.cache.get('c-chat').sent[0]), /20001|비밀친구/); assert.match(JSON.stringify((await act(g, 'suggest.info', {})).sections), /비밀친구/);
});

// ── 34 공지 확인 ──
const Rc = load('features/support/readcheck');
test('공지 확인: 읽은 사람과 안 읽은 사람을 나누고, 안 읽은 사람만 불러요', async () => {
    const g = fakeGuild('920000000000000031'); g.guild.role('r-crew', '크루', 3); for (const id of ['20001', '20002', '20003']) g.guild.member(id, { roles: id === '20003' ? [] : ['r-crew'], username: '크루' + id });
    await act(g, 'readcheck.post', { channelId: 'c-chat', title: '점검 안내', text: '내일 점검이에요', roleId: 'r-crew', ping: true, remind: 0 });
    const ch = g.guild.channels.cache.get('c-chat'), p = Rc.store.get(g.guild.id).posts[0]; assert.match(textOf(ch.sent[0]), /점검 안내/); assert.deepEqual(ch.sent[0].allowedMentions.roles, ['r-crew']);
    const i = await as(g, '20001', { customId: `readcheck:ok:${p.id}` }); assert.match(JSON.stringify(i.out), /1명/);
    assert.match(await say(g, '20001', { customId: `readcheck:who:${p.id}` }), /맡은 사람/); const who = await say(g, '1', { customId: `readcheck:who:${p.id}` }); assert.match(who, /읽었어요 1명[\s\S]*20001[\s\S]*아직 1명[\s\S]*20002/); assert.doesNotMatch(who, /20003/);
    await act(g, 'readcheck.nudge', { id: p.id }); assert.deepEqual(ch.sent.at(-1).allowedMentions.users, ['20002']); await assert.rejects(async () => act(g, 'readcheck.nudge', { id: p.id }), /방금/);
});
test('공지 확인: 정한 시간이 지나면 안 읽은 사람을 한 번 불러요', async () => {
    const g = fakeGuild('920000000000000032'), t0 = Date.now(); g.guild.member('20001'); await act(g, 'readcheck.post', { channelId: 'c-chat', title: '가', text: '나', roleId: '', ping: false, remind: 2 });
    const n = () => g.guild.channels.cache.get('c-chat').sent.length; await features.tick(g.client, t0 + 119 * MIN); assert.equal(n(), 1); await features.tick(g.client, t0 + 121 * MIN); await features.tick(g.client, t0 + 125 * MIN); assert.equal(n(), 2);
});
