import { PermissionFlagsBits as P, type Guild } from 'discord.js';
import { guildFor } from '../../bots';
import { isFeatureBlocked } from '../../services/maintenance';
import { needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { categoryForCustomId } from '../../services/permCategories';
import { answer, featureStore, needStaff, type PanelBody } from '../kit';
import { JOIN_PANELS, type JoinPanelDef } from '../meta';

// 참여 패널: 채널에 올려 둔 카드와 버튼이에요. 기능마다 하나씩 올릴 수 있고, 다른 채널로 옮기면 예전 글은 지워요.
// 카드 내용(다가오는 생일, 영화 목록 등)이 바뀌면 봇이 글을 저절로 고쳐요. 모양은 table.ts와 각 기능 파일의 panel에 있어요.

export interface Placed { channelId: string; msgId: string; /** 지금 올라가 있는 모양 */ sig: string }
export const store = featureStore('joinpanel', {}, () => ({ panels: {} as Record<string, Placed> }));
export type Panel = JoinPanelDef & PanelBody & { cat: string };
const ALL = new Map<string, Panel>();
/** 기능들의 패널을 모아요. 표에만 있거나 모양만 있는 것이 있으면 켤 때 바로 알 수 있게 멈춰요. */
export function usePanels(bodies: Record<string, PanelBody>) {
    for (const d of JOIN_PANELS) { const b = bodies[d.id], cat = categoryForCustomId(`${d.prefix}:p:${d.id}:x`); if (!b || !cat) throw new Error(`참여 패널이 덜 만들어졌어요: ${d.id}`); ALL.set(d.id, { ...d, ...b, cat }); }
    const extra = Object.keys(bodies).find(id => !ALL.has(id)); if (extra) throw new Error(`meta.ts의 JOIN_PANELS에 없는 패널이에요: ${extra}`);
}
export const panels = () => [...ALL.values()];
export const panelOf = (id: unknown) => { const p = ALL.get(String(id ?? '')); if (!p) throw new Error('없는 패널이에요. 목록에서 다시 골라 주세요.'); return p; };
const memberGuild = (g: Guild) => guildFor('member', g.id, g.client) ?? g;
/** 지금 올라가 있는 곳. 채널이 지워졌으면 없는 것으로 봐요. */
export const placedAt = (g: Guild, id: string) => { const x = store.get(g.id).panels[id]; return x && textChannelOf(memberGuild(g), x.channelId) ? x : null; };
const message = (g: Guild, p: Panel) => { const v = p.view(g); return { embeds: v.embeds, components: v.components, allowedMentions: { parse: [] } } as any; };
const sign = (m: any) => JSON.stringify([m.embeds, m.components]);
const erase = async (g: Guild, x?: Placed) => { if (x) await textChannelOf(g, x.channelId)?.messages.delete(x.msgId).catch(() => {}); };

const working = new Set<string>(), seen = new Map<string, number>();
async function alone<T>(key: string, fn: () => Promise<T>) { if (working.has(key)) throw new Error('지금 올리고 있어요. 잠시 뒤에 다시 눌러 주세요.'); working.add(key); try { return await fn(); } finally { working.delete(key); } }

/** 패널을 올려요. 이미 있으면 새로 올린 다음 예전 글을 지워요. 알려 줄 말을 돌려줘요. */
export async function put(raw: Guild, id: unknown, channelId: unknown, a: Actor): Promise<string[]> {
    const g = memberGuild(raw), p = panelOf(id), ch = textChannelOf(g, String(channelId ?? '')); needStaff(a, p.cat); if (!ch) throw new Error('패널을 올릴 채팅 채널을 골라 주세요.'); needPermIn(a, ch, P.SendMessages, '메시지 보내기', [p.cat]);
    return alone(`${g.id}:${p.id}`, async () => {
        const m = message(g, p), sent = await ch.send(m), old = store.get(g.id).panels[p.id];
        store.update(g.id, d => { d.panels[p.id] = { channelId: ch.id, msgId: sent.id, sig: sign(m) }; }); await erase(g, old);
        const say = await p.placed?.(g, ch.id); return typeof say === 'string' ? [say.replace(/<#(\d+|[\w-]+)>/g, (_, c) => `#${g.channels.cache.get(c)?.name ?? '채널'}`)] : [];
    });
}
export async function drop(raw: Guild, id: unknown, a: Actor) {
    const g = memberGuild(raw), p = panelOf(id), old = store.get(g.id).panels[p.id]; needStaff(a, p.cat); if (!old) throw new Error('아직 올린 패널이 없어요.');
    await alone(`${g.id}:${p.id}`, async () => { store.update(g.id, d => { delete d.panels[p.id]; }); await erase(g, old); });
}
/** 기능이 글을 올리는 채널을 정해요. */
export function setHome(raw: Guild, id: unknown, channelId: unknown, a: Actor) {
    const g = memberGuild(raw), p = panelOf(id), v = String(channelId ?? ''); needStaff(a, p.cat); if (!p.home) throw new Error('이 기능은 따로 정할 채널이 없어요.');
    if (v === (p.home.get(g.id) ?? '')) return; if (v) { const ch = textChannelOf(g, v); if (!ch) throw new Error(`${p.home.label}을 다시 골라 주세요.`); needPermIn(a, ch, P.SendMessages, '메시지 보내기', [p.cat]); }
    p.home.set(g.id, v);
}

/** 내용이 달라졌으면 글을 고쳐요. 누가 글을 지웠으면 잊어요. */
export async function refresh(g: Guild, id: string) {
    const p = ALL.get(id), x = store.get(g.id).panels[id], key = `${g.id}:${id}`; if (!p || !x || working.has(key) || isFeatureBlocked('member', p.maint)) return;
    const ch = textChannelOf(g, x.channelId), m = message(g, p), sig = sign(m); if (!ch || sig === x.sig) return;
    working.add(key);
    try { await ch.messages.edit(x.msgId, m); store.update(g.id, d => { if (d.panels[id]?.msgId === x.msgId) d.panels[id].sig = sig; }); }
    catch (e) { if ((e as { code?: unknown })?.code === 10008) store.update(g.id, d => { if (d.panels[id]?.msgId === x.msgId) delete d.panels[id]; }); else console.error(`[참여 패널] ${p.name} 고치기 실패:`, (e as Error)?.message); }
    finally { working.delete(key); }
}
export async function tick(g: Guild, now: number) {
    for (const id of Object.keys(store.get(g.id).panels)) { const key = `${g.id}:${id}`, gap = (ALL.get(id)?.every ?? 1) * 60_000; if (now - (seen.get(key) ?? 0) < gap) continue; seen.set(key, now); await refresh(g, id); }
}
/** 누가 패널 글을 지웠으면 바로 잊어요. */
export function forget(guildId: string, msgId: string) { const hit = Object.entries(store.get(guildId).panels).find(([, x]) => x.msgId === msgId); if (hit) store.update(guildId, d => { delete d.panels[hit[0]]; }); }

export const isPress = (customId: string) => /^\w+:p:\w+:/.test(customId);
export async function press(i: any) {
    const [, , id, what, ...rest] = String(i.customId).split(':'), p = ALL.get(id), fn = p?.press && Object.prototype.hasOwnProperty.call(p.press, what) ? p.press[what] : null;
    if (!i.guild) { await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true }); return; }
    if (!fn) { await answer(i, () => { throw new Error('지금은 쓰지 않는 버튼이에요. 관리진에게 패널을 새로 올려 달라고 해 주세요.'); }); return; }
    await fn(i, rest);
    // 생일을 등록하거나 영화를 담은 사람이 바로 볼 수 있게 1분을 기다리지 않고 고쳐요.
    if ((p!.every ?? 1) === 1) await refresh(i.guild, id).catch(() => {});
}
