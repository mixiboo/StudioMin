// 서버에서 기능 점검을 걸고 풀어요. 켜져 있는 봇이 몇 초 안에 알아채서 재시작하지 않아도 돼요.
// GitHub Actions의 '기능 점검 걸기'가 쓰고, 서버에서 직접 써도 돼요(저장소 폴더에서 실행).
//   node scripts/maintenance.cjs --mode 걸기 --features tts,levels --minutes 60 --reason "음성을 고치고 있어요"
//   node scripts/maintenance.cjs --mode 풀기 --features tts      (all이면 기능별 점검을 모두 풀어요)
//   --start, --end 는 한국 시간 "2027-01-01 18:00", --urgent true 는 긴급 점검. --json 이면 같은 값을 표준 입력의 JSON으로 받아요.
const path = require('node:path'), fs = require('node:fs');
const M = require(path.join(__dirname, '../dist/services/maintenance'));

function kst(text) {
    if (!text) return null;
    const m = String(text).trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/), t = m ? Date.parse(`${m[1]}T${m[2]}:00+09:00`) : NaN;
    if (!Number.isFinite(t)) throw new Error('시각은 "2027-01-01 18:00"처럼 적어 주세요.');
    return t;
}
const show = t => (t ? new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }) : '직접 풀 때까지');
function run(o, now = Date.now()) {
    const all = Object.keys(M.maintenanceSettings(now).single), ids = String(o.features || '').split(/[\s,]+/).filter(Boolean);
    if (o.mode === '걸기') {
        const startAt = kst(o.start) ?? now, minutes = Number(o.minutes || 0);
        // 풀기를 잊어도 저절로 풀리게 끝나는 시각을 꼭 정해요.
        if (!o.end && !(minutes > 0 && minutes <= 7 * 24 * 60)) throw new Error('점검 시간(분)이나 종료 시각을 적어 주세요.');
        M.setFeatureMaintenance(ids, { urgent: String(o.urgent) === 'true', startAt, endAt: kst(o.end) ?? startAt + minutes * 60_000, reason: o.reason || '' }, now);
    } else if (o.mode === '풀기') { const off = ids.includes('all') ? all : ids; if (off.length) M.setFeatureMaintenance(off, { off: true }, now); else if (!ids.length) throw new Error('풀 기능을 적어 주세요.'); }
    else if (o.mode !== '확인만') throw new Error('할 일은 걸기, 풀기, 확인만 중에서 골라 주세요.');
    const s = M.maintenanceSettings(now), lines = Object.entries(s.single).map(([id, x]) => `${x.urgent ? '[긴급] ' : ''}${id} · ${show(x.startAt)} ~ ${show(x.endAt)}${x.reason ? ` · ${x.reason}` : ''}`);
    for (const r of ['member', 'manager']) if (s[r].status !== 'off') lines.push(`${s[r].name} 전체 · ${s[r].status === 'active' ? '점검 중' : '예정'} · ${show(s[r].endAt)}까지`);
    return lines.length ? lines : ['지금 걸린 점검이 없어요.'];
}
module.exports = { run };
if (require.main === module) {
    require('dotenv').config();
    try {
        const a = process.argv.slice(2), o = a[0] === '--json' ? JSON.parse(fs.readFileSync(0, 'utf8')) : {};
        if (a[0] !== '--json') for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
        if (!o.mode) o.mode = '확인만';
        console.log(run(o).join('\n'));
    } catch (e) { console.error(e.message); process.exit(1); }
}
