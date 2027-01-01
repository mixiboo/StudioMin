"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asDoer = void 0;
exports.onSettingChange = onSettingChange;
exports.settingChanged = settingChanged;
const node_async_hooks_1 = require("node:async_hooks");
const doer = new node_async_hooks_1.AsyncLocalStorage();
let heard = null;
const asDoer = (id, web, fn) => doer.run({ id, web }, fn);
exports.asDoer = asDoer;
function onSettingChange(fn) { heard = fn; }
function settingChanged(part, guildId, before, after) {
    const who = doer.getStore();
    if (!who || !heard)
        return;
    try {
        heard({ part, guildId, before: structuredClone(before), after: structuredClone(after), by: who.id, web: who.web });
    }
    catch (e) {
        console.error('설정 바꾼 기록 실패:', e?.message);
    }
}
