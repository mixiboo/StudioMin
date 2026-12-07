"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSpotifyLink = isSpotifyLink;
exports.parseSpotify = parseSpotify;
exports.parseEmbedHtml = parseEmbedHtml;
exports.resolveSpotify = resolveSpotify;
const types_1 = require("./types");
const LIMIT = Math.max(1, Math.min(200, Number(process.env.MUSIC_PLAYLIST_LIMIT) || 100));
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
function isSpotifyLink(input) {
    return /^(https?:\/\/(open\.spotify\.com|spotify\.link|spotify\.app\.link)\/|spotify:)/i.test(input.trim());
}
function parseSpotify(input) {
    const s = input.trim();
    const uri = s.match(/^spotify:(track|album|playlist):([A-Za-z0-9]+)/i);
    if (uri)
        return { kind: uri[1].toLowerCase(), id: uri[2] };
    try {
        const u = new URL(s);
        if (u.hostname !== 'open.spotify.com')
            return undefined;
        const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist)\/([A-Za-z0-9]+)/i);
        if (m)
            return { kind: m[1].toLowerCase(), id: m[2] };
    }
    catch { }
    return undefined;
}
async function expandShortLink(input) {
    if (!/^https?:\/\/(spotify\.link|spotify\.app\.link)\//i.test(input))
        return input;
    const res = await fetch(input, { redirect: 'follow', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) });
    return res.url;
}
let token;
async function apiToken() {
    const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
    if (!id || !secret)
        return undefined;
    if (token && token.expires > Date.now() + 30000)
        return token.value;
    const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') },
        body: 'grant_type=client_credentials', signal: AbortSignal.timeout(10000),
    });
    if (!res.ok)
        throw new Error(`token ${res.status}`);
    const json = await res.json();
    token = { value: json.access_token, expires: Date.now() + json.expires_in * 1000 };
    return token.value;
}
const artistNames = (list) => Array.isArray(list) ? list.map(a => a?.name).filter(Boolean).join(', ') : '';
async function viaApi(kind, id) {
    const t = await apiToken();
    if (!t)
        return undefined;
    const get = async (url) => {
        const res = await fetch(url, { headers: { authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(10000) });
        if (!res.ok)
            throw new Error(`api ${res.status}`);
        return res.json();
    };
    const song = (x) => x?.name ? { title: x.name, artist: artistNames(x.artists), duration: x.duration_ms ? Math.round(x.duration_ms / 1000) : undefined } : undefined;
    if (kind === 'track') {
        const s = song(await get(`https://api.spotify.com/v1/tracks/${id}`));
        return s ? { songs: [s] } : undefined;
    }
    const meta = await get(`https://api.spotify.com/v1/${kind}s/${id}`);
    const songs = [];
    let page = kind === 'album' ? meta.tracks : (meta.items || meta.tracks);
    while (page && songs.length < LIMIT) {
        for (const item of page.items || []) {
            const s = song(kind === 'album' ? item : (item.item || item.track));
            if (s)
                songs.push(s);
        }
        page = page.next && songs.length < LIMIT ? await get(page.next) : undefined;
    }
    return { name: meta.name, songs: songs.slice(0, LIMIT) };
}
function parseEmbedHtml(html, kind) {
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m)
        throw new Error('embed data missing');
    const data = JSON.parse(m[1]);
    const entity = data?.props?.pageProps?.state?.data?.entity;
    if (!entity)
        throw new Error('embed entity missing');
    const dur = (ms) => Number(ms) ? Math.round(Number(ms) / 1000) : undefined;
    if (kind === 'track') {
        const title = entity.title || entity.name;
        const artist = artistNames(entity.artists) || entity.subtitle || '';
        if (!title)
            throw new Error('embed track missing');
        return { songs: [{ title, artist, duration: dur(entity.duration) }] };
    }
    const list = Array.isArray(entity.trackList) ? entity.trackList : [];
    const songs = list.filter(x => x?.title).map(x => ({ title: String(x.title), artist: String(x.subtitle || artistNames(x.artists) || ''), duration: dur(x.duration) }));
    return { name: entity.title || entity.name, songs: songs.slice(0, LIMIT) };
}
async function viaEmbed(kind, id) {
    const res = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, { headers: { 'user-agent': UA, 'accept-language': 'ko,en;q=0.8' }, signal: AbortSignal.timeout(10000) });
    if (res.status === 404)
        throw new types_1.MusicError('스포티파이에서 찾을 수 없는 링크입니다. 비공개 재생목록인지 확인해주세요.');
    if (!res.ok)
        throw new Error(`embed ${res.status}`);
    return parseEmbedHtml(await res.text(), kind);
}
async function resolveSpotify(input, requestedBy) {
    const target = parseSpotify(await expandShortLink(input.trim()).catch(() => input));
    if (!target)
        throw new types_1.MusicError('스포티파이 곡·앨범·재생목록 링크만 지원합니다.');
    let result;
    try {
        result = await viaApi(target.kind, target.id);
    }
    catch {
        result = undefined;
    }
    if (!result?.songs.length) {
        try {
            result = await viaEmbed(target.kind, target.id);
        }
        catch (e) {
            if (e instanceof types_1.MusicError)
                throw e;
            throw new types_1.MusicError('스포티파이에서 곡 정보를 읽지 못했습니다. 잠시 후 다시 시도하거나 유튜브 링크·검색어를 사용해주세요.', String(e));
        }
    }
    if (!result.songs.length)
        throw new types_1.MusicError('스포티파이 링크에서 곡을 찾지 못했습니다.');
    return {
        playlistTitle: result.name,
        tracks: result.songs.map(s => ({
            title: s.artist ? `${s.artist} - ${s.title}` : s.title,
            query: s.artist ? `${s.artist} ${s.title} audio` : `${s.title} audio`,
            duration: s.duration, requestedBy, origin: 'spotify',
        })),
    };
}
