import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import type { EmbedBuilder, Guild } from 'discord.js';

// 만준봇 개요의 '최근 관리 행동'. 서버 로그로 보내는 관리 기록을 로그 채널 설정과 상관없이 서버마다 최근 30개까지 남겨요.
const file = path.resolve(process.env.MOD_ACTIVITY_FILE || 'data/mod-activity.json');
const KEEP = 30;
export const MOD_KEYS: Record<string, string> = {
    memberKick: '강퇴', memberBan: '차단', memberUnban: '차단 해제', memberTimeout: '타임아웃', memberWarn: '경고',
    automod: 'AutoMod', messageDeleteBulk: '대량 삭제', levelAdmin: '레벨 변경', roleCreate: '역할 생성', roleDelete: '역할 삭제',
    opsReport: '신고 처리', opsRaid: '레이드 방어', opsSecurity: '보안 지킴이', opsSanction: '제재 도구', opsForm: '지원서', opsNote: '메모',
    channelCreate: '채널 생성', channelDelete: '채널 삭제',
};
export interface ModEntry { key: string; label: string; text: string; at: number }
let data: Record<string, ModEntry[]> = {};
try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = {}; }
let timer: NodeJS.Timeout | null = null;
function save() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); } catch (e) { console.error('관리 기록 저장 실패', e); } }, 2000);
    timer.unref?.();
}

/** 디스코드 멘션 표시를 이름으로 바꾸고 꾸밈 기호를 걷어 내요. */
export function plainText(guild: Guild | null, s: string) {
    return s
        .replace(/<@!?(\d+)>/g, (_, id) => '@' + (guild?.members.cache.get(id)?.displayName || '알 수 없는 멤버'))
        .replace(/<@&(\d+)>/g, (_, id) => '@' + (guild?.roles.cache.get(id)?.name || '역할'))
        .replace(/<#(\d+)>/g, (_, id) => '#' + ((guild?.channels.cache.get(id) as any)?.name || '채널'))
        .replace(/<t:(\d+)(?::\w)?>/g, (_, t) => new Date(Number(t) * 1000).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))
        .replace(/[*_`~|>]/g, '').replace(/\s+/g, ' ').trim();
}

export function recordMod(guild: Guild, key: string, embed: EmbedBuilder, now = Date.now()) {
    const label = MOD_KEYS[key]; if (!label) return;
    const d = embed.data;
    const parts = [d.title, d.description, ...(d.fields || []).slice(0, 3).map(f => `${f.name}: ${f.value}`)].filter(Boolean) as string[];
    const text = plainText(guild, parts.join(' · ')).slice(0, 160);
    const list = (data[guild.id] ||= []);
    list.unshift({ key, label, text, at: now });
    if (list.length > KEEP) list.length = KEEP;
    save();
}
export function recentMod(guildId: string, limit = 10): ModEntry[] { return (data[guildId] || []).slice(0, limit); }

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => dropKey(data, id) && (save(), true));
