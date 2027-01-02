"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.saver = saver;
exports.flushSavers = flushSavers;
const all = new Set();
let hooked = false;
function saver(name, write, gap) {
    let timer, last = 0;
    const flush = () => { if (!timer)
        return; clearTimeout(timer); timer = undefined; last = Date.now(); write(); };
    const quiet = () => { try {
        flush();
    }
    catch (e) {
        console.error(`${name}을(를) 저장하지 못했어요:`, e?.message);
        later();
    } };
    function later() { if (timer)
        return; timer = setTimeout(quiet, gap); timer.unref(); }
    all.add(flush);
    if (!hooked) {
        hooked = true;
        process.on('exit', flushSavers);
    }
    return {
        later,
        soon() { const calm = Date.now() - last >= gap; later(); if (calm)
            quiet(); },
        flush,
    };
}
function flushSavers() { for (const f of all)
    try {
        f();
    }
    catch (e) {
        console.error('모아 둔 기록 저장 실패:', e?.message);
    } }
