// 프로필 카드에 넣는 이모지 그림(assets/emoji)을 만들어요. 뱃지나 펫을 새로 추가했을 때만 실행하면 돼요.
// Noto Color Emoji 글꼴이 있는 컴퓨터에서: npm run build && node scripts/이모지그림만들기.cjs
const fs = require('node:fs'), path = require('node:path');
const { createCanvas } = require('@napi-rs/canvas');
const { BADGES } = require('../dist/services/playBadges'), { SPECIES, STAGE_CROWNS } = require('../dist/services/playPets');
const out = path.join(__dirname, '..', 'assets', 'emoji'); fs.mkdirSync(out, { recursive: true });
const list = new Set(['🥚', '🐾', '💕', ...BADGES.map(b => b.emoji), ...Object.values(SPECIES).flatMap(s => [s.baby, s.adult]), ...Object.values(STAGE_CROWNS)]);
for (const e of list) {
    const c = createCanvas(112, 112), x = c.getContext('2d');
    x.font = '88px "Noto Color Emoji"'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const m = x.measureText(e); x.fillText(e, 56, 56 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    fs.writeFileSync(path.join(out, [...e].filter(q => q !== '\ufe0f').map(q => q.codePointAt(0).toString(16)).join('-') + '.png'), c.toBuffer('image/png'));
}
console.log(`이모지 그림 ${list.size}개를 만들었어요.`);
