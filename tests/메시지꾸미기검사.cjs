const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
globalThis.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const { mfRender: r } = require(path.join(root, 'public/js/message-format.js'));
const { FORMATS, FORMAT_GROUPS, searchFormats } = require('../dist/services/textFormats');
const cmd = require('../dist/commands/message-format');

test('서식 목록: 이름이 겹치지 않고 디스코드 한도 안에 들어요', () => {
    assert.equal(new Set(FORMATS.map(x => x.id)).size, FORMATS.length);
    for (const g of FORMAT_GROUPS) { const n = FORMATS.filter(x => x.group === g.id).length; assert.ok(n > 0 && n <= 25, g.id); }
    for (const x of FORMATS) {
        assert.ok(FORMAT_GROUPS.some(g => g.id === x.group), x.id); assert.ok(x.code.length <= 2000, x.id);
        for (const e of cmd.formatEmbeds(x)) assert.ok(e.toJSON().description.length <= 4096);
    }
    assert.equal(searchFormats('굵게')[0].id, 'bold'); assert.ok(searchFormats('||').some(x => x.id === 'spoiler')); assert.equal(searchFormats('없는서식이름').length, 0);
});

test('미리보기: 디스코드 서식을 알아들어요', () => {
    const p = s => `<div class="mf-p">${s}</div>`;
    assert.equal(r('**굵게** *기울임* __밑줄__ ~~취소~~'), p('<strong>굵게</strong> <em>기울임</em> <u>밑줄</u> <s>취소</s>'));
    assert.equal(r('***둘 다***'), p('<strong><em>둘 다</em></strong>'));
    assert.equal(r('\\*그대로\\*'), p('*그대로*'));
    assert.equal(r('snake_case_name'), p('snake_case_name'));
    assert.equal(r('# 제목\n본문'), '<div class="mf-h1">제목</div>' + p('본문'));
    assert.equal(r('#제목 아님'), p('#제목 아님')); assert.equal(r('#### 네 개'), p('#### 네 개'));
    assert.equal(r('-# 작게'), '<div class="mf-sub">작게</div>');
    assert.match(r('- 하나\n  - 안쪽'), /--l:0.*--l:1/); assert.match(r('3. 셋\n3. 넷'), /3\..*4\./);
    assert.match(r('>>> 하나\n둘\n\n셋'), /^<div class="mf-q">.*셋<\/div><\/div>$/);
    assert.match(r('```diff\n+ 추가\n- 삭제\n```'), /<pre><span class="mf-add">\+ 추가<\/span>\n<span class="mf-del">- 삭제<\/span><\/pre>/);
    assert.match(r('```cs\n"글" 21 // 말\n```'), /mf-str.*mf-num.*mf-com/); assert.match(r('```yaml\n인원: 5\n```'), /mf-attr.*mf-num/);
    assert.match(r('```ansi\n\u001b[1;31m빨강\u001b[0m 보통\n```'), /color:#dc322f;font-weight:700;">빨강<\/span> 보통/);
    assert.match(r('```\n**그대로**\n```'), /<pre>\*\*그대로\*\*<\/pre>/);
    assert.match(r('<t:1798729200:D>'), /mf-time/); assert.match(r('||비밀||'), /mf-sp/);
    for (const x of FORMATS) assert.ok(r(x.code), x.id);
});

test('미리보기: 적은 글이 HTML로 실행되지 않고, 이상한 글에도 멈추지 않아요', () => {
    const bad = '<img src=x onerror=alert(1)>';
    for (const s of [bad, `**${bad}**`, `# ${bad}`, '```js\n' + bad + '\n```', '```ansi\n' + bad + '\n```', '```diff\n+' + bad + '\n```', '`' + bad + '`', `||${bad}||`, `[${bad}](https://a.com/"onclick="x)`, `<:"><img:1>`, `</${bad}:1>`, `> ${bad}`]) assert.ok(!/<img src=x|"onclick/.test(r(s)), s);
    assert.ok(!/href|javascript:/.test(r('[x](javascript:alert(1))').replace('[x](javascript:', '')));
    const t = Date.now();
    for (const s of ['*', '**', '_', '__', '|', '||', '`', '```', '~~', '> ', '\\', '[', '<', '- ', '*a ', '**a*', '_a__', '\n', '# ']) r(s.repeat(Math.floor(4000 / s.length)));
    assert.ok(Date.now() - t < 5000, `${Date.now() - t}ms`);
});

test('/메시지꾸미기: 고르고 복사할 글을 열어요', async () => {
    let sent; const base = { guildId: '1', inGuild: () => true, isModalSubmit: () => false, isMessageComponent: () => true, isStringSelectMenu: () => false, isButton: () => false };
    await cmd.execute({ ...base, options: { getString: () => 'diff' }, reply: async x => { sent = x; } });
    assert.ok(sent.ephemeral); assert.match(sent.embeds[1].toJSON().description, /```diff/);
    assert.ok(await cmd.handleMessageFormatInteraction({ ...base, customId: 'msgfmt:item', values: ['ansired'], isStringSelectMenu: () => true, update: async x => { sent = x; } }));
    for (const c of sent.components) c.toJSON();
    assert.ok(await cmd.handleMessageFormatInteraction({ ...base, customId: 'msgfmt:copy:ansired', isButton: () => true, showModal: async x => { sent = x.toJSON(); } }));
    assert.match(JSON.stringify(sent), /31m빨간 글자/);
    let done = 0; assert.ok(await cmd.handleMessageFormatInteraction({ ...base, isMessageComponent: () => false, isModalSubmit: () => true, customId: 'msgfmt:done', deferUpdate: async () => { done++; } })); assert.equal(done, 1);
    assert.equal(await cmd.handleMessageFormatInteraction({ ...base, customId: 'guide:menu' }), false);
});
