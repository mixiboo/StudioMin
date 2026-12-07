"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseDuration = parseDuration;
const ms_1 = __importDefault(require("ms"));
function parseDuration(text) {
    const t = text.replace(/\s+/g, '');
    const units = { '초': 1000, '분': 60000, '시간': 3600000, '일': 86400000, '주': 604800000 };
    const parts = [...t.matchAll(/(\d+(?:\.\d+)?)(초|분|시간|일|주)/g)];
    if (parts.length && parts.map(p => p[0]).join('') === t)
        return parts.reduce((sum, p) => sum + Number(p[1]) * units[p[2]], 0);
    if (/^\d+$/.test(t))
        return Number(t) * 60000;
    const v = (0, ms_1.default)(t);
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
}
