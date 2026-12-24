// 펫 집과 펫 옷에 쓰는 그림(assets/room)을 만들어요. 가구나 펫 종류를 새로 추가했을 때만 실행하면 돼요.
// 원본 그림은 Noto Emoji(Google, Apache License 2.0)예요. 임시 폴더에서 `npm pack @iconify-json/noto` 를 받아 풀고:
//   npm run build && node scripts/펫집그림만들기.cjs <임시 폴더>/package
const fs = require('node:fs'), path = require('node:path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const src = process.argv[2]; if (!src) { console.error('받은 @iconify-json/noto 폴더를 적어 주세요.'); process.exit(1); }
const icons = JSON.parse(fs.readFileSync(path.join(src, 'icons.json'), 'utf8')), chars = JSON.parse(fs.readFileSync(path.join(src, 'chars.json'), 'utf8'));
const { HOUSE_ITEMS } = require('../dist/services/petHouseItems'), { SPECIES } = require('../dist/services/playPets'), { EXTRA_ART } = require('../dist/services/petRoom');
const SIZE = 256, out = path.join(__dirname, '..', 'assets', 'room'); fs.mkdirSync(out, { recursive: true });
const code = e => [...e].filter(c => c !== '\ufe0f').map(c => c.codePointAt(0).toString(16)).join('-');
(async () => {
    const list = new Set(['🥚', ...EXTRA_ART, ...Object.values(HOUSE_ITEMS).flatMap(i => i.art ? [i.art] : []), ...Object.values(SPECIES).flatMap(s => [s.baby, s.adult])]); let bytes = 0;
    for (const e of list) {
        const id = code(e), name = chars[id] ?? chars[id + '-fe0f'], icon = icons.icons[name] ?? icons.icons[icons.aliases?.[name]?.parent]; if (!icon) throw new Error(`그림을 찾지 못했어요: ${e} (${id})`);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128" width="${SIZE}" height="${SIZE}">${icon.body}</svg>`;
        const c = createCanvas(SIZE, SIZE); c.getContext('2d').drawImage(await loadImage(Buffer.from(svg)), 0, 0, SIZE, SIZE);
        const webp = await c.encode('webp', 88); bytes += webp.length; fs.writeFileSync(path.join(out, id + '.webp'), webp);
    }
    console.log(`그림 ${list.size}개를 만들었어요(${Math.round(bytes / 1024)}KB).`);
})().catch(e => { console.error(e.message); process.exit(1); });
