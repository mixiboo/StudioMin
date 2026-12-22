"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.opsPlusActions = void 0;
exports.opsPlusState = opsPlusState;
const reports_1 = require("../services/reports");
const raidGuard_1 = require("../services/raidGuard");
const serverStats_1 = require("../services/serverStats");
const memberNotes_1 = require("../services/memberNotes");
const autoRoles_1 = require("../services/autoRoles");
const forms_1 = require("../services/forms");
const opsShared_1 = require("../services/opsShared");
const duration_1 = require("../utils/duration");
const actor = (c) => ({ id: c.userId, member: c.member });
const bool = (v, what) => { if (typeof v !== 'boolean')
    throw new Error(`${what} 값을 확인해주세요.`); return v; };
const user = (v) => { const s = String(v ?? ''); if (!/^\d{5,25}$/.test(s))
    throw new Error('멤버를 골라주세요.'); return s; };
const chan = (c, v) => { if (!v)
    return undefined; const ch = (0, opsShared_1.textChannelOf)(c.guild, String(v)); if (!ch)
    throw new Error('채팅 채널을 선택해주세요.'); return ch.id; };
const roleId = (c, v) => { if (!v)
    return undefined; const r = c.guild.roles.cache.get(String(v)); if (!r || r.id === c.guild.id)
    throw new Error('역할을 다시 골라주세요.'); return r.id; };
function opsPlusState(guild) {
    const id = guild.id, all = (0, reports_1.listReports)(id), open = all.filter(r => r.status === 'open'), closed = all.filter(r => r.status !== 'open');
    const reports = [...open.slice(0, 50), ...closed.slice(0, 30)].map(r => ({ ...r, link: (0, reports_1.messageLink)(id, r) }));
    const subsAll = (0, forms_1.listSubs)(id), subs = [...subsAll.filter(s => s.status === 'pending').slice(0, 50), ...subsAll.filter(s => s.status !== 'pending').slice(0, 30)];
    const temps = (0, autoRoles_1.tempRoles)(id).slice(0, 100), notes = (0, memberNotes_1.notedMembers)(id).slice(0, 50), lock = (0, raidGuard_1.raidLock)(id) ?? null, history = (0, raidGuard_1.raidHistory)(id).slice(0, 10);
    const state = {
        report: { settings: (0, reports_1.reportSettings)(id), categories: reports_1.REPORT_CATEGORIES, actions: reports_1.REPORT_ACTIONS, list: reports, openCount: open.length },
        raid: { settings: (0, raidGuard_1.raidSettings)(id), lock, history, newcomers: raidGuard_1.NEWCOMER_LABELS, perms: (0, raidGuard_1.raidPerms)(guild) },
        stats: { enabled: (0, serverStats_1.statsEnabled)(id) },
        notes: { members: notes, kinds: memberNotes_1.NOTE_KINDS },
        autoroles: { rules: (0, autoRoles_1.roleRules)(id).map(({ granted, ...r }) => ({ ...r, text: (0, autoRoles_1.ruleText)(r), givenCount: Object.keys(granted).length })), temps, tempCount: (0, autoRoles_1.tempRoles)(id).length },
        forms: { list: (0, forms_1.listForms)(id).map(f => ({ ...f, pending: subsAll.filter(s => s.formId === f.id && s.status === 'pending').length, accepted: subsAll.filter(s => s.formId === f.id && s.status === 'accepted').length })), subs },
    };
    const ids = [...open.slice(0, 50).flatMap(r => [r.targetId, r.reporterId]), ...subs.map(s => s.userId), ...notes.map(n => n.userId), ...temps.map(t => t.userId), ...reports.flatMap(r => [r.targetId, r.reporterId, ...r.steps.map(s => s.by)]), ...subs.map(s => s.by ?? ''), lock?.by ?? '', ...history.flatMap(h => [h.by, h.endedBy])];
    return { state, userIds: [...new Set(ids)].filter(x => /^\d{5,25}$/.test(x)) };
}
exports.opsPlusActions = {
    'report.set': async (c) => ({ made: (await (0, reports_1.saveReportSettings)(c.guild, { enabled: bool(c.b.enabled, '신고'), channelId: chan(c, c.b.channelId), pingRoleId: roleId(c, c.b.pingRoleId), cooldownSec: (0, opsShared_1.intIn)(c.b.cooldownSec, 0, 3600, '신고 간격(초)'), notifyReporter: bool(c.b.notifyReporter, '결과 알림') })).made }),
    'report.handle': async (c) => ({ text: await (0, reports_1.handleReport)(c.guild, String(c.b.id || ''), c.b.do, actor(c)) }),
    'raid.set': async (c) => ({ made: (await (0, raidGuard_1.saveRaidSettings)(c.guild, {
            enabled: bool(c.b.enabled, '레이드 방어'), joinCount: (0, opsShared_1.intIn)(c.b.joinCount, 3, 100, '가입 인원'), seconds: (0, opsShared_1.intIn)(c.b.seconds, 5, 600, '시간(초)'), lockMinutes: (0, opsShared_1.intIn)(c.b.lockMinutes, 1, 1440, '잠금 시간(분)'),
            pauseInvites: bool(c.b.pauseInvites, '초대 멈추기'), raiseVerification: bool(c.b.raiseVerification, '보안 수준 올리기'), newcomers: c.b.newcomers, newAccountDays: (0, opsShared_1.intIn)(c.b.newAccountDays, 0, 365, '새 계정 기준(일)'),
            channelId: chan(c, c.b.channelId), pingRoleId: roleId(c, c.b.pingRoleId),
        })).made }),
    'raid.lock': async (c) => ({ problems: (await (0, raidGuard_1.lockGuild)(c.guild, c.userId, [], c.b.minutes ? (0, opsShared_1.intIn)(c.b.minutes, 1, 1440, '잠금 시간(분)') : undefined)).problems }),
    'raid.unlock': c => (0, raidGuard_1.unlockGuild)(c.guild, c.userId),
    'stats.info': c => (0, serverStats_1.statsReport)(c.guild.id, Number(c.b.days)),
    'stats.enabled': c => (0, serverStats_1.setStatsEnabled)(c.guild.id, bool(c.b.enabled, '서버 통계')),
    'note.info': async (c) => {
        const id = user(c.b.userId), m = await c.guild.members.fetch(id).catch(() => null), history = (0, memberNotes_1.memberHistory)(c.guild, id);
        const by = [...new Set(history.map(h => h.by).filter((x) => !!x))].slice(0, 50);
        const miss = by.filter(x => !c.guild.members.cache.has(x));
        if (miss.length)
            await c.guild.members.fetch({ user: miss }).catch(() => null);
        return { id, name: m?.displayName ?? '서버를 나간 멤버', username: m?.user.username ?? id, avatar: m?.displayAvatarURL({ size: 64 }) ?? null, joinedAt: m?.joinedTimestamp ?? null, history: history.slice(0, 100), names: Object.fromEntries(by.map(x => [x, c.guild.members.cache.get(x)?.displayName ?? '알 수 없는 관리자'])) };
    },
    'note.add': async (c) => {
        const id = user(c.b.userId), m = await c.guild.members.fetch(id).catch(() => null);
        if (m?.user.bot)
            throw new Error('봇에게는 메모를 남길 수 없어요.');
        const n = (0, memberNotes_1.addNote)(c.guild.id, id, c.userId, c.b.text, c.b.kind);
        await (0, opsShared_1.logOps)(c.guild, 'opsNote', '📝 관리자 메모 추가', [{ name: '대상', value: `<@${id}>`, inline: true }, { name: '종류', value: memberNotes_1.NOTE_KINDS[n.kind], inline: true }, { name: '쓴 사람', value: `<@${c.userId}>`, inline: true }]);
    },
    'note.remove': c => { (0, memberNotes_1.removeNote)(c.guild.id, user(c.b.userId), String(c.b.id || ''), actor(c)); },
    'autorole.preview': c => (0, autoRoles_1.previewRule)(c.guild, c.b, actor(c)),
    'autorole.add': c => { (0, autoRoles_1.addRule)(c.guild, c.b, actor(c)); },
    'autorole.toggle': c => (0, autoRoles_1.toggleRule)(c.guild.id, String(c.b.id || ''), bool(c.b.enabled, '자동 역할')),
    'autorole.remove': c => (0, autoRoles_1.removeRule)(c.guild.id, String(c.b.id || '')),
    'autorole.run': c => (0, autoRoles_1.runRules)(c.guild),
    'autorole.temp': async (c) => { const r = await (0, autoRoles_1.giveTempRole)(c.guild, user(c.b.userId), c.b.roleId, (0, duration_1.parseDuration)(String(c.b.duration || '')), actor(c)); return { had: r.had }; },
    'autorole.temp.end': c => (0, autoRoles_1.endTempRole)(c.guild, String(c.b.id || ''), bool(c.b.take, '역할 거두기'), actor(c)),
    'form.save': async (c) => { const r = await (0, forms_1.saveForm)(c.guild, { ...c.b, reviewChannelId: chan(c, c.b.reviewChannelId) }, actor(c)); if (c.b.channelId)
        await (0, forms_1.postForm)(c.guild, r.form.id, c.b.channelId); return { made: r.made }; },
    'form.post': c => (0, forms_1.postForm)(c.guild, String(c.b.id || ''), c.b.channelId),
    'form.open': c => (0, forms_1.setFormOpen)(c.guild, String(c.b.id || ''), bool(c.b.open, '신청 받기')),
    'form.remove': c => (0, forms_1.removeForm)(c.guild, String(c.b.id || '')),
    'form.decide': async (c) => ({ text: await (0, forms_1.decideSub)(c.guild, String(c.b.id || ''), bool(c.b.accept, '결과'), actor(c), String(c.b.reason || '')) }),
};
