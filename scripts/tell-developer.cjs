// 봇이 꺼져 있어도 개발자에게 디스코드 DM을 보내요. GitHub Actions의 '봇 꺼짐 알림'이 서버에서 실행해요.
// 봇 프로그램과 상관없이 디스코드 주소로 바로 보내요. 보낼 글은 정해 둔 것 중에서만 골라요.
//   node scripts/tell-developer.cjs down|up|test
require('dotenv').config({ quiet: true });
const SAY = {
    down: '🔴 봇이 꺼졌거나 디스코드에 연결되지 않았어요. 몇 분 동안 여러 번 확인했는데 대답이 없었어요.\n대시보드의 봇 상태나 서버에서 `pm2 logs studiomin`을 확인해 주세요. 돌아오면 다시 알려 드릴게요.',
    up: '🟢 봇이 다시 잘 돌아가고 있어요.',
    test: '🔔 봇 꺼짐 알림을 시험하고 있어요. 봇이 꺼지면 이렇게 알려 드릴게요.',
};
async function tell(what, env = process.env, get = fetch) {
    if (!Object.hasOwn(SAY, what)) throw new Error('down, up, test 중에서 골라 주세요.');
    const call = async (url, body) => { const r = await get('https://discord.com/api/v10' + url, { method: 'POST', headers: { Authorization: `Bot ${env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }); if (!r.ok) throw new Error(`디스코드가 ${r.status}로 답했어요.`); return r.json(); };
    const ids = [...new Set((env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean))]; let ok = 0;
    for (const id of ids) try { await call(`/channels/${(await call('/users/@me/channels', { recipient_id: id })).id}/messages`, { content: SAY[what] }); ok++; } catch (e) { console.error('DM을 보내지 못했어요:', e.message); }
    if (!ok) throw new Error('DM을 보낸 사람이 없어요.');
}
module.exports = { tell };
if (require.main === module) tell(process.argv[2]).then(() => console.log('DM을 보냈어요.'), e => { console.error(e.message); process.exitCode = 1; });
