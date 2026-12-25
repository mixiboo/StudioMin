import type { Client, Guild, GuildMember } from 'discord.js';
import {
    ITEMS, applyTemplate, autoOf, checkApply, clearDraft, currentUse, defaultDesign, deleteTemplate, draftOf, exportTemplate, historyOf, importTemplate, isItem, lastSummary, missingChannels,
    normalizeApply, normalizeDesign, postsOf, previewItem, removePost, renameTemplate, saveDraft, saveTemplate, savedOf, sendTest, suggestChannels, themeLabel, toggleAuto, undoTemplate, TplError,
    type ItemId, type Sample,
} from '../services/manageTemplates';
import { ROLE_SETS, SERVER_KINDS, THEMES, TITLE_DECOS, VARIABLES } from '../services/mtplCatalog';
import { LIMITS, PANEL_STYLES, drawCard, varsOf } from '../services/mtplDesign';
import { CARD_LAYOUTS, CARD_PATTERNS, CARD_SUB_MAX, CARD_TITLE_MAX, MTPL_BGS } from '../services/mtplCard';
import { IMAGE_MAX_BYTES, IMAGE_MAX_COUNT, deleteImage, imageDataUrl, listImages, saveImage } from '../services/mtplImages';
import { BULLETS, DIVIDERS } from '../services/serverDecor';

// 웹 대시보드 '관리 템플릿' 화면. 디스코드 /관리템플릿 명령어와 같은 함수를 써요.
// 이름이 .info로 끝나는 작업은 화면을 불러오기만 하거나 적던 내용을 저장하는 것이라 기록(로그)을 남기지 않아요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

/** 처음 화면에 필요한 작은 정보만 보내요. 나머지는 메뉴를 열 때 mtpl.load.info로 받아요. */
export function manageTplState(guild: Guild) {
    return { last: lastSummary(guild.id) };
}

/** 그림과 긴 글이 들어 있어서 요청 크기를 더 넉넉하게 받는 작업 */
export const bigManageTplActions = ['mtpl.image.upload', 'mtpl.draft.info', 'mtpl.channels.info', 'mtpl.check.info', 'mtpl.apply', 'mtpl.save', 'mtpl.import'];

const sample = (c: Ctx): Sample => {
    const u = c.member?.user ?? c.client.users.cache.get(c.userId);
    return { mention: `@${c.member?.displayName ?? '새 멤버'}`, username: c.member?.displayName ?? u?.username ?? '새 멤버', avatar: u?.displayAvatarURL?.({ size: 256, extension: 'png' }) ?? null, userId: c.userId, createdAt: u?.createdTimestamp };
};
const actor = (c: Ctx) => ({ id: c.userId, member: c.member });
const item = (c: Ctx): ItemId => { if (!isItem(c.b.item)) throw new TplError('항목을 확인해 주세요.'); return c.b.item; };
const design = (c: Ctx, id: ItemId) => normalizeDesign(id, c.b.design, defaultDesign(id, String(c.b.theme ?? 'lavender')));
const savedRow = (t: ReturnType<typeof savedOf>[number]) => ({ id: t.id, name: t.name, theme: t.theme, themeLabel: themeLabel(t.theme), color: Object.values(t.items)[0]?.color ?? '#B9A3E3', items: Object.keys(t.items).length, on: t.on, at: t.at, by: t.by ?? null });

/** 누가 올리고 저장했는지 이름으로 보여 줘요. */
async function namesOf(guild: Guild) {
    const ids = [...new Set([...historyOf(guild.id).map(h => h.by), ...Object.values(postsOf(guild.id)).map(p => p.by), ...savedOf(guild.id).map(t => t.by)])].filter((v): v is string => !!v && /^\d{5,25}$/.test(v)).slice(0, 30);
    return Object.fromEntries((await Promise.all(ids.map(async id => { const m = guild.members.cache.get(id) ?? await guild.members.fetch(id).catch(() => null); return m ? [id, m.displayName] : null; }))).filter(x => !!x) as [string, string][]);
}

let catalogCache: unknown;
const catalog = () => (catalogCache ??= {
    items: ITEMS, limits: { ...LIMITS, cardTitle: CARD_TITLE_MAX, cardSub: CARD_SUB_MAX, images: IMAGE_MAX_COUNT, imageBytes: IMAGE_MAX_BYTES }, variables: VARIABLES,
    themes: THEMES.map(t => ({ id: t.id, label: t.label, description: t.description, group: t.group, color: t.color, card: t.card, marks: t.marks, title: t.welcome.title })),
    kinds: SERVER_KINDS.map(k => ({ id: k.id, label: k.label, emoji: k.emoji, description: k.description, theme: k.theme, themes: k.themes, items: k.items, roleSet: k.roleSet })),
    roleSets: ROLE_SETS, panelStyles: PANEL_STYLES,
    decos: TITLE_DECOS.map(d => ({ id: d.id, label: d.label, sample: d.fmt('제목') })),
    bullets: [...BULLETS.map(b => ({ id: b.id, label: b.label, sample: b.fmt(0) })), { id: 'custom', label: '직접 적기', sample: '' }].filter((b, n, a) => a.findIndex(x => x.id === b.id) === n),
    dividers: [...DIVIDERS.map(d => ({ id: d.id, label: d.label, sample: d.text })), { id: 'custom', label: '직접 적기', sample: '' }].filter((b, n, a) => a.findIndex(x => x.id === b.id) === n),
    bgs: MTPL_BGS, layouts: CARD_LAYOUTS, patterns: CARD_PATTERNS,
});

export const manageTplActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'mtpl.load.info': async c => ({
        names: await namesOf(c.guild),
        catalog: catalog(), suggest: await suggestChannels(c.guild), use: await currentUse(c.guild), draft: draftOf(c.guild.id, c.userId),
        saved: savedOf(c.guild.id).map(savedRow), images: listImages(c.guild.id).map(i => i.id), history: historyOf(c.guild.id).map(h => ({ at: h.at, by: h.by ?? null, theme: themeLabel(h.theme), items: h.items })).reverse(),
        vars: { ...varsOf(c.guild, sample(c)) }, emojis: [...(c.guild.emojis?.cache.values() ?? [])].filter(e => e.available !== false).slice(0, 150).map(e => ({ id: e.id, name: e.name, animated: !!e.animated })),
    }),
    /** 테마·서버 종류에 맞는 기본 내용. 화면이 직접 고친 글은 남기고 모양만 바꿔 써요. */
    'mtpl.designs.info': c => Object.fromEntries(ITEMS.map(i => [i.id, defaultDesign(i.id, String(c.b.theme ?? ''), c.b.kind ? String(c.b.kind) : undefined, c.b.roleSet ? String(c.b.roleSet) : undefined)])),
    'mtpl.draft.info': c => saveDraft(c.guild.id, c.userId, c.b),
    'mtpl.draft.clear.info': c => { clearDraft(c.guild.id, c.userId); },
    'mtpl.preview.info': c => { const id = item(c); return previewItem(c.guild, id, design(c, id), sample(c), actor(c), Number(c.b.variant) || 0); },
    'mtpl.card.info': async c => { const id = item(c), buf = await drawCard(design(c, id), varsOf(c.guild, sample(c)), id); return { image: buf ? `data:image/png;base64,${buf.toString('base64')}` : null }; },
    /** 올릴 채널이 없는 글. 있으면 화면이 새로 만들지 먼저 물어봐요. */
    'mtpl.channels.info': c => missingChannels(c.guild, normalizeApply(c.b)),
    'mtpl.check.info': async c => checkApply(c.guild, normalizeApply(c.b), actor(c)),
    'mtpl.apply': async c => { const r = await applyTemplate(c.guild, c.b, c.userId, c.member); return { ...r, use: await currentUse(c.guild) }; },
    'mtpl.undo': c => undoTemplate(c.guild),
    'mtpl.test': c => { const id = item(c); if (!c.member) throw new TplError('서버에 들어가 있어야 시험으로 받아 볼 수 있어요.'); return sendTest(c.member, id, design(c, id)); },
    'mtpl.save': c => savedRow(saveTemplate(c.guild.id, c.b, c.userId)),
    'mtpl.saved.load.info': c => { const t = savedOf(c.guild.id).find(x => x.id === c.b.id); if (!t) throw new TplError('내 템플릿을 찾지 못했어요.', 404); return t; },
    'mtpl.saved.delete': c => deleteTemplate(c.guild.id, String(c.b.id ?? '')),
    'mtpl.saved.rename': c => renameTemplate(c.guild.id, String(c.b.id ?? ''), c.b.name),
    'mtpl.export.info': c => ({ code: exportTemplate(c.guild.id, String(c.b.id ?? '')) }),
    'mtpl.import': c => savedRow(importTemplate(c.guild.id, c.b.code, c.userId)),
    'mtpl.post.remove': c => removePost(c.guild, String(c.b.messageId ?? '')),
    'mtpl.auto.toggle': c => { const id = item(c); return toggleAuto(c.guild, id, c.b.on === true); },
    'mtpl.image.upload': c => saveImage(c.guild.id, c.b.data),
    'mtpl.image.info': c => ({ data: imageDataUrl(c.guild.id, String(c.b.id ?? '')) }),
    'mtpl.image.delete': c => {
        const id = String(c.b.id ?? ''), use = currentImages(c.guild.id);
        if (use.has(id)) throw new TplError('지금 쓰고 있는 그림이에요. 그 글의 그림을 먼저 바꿔 주세요.');
        deleteImage(c.guild.id, id);
    },
};
/** 자동으로 보내는 글, 올린 글, 내 템플릿에서 쓰는 그림(지우면 다음 글에 그림이 빠져요) */
function currentImages(guildId: string) {
    const all = [...Object.values(autoOf(guildId)).map(a => a!.design), ...Object.values(postsOf(guildId)).map(p => p.design), ...savedOf(guildId).flatMap(t => Object.values(t.items).map(d => d!))];
    return new Set(all.filter(d => d.image === 'upload').map(d => d.imageId));
}
