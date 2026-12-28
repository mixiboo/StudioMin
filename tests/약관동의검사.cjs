const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'consent-')), root = path.join(__dirname, '..');
process.chdir(tmp);
delete process.env.PUBLIC_DASHBOARD_URL;
const load = f => require(path.join(root, 'dist', f));
const C = load('services/consent'), Gate = load('services/consentGate');
const at = f => fs.readFileSync(path.join(root, f), 'utf8'), data = () => JSON.parse(fs.readFileSync('data/consent.json', 'utf8')).users;

const make = (kind, userId, o = {}) => {
    const out = [], is = k => () => kind === k;
    const i = { user: { id: userId }, out, isAutocomplete: is('auto'), isChatInputCommand: is('slash'), isButton: is('button'), isRepliable: () => kind !== 'auto', ...o };
    for (const k of ['reply', 'update', 'respond']) i[k] = async p => { out.push([k, p]); };
    return i;
};
const parts = p => p.components.flatMap(r => r.toJSON().components);
const press = async (userId, customId) => { const i = make('button', userId, { customId }); assert.equal(await Gate.consentGate(i), true); return i.out[0]; };

test('동의하지 않은 사람은 명령어·버튼·메뉴가 모두 막히고 본인에게만 동의 화면이 나와요', async () => {
    for (const i of [make('slash', '1', { commandName: '레벨' }), make('slash', '1', { commandName: '경고' }), make('button', '1', { customId: 'poll:x:1' }), make('menu', '1', { commandName: '신고하기' }), make('modal', '1', { customId: 'verify:answer' })]) {
        assert.equal(await Gate.consentGate(i), true); const [how, p] = i.out[0];
        assert.equal(how, 'reply'); assert.equal(p.ephemeral, true); assert.equal(i.out.length, 1);
        const b = parts(p); assert.equal(b.filter(x => x.style === 5).length, 2); assert.equal(b.find(x => x.custom_id === 'consent:agree').disabled, true);
        for (const x of b.filter(x => x.url)) assert.match(x.url, /^https:\/\/github\.com\/mixiboo\/StudioMin\/blob\/main\/docs\/%/);
    }
    const auto = make('auto', '1', { commandName: '레벨' }); assert.equal(await Gate.consentGate(auto), true); assert.deepEqual(auto.out, [['respond', []]]);
    assert.ok(!fs.existsSync('data/consent.json'), '동의하지 않은 사람은 아무것도 저장하지 않아요');
});

test('도움말·약관·내 정보 삭제·이의 제기는 동의 없이 쓸 수 있고, 모두 실제 명령어예요', async () => {
    const names = Object.values(load('commands').commands).map(c => c.data.name);
    for (const commandName of Gate.FREE_COMMANDS) { assert.ok(names.includes(commandName), commandName); assert.equal(await Gate.consentGate(make('slash', '1', { commandName })), false); }
    assert.equal(await Gate.consentGate(make('button', '1', { customId: 'delete-my-data:confirm:1' })), false);
});

test('두 가지에 모두 체크해야 동의할 수 있고, 동의하면 어디서나 통과해요', async () => {
    const box = p => parts(p).filter(x => x.custom_id?.startsWith('consent:check')).map(x => x.custom_id), agreeOff = p => parts(p).find(x => x.custom_id === 'consent:agree').disabled;
    let [how, p] = await press('2', box(Gate.consentCard())[0]); assert.equal(how, 'update'); assert.equal(agreeOff(p), true);
    [, p] = await press('2', box(p)[1]); assert.equal(agreeOff(p), false);
    const [, back] = await press('2', box(p)[0]); assert.equal(agreeOff(back), true, '다시 누르면 체크가 풀려요');
    assert.equal(C.agreed('2'), false);
    [, p] = await press('2', 'consent:agree'); assert.match(p.content, /동의했어요/); assert.deepEqual(p.components, []);
    assert.equal(C.agreed('2'), true); assert.equal(C.agreed('3'), false); assert.equal(data()['2'].from, 'discord');
    assert.equal(await Gate.consentGate(make('slash', '2', { commandName: '레벨' })), false);
    assert.equal(await Gate.consentGate(make('auto', '2', { commandName: '레벨' })), false);
});

test('/약관에서 취소하면 기록이 지워지고 다시 막혀요. 동의하지 않기를 눌러도 저장하지 않아요', async () => {
    assert.ok(parts(Gate.termsMessage('2')).some(x => x.custom_id === 'consent:withdraw'));
    await press('2', 'consent:withdraw'); assert.equal(C.agreed('2'), false); assert.equal(data()['2'], undefined);
    assert.equal(await Gate.consentGate(make('slash', '2', { commandName: '레벨' })), true);
    assert.ok(parts(Gate.termsMessage('2')).some(x => x.custom_id === 'consent:agree'));
    await press('4', 'consent:no'); assert.equal(C.agreed('4'), false);
    assert.equal(C.agreed('constructor'), false); assert.equal(C.agreed('__proto__'), false);
});

test('저절로 기록되는 기능은 동의한 사람만, 봇과 웹훅은 그대로예요', async () => {
    C.agree('5', 'dashboard');
    assert.equal(C.mayRecord({ id: '5' }), true); assert.equal(C.mayRecord({ id: '6' }), false); assert.equal(C.mayRecord({ id: '6', bot: true }), true); assert.equal(C.mayRecord({ id: '6' }, true), true);
    const L = load('services/levels'), people = new Map(['5', '6'].map(id => [id, { id, user: { bot: false }, voice: {}, roles: { cache: new Map() } }]));
    people.filter = fn => { const m = new Map([...people].filter(([, v]) => fn(v))); return m; };
    await L.tickVoice({ guilds: { cache: new Map([['g', { id: 'g', channels: { cache: new Map([['v', { id: 'v', type: 2, members: people }]]) } }]]) } }, C.agreed);
    assert.equal(L.userLevel?.('g', '5')?.voiceMinutes ?? L.rankBy('g', 'voiceMinutes').length, 1); assert.deepEqual(L.rankBy('g', 'voiceMinutes').map(x => x.userId ?? x.id ?? x[0]), ['5']);
});

test('채팅 안내는 30분에 한 번만, 누른 사람에게만 동의 화면을 보여 줘요', async () => {
    Gate.resetAsked(); const sent = [], m = { guildId: 'g', author: { id: '7' }, reply: async p => { sent.push(p); return { delete: async () => {} }; } }, t = 1e12;
    await Gate.askInChat(m, t); await Gate.askInChat(m, t + 60_000); assert.equal(sent.length, 1); await Gate.askInChat(m, t + 31 * 60_000); assert.equal(sent.length, 2);
    assert.equal(parts(sent[0])[0].custom_id, 'consent:open');
    const [how, p] = await press('7', 'consent:open'); assert.equal(how, 'reply'); assert.equal(p.ephemeral, true); assert.equal(p.embeds.length, 1);
    await Gate.askInChat({ ...m, author: { id: '8' }, reply: async () => { throw Error('권한 없음'); } }, t); // 권한이 없어도 멈추지 않아요
});

test('저장 파일이 망가지면 남겨 두고 다시 동의를 받아요', () => {
    fs.writeFileSync('data/consent.json', '{망가짐');
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', `const c=require(${JSON.stringify(path.join(root, 'dist/services/consent'))});const a=c.agreed('5');c.agree('9','discord');console.log(a,c.agreed('9'))`], { cwd: tmp, encoding: 'utf8' });
    assert.equal(r.stdout.trim(), 'false true'); assert.ok(fs.readdirSync('data').some(f => f.startsWith('consent.json.broken-')));
});

test('index.ts가 모든 처리기보다 먼저 동의를 확인하고, 멤버 기능 이벤트마다 확인해요', () => {
    const s = at('src/index.ts'), body = s.slice(s.indexOf('async function handleInteraction'));
    const gate = body.indexOf('await consentGate(interaction)'); assert.ok(gate > 0);
    for (const x of ['handlePermissionInteraction(', 'features.interact(', 'handleTtsPanel(', 'command.execute(', 'handleTicketMenuInteraction(']) assert.ok(body.indexOf(x) > gate, x);
    for (const x of ['handleLevelMessage(message)', 'handleFunMessage(message)', 'handlePlayMessage(message)', 'readAutomatic(message)']) assert.match(s.split('\n').find(l => l.includes(x)), /mayUse\(message\)/, x);
    for (const x of ['handleAutoMod(message)', 'registerServerLog(bot)']) assert.doesNotMatch(s.split('\n').find(l => l.includes(x)), /mayUse|agreed/, x);
});

test('약관과 처리방침 글이 동의 방법과 취소 방법을 알려 줘요', () => {
    for (const f of ['public/terms.html', 'docs/이용약관.md']) { assert.match(at(f), /읽고 동의해야/); assert.match(at(f), /언제든지 취소/); assert.doesNotMatch(at(f), /동의한 것으로 봅니다\.(<\/li>)?\n.*Discord 플랫폼/); }
    for (const f of ['public/privacy.html', 'docs/개인정보처리방침.md']) { assert.match(at(f), /동의한 시각/); assert.match(at(f), /동의를 취소할 때까지/); }
    assert.doesNotMatch(at('public/js/ask.js'), /동의하는 것으로 봐요/); assert.match(at('public/js/ask.js'), /askWithdraw/);
});
