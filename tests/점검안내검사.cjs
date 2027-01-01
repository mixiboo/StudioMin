const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { EventEmitter } = require('node:events');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-notice-'));
for (const [k, f] of [['MAINTENANCE_FILE', 'maintenance'], ['PANEL_NOTICE_FILE', 'panel-notice'], ['ANNOUNCEMENTS_FILE', 'announcements'], ['TTS_SETTINGS_FILE', 'tts'], ['TEMP_VOICE_FILE', 'tv']]) process.env[k] = path.join(tmp, f + '.json');
process.env.DASHBOARD_DEVELOPER_IDS = '99';
const { ChannelType } = require('discord.js');
const M = require('../dist/services/maintenance');
const { PANELS, cleanEmbed, panelFeature, startPanelNotices, syncPanels } = require('../dist/services/panelNotice');
const { MAINT_COLOR, isFeatureBlocked, maintenanceEmbed, maintenanceOf, maintenanceReply, setFeatureMaintenance, setMaintenance } = M;
const reset = () => { setMaintenance('member', { reset: true }); setMaintenance('manager', { reset: true }); for (const id of Object.keys(M.maintenanceSettings().single)) setFeatureMaintenance([id], { off: true }); };

test('점검 카드: 노란색, 긴급은 빨간색이고 점검일시·점검종료·점검사유가 나와요', () => {
    const now = Date.now(), end = now + 3600_000, s = t => Math.floor(t / 1000);
    setFeatureMaintenance(['tts'], { endAt: end, reason: '음성 서버 교체' }, now);
    const e = maintenanceEmbed('member', 'tts', 'TTS');
    assert.equal(e.color, 0xFEE75C); assert.equal(e.title, '🛠️ TTS 기능은 점검중입니다.');
    assert.deepEqual(e.fields.map(f => f.name), ['점검일시', '점검종료', '점검사유']); assert.ok(e.fields[0].value.includes(`<t:${s(now)}:f>`) && e.fields[1].value.includes(`<t:${s(end)}:R>`)); assert.equal(e.fields[2].value, '음성 서버 교체');
    setFeatureMaintenance(['tts'], { urgent: true });
    const u = maintenanceEmbed('member', 'tts', 'TTS');
    assert.equal(u.color, MAINT_COLOR.urgent); assert.equal(u.title, '🚨 TTS 기능은 긴급 점검중입니다.'); assert.deepEqual(u.fields.map(f => f.name), ['점검일시', '점검종료']); assert.match(u.fields[1].value, /아직 정해지지/);
    assert.equal(maintenanceReply('member', 'tts').embeds[0].color, 0xED4245);
    assert.match(M.maintenancePlainMessage('member', Date.now(), 'tts'), /TTS.* 기능은 긴급 점검중입니다/);
    reset(); assert.equal(maintenanceEmbed('member', 'tts'), null);
});

test('기능 하나만 점검하면 그 기능만 멈추고, 시작 전과 끝난 뒤에는 그대로 써요', () => {
    const now = Date.now();
    setFeatureMaintenance(['tts', 'tickets'], { startAt: now + 60_000, endAt: now + 120_000, reason: '가' });
    const at = (r, f, t, o) => isFeatureBlocked(r, f, { now: t, ...o });
    assert.equal(at('member', 'tts', now), false); assert.equal(at('member', 'tts', now + 60_000), true); assert.equal(at('member', 'tts', now + 120_000), false);
    assert.equal(at('manager', 'tickets', now + 60_000), true); assert.equal(at('member', 'levels', now + 60_000), false); assert.equal(at('member', 'tts', now + 60_000, { userId: '99' }), false);
    // 봇 전체 점검과 겹치면 긴급이 먼저, 그다음은 기능만 건 점검이 먼저예요
    setMaintenance('member', { enabled: true, reason: '나' }); assert.equal(maintenanceOf('member', 'tts', now + 60_000).reason, '가');
    setMaintenance('member', { urgent: true }); assert.equal(maintenanceOf('member', 'tts', now + 60_000).reason, '나');
    assert.throws(() => setFeatureMaintenance(['없는기능'], {}), /없는 기능/); assert.throws(() => setFeatureMaintenance(['tts'], { endAt: now - 1 }), /뒤여야|지났어요/);
    reset();
});

test('패널만 골라내고 투표나 자랑 글은 넘어가요', () => {
    const comp = (customId, label) => ({ components: [{ components: [{ customId, label }] }] });
    for (const id of ['tts:join', 'tv:mute', 'recruit:open:1', 'tier:register', 'fun:checkin', 'pet:open:home', 'confess:open', 'create-ticket-menu', 'verify:start', 'form:open:a', 'mtr:b:1', 'suggest:new', 'onboard:start']) {
        const a = panelFeature(comp(id)), b = M.featureForCustomId(id); assert.deepEqual([a.role, a.feature], [b.role, b.feature], id);
    }
    for (const [, role, f] of PANELS) assert.equal(M.roleOfFeature(f), role);
    for (const id of ['poll:0', 'recruit:accept', 'report:do:warn:1', 'close-ticket-button', null]) assert.equal(panelFeature(comp(id)), null);
    assert.equal(panelFeature(comp('pet:open:home', '나도 키우기')), null);
    // 첨부 그림은 첨부 이름으로, 다른 그림은 그대로
    assert.equal(cleanEmbed({ image: { url: 'https://cdn.discordapp.com/attachments/1/2/a.png?ex=1' } }, '1').image.url, 'attachment://a.png');
    assert.equal(cleanEmbed({ image: { url: 'https://x.com/a.png' }, type: 'rich' }, '1').image.url, 'https://x.com/a.png');
});

/** 채널 하나와 글 몇 개만 있는 가짜 봇 */
function fakeBot() {
    const bot = new EventEmitter(), list = new Map(), count = { edits: 0, lists: 0 };
    const fetch = async q => {
        if (q && typeof q === 'object' && q.limit) { count.lists++; return list; }
        const m = list.get(typeof q === 'string' ? q : q.message); if (!m) throw Object.assign(new Error('없어요'), { code: 10008 }); return m;
    };
    const ch = { id: 'c1', type: ChannelType.GuildText, isTextBased: () => true, permissionsFor: () => ({ has: () => true }), messages: { fetch } };
    const guild = { id: 'g1', members: { me: {} }, channels: { cache: new Map([['c1', ch]]) } };
    Object.assign(bot, { user: { id: 'bot' }, isReady: () => true, guilds: { cache: new Map([['g1', guild]]) }, channels: { fetch: async () => ch } });
    const put = (m, embeds, rows) => { m.raw = { embeds, rows }; m.embeds = embeds.map(e => ({ ...e, toJSON: () => e })); m.components = rows.map(r => ({ components: r.components.map(c => ({ customId: c.custom_id, label: c.label })), toJSON: () => r })); };
    const add = (id, customId, title, author = 'bot') => {
        const m = { id, guildId: 'g1', channelId: 'c1', content: '원래 글', author: { id: author }, client: bot, edit: async o => { count.edits++; assert.ok(!('content' in o)); put(m, o.embeds, o.components); } };
        put(m, [{ title }], [{ type: 1, components: [{ type: 2, style: 1, custom_id: customId, label: '누르기' }, { type: 2, style: 5, url: 'https://x', label: '대시보드' }] }]); list.set(id, m); return m;
    };
    return { bot, add, put, list, count };
}

test('점검을 걸면 패널이 카드로 바뀌고 버튼이 잠기고, 끝나면 원래대로 돌아와요', async () => {
    const { bot, add, put, list, count } = fakeBot();
    const tts = add('1', 'tts:join', 'TTS 패널'), fun = add('2', 'fun:checkin', '출석'), other = add('4', 'tts:join', '다른 봇', 'someone'), first = structuredClone(tts.raw);
    clearInterval(startPanelNotices([bot, null]));
    await syncPanels(); assert.equal(count.edits + count.lists, 0); // 점검이 없으면 아무 일도 안 해요
    setFeatureMaintenance(['tts'], { endAt: Date.now() + 60_000, reason: '업데이트' });
    await syncPanels();
    assert.equal(tts.raw.embeds.length, 1); assert.equal(tts.raw.embeds[0].title, '🛠️ TTS 기능은 점검중입니다.');
    assert.deepEqual(tts.raw.rows[0].components.map(c => !!c.disabled), [true, false]); assert.equal(fun.raw.embeds[0].title, '출석'); assert.equal(other.raw.embeds[0].title, '다른 봇');
    const n = count.edits; await syncPanels(); assert.equal(count.edits, n); assert.equal(count.lists, 1); // 바뀐 게 없으면 다시 고치지 않고, 훑는 것도 한 번이에요
    // 긴급으로 바꾸기, 점검 중에 새로 올린 패널, 점검 중에 새로 고쳐진 패널
    const tv = add('5', 'tv:mute', '음성방'); bot.emit('messageCreate', tv);
    setFeatureMaintenance(['tts', 'tempvoice'], { urgent: true }); await syncPanels();
    assert.equal(tts.raw.embeds[0].color, 0xED4245); assert.match(tv.raw.embeds[0].title, /내 음성채널 기능은 긴급/);
    put(tts, [{ title: 'TTS 패널 2' }], first.rows); bot.emit('messageUpdate', null, tts); await syncPanels(); assert.match(tts.raw.embeds[0].title, /긴급/);
    list.delete('5'); // 사람이 지운 패널
    reset(); await syncPanels();
    assert.deepEqual(tts.raw, { embeds: [{ title: 'TTS 패널 2' }], rows: first.rows }); assert.equal(tts.content, '원래 글');
    const saved = JSON.parse(fs.readFileSync(process.env.PANEL_NOTICE_FILE, 'utf8')).guilds.g1.panels;
    assert.equal(saved['5'], undefined); assert.ok(Object.values(saved).every(p => p.s === '' && !p.o));
});

test('점검하는 동안 예약 공지를 미뤄 두었다가 끝나면 올려요', async () => {
    const A = require('../dist/services/announcements'), B = require('../dist/bots'), sent = [], now = Date.now();
    const client = { isReady: () => true, guilds: { cache: new Map() }, channels: { cache: new Map(), fetch: async () => ({ isTextBased: () => true, send: async m => { sent.push(m); } }) } }; B.setBots(client, null);
    fs.writeFileSync(process.env.ANNOUNCEMENTS_FILE, '{"items":[]}');
    A.addAnnouncement ? A.addAnnouncement({ guildId: 'g1', channelId: 'c1', title: '공지', content: '내용', color: 1, nextAt: now + 60_000, repeat: 'once', creatorId: 'u' }) : assert.fail('예약 공지를 만드는 함수 이름을 확인해 주세요');
    setFeatureMaintenance(['announce'], {}, now); await A.runDue(client, now + 120_000); assert.equal(sent.length, 0);
    setFeatureMaintenance(['announce'], { off: true }); await A.runDue(client, now + 5 * 3600_000); assert.equal(sent.length, 1);
});

test('서버 명령(scripts/maintenance.cjs)으로 걸고 풀면 켜져 있는 봇이 알아채요', async () => {
    const cli = o => spawnSync(process.execPath, [path.join(__dirname, '../scripts/maintenance.cjs'), '--json'], { input: JSON.stringify(o), encoding: 'utf8', env: process.env });
    assert.equal(isFeatureBlocked('member', 'levels'), false);
    const on = cli({ mode: '걸기', features: 'levels, backup', minutes: '30', start: '', end: '', reason: '순위 고치기', urgent: 'false' }); assert.equal(on.status, 0, on.stderr); assert.match(on.stdout, /levels[\s\S]*순위 고치기/);
    await new Promise(r => setTimeout(r, 1100));
    assert.equal(isFeatureBlocked('member', 'levels'), true); assert.equal(isFeatureBlocked('manager', 'backup'), true);
    assert.equal(cli({ mode: '걸기', features: 'levels', minutes: '' }).status, 1); assert.equal(cli({ mode: '걸기', features: 'x', minutes: '5' }).status, 1); // 끝나는 시각과 기능은 꼭 있어야 해요
    assert.match(cli({ mode: '풀기', features: 'all' }).stdout, /걸린 점검이 없어요/);
    await new Promise(r => setTimeout(r, 1100)); assert.equal(isFeatureBlocked('member', 'levels'), false);
});

test('대시보드: 점검 중인 메뉴도 열려서 안내를 볼 수 있어요', () => {
    const html = fs.readFileSync(path.join(__dirname, '../public/admin.html'), 'utf8'), ask = fs.readFileSync(path.join(__dirname, '../public/js/ask.js'), 'utf8');
    for (const w of ['점검일시', '점검종료', '점검사유']) assert.match(html, new RegExp(`<dt>${w}</dt>`));
    assert.doesNotMatch(html, /b\.disabled=blocked/); assert.match(html, /dev\.maintenance\.feature/); assert.doesNotMatch(ask, /disabled title="/);
});
