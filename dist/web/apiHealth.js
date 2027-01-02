"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthDevActions = exports.healthActions = void 0;
const botHealth_1 = require("../services/botHealth");
exports.healthActions = {
    'dev.health.info': c => (0, botHealth_1.healthInfo)(Date.now(), (0, botHealth_1.ownList)(c.b.skip), Number(c.b.have) || 0),
    'dev.health.check': () => (0, botHealth_1.runChecks)(),
    'dev.health.people': () => (0, botHealth_1.countPeople)(),
    'dev.health.fix': async (c) => { const op = c.b.op; if (!(0, botHealth_1.isFix)(op))
        throw new Error("고칠 것을 골라 주세요."); return { message: await botHealth_1.fixes[op](), checks: op === 'restart' ? null : await (0, botHealth_1.runChecks)() }; },
};
exports.healthDevActions = Object.keys(exports.healthActions);
