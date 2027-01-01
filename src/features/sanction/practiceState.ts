import type { Message } from 'discord.js';
import { onUserDelete } from '../../utils/jsonStore';
import { F, featureStore } from '../kit';

// 연습 모드의 켜짐과 기록만 따로 둬요. 피싱 차단과 해킹 계정 검사가 불러 써서, 다른 기능을 불러오지 않아야 해요.

const HOUR = 3_600_000;
/** 글 내용은 저장하지 않고 주소만 남겨요. 연습 중에는 글을 지우지 않아서 눌러서 볼 수 있어요. */
export interface Would { at: number; userId: string; name: string; why: string; result: string; url: string; warn?: boolean }
export const store = featureStore('practice', {
    enabled: F.toggle(false, '연습 모드 켜기', { slash: '사용', hint: '켜 둔 동안 자동 관리가 글을 지우거나 경고하지 않고, 했을 일만 적어 둬요' }),
    hours: F.int(24, 1, 72, '몇 시간 뒤에 저절로 끌까요', { slash: '시간', unit: '시간', hint: '끄는 걸 잊어도 서버가 무방비로 남지 않아요' }),
    security: F.toggle(false, '피싱 차단과 해킹 계정도 연습하기', { slash: '보안도', hint: '켜면 진짜 피싱 링크도 지우지 않아요. 시험할 때만 잠깐 켜 주세요' }),
}, () => ({ until: 0, log: [] as Would[] }), {
    after: (guild, n, b) => { if (!n.enabled) { if (b.enabled) store.update(guild.id, d => { d.until = 0; }); return; } if (!b.enabled) store.update(guild.id, d => { d.until = Date.now() + n.hours * HOUR; d.log = []; }); else if (n.hours !== b.hours) store.update(guild.id, d => { d.until = Date.now() + n.hours * HOUR; }); return `${n.hours}시간 뒤에 저절로 꺼져요. 그동안 자동 관리는 아무도 제재하지 않아요.`; },
});
export function practising(guildId: string, security = false, now = Date.now()): boolean { const s = store.settings(guildId); return s.enabled && store.get(guildId).until > now && (!security || s.security); }
export function note(m: Message, why: string, result: string, warn = false) {
    const g = m.guild!; store.update(g.id, d => { d.log = [{ at: Date.now(), userId: m.author.id, name: m.member?.displayName ?? m.author.username, why, result, url: `https://discord.com/channels/${g.id}/${m.channelId}/${m.id}`, warn }, ...d.log].slice(0, 60); });
}
onUserDelete('연습 모드 기록', (guildId, userId) => { if (!store.get(guildId).log.some(x => x.userId === userId)) return false; store.update(guildId, d => { d.log = d.log.filter(x => x.userId !== userId); }); return true; });
