import fs from 'node:fs';
import path from 'node:path';
import { PermissionFlagsBits as P, type Guild } from 'discord.js';
import { decorJob, finish, packBackup, savePackConsent, setPackBackup, startJob, step } from './serverDecor';

// 이모지·스티커 묶음: public/img/pack/<묶음>/ 의 그림을 서버에 한 번에 올려요. /꾸미기 이모지묶음과 대시보드가 같이 써요.
// 이용 조건은 모든 묶음이 pack/terms.json을 같이 써요. 뜻이 바뀌면 v를 1 올려요. 올릴 때마다 조건을 창으로 보여 주고 PACK_AGREE를 직접 적어야 올라가요.
// 새 묶음은 폴더를 만들고 pack.json, emoji/<이름>.png(128px, 256KB까지), sticker/<파일>(320px, 512KB까지)을 넣으면 목록에 나와요.

export interface PackEmoji { name: string; label: string; group: string }
export interface PackSticker { file: string; name: string; /** 화면에 보여 줄 관련 이모지 */ tag: string; /** 디스코드에 보내는 관련 이모지 이름 */ tagName: string; description: string }
export interface ExpressionPack { id: string; label: string; description: string; emojis: PackEmoji[]; stickers: PackSticker[]; terms: { v: number; lines: string[] } }

/** 올리기 전에 직접 적어야 하는 말 */
export const PACK_AGREE = '동의했습니다';

const DIR = path.join(__dirname, '../../public/img/pack');
let packs: ExpressionPack[] | null = null;
export function expressionPacks(): ExpressionPack[] {
    if (packs) return packs;
    const read = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(DIR, ...p), 'utf8')), terms = read('terms.json');
    return packs = fs.readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort().map(d => ({ ...read(d, 'pack.json'), terms }) as ExpressionPack);
}
/** 대시보드가 내려받는 그림 주소. 묶음에 적힌 파일만 열어 줘요. */
export const packImages = () => expressionPacks().flatMap(p => [...p.emojis.map(e => `/img/pack/${p.id}/emoji/${e.name}.png`), ...p.stickers.map(s => `/img/pack/${p.id}/sticker/${s.file}`)]);

/** 부스트 단계마다 넣을 수 있는 개수 (움직이지 않는 이모지, 스티커) */
export const EMOJI_LIMIT = [50, 100, 150, 250], STICKER_LIMIT = [5, 15, 30, 60];

export interface PackOpts { packId?: string; /** 올릴 이모지 이름과 스티커 파일. 비우면 전부 */ keys?: string[]; /** 화면에서 읽은 이용 조건의 v */ agree?: number; /** 직접 적은 동의 문구 */ typed?: string }
type Row = { key: string; kind: 'emoji' | 'sticker'; name: string; image: string; label: string; group: string; state: 'new' | 'have' | 'full' };

const emojisOf = (g: Guild) => [...g.emojis.cache.values()], stickersOf = (g: Guild) => [...g.stickers.cache.values()];
const canUpload = (g: Guild) => { const p = g.members.me?.permissions; return !!p && (p.has(P.CreateGuildExpressions) || p.has(P.ManageGuildExpressions)); };
const NEED = "만준봇에 '표현 만들기' 권한이 필요해요. 디스코드 서버 설정 > 역할에서 만준봇 역할에 켜 주세요.";

/** 무엇이 새로 올라가는지. 같은 이름이 있으면 건너뛰고, 자리가 모자라면 앞에서부터 들어가는 만큼만 올려요. */
export function packPlan(guild: Guild, opts: PackOpts = {}) {
    const pack = expressionPacks().find(p => p.id === (opts.packId || expressionPacks()[0].id));
    if (!pack) throw new Error('묶음을 찾지 못했어요.');
    const tier = Number(guild.premiumTier) || 0, want = opts.keys ? new Set(opts.keys) : null;
    const haveE = new Set(emojisOf(guild).map(e => e.name)), haveS = new Set(stickersOf(guild).map(s => s.name));
    const slots = {
        emoji: { used: emojisOf(guild).filter(e => !e.animated).length, max: EMOJI_LIMIT[tier] ?? 50 },
        sticker: { used: haveS.size, max: STICKER_LIMIT[tier] ?? 5 },
    };
    const left = { emoji: slots.emoji.max - slots.emoji.used, sticker: slots.sticker.max - slots.sticker.used };
    const state = (kind: 'emoji' | 'sticker', key: string, have: boolean): Row['state'] => {
        if (have) return 'have';
        if (want && !want.has(key)) return 'new';
        return left[kind]-- > 0 ? 'new' : 'full';
    };
    const rows: Row[] = [
        ...pack.emojis.map(e => ({ key: e.name, kind: 'emoji' as const, name: e.name, image: `/img/pack/${pack.id}/emoji/${e.name}.png`, label: e.label, group: e.group, state: state('emoji', e.name, haveE.has(e.name)) })),
        ...pack.stickers.map(s => ({ key: s.file, kind: 'sticker' as const, name: s.name, image: `/img/pack/${pack.id}/sticker/${s.file}`, label: `${s.tag} ${s.description}`, group: '스티커', state: state('sticker', s.file, haveS.has(s.name)) })),
    ];
    const upload = rows.filter(r => r.state === 'new' && (!want || want.has(r.key)));
    const count = (kind: Row['kind']) => rows.filter(r => r.kind === kind && r.state === 'full').length, lost = [count('emoji') && `이모지 ${count('emoji')}개`, count('sticker') && `스티커 ${count('sticker')}개`].filter(Boolean).join('와 ');
    const short = lost ? `자리가 모자라서 ${lost}는 이번에 못 올려요. 서버를 부스트하거나 안 쓰는 것을 지우면 더 올릴 수 있어요.` : null;
    return { id: pack.id, label: pack.label, description: pack.description, rows, upload: upload.map(r => r.key), slots, short, terms: { ...pack.terms, word: PACK_AGREE }, problem: canUpload(guild) ? null : NEED };
}

// 디스코드가 늦어서 멈춘 요청은 뒤에서 끝나기도 해요. 다시 시도할 때 같은 그림이 두 번 올라가지 않게 기억해요.
const inFlight = new Map<string, Promise<unknown>>();
function once(key: string, fn: () => Promise<unknown>) {
    const cur = inFlight.get(key); if (cur) return cur;
    const p = fn().finally(() => inFlight.delete(key));
    inFlight.set(key, p); return p;
}
const WAIT = 120_000;

/** 고른 이모지와 스티커를 올려요. 올린 것은 기록해서 한 번에 지울 수 있어요. */
export async function applyPack(guild: Guild, opts: PackOpts, by: string) {
    if (!guild.members.me) await guild.members.fetchMe();
    await Promise.all([guild.emojis.fetch(), guild.stickers.fetch()]);
    const plan = packPlan(guild, opts);
    if (plan.problem) throw new Error(plan.problem);
    if (!plan.upload.length) throw new Error('새로 올릴 것이 없어요. 이미 모두 있거나 자리가 없어요.');
    if (opts.agree !== plan.terms.v) throw new Error('이용 조건을 읽고 동의해야 올릴 수 있어요.');
    if (opts.typed?.trim() !== PACK_AGREE) throw new Error(`이용 조건에 동의하면 "${PACK_AGREE}"를 똑같이 적어 주세요.`);
    const pack = expressionPacks().find(p => p.id === plan.id)!, reason = '만준봇 이모지·스티커 묶음';
    const job = startJob(guild.id, 'pack', `이모지·스티커 올리기 · ${pack.label}`, plan.upload.length);
    savePackConsent(guild.id, pack.id, by, pack.terms.v);
    const made = (kind: 'emojis' | 'stickers', id: string) => {
        const b = packBackup(guild.id) ?? { at: Date.now(), by, emojis: [], stickers: [] };
        b[kind].push(id); setPackBackup(guild.id, { ...b, at: Date.now(), by });
    };
    const picture = (dir: string, file: string) => fs.readFileSync(path.join(DIR, pack.id, dir, file));
    void (async () => {
        for (const key of plan.upload) {
            const s = pack.stickers.find(x => x.file === key);
            if (s) await step(job, `스티커 ${s.name}`, () => once(`${guild.id}:${s.name}`, async () => {
                if (stickersOf(guild).some(x => x.name === s.name)) return;
                const r = await guild.stickers.create({ file: { attachment: picture('sticker', s.file), name: s.file }, name: s.name, tags: s.tagName, description: s.description, reason });
                made('stickers', r.id);
            }), WAIT);
            else await step(job, `:${key}:`, () => once(`${guild.id}:${key}`, async () => {
                if (emojisOf(guild).some(x => x.name === key)) return;
                const r = await guild.emojis.create({ attachment: picture('emoji', `${key}.png`), name: key, reason });
                made('emojis', r.id);
            }), WAIT);
        }
        finish(guild.id, job);
    })();
    return { total: job.total };
}

/** 묶음으로 올린 이모지와 스티커만 지워요. 직접 올린 것은 건드리지 않아요. */
export async function undoPack(guild: Guild) {
    const b = packBackup(guild.id);
    if (!b) throw new Error('묶음으로 올린 이모지와 스티커 기록이 없어요.');
    if (decorJob(guild.id)?.running) throw new Error('다른 꾸미기 작업이 진행 중이에요. 끝나면 다시 해 주세요.');
    if (!guild.members.me) await guild.members.fetchMe();
    if (!canUpload(guild)) throw new Error(NEED);
    await Promise.all([guild.emojis.fetch(), guild.stickers.fetch()]);
    const items = [...b.emojis.map(id => ({ id, x: guild.emojis.cache.get(id) as any })), ...b.stickers.map(id => ({ id, x: guild.stickers.cache.get(id) as any }))].filter(i => i.x);
    const job = startJob(guild.id, 'pack-undo', '묶음으로 올린 이모지·스티커 지우기', items.length);
    void (async () => {
        for (const { id, x } of items) await step(job, x.name, async () => {
            await x.delete('만준봇 이모지·스티커 묶음 지우기');
            const cur = packBackup(guild.id);
            if (cur) setPackBackup(guild.id, { ...cur, emojis: cur.emojis.filter(y => y !== id), stickers: cur.stickers.filter(y => y !== id) });
        }, WAIT);
        if (!job.failed) setPackBackup(guild.id, undefined);
        finish(guild.id, job);
    })();
    return { total: items.length };
}
