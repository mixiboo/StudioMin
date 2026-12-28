"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.STICKER_LIMIT = exports.EMOJI_LIMIT = exports.packImages = void 0;
exports.expressionPacks = expressionPacks;
exports.packPlan = packPlan;
exports.applyPack = applyPack;
exports.undoPack = undoPack;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("./serverDecor");
const DIR = node_path_1.default.join(__dirname, '../../public/img/pack');
let packs = null;
function expressionPacks() {
    if (packs)
        return packs;
    const read = (...p) => JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(DIR, ...p), 'utf8')), terms = read('terms.json');
    return packs = node_fs_1.default.readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort().map(d => ({ ...read(d, 'pack.json'), terms }));
}
const packImages = () => expressionPacks().flatMap(p => [...p.emojis.map(e => `/img/pack/${p.id}/emoji/${e.name}.png`), ...p.stickers.map(s => `/img/pack/${p.id}/sticker/${s.file}`)]);
exports.packImages = packImages;
exports.EMOJI_LIMIT = [50, 100, 150, 250], exports.STICKER_LIMIT = [5, 15, 30, 60];
const emojisOf = (g) => [...g.emojis.cache.values()], stickersOf = (g) => [...g.stickers.cache.values()];
const canUpload = (g) => { const p = g.members.me?.permissions; return !!p && (p.has(discord_js_1.PermissionFlagsBits.CreateGuildExpressions) || p.has(discord_js_1.PermissionFlagsBits.ManageGuildExpressions)); };
const NEED = "만준봇에 '표현 만들기' 권한이 필요해요. 디스코드 서버 설정 > 역할에서 만준봇 역할에 켜 주세요.";
function packPlan(guild, opts = {}, userId) {
    const pack = expressionPacks().find(p => p.id === (opts.packId || expressionPacks()[0].id));
    if (!pack)
        throw new Error('묶음을 찾지 못했어요.');
    const consent = userId ? (0, serverDecor_1.packConsent)(guild.id, pack.id, userId) : null;
    const tier = Number(guild.premiumTier) || 0, want = opts.keys ? new Set(opts.keys) : null;
    const haveE = new Set(emojisOf(guild).map(e => e.name)), haveS = new Set(stickersOf(guild).map(s => s.name));
    const slots = {
        emoji: { used: emojisOf(guild).filter(e => !e.animated).length, max: exports.EMOJI_LIMIT[tier] ?? 50 },
        sticker: { used: haveS.size, max: exports.STICKER_LIMIT[tier] ?? 5 },
    };
    const left = { emoji: slots.emoji.max - slots.emoji.used, sticker: slots.sticker.max - slots.sticker.used };
    const state = (kind, key, have) => {
        if (have)
            return 'have';
        if (want && !want.has(key))
            return 'new';
        return left[kind]-- > 0 ? 'new' : 'full';
    };
    const rows = [
        ...pack.emojis.map(e => ({ key: e.name, kind: 'emoji', name: e.name, image: `/img/pack/${pack.id}/emoji/${e.name}.png`, label: e.label, group: e.group, state: state('emoji', e.name, haveE.has(e.name)) })),
        ...pack.stickers.map(s => ({ key: s.file, kind: 'sticker', name: s.name, image: `/img/pack/${pack.id}/sticker/${s.file}`, label: `${s.tag} ${s.description}`, group: '스티커', state: state('sticker', s.file, haveS.has(s.name)) })),
    ];
    const upload = rows.filter(r => r.state === 'new' && (!want || want.has(r.key)));
    const count = (kind) => rows.filter(r => r.kind === kind && r.state === 'full').length, lost = [count('emoji') && `이모지 ${count('emoji')}개`, count('sticker') && `스티커 ${count('sticker')}개`].filter(Boolean).join('와 ');
    const short = lost ? `자리가 모자라서 ${lost}는 이번에 못 올려요. 서버를 부스트하거나 안 쓰는 것을 지우면 더 올릴 수 있어요.` : null;
    return { id: pack.id, label: pack.label, description: pack.description, rows, upload: upload.map(r => r.key), slots, short, terms: { ...pack.terms, agreedAt: consent?.v === pack.terms.v ? consent.at : null }, problem: canUpload(guild) ? null : NEED };
}
const inFlight = new Map();
function once(key, fn) {
    const cur = inFlight.get(key);
    if (cur)
        return cur;
    const p = fn().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
}
const WAIT = 120000;
async function applyPack(guild, opts, by) {
    if (!guild.members.me)
        await guild.members.fetchMe();
    await Promise.all([guild.emojis.fetch(), guild.stickers.fetch()]);
    const plan = packPlan(guild, opts, by);
    if (plan.problem)
        throw new Error(plan.problem);
    if (!plan.upload.length)
        throw new Error('새로 올릴 것이 없어요. 이미 모두 있거나 자리가 없어요.');
    if (!plan.terms.agreedAt && opts.agree !== plan.terms.v)
        throw new Error('이용 조건을 읽고 동의해야 올릴 수 있어요.');
    const pack = expressionPacks().find(p => p.id === plan.id), reason = '만준봇 이모지·스티커 묶음';
    const job = (0, serverDecor_1.startJob)(guild.id, 'pack', `이모지·스티커 올리기 · ${pack.label}`, plan.upload.length);
    if (!plan.terms.agreedAt)
        (0, serverDecor_1.savePackConsent)(guild.id, pack.id, by, pack.terms.v);
    const made = (kind, id) => {
        const b = (0, serverDecor_1.packBackup)(guild.id) ?? { at: Date.now(), by, emojis: [], stickers: [] };
        b[kind].push(id);
        (0, serverDecor_1.setPackBackup)(guild.id, { ...b, at: Date.now(), by });
    };
    const picture = (dir, file) => node_fs_1.default.readFileSync(node_path_1.default.join(DIR, pack.id, dir, file));
    void (async () => {
        for (const key of plan.upload) {
            const s = pack.stickers.find(x => x.file === key);
            if (s)
                await (0, serverDecor_1.step)(job, `스티커 ${s.name}`, () => once(`${guild.id}:${s.name}`, async () => {
                    if (stickersOf(guild).some(x => x.name === s.name))
                        return;
                    const r = await guild.stickers.create({ file: { attachment: picture('sticker', s.file), name: s.file }, name: s.name, tags: s.tagName, description: s.description, reason });
                    made('stickers', r.id);
                }), WAIT);
            else
                await (0, serverDecor_1.step)(job, `:${key}:`, () => once(`${guild.id}:${key}`, async () => {
                    if (emojisOf(guild).some(x => x.name === key))
                        return;
                    const r = await guild.emojis.create({ attachment: picture('emoji', `${key}.png`), name: key, reason });
                    made('emojis', r.id);
                }), WAIT);
        }
        (0, serverDecor_1.finish)(guild.id, job);
    })();
    return { total: job.total };
}
async function undoPack(guild) {
    const b = (0, serverDecor_1.packBackup)(guild.id);
    if (!b)
        throw new Error('묶음으로 올린 이모지와 스티커 기록이 없어요.');
    if ((0, serverDecor_1.decorJob)(guild.id)?.running)
        throw new Error('다른 꾸미기 작업이 진행 중이에요. 끝나면 다시 해 주세요.');
    if (!guild.members.me)
        await guild.members.fetchMe();
    if (!canUpload(guild))
        throw new Error(NEED);
    await Promise.all([guild.emojis.fetch(), guild.stickers.fetch()]);
    const items = [...b.emojis.map(id => ({ id, x: guild.emojis.cache.get(id) })), ...b.stickers.map(id => ({ id, x: guild.stickers.cache.get(id) }))].filter(i => i.x);
    const job = (0, serverDecor_1.startJob)(guild.id, 'pack-undo', '묶음으로 올린 이모지·스티커 지우기', items.length);
    void (async () => {
        for (const { id, x } of items)
            await (0, serverDecor_1.step)(job, x.name, async () => {
                await x.delete('만준봇 이모지·스티커 묶음 지우기');
                const cur = (0, serverDecor_1.packBackup)(guild.id);
                if (cur)
                    (0, serverDecor_1.setPackBackup)(guild.id, { ...cur, emojis: cur.emojis.filter(y => y !== id), stickers: cur.stickers.filter(y => y !== id) });
            }, WAIT);
        if (!job.failed)
            (0, serverDecor_1.setPackBackup)(guild.id, undefined);
        (0, serverDecor_1.finish)(guild.id, job);
    })();
    return { total: items.length };
}
