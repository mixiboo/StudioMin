"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.liveSyncActions = void 0;
exports.openLive = openLive;
const liveSync_1 = require("../services/liveSync");
const changelog_1 = require("../services/changelog");
const PING_MS = Number(process.env.LIVE_PING_MS) || 25000;
const MAX_PER_USER = 10, MAX_ALL = 300;
const open = new Map();
function openLive(req, res, headers, v) {
    if (open.size >= MAX_ALL || [...open.values()].filter(u => u === v.userId).length >= MAX_PER_USER)
        return false;
    open.set(res, v.userId);
    res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    const send = (event, data) => { if (!res.writableEnded)
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
    let level = v.level, can = v.can;
    const close = () => { clearInterval(ping); off(); open.delete(res); if (!res.writableEnded)
        res.end(); };
    const gone = () => { send('gone', {}); close(); };
    const off = (0, liveSync_1.onLive)(b => {
        if (b.guildId !== v.guildId || (b.memberId && b.memberId !== v.userId))
            return;
        void v.check().then(now => {
            if (!now) {
                gone();
                return;
            }
            const moved = now.level !== level, duty = now.can !== can;
            level = now.level;
            can = now.can;
            if (b.memberId && !moved && !duty)
                return;
            if (b.access && !moved && !duty && level !== 'admin')
                return;
            const shown = level === 'user' ? [] : b.changes.filter(c => !c.byBot).map(c => (0, liveSync_1.changeText)(c));
            send('change', { rev: b.rev, boot: liveSync_1.LIVE_BOOT, level: moved ? level : undefined, duty: duty && !moved ? true : undefined, minor: !b.access && b.changes.every(c => c.room), count: shown.length, first: shown[0], guild: { name: now.guild.name, icon: now.guild.iconURL({ size: 64 }), memberCount: now.guild.memberCount } });
        }).catch(() => close());
    });
    const ping = setInterval(() => { if (!v.alive()) {
        gone();
        return;
    } if (!res.writableEnded)
        res.write(': 연결 유지\n\n'); }, PING_MS);
    ping.unref?.();
    res.on('close', close);
    res.on('error', close);
    req.on('error', close);
    send('hello', { boot: liveSync_1.LIVE_BOOT, rev: (0, liveSync_1.liveRev)(v.guildId), news: changelog_1.CHANGELOG.slice(0, 20).map(e => e.id) });
    return true;
}
const bool = (v, what) => { if (typeof v !== 'boolean')
    throw new Error(`${what} 값을 확인해주세요.`); return v; };
exports.liveSyncActions = {
    'livesync.set': c => {
        if (!Array.isArray(c.b.kinds) || c.b.kinds.some((k) => typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(liveSync_1.LIVE_KINDS, k)))
            throw new Error('알릴 변경을 다시 골라주세요.');
        return (0, liveSync_1.setLiveNotice)(c.guild, { enabled: bool(c.b.enabled, '디스코드 알림'), channelId: c.b.channelId ? String(c.b.channelId) : null, kinds: c.b.kinds, skipBot: bool(c.b.skipBot, '봇이 바꾼 것 빼기') });
    },
    'livesync.test': async (c) => {
        if (!(0, liveSync_1.liveNotice)(c.guild.id).enabled)
            throw new Error('디스코드 알림을 먼저 켜고 저장해 주세요.');
        await (0, liveSync_1.testNotice)(c.guild);
    },
};
