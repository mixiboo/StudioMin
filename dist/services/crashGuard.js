"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WINDOW = exports.LIMIT = void 0;
exports.resetCrashGuard = resetCrashGuard;
exports.noteCrash = noteCrash;
exports.guardCrashes = guardCrashes;
const discord_js_1 = require("discord.js");
exports.LIMIT = 20, exports.WINDOW = 60000;
let times = [], leaving = false;
function resetCrashGuard() { times = []; leaving = false; }
function noteCrash(where, error, giveUp, now = Date.now()) {
    console.error(`[처리하지 못한 오류] ${where}:`, error);
    times = [...times.filter(t => t > now - exports.WINDOW), now];
    if (leaving || times.length < exports.LIMIT)
        return;
    leaving = true;
    console.error(`[처리하지 못한 오류] 1분 안에 ${exports.LIMIT}번이나 나서 봇을 다시 켜요.`);
    giveUp();
}
function guardCrashes(bots, giveUp) {
    for (const bot of bots)
        bot?.on(discord_js_1.Events.Error, e => noteCrash('디스코드 이벤트', e, giveUp));
    process.on('unhandledRejection', e => noteCrash('기다리던 일', e, giveUp));
    process.on('uncaughtException', e => noteCrash('실행 중', e, giveUp));
}
