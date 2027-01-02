import { countPeople, fixes, healthInfo, isFix, ownList, runChecks } from '../services/botHealth';

// 개발자 설정 '봇 상태'. 모두 개발자 계정만 쓸 수 있어요.
type Ctx = { b: any };
export const healthActions: Record<string, (c: Ctx) => unknown> = {
    'dev.health.info': c => healthInfo(Date.now(), ownList(c.b.skip), Number(c.b.have) || 0),
    'dev.health.check': () => runChecks(),
    'dev.health.people': () => countPeople(),
    'dev.health.fix': async c => { const op: unknown = c.b.op; if (!isFix(op)) throw new Error("고칠 것을 골라 주세요."); return { message: await fixes[op](), checks: op === 'restart' ? null : await runChecks() }; },
};
export const healthDevActions = Object.keys(healthActions);
