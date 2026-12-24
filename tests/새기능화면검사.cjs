// 대시보드(public/admin.html)의 새 기능 화면(KX)만 떼어서, 진짜 기능들이 보내는 화면을 빠짐없이 그리는지 봐요.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { tempData, load, root, fakeGuild } = require('./도우미/가짜서버.cjs');
tempData('kx');
const K = load('features/kit'), { FEATURES, features } = load('features/index'), { SCREENS } = load('features/meta');

const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
function kx(guild) {
    const from = html.indexOf('// ── 새 기능 화면(KX'); assert.ok(from > 0, 'admin.html에 KX 부분이 없어요');
    const code = html.slice(from, html.indexOf('\n// ── ', from + 5));
    const esc = html.match(/^const esc=.*$/m)[0], opt = html.match(/^const opt=.*$/m)[0], n0 = html.match(/n0=(v=>[^,;]+\('ko-KR'\))/)[1];
    const ctx = vm.createContext({
        PAGES: [['raid', '레이드 방어', 'manager'], ['moderation', '자동 관리', 'manager']], PAGE_BOT: {}, PAGE_FEATURE: {}, ICON: {}, PAGE_INFO: {}, VIEWS: {}, UVIEWS: {}, document: { addEventListener() {} },
        G: { id: guild.id, level: 'admin', people: {}, channels: [{ id: 'c-chat', name: '채팅' }], roles: [{ id: guild.id, name: '@everyone' }, { id: 'r-a', name: '회원', assignable: true }, { id: 'r-b', name: '높은 역할', assignable: false }], features: features.state(guild.id, load('services/dashboardAccess').manageMap(guild.id, null, 'admin')) },
    });
    vm.runInContext(`'use strict';${esc}\n${opt}\nconst n0=${n0},person=id=>G.people[id]||{name:id},ovAv=()=>'';\n${code}\n;globalThis.out={KX,kxSection,kxField,kxShell}`, ctx);
    return { ...ctx.out, ctx };
}

test('화면: 모든 기능이 보내는 카드를 빠짐없이 그려요', async () => {
    const { guild } = fakeGuild('900000000000000040'), { kxSection } = kx(guild);
    for (const f of FEATURES) {
        const { sections } = await features.actions[f.id + '.info']({ guild, member: guild.members.cache.get('1'), userId: '1', client: guild.client, level: 'admin', b: {} });
        for (const s of sections) { const out = kxSection(s, 'body'); assert.ok(out.length > 30, `${f.id} ${s.kind}`); assert.doesNotMatch(out, /undefined|\[object|NaN/, `${f.id} ${s.kind}`); }
    }
});
test('화면: 카드 종류마다 내용을 보여 주고, 멤버가 쓴 글은 태그로 읽지 않아요', () => {
    const { guild } = fakeGuild('900000000000000041'), { kxSection, KX } = kx(guild), bad = '<img src=x onerror=alert(1)>"\'', b = [{ label: bad, action: 'x.y', data: { id: bad }, confirm: bad, copy: bad }, { label: '링크', href: 'javascript:alert(1)' }, { label: '좋은 링크', href: 'https://discord.com/x' }];
    const all = [
        { kind: 'intro', text: bad, on: true, commands: [bad], warn: [bad], buttons: b }, { kind: 'list', title: bad, note: bad, empty: '-', buttons: b, items: [{ title: bad, sub: bad, text: bad, badge: bad, tone: 'warn', avatar: bad, image: bad, buttons: b }] },
        { kind: 'stats', title: bad, items: [{ label: bad, value: bad, hint: bad }] }, { kind: 'bars', title: bad, note: bad, items: [{ label: bad, value: 3, text: bad, mine: true }, { label: '0', value: 0 }] },
        { kind: 'line', title: bad, points: [{ label: bad, value: 4 }, { label: '나', value: 0 }], unit: bad }, { kind: 'table', title: bad, head: [bad], rows: [[bad]], empty: '-' }, { kind: 'note', title: bad, text: bad, tone: 'warn', buttons: b }, { kind: 'image', title: bad, src: bad, alt: bad, note: bad, buttons: b },
    ];
    for (const s of all) { const out = kxSection(s, 'body'); assert.doesNotMatch(out, /<img src=x|javascript:|undefined|NaN/, s.kind); assert.match(out, /&lt;img/, s.kind); }
    assert.match(kxSection(all[6], 'body'), /href="https:\/\/discord\.com\/x"/);
    assert.ok(KX.btns.body.some(x => x.action === 'x.y'), '누르면 할 일은 글이 아니라 목록에 담아 둬요');
    assert.match(kxSection({ kind: 'list', title: '가', empty: '아직 없어요', items: [] }, 'body'), /아직 없어요/); assert.match(kxSection({ kind: 'bars', title: '가', empty: '비었어요', items: [] }, 'body'), /비었어요/);
});
test('화면: 설정 칸 종류를 모두 그려요', () => {
    const { guild } = fakeGuild('900000000000000042'), { kxField } = kx(guild), F = K.F;
    const fields = {
        a: F.toggle(true, '사용'), b: F.int(3, 1, 10, '횟수', { unit: '번', hint: '작은 설명' }), c: F.text('안녕', 20, '한마디', { ph: '예시' }), d: F.area('긴 글', 900, '본문'), e: F.select('y', { x: '가', y: '나' }, '고르기'),
        f: F.channel('채널', { must: true }), g: F.channels('여러 채널'), h: F.role('줄 역할', { give: true }), i: F.roles('여러 역할'), j: F.time('01:00', '시각'), k: F.words(5, 10, '단어'), l: F.rows({ n: F.text('', 10, '이름'), m: F.int(5, 1, 60, '분') }, 3, '단계', { def: [{ n: '하나', m: 7 }] }),
        m: F.datetime('날짜'), n: F.color('#5865F2', '색'), o: F.member('멤버', { byId: true }), p: F.members(3, '멤버들'), q: F.channel('음성', { kind: 'voice' }),
    };
    const out = Object.fromEntries(K.fieldViews(fields, { ...K.defaults(fields), g: ['c-chat', '없는채널'] }, guild).map(v => [v.key, kxField(v, 'body0')]));
    for (const [k, v] of Object.entries(out)) { assert.match(v, new RegExp(`data-kf="body0\\.${k}"`), k); assert.doesNotMatch(v, /undefined|\[object|NaN/, k); }
    assert.match(out.a, /checked/); assert.match(out.b, /min="1" max="10" value="3"/); assert.match(out.b, /번[\s\S]*작은 설명/); assert.match(out.e, /value="y" selected/);
    assert.match(out.g, /# 채팅[\s\S]*삭제된 채널/); assert.match(out.h, /회원/); assert.doesNotMatch(out.h, /높은 역할|everyone/, '줄 수 없는 역할은 고르지 못하게 해요'); assert.match(out.i, /높은 역할/);
    assert.match(out.l, /data-kf="body0\.l\.0\.m"[\s\S]*value="7"/); assert.match(out.m, /datetime-local/); assert.match(out.n, /type="color"/);
});
test('화면: 방금 만든 채널처럼 대시보드 목록에 아직 없는 것도 이름을 보여 줘요', () => {
    const { guild } = fakeGuild('900000000000000044'), { kxField } = kx(guild), F = K.F; guild.channel('c-new', '새 알림'); guild.role('r-new', '새 역할', 2);
    const f = { a: F.channel('채널'), b: F.channels('채널들'), c: F.role('역할'), d: F.member('멤버') }, views = K.fieldViews(f, { a: 'c-new', b: ['c-new'], c: 'r-new', d: '1' }, guild), out = views.map(v => kxField(v, 'body0'));
    assert.match(out[0], /value="c-new" selected># 새 알림/); assert.match(out[1], /data-v="c-new"># 새 알림/); assert.match(out[2], /value="r-new" selected>새 역할/); assert.match(out[3], new RegExp(guild.members.cache.get('1').displayName));
    for (const o of out) assert.doesNotMatch(o, /삭제된|고를 수 없는/);
});
test('화면: 메뉴마다 탭을 보여 주고, 켜진 기능에 표시해요', () => {
    const { guild } = fakeGuild('900000000000000043'), { kxShell, ctx } = kx(guild);
    for (const s of SCREENS) {
        const out = kxShell(s.id); for (const t of s.tabs) assert.ok(out.includes(`data-kt="${t.id}"`), t.name);
        assert.equal(typeof ctx.VIEWS[s.id], 'function'); assert.equal(ctx.PAGE_BOT[s.id], s.bot); assert.equal(ctx.PAGE_FEATURE[s.id].feature, s.maint); assert.ok(ctx.ICON[s.id] && ctx.PAGE_INFO[s.id].length === 3, s.id);
    }
});
