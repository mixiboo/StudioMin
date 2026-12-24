"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureNoRace = ensureNoRace;
exports.inOrder = inOrder;
const busy = new Set();
async function ensureNoRace(key, fn) {
    if (busy.has(key))
        throw new Error('다른 분이 지금 처리하고 있어요. 잠시 뒤 다시 해 주세요.');
    busy.add(key);
    try {
        return await fn();
    }
    finally {
        busy.delete(key);
    }
}
const queues = new Map();
function inOrder(key, fn) {
    const next = (queues.get(key) ?? Promise.resolve()).then(fn, fn);
    queues.set(key, next);
    const done = () => { if (queues.get(key) === next)
        queues.delete(key); };
    next.then(done, done);
    return next;
}
