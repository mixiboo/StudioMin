import { ChannelType, PermissionFlagsBits as P, type Guild, type GuildBasedChannel, type GuildMember, type OverwriteData, type TextChannel } from 'discord.js';
import { guildFor } from '../../bots';
import { isFeatureBlocked } from '../../services/maintenance';
import { isStaff, needPermIn, textChannelOf, textIn, type Actor } from '../../services/opsShared';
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

/** 그 채널에 올려도 되는 사람인지 봐요. 읽기만 되는 채널도 채널을 관리할 수 있으면 돼요. */
function mayPost(a: Actor, ch: GuildBasedChannel, cat: string) { try { needPermIn(a, ch, P.ManageChannels, '채널 관리'); } catch { needPermIn(a, ch, P.SendMessages, '메시지 보내기', [cat]); } }

/** 패널을 올려요. 이미 있으면 새로 올린 다음 예전 글을 지워요. 알려 줄 말을 돌려줘요. */
export async function put(raw: Guild, id: unknown, channelId: unknown, a: Actor): Promise<string[]> {
    const g = memberGuild(raw), p = panelOf(id), ch = textChannelOf(g, String(channelId ?? '')); needStaff(a, p.cat); if (!ch) throw new Error('패널을 올릴 채팅 채널을 골라 주세요.'); mayPost(a, ch, p.cat);
    return place(g, p, ch);
}
function place(g: Guild, p: Panel, ch: TextChannel) {
    return alone(`${g.id}:${p.id}`, async () => {
        const m = message(g, p), sent = await ch.send(m), old = store.get(g.id).panels[p.id];
        store.update(g.id, d => { d.panels[p.id] = { channelId: ch.id, msgId: sent.id, sig: sign(m) }; }); await erase(g, old);
        const say = await p.placed?.(g, ch.id); return typeof say === 'string' ? [say.replace(/<#(\d+|[\w-]+)>/g, (_, c) => `#${g.channels.cache.get(c)?.name ?? '채널'}`)] : [];
    });
}
/** 새 채널을 만들 수 있는 사람인지 봐요. 디스코드 채널 관리 권한이 있거나, 민쭌봇 채널 세팅을 맡았으면 돼요. */
export const mayMake = (m: GuildMember | null) => !m || m.permissions.has(P.ManageChannels) || isStaff(m, 'setup');
/** 멤버가 채팅으로 답해야 하는 놀이라서, 새 채널에서도 채팅을 열어 두는 패널 */
export const CHATTY = new Set(['games', 'emojiquiz', 'typing', 'story', 'topic']);
export const roomName = (p: Panel) => p.name.replace(/[\s·]+/g, '-');
const plainName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');
/** 새 채널의 권한. 카테고리를 고르면 그 카테고리의 권한을 그대로 따라서, 숨긴 카테고리의 채널이 모두에게 보이지 않아요. */
function overwrites(g: Guild, meId: string, parent: GuildBasedChannel | null, chat: boolean): OverwriteData[] {
    const from = parent && 'permissionOverwrites' in parent ? [...parent.permissionOverwrites.cache.values()] : [], list = from.map(o => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));
    const of = (id: string, type: number) => { let x = list.find(o => o.id === id); if (!x) list.push(x = { id, type, allow: 0n, deny: 0n }); return x; };
    if (!chat) { for (const o of list) o.allow &= ~P.SendMessages; of(g.id, 0).deny |= P.SendMessages; }
    const me = of(meId, 1), need = P.ViewChannel | P.SendMessages | P.EmbedLinks | P.ReadMessageHistory; me.allow |= need; me.deny &= ~need;
    return list;
}
/** 새 채널을 만들고 그 채널에 패널을 올려요. 패널을 못 올리면 방금 만든 채널은 지워요. */
export async function make(raw: Guild, id: unknown, o: { name?: unknown; parentId?: unknown; chat?: unknown }, a: Actor): Promise<{ channel: TextChannel; notes: string[] }> {
    const g = memberGuild(raw), p = panelOf(id); needStaff(a, p.cat); if (!mayMake(a.member)) throw new Error("채널을 새로 만들려면 디스코드 '채널 관리' 권한이 필요해요. 이미 있는 채널을 골라 올릴 수도 있어요.");
    const name = textIn(o.name || roomName(p), 100, '채널 이름'), parentId = String(o.parentId ?? ''), parent = parentId ? g.channels.cache.get(parentId) ?? null : null;
    if (parentId && parent?.type !== ChannelType.GuildCategory) throw new Error('카테고리를 다시 골라 주세요.'); if (parent) needPermIn(a, parent, P.ViewChannel, '채널 보기');
    if (g.channels.cache.some(c => c.type === ChannelType.GuildText && (c.parentId ?? '') === parentId && plainName(c.name) === plainName(name))) throw new Error(`#${name} 채널이 이미 있어요. 다른 이름을 적거나, 채널 정하기에서 그 채널을 골라 주세요.`);
    return alone(`${g.id}:make`, async () => {
        const me = g.members.me ?? await g.members.fetchMe(), chat = o.chat === undefined || o.chat === null ? CHATTY.has(p.id) : o.chat === true;
        const ch = await g.channels.create({ name, type: ChannelType.GuildText, parent: parent?.id ?? null, topic: `버튼을 눌러 ${p.name}에 참여해요.`, permissionOverwrites: overwrites(g, me.id, parent, chat), reason: '참여 패널 채널 만들기' }).catch(e => { throw (e as { code?: unknown })?.code === 50013 ? new Error("봇이 채널을 만들지 못했어요. 서버 설정 → 역할에서 봇에 '채널 관리' 권한을 켜 주세요. 카테고리를 골랐다면 봇이 그 카테고리를 볼 수 있어야 해요.") : e; }) as TextChannel;
        try {
            const notes = await place(g, p, ch);
            if (p.home && !p.home.get(g.id)) { p.home.set(g.id, ch.id); notes.push(`${p.home.label}도 #${ch.name}(으)로 정했어요.`); }
            return { channel: ch, notes };
        } catch (e) { await ch.delete('참여 패널을 올리지 못했어요').catch(() => {}); throw e; }
    });
}
export async function drop(raw: Guild, id: unknown, a: Actor) {
    const g = memberGuild(raw), p = panelOf(id), old = store.get(g.id).panels[p.id]; needStaff(a, p.cat); if (!old) throw new Error('아직 올린 패널이 없어요.');
    await alone(`${g.id}:${p.id}`, async () => { store.update(g.id, d => { delete d.panels[p.id]; }); await erase(g, old); });
}
/** 기능이 글을 올리는 채널을 정해요. */
export function setHome(raw: Guild, id: unknown, channelId: unknown, a: Actor) {
    const g = memberGuild(raw), p = panelOf(id), v = String(channelId ?? ''); needStaff(a, p.cat); if (!p.home) throw new Error('이 기능은 따로 정할 채널이 없어요.');
    if (v === (p.home.get(g.id) ?? '')) return; if (v) { const ch = textChannelOf(g, v); if (!ch) throw new Error(`${p.home.label}을 다시 골라 주세요.`); mayPost(a, ch, p.cat); }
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
