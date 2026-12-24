const busy = new Set<string>();
/** 같은 일을 두 사람이 동시에 하지 않게 막아요. */
export async function ensureNoRace<T>(key: string, fn: () => T | Promise<T>): Promise<T> {
    if (busy.has(key)) throw new Error('다른 분이 지금 처리하고 있어요. 잠시 뒤 다시 해 주세요.');
    busy.add(key); try { return await fn(); } finally { busy.delete(key); }
}
const queues = new Map<string, Promise<unknown>>();
/** 같은 이름의 일을 차례로 해요(여러 명이 한꺼번에 들어올 때처럼). */
export function inOrder<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const next = (queues.get(key) ?? Promise.resolve()).then(fn, fn); queues.set(key, next);
    const done = () => { if (queues.get(key) === next) queues.delete(key); }; next.then(done, done); return next;
}
