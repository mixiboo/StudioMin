"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SLOW_MS = void 0;
exports.resetSpeed = resetSpeed;
exports.speedReport = speedReport;
exports.guardSlow = guardSlow;
const discord_js_1 = require("discord.js");
exports.SLOW_MS = 1500;
const rows = new Map();
function note(name, ms, rescued) {
    const r = rows.get(name) ?? { n: 0, total: 0, max: 0, rescued: 0 };
    r.n++;
    r.total += ms;
    r.max = Math.max(r.max, ms);
    if (rescued)
        r.rescued++;
    rows.set(name, r);
}
function resetSpeed() { rows.clear(); }
function speedReport() {
    const list = [...rows].map(([name, r]) => ({ name, n: r.n, avg: r.total / r.n, max: r.max, rescued: r.rescued }));
    const n = list.reduce((a, r) => a + r.n, 0);
    return { n, avg: n ? list.reduce((a, r) => a + r.avg * r.n, 0) / n : 0, slow: list.filter(r => r.rescued).sort((a, b) => b.rescued - a.rescued || b.max - a.max) };
}
function asEdit(o) {
    if (typeof o === 'string' || !o)
        return o;
    const { ephemeral: _e, fetchReply: _f, withResponse: _w, flags, ...rest } = o;
    const left = flags === undefined ? 0 : new discord_js_1.MessageFlagsBitField(flags).remove(discord_js_1.MessageFlags.Ephemeral).bitfield;
    return left ? { ...rest, flags: left } : rest;
}
function guardSlow(i, ms = exports.SLOW_MS) {
    const x = i, at = Date.now(), name = i.commandName;
    const reply = x.reply.bind(x), defer = x.deferReply.bind(x), modal = x.showModal?.bind(x);
    let begun = false, rescue;
    const timer = setTimeout(() => {
        if (begun || x.replied || x.deferred)
            return;
        rescue = defer({ flags: discord_js_1.MessageFlags.Ephemeral }).then(() => { note(name, Date.now() - at, true); return true; }, () => false);
    }, ms);
    timer.unref();
    const first = async (run) => {
        const mine = !begun;
        begun = true;
        clearTimeout(timer);
        const r = await run();
        if (mine)
            note(name, Date.now() - at, false);
        return r;
    };
    x.reply = async (o) => rescue && await rescue ? x.editReply(asEdit(o)) : first(() => reply(o));
    x.deferReply = async (o) => rescue && await rescue ? undefined : first(() => defer(o));
    if (modal)
        x.showModal = async (...a) => { if (rescue && await rescue)
            throw new Error('입력 창을 여는 데 시간이 걸렸어요. 명령어를 다시 한 번 써 주세요.'); return first(() => modal(...a)); };
    return () => clearTimeout(timer);
}
