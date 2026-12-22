"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notesOf = exports.NOTE_KINDS = void 0;
exports.addNote = addNote;
exports.removeNote = removeNote;
exports.notedMembers = notedMembers;
exports.memberHistory = memberHistory;
const jsonStore_1 = require("../utils/jsonStore");
const moderation_1 = require("./moderation");
const reports_1 = require("./reports");
const dashboardAccess_1 = require("./dashboardAccess");
const opsShared_1 = require("./opsShared");
exports.NOTE_KINDS = { memo: '메모', watch: '지켜보기', good: '칭찬' };
const PER_MEMBER = 50;
const store = (0, jsonStore_1.guildStore)('MEMBER_NOTES_FILE', 'data/member-notes.json', () => ({ notes: {} }));
const notesOf = (guildId, userId) => store.get(guildId).notes[userId] ?? [];
exports.notesOf = notesOf;
function addNote(guildId, userId, by, text, kind = 'memo', now = Date.now()) {
    if (!Object.keys(exports.NOTE_KINDS).includes(String(kind)))
        throw new Error('메모 종류를 골라주세요.');
    const note = { id: (0, jsonStore_1.shortId)(), kind: kind, text: (0, opsShared_1.textIn)(text, 500, '메모'), by, at: now };
    store.update(guildId, d => {
        var _a;
        const list = (_a = d.notes)[userId] ?? (_a[userId] = []);
        if (list.length >= PER_MEMBER)
            throw new Error(`메모는 한 사람에 ${PER_MEMBER}개까지 남길 수 있어요. 오래된 메모를 지워주세요.`);
        list.push(note);
    });
    return note;
}
function removeNote(guildId, userId, noteId, actor) {
    const note = (0, exports.notesOf)(guildId, userId).find(n => n.id === noteId);
    if (!note)
        throw new Error('메모를 찾지 못했어요.');
    if (actor.member && note.by !== actor.id && dashboardAccess_1.LEVEL_RANK[(0, opsShared_1.memberLevel)(actor.member)] < dashboardAccess_1.LEVEL_RANK.admin)
        throw new Error('다른 관리자가 쓴 메모는 어드민만 지울 수 있어요.');
    store.update(guildId, d => { d.notes[userId] = d.notes[userId].filter(n => n.id !== noteId); if (!d.notes[userId].length)
        delete d.notes[userId]; });
    return note;
}
function notedMembers(guildId) {
    return Object.entries(store.get(guildId).notes).map(([userId, list]) => ({
        userId, count: list.length, watch: list.some(n => n.kind === 'watch'), last: list[list.length - 1],
        warnings: (0, moderation_1.activeWarnings)(guildId, userId).length, reports: (0, reports_1.reportsAgainst)(guildId, userId).length,
    })).sort((a, b) => b.last.at - a.last.at);
}
function memberHistory(guild, userId) {
    const auto = guild.client?.user?.id;
    return [
        ...(0, exports.notesOf)(guild.id, userId).map(n => ({ type: 'note', id: n.id, label: exports.NOTE_KINDS[n.kind], kind: n.kind, text: n.text, by: n.by, at: n.at })),
        ...(0, moderation_1.warningsOf)(guild.id, userId).map(w => ({ type: 'warn', id: '', label: '경고', kind: 'warn', text: w.reason, by: w.moderatorId === auto ? null : w.moderatorId, at: w.at })),
        ...(0, reports_1.reportsAgainst)(guild.id, userId).map(r => ({ type: 'report', id: r.id, label: '신고', kind: 'report', text: reports_1.REPORT_CATEGORIES[r.category] + (r.status === 'open' ? ' (확인 전)' : ''), by: null, at: r.at })),
    ].sort((a, b) => b.at - a.at);
}
