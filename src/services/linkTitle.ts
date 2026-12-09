import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// 링크의 페이지 제목을 짧게 가져옵니다. 내부망 주소는 열지 않습니다.

const cache = new Map<string, { title: string; at: number }>();
const TTL = 30 * 60_000;

function privateAddress(ip: string): boolean {
    if (ip.includes(':')) {
        const v = ip.toLowerCase();
        if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
        return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb');
    }
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safeUrl(raw: string): Promise<URL | null> {
    let url: URL;
    try { url = new URL(raw); } catch { return null; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password || (url.port && !['80', '443'].includes(url.port))) return null;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (/^localhost$/i.test(host) || host.endsWith('.local') || host.endsWith('.internal')) return null;
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
    if (!addrs.length || addrs.some(a => privateAddress(a.address))) return null;
    return url;
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) % 0x110000));

export async function pageTitle(raw: string): Promise<string | null> {
    const hit = cache.get(raw);
    if (hit && Date.now() - hit.at < TTL) return hit.title || null;
    let title = '';
    try {
        let current = raw;
        for (let hop = 0; hop < 3; hop++) {
            const url = await safeUrl(current);
            if (!url) break;
            const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; StudioMinBot/1.0)', Accept: 'text/html' } });
            if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { current = new URL(res.headers.get('location')!, url).href; await res.body?.cancel(); continue; }
            if (!res.ok || !String(res.headers.get('content-type') || '').includes('html') || !res.body) { await res.body?.cancel(); break; }
            // 앞부분 100KB만 읽습니다.
            const reader = res.body.getReader(); let html = '', size = 0;
            const dec = new TextDecoder();
            while (size < 100_000) { const { done, value } = await reader.read(); if (done) break; size += value.length; html += dec.decode(value, { stream: true }); if (/<\/title>/i.test(html)) break; }
            await reader.cancel().catch(() => {});
            const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
            const t = og?.[1] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
            title = decode(t).replace(/\s+/g, ' ').trim().slice(0, 60);
            break;
        }
    } catch { title = ''; }
    if (cache.size > 300) cache.clear();
    cache.set(raw, { title, at: Date.now() });
    return title || null;
}
