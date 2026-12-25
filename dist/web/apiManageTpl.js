"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.manageTplActions = exports.bigManageTplActions = void 0;
exports.manageTplState = manageTplState;
const manageTemplates_1 = require("../services/manageTemplates");
const mtplCatalog_1 = require("../services/mtplCatalog");
const mtplDesign_1 = require("../services/mtplDesign");
const mtplCard_1 = require("../services/mtplCard");
const mtplImages_1 = require("../services/mtplImages");
const serverDecor_1 = require("../services/serverDecor");
function manageTplState(guild) {
    return { last: (0, manageTemplates_1.lastSummary)(guild.id) };
}
exports.bigManageTplActions = ['mtpl.image.upload', 'mtpl.draft.info', 'mtpl.channels.info', 'mtpl.check.info', 'mtpl.apply', 'mtpl.save', 'mtpl.import'];
const sample = (c) => {
    const u = c.member?.user ?? c.client.users.cache.get(c.userId);
    return { mention: `@${c.member?.displayName ?? '새 멤버'}`, username: c.member?.displayName ?? u?.username ?? '새 멤버', avatar: u?.displayAvatarURL?.({ size: 256, extension: 'png' }) ?? null, userId: c.userId, createdAt: u?.createdTimestamp };
};
const actor = (c) => ({ id: c.userId, member: c.member });
const item = (c) => { if (!(0, manageTemplates_1.isItem)(c.b.item))
    throw new manageTemplates_1.TplError('항목을 확인해 주세요.'); return c.b.item; };
const design = (c, id) => (0, manageTemplates_1.normalizeDesign)(id, c.b.design, (0, manageTemplates_1.defaultDesign)(id, String(c.b.theme ?? 'lavender')));
const savedRow = (t) => ({ id: t.id, name: t.name, theme: t.theme, themeLabel: (0, manageTemplates_1.themeLabel)(t.theme), color: Object.values(t.items)[0]?.color ?? '#B9A3E3', items: Object.keys(t.items).length, on: t.on, at: t.at, by: t.by ?? null });
async function namesOf(guild) {
    const ids = [...new Set([...(0, manageTemplates_1.historyOf)(guild.id).map(h => h.by), ...Object.values((0, manageTemplates_1.postsOf)(guild.id)).map(p => p.by), ...(0, manageTemplates_1.savedOf)(guild.id).map(t => t.by)])].filter((v) => !!v && /^\d{5,25}$/.test(v)).slice(0, 30);
    return Object.fromEntries((await Promise.all(ids.map(async (id) => { const m = guild.members.cache.get(id) ?? await guild.members.fetch(id).catch(() => null); return m ? [id, m.displayName] : null; }))).filter(x => !!x));
}
let catalogCache;
const catalog = () => (catalogCache ?? (catalogCache = {
    items: manageTemplates_1.ITEMS, limits: { ...mtplDesign_1.LIMITS, cardTitle: mtplCard_1.CARD_TITLE_MAX, cardSub: mtplCard_1.CARD_SUB_MAX, images: mtplImages_1.IMAGE_MAX_COUNT, imageBytes: mtplImages_1.IMAGE_MAX_BYTES }, variables: mtplCatalog_1.VARIABLES,
    themes: mtplCatalog_1.THEMES.map(t => ({ id: t.id, label: t.label, description: t.description, group: t.group, color: t.color, card: t.card, marks: t.marks, title: t.welcome.title })),
    kinds: mtplCatalog_1.SERVER_KINDS.map(k => ({ id: k.id, label: k.label, emoji: k.emoji, description: k.description, theme: k.theme, themes: k.themes, items: k.items, roleSet: k.roleSet })),
    roleSets: mtplCatalog_1.ROLE_SETS, panelStyles: mtplDesign_1.PANEL_STYLES,
    decos: mtplCatalog_1.TITLE_DECOS.map(d => ({ id: d.id, label: d.label, sample: d.fmt('제목') })),
    bullets: [...serverDecor_1.BULLETS.map(b => ({ id: b.id, label: b.label, sample: b.fmt(0) })), { id: 'custom', label: '직접 적기', sample: '' }].filter((b, n, a) => a.findIndex(x => x.id === b.id) === n),
    dividers: [...serverDecor_1.DIVIDERS.map(d => ({ id: d.id, label: d.label, sample: d.text })), { id: 'custom', label: '직접 적기', sample: '' }].filter((b, n, a) => a.findIndex(x => x.id === b.id) === n),
    bgs: mtplCard_1.MTPL_BGS, layouts: mtplCard_1.CARD_LAYOUTS, patterns: mtplCard_1.CARD_PATTERNS,
}));
exports.manageTplActions = {
    'mtpl.load.info': async (c) => ({
        names: await namesOf(c.guild),
        catalog: catalog(), suggest: await (0, manageTemplates_1.suggestChannels)(c.guild), use: await (0, manageTemplates_1.currentUse)(c.guild), draft: (0, manageTemplates_1.draftOf)(c.guild.id, c.userId),
        saved: (0, manageTemplates_1.savedOf)(c.guild.id).map(savedRow), images: (0, mtplImages_1.listImages)(c.guild.id).map(i => i.id), history: (0, manageTemplates_1.historyOf)(c.guild.id).map(h => ({ at: h.at, by: h.by ?? null, theme: (0, manageTemplates_1.themeLabel)(h.theme), items: h.items })).reverse(),
        vars: { ...(0, mtplDesign_1.varsOf)(c.guild, sample(c)) }, emojis: [...(c.guild.emojis?.cache.values() ?? [])].filter(e => e.available !== false).slice(0, 150).map(e => ({ id: e.id, name: e.name, animated: !!e.animated })),
    }),
    'mtpl.designs.info': c => Object.fromEntries(manageTemplates_1.ITEMS.map(i => [i.id, (0, manageTemplates_1.defaultDesign)(i.id, String(c.b.theme ?? ''), c.b.kind ? String(c.b.kind) : undefined, c.b.roleSet ? String(c.b.roleSet) : undefined)])),
    'mtpl.draft.info': c => (0, manageTemplates_1.saveDraft)(c.guild.id, c.userId, c.b),
    'mtpl.draft.clear.info': c => { (0, manageTemplates_1.clearDraft)(c.guild.id, c.userId); },
    'mtpl.preview.info': c => { const id = item(c); return (0, manageTemplates_1.previewItem)(c.guild, id, design(c, id), sample(c), actor(c), Number(c.b.variant) || 0); },
    'mtpl.card.info': async (c) => { const id = item(c), buf = await (0, mtplDesign_1.drawCard)(design(c, id), (0, mtplDesign_1.varsOf)(c.guild, sample(c)), id); return { image: buf ? `data:image/png;base64,${buf.toString('base64')}` : null }; },
    'mtpl.channels.info': c => (0, manageTemplates_1.missingChannels)(c.guild, (0, manageTemplates_1.normalizeApply)(c.b)),
    'mtpl.check.info': async (c) => (0, manageTemplates_1.checkApply)(c.guild, (0, manageTemplates_1.normalizeApply)(c.b), actor(c)),
    'mtpl.apply': async (c) => { const r = await (0, manageTemplates_1.applyTemplate)(c.guild, c.b, c.userId, c.member); return { ...r, use: await (0, manageTemplates_1.currentUse)(c.guild) }; },
    'mtpl.undo': c => (0, manageTemplates_1.undoTemplate)(c.guild),
    'mtpl.test': c => { const id = item(c); if (!c.member)
        throw new manageTemplates_1.TplError('서버에 들어가 있어야 시험으로 받아 볼 수 있어요.'); return (0, manageTemplates_1.sendTest)(c.member, id, design(c, id)); },
    'mtpl.save': c => savedRow((0, manageTemplates_1.saveTemplate)(c.guild.id, c.b, c.userId)),
    'mtpl.saved.load.info': c => { const t = (0, manageTemplates_1.savedOf)(c.guild.id).find(x => x.id === c.b.id); if (!t)
        throw new manageTemplates_1.TplError('내 템플릿을 찾지 못했어요.', 404); return t; },
    'mtpl.saved.delete': c => (0, manageTemplates_1.deleteTemplate)(c.guild.id, String(c.b.id ?? '')),
    'mtpl.saved.rename': c => (0, manageTemplates_1.renameTemplate)(c.guild.id, String(c.b.id ?? ''), c.b.name),
    'mtpl.export.info': c => ({ code: (0, manageTemplates_1.exportTemplate)(c.guild.id, String(c.b.id ?? '')) }),
    'mtpl.import': c => savedRow((0, manageTemplates_1.importTemplate)(c.guild.id, c.b.code, c.userId)),
    'mtpl.post.remove': c => (0, manageTemplates_1.removePost)(c.guild, String(c.b.messageId ?? '')),
    'mtpl.auto.toggle': c => { const id = item(c); return (0, manageTemplates_1.toggleAuto)(c.guild, id, c.b.on === true); },
    'mtpl.image.upload': c => (0, mtplImages_1.saveImage)(c.guild.id, c.b.data),
    'mtpl.image.info': c => ({ data: (0, mtplImages_1.imageDataUrl)(c.guild.id, String(c.b.id ?? '')) }),
    'mtpl.image.delete': c => {
        const id = String(c.b.id ?? ''), use = currentImages(c.guild.id);
        if (use.has(id))
            throw new manageTemplates_1.TplError('지금 쓰고 있는 그림이에요. 그 글의 그림을 먼저 바꿔 주세요.');
        (0, mtplImages_1.deleteImage)(c.guild.id, id);
    },
};
function currentImages(guildId) {
    const all = [...Object.values((0, manageTemplates_1.autoOf)(guildId)).map(a => a.design), ...Object.values((0, manageTemplates_1.postsOf)(guildId)).map(p => p.design), ...(0, manageTemplates_1.savedOf)(guildId).flatMap(t => Object.values(t.items).map(d => d))];
    return new Set(all.filter(d => d.image === 'upload').map(d => d.imageId));
}
