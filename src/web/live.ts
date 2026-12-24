import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Guild } from 'discord.js';
import { LIVE_BOOT, LIVE_KINDS, changeText, liveNotice, liveRev, onLive, setLiveNotice, testNotice, type LiveKind } from '../services/liveSync';
import { CHANGELOG } from '../services/changelog';
import type { Level } from '../services/dashboardAccess';

// 대시보드가 새로고침 없이 바뀌게 하는 연결이에요(SSE, /api/live).
// 화면은 연결만 열어 두고, 서버가 바뀌었다는 신호가 오면 /api/guild를 다시 불러요. 그래서 설정 값은 이 연결로 보내지 않아요.

const PING_MS = Number(process.env.LIVE_PING_MS) || 25_000;
const MAX_PER_USER = 10, MAX_ALL = 300;
const open = new Map<ServerResponse, { userId: string; guildId: string; send: (event: string, data: unknown) => void }>();

export interface LiveView {
    guildId: string; userId: string;
    /** 지금도 볼 수 있는지 다시 확인해요. 로그아웃했거나 서버에서 나갔으면 null */
    check: () => Promise<{ guild: Guild; level: Level; can: string } | null>;
    /** 로그인만 가볍게 확인 */
    alive: () => boolean;
    level: Level;
    /** 관리할 수 있는 기능 묶음. 달라지면 등급이 그대로여도 화면을 다시 불러와요. */
    can: string;
}

/** 연결이 너무 많으면 false. 화면은 잠시 뒤 다시 시도해요. */
export function openLive(req: IncomingMessage, res: ServerResponse, headers: Record<string, string>, v: LiveView): boolean {
    if (open.size >= MAX_ALL || [...open.values()].filter(o => o.userId === v.userId).length >= MAX_PER_USER) return false;
    // no-transform: Caddy가 압축하느라 신호를 모아 두지 않게 해요.
    res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    const send = (event: string, data: unknown) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
    open.set(res, { userId: v.userId, guildId: v.guildId, send });
    let level = v.level, can = v.can;
    const close = () => { clearInterval(ping); off(); open.delete(res); if (!res.writableEnded) res.end(); };
    const gone = () => { send('gone', {}); close(); };
    const off = onLive(b => {
        if (b.guildId !== v.guildId || (b.memberId && b.memberId !== v.userId)) return;
        void v.check().then(now => {
            if (!now) { gone(); return; }
            const moved = now.level !== level, duty = now.can !== can; level = now.level; can = now.can;
            if (b.memberId && !moved && !duty) return;
            if (b.access && !moved && !duty && level !== 'admin') return;
            // 일반 멤버에게는 무엇이 바뀌었는지 보내지 않아요. 못 보는 채널 이름이 있을 수 있어요.
            const shown = level === 'user' ? [] : b.changes.filter(c => !c.byBot).map(c => changeText(c));
            send('change', { rev: b.rev, boot: LIVE_BOOT, level: moved ? level : undefined, duty: duty && !moved ? true : undefined, minor: !b.access && b.changes.every(c => c.room), count: shown.length, first: shown[0], guild: { name: now.guild.name, icon: now.guild.iconURL({ size: 64 }), memberCount: now.guild.memberCount } });
        }).catch(() => close());
    });
    const ping = setInterval(() => { if (!v.alive()) { gone(); return; } if (!res.writableEnded) res.write(': 연결 유지\n\n'); }, PING_MS);
    ping.unref?.();
    res.on('close', close); res.on('error', close); req.on('error', close);
    // news: 봇이 새 기능과 함께 다시 켜졌을 때, 열어 둔 화면이 모르는 소식이 있는지 견줘 봐요.
    send('hello', { boot: LIVE_BOOT, rev: liveRev(v.guildId), news: CHANGELOG.slice(0, 20).map(e => e.id) });
    return true;
}

const people = (guildId?: string) => new Set([...open.values()].filter(o => !guildId || o.guildId === guildId).map(o => o.userId)).size;
const REPLAY_MS = 10_000;
let lastReplay = 0;

// 개발자 설정 '업데이트 소식 다시 띄우기'. 지금 대시보드를 열어 둔 사람 화면에 소식 알림을 한 번 더 띄워요.
export const newsDevActions: Record<string, (c: Ctx) => unknown> = {
    'dev.news.info': c => ({ all: people(), here: people(c.guild.id) }),
    'dev.news.replay': c => {
        const entry = CHANGELOG.find(e => e.id === c.b.entryId);
        if (!entry) throw new Error('다시 띄울 소식을 골라 주세요.');
        if (c.b.scope !== 'all' && c.b.scope !== 'here') throw new Error('누구에게 띄울지 골라 주세요.');
        // 알림이 떠 있는 동안 또 누르면 처음부터 다시 떠서, 10초는 기다리게 해요.
        const now = Date.now(), left = Math.ceil((lastReplay + REPLAY_MS - now) / 1000);
        if (left > 0) throw new Error(`방금 띄웠어요. ${left}초 뒤에 다시 해 주세요.`);
        const guildId = c.b.scope === 'here' ? c.guild.id : undefined, count = people(guildId);
        if (!count) throw new Error('지금 대시보드를 열어 둔 사람이 없어요.');
        lastReplay = now;
        for (const o of open.values()) if (!guildId || o.guildId === guildId) o.send('news', { id: entry.id, at: now });
        return { count };
    },
};

type Ctx = { guild: Guild; b: any };
const bool = (v: unknown, what: string) => { if (typeof v !== 'boolean') throw new Error(`${what} 값을 확인해주세요.`); return v; };
export const liveSyncActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'livesync.set': c => {
        if (!Array.isArray(c.b.kinds) || c.b.kinds.some((k: unknown) => typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(LIVE_KINDS, k))) throw new Error('알릴 변경을 다시 골라주세요.');
        return setLiveNotice(c.guild, { enabled: bool(c.b.enabled, '디스코드 알림'), channelId: c.b.channelId ? String(c.b.channelId) : null, kinds: c.b.kinds as LiveKind[], skipBot: bool(c.b.skipBot, '봇이 바꾼 것 빼기') });
    },
    'livesync.test': async c => {
        if (!liveNotice(c.guild.id).enabled) throw new Error('디스코드 알림을 먼저 켜고 저장해 주세요.');
        await testNotice(c.guild);
    },
};
