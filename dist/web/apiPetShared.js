"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.done = exports.uid = exports.bare = void 0;
const playRun_1 = require("../services/playRun");
const petRun_1 = require("../services/petRun");
const ID = /^\d{5,25}$/;
const bare = (s) => s.replace(/\*\*|\\(?=[^\w\s])/g, '');
exports.bare = bare;
const uid = (v) => { const s = String(v || ''); if (!ID.test(s))
    throw new Error('멤버를 골라 주세요.'); return s; };
exports.uid = uid;
const done = (c, lines, extra = {}) => { (0, playRun_1.progress)(c.guild.id, c.userId); (0, petRun_1.touchPanel)(c.guild.id); return { message: (0, exports.bare)([...lines, ...(0, playRun_1.takeNews)(c.guild.id, c.userId)].filter(Boolean).join('\n')), ...extra }; };
exports.done = done;
