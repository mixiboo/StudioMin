import type { Guild } from 'discord.js';
import { guildStore, shortId } from '../utils/jsonStore';
import { activeWarnings, warningsOf } from './moderation';
import { reportsAgainst, REPORT_CATEGORIES } from './reports';
import { LEVEL_RANK } from './dashboardAccess';
import { memberLevel, textIn, type Actor } from './opsShared';

// 관리자 메모: 멤버마다 메모를 남겨서 관리진끼리 같이 봐요. 경고·신고 기록과 한 줄로 이어서 보여 줘요. 멤버 본인에게는 보이지 않아요.

export type NoteKind = 'memo' | 'watch' | 'good';
export const NOTE_KINDS: Record<NoteKind, string> = { memo: '메모', watch: '지켜보기', good: '칭찬' };
export interface Note { id: string; kind: NoteKind; text: string; by: string; at: number }
const PER_MEMBER = 50;
const store = guildStore<{ notes: Record<string, Note[]> }>('MEMBER_NOTES_FILE', 'data/member-notes.json', () => ({ notes: {} }));

export const notesOf = (guildId: string, userId: string): Note[] => store.get(guildId).notes[userId] ?? [];
export function addNote(guildId: string, userId: string, by: string, text: unknown, kind: unknown = 'memo', now = Date.now()): Note {
    if (!Object.keys(NOTE_KINDS).includes(String(kind))) throw new Error('메모 종류를 골라주세요.');
    const note: Note = { id: shortId(), kind: kind as NoteKind, text: textIn(text, 500, '메모'), by, at: now };
    store.update(guildId, d => {
        const list = d.notes[userId] ??= [];
        if (list.length >= PER_MEMBER) throw new Error(`메모는 한 사람에 ${PER_MEMBER}개까지 남길 수 있어요. 오래된 메모를 지워주세요.`);
        list.push(note);
    });
    return note;
}
/** 메모는 쓴 사람이나 어드민만 지울 수 있어요. */
export function removeNote(guildId: string, userId: string, noteId: string, actor: Actor) {
    const note = notesOf(guildId, userId).find(n => n.id === noteId);
    if (!note) throw new Error('메모를 찾지 못했어요.');
    if (actor.member && note.by !== actor.id && LEVEL_RANK[memberLevel(actor.member)] < LEVEL_RANK.admin) throw new Error('다른 관리자가 쓴 메모는 어드민만 지울 수 있어요.');
    store.update(guildId, d => { d.notes[userId] = d.notes[userId].filter(n => n.id !== noteId); if (!d.notes[userId].length) delete d.notes[userId]; });
    return note;
}
/** 메모가 있는 멤버 목록(최근 순) */
export function notedMembers(guildId: string) {
    return Object.entries(store.get(guildId).notes).map(([userId, list]) => ({
        userId, count: list.length, watch: list.some(n => n.kind === 'watch'), last: list[list.length - 1],
        warnings: activeWarnings(guildId, userId).length, reports: reportsAgainst(guildId, userId).length,
    })).sort((a, b) => b.last.at - a.last.at);
}
/** 메모·경고·신고를 한 줄로 이은 기록(최근 순) */
export function memberHistory(guild: Guild, userId: string) {
    const auto = guild.client?.user?.id;
    return [
        ...notesOf(guild.id, userId).map(n => ({ type: 'note' as const, id: n.id, label: NOTE_KINDS[n.kind], kind: n.kind as string, text: n.text, by: n.by as string | null, at: n.at })),
        ...warningsOf(guild.id, userId).map(w => ({ type: 'warn' as const, id: '', label: '경고', kind: 'warn', text: w.reason, by: w.moderatorId === auto ? null : w.moderatorId, at: w.at })),
        ...reportsAgainst(guild.id, userId).map(r => ({ type: 'report' as const, id: r.id, label: '신고', kind: 'report', text: REPORT_CATEGORIES[r.category] + (r.status === 'open' ? ' (확인 전)' : ''), by: null, at: r.at })),
    ].sort((a, b) => b.at - a.at);
}
