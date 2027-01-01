import { isFeatureBlocked } from './maintenance';
import { cleanOnLeave } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { EmbedBuilder, type Client, type Message, type TextChannel } from 'discord.js';
import { botForChannel } from '../bots';

// 고정 메시지(스티키): 채팅이 올라가도 정한 안내 글이 늘 채널 맨 아래에 다시 붙어요.
// 새 글이 올라오면 몇 초 기다렸다가(대화가 몰릴 때 한 번만) 예전 안내 글을 지우고 새로 올려요.

export interface Sticky { guildId: string; channelId: string; title: string; content: string; color: number; enabled: boolean; lastMessageId?: string; creatorId: string; updatedAt: number }
type Data = { items: Record<string, Sticky> };
const file = path.resolve(process.env.STICKY_FILE || 'data/sticky.json');
let data: Data = { items: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.items !== 'object') throw new Error('고정 메시지 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }

export const STICKY_MAX = 15;
export const STICKY_DELAY_MS = 4000;

export function listStickies(guildId: string) { return Object.values(data.items).filter(s => s.guildId === guildId); }
export function stickyOf(channelId: string) { return data.items[channelId]; }

export function setSticky(s: Omit<Sticky, 'updatedAt' | 'lastMessageId' | 'enabled'> & { enabled?: boolean }) {
    if (!s.content.trim() || s.content.length > 2000) throw new Error('내용은 1~2000자로 입력해주세요.');
    if (s.title.length > 200) throw new Error('제목은 200자까지 쓸 수 있어요.');
    const old = data.items[s.channelId];
    if (!old && listStickies(s.guildId).length >= STICKY_MAX) throw new Error(`고정 메시지는 서버마다 ${STICKY_MAX}개까지 만들 수 있어요.`);
    data.items[s.channelId] = { ...s, enabled: s.enabled ?? true, lastMessageId: old?.lastMessageId, updatedAt: Date.now() };
    try { save(); } catch (e) { if (old) data.items[s.channelId] = old; else delete data.items[s.channelId]; throw e; }
    return data.items[s.channelId];
}
export function removeSticky(guildId: string, channelId: string) {
    const old = data.items[channelId];
    if (!old || old.guildId !== guildId) throw new Error('그 채널에는 고정 메시지가 없어요.');
    delete data.items[channelId];
    try { save(); } catch (e) { data.items[channelId] = old; throw e; }
    return old;
}
export function toggleSticky(guildId: string, channelId: string, enabled: boolean) {
    const s = data.items[channelId];
    if (!s || s.guildId !== guildId) throw new Error('그 채널에는 고정 메시지가 없어요.');
    s.enabled = enabled; save();
    return s;
}
function setLast(channelId: string, id: string | undefined) {
    const s = data.items[channelId]; if (!s) return;
    s.lastMessageId = id;
    try { save(); } catch { console.error('고정 메시지 저장 실패'); }
}

export function stickyPayload(s: Pick<Sticky, 'title' | 'content' | 'color'>) {
    const e = new EmbedBuilder().setColor(s.color).setDescription(s.content.replace(/\\n/g, '\n').slice(0, 4000)).setFooter({ text: '📌 고정 메시지' });
    if (s.title) e.setTitle(s.title.slice(0, 256));
    return { embeds: [e], allowedMentions: { parse: [] as [] } };
}

const timers = new Map<string, NodeJS.Timeout>();
const posting = new Set<string>();

/** 고정 메시지를 지금 다시 올려요(예전 것은 지워요). */
export async function repost(client: Client, channelId: string) {
    const s = data.items[channelId];
    if (!s || !s.enabled || posting.has(channelId)) return;
    posting.add(channelId);
    try {
        const bot = botForChannel('manager', channelId, client);
        const ch = await bot.channels.fetch(channelId).catch(() => null) as TextChannel | null;
        if (!ch || !ch.isTextBased() || !('send' in ch)) return;
        if (s.lastMessageId) await ch.messages.delete(s.lastMessageId).catch(() => {});
        const msg = await ch.send(stickyPayload(s)).catch(() => null);
        setLast(channelId, msg?.id);
    } finally { posting.delete(channelId); }
}

/** 새 글이 올라오면 잠깐 기다렸다가 고정 메시지를 맨 아래로 옮겨요. */
export function handleSticky(message: Message) {
    const s = data.items[message.channelId];
    if (!s || !s.enabled || !message.guildId) return;
    if (message.id === s.lastMessageId) return;
    // 봇이 막 고정 메시지를 올리는 중이면 그 글은 넘어가요.
    if (message.author.id === message.client.user?.id && (posting.has(message.channelId) || message.embeds[0]?.footer?.text === '📌 고정 메시지')) return;
    clearTimeout(timers.get(message.channelId));
    const t = setTimeout(() => { timers.delete(message.channelId); if (isFeatureBlocked('manager', 'announce')) return; void repost(message.client, message.channelId).catch(() => console.error('고정 메시지 다시 올리기 실패')); }, STICKY_DELAY_MS);
    t.unref?.();
    timers.set(message.channelId, t);
}

/** 고정 메시지를 내릴 때 채널에 남은 안내 글도 지워요. */
export async function deleteStickyMessage(client: Client, s: Sticky) {
    if (!s.lastMessageId) return;
    const ch = await botForChannel('manager', s.channelId, client).channels.fetch(s.channelId).catch(() => null) as TextChannel | null;
    await ch?.messages?.delete(s.lastMessageId).catch(() => {});
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const mine = listStickies(id);
    for (const s of mine) { clearTimeout(timers.get(s.channelId)); timers.delete(s.channelId); delete data.items[s.channelId]; }
    if (mine.length) save();
    return mine.length > 0;
});
