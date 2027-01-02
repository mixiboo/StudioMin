// 자주 바뀌는 파일을 모아서 저장해요. 바뀔 때마다 파일 전체를 쓰면 그동안 봇이 멈칫해서, 여러 번 바뀐 것을 한 번에 써요.
// 봇이 꺼질 때는 남은 것을 바로 저장해요. 서버가 갑자기 꺼진 때만 마지막 gap 동안의 변화를 잃을 수 있으니, 포인트처럼 잃으면 안 되는 것에는 쓰지 않아요.

const all = new Set<() => void>();
let hooked = false;

export function saver(name: string, write: () => void, gap: number) {
    let timer: NodeJS.Timeout | undefined, last = 0;
    const flush = () => { if (!timer) return; clearTimeout(timer); timer = undefined; last = Date.now(); write(); };
    const quiet = () => { try { flush(); } catch (e) { console.error(`${name}을(를) 저장하지 못했어요:`, (e as Error)?.message); later(); } };
    function later() { if (timer) return; timer = setTimeout(quiet, gap); timer.unref(); }
    all.add(flush);
    if (!hooked) { hooked = true; process.on('exit', flushSavers); }
    return {
        /** gap 뒤에 한 번 저장해요. */
        later,
        /** 마지막 저장에서 gap이 지났으면 바로, 아니면 모아서 저장해요. */
        soon() { const calm = Date.now() - last >= gap; later(); if (calm) quiet(); },
        /** 남은 것이 있으면 지금 저장해요. */
        flush,
    };
}
export function flushSavers() { for (const f of all) try { f(); } catch (e) { console.error('모아 둔 기록 저장 실패:', (e as Error)?.message); } }
