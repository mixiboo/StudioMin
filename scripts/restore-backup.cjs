// 기록 백업을 열어서 파일로 풀어요. 기록 파일을 바로 덮어쓰지 않고, 정한 빈 폴더에만 풀어요.
//   node scripts/restore-backup.cjs --out 되살린기록 studiomin-2027-01-02.smbk
//   DM에서 여러 조각(.1, .2 …)으로 받았으면 순서대로 모두 적어 주세요. 열쇠는 물어보면 붙여 넣어요(BACKUP_KEY로 줘도 돼요).
// 되살리는 순서: pm2 stop studiomin → 푼 폴더 안의 파일을 저장소 폴더에 복사 → pm2 start studiomin
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), readline = require('node:readline/promises');

function restore(parts, key, out) {
    const { unseal } = require('../dist/services/dataBackup');
    let plain; try { plain = unseal(Buffer.concat(parts.map(f => fs.readFileSync(f))), key); } catch (e) { throw new Error(/백업 파일이/.test(e.message) ? e.message : '열 수 없어요. 열쇠가 맞는지, 조각을 순서대로 모두 적었는지 확인해 주세요.'); }
    const { at, files } = JSON.parse(zlib.gunzipSync(plain).toString('utf8')), root = path.resolve(out);
    if (fs.existsSync(root) && fs.readdirSync(root).length) throw new Error('비어 있지 않은 폴더예요. 새 폴더 이름을 적어 주세요.');
    for (const [name, body] of Object.entries(files)) {
        const f = path.resolve(root, name); if (!f.startsWith(root + path.sep)) throw new Error('이상한 파일 이름이 있어서 멈췄어요: ' + name);
        fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(body, 'base64'), { mode: 0o600 });
    }
    return { at, count: Object.keys(files).length, root };
}
module.exports = { restore };
if (require.main === module) (async () => {
    const a = process.argv.slice(2), n = a.indexOf('--out'), out = n < 0 ? '' : a.splice(n, 2)[1];
    if (!out || !a.length) throw new Error('쓰는 법: node scripts/restore-backup.cjs --out <새 폴더> <백업 파일...>');
    let key = process.env.BACKUP_KEY; if (!key) { const r = readline.createInterface({ input: process.stdin, output: process.stdout }); key = await r.question('백업 열쇠: '); r.close(); }
    const r = restore(a, key.trim(), out);
    console.log(`${new Date(r.at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} 백업의 파일 ${r.count}개를 ${r.root}에 풀었어요.`);
})().catch(e => { console.error(e.message); process.exitCode = 1; });
