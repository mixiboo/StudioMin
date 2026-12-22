import type { Client, Guild, GuildMember } from 'discord.js';
import { REPORT_ACTIONS, REPORT_CATEGORIES, handleReport, listReports, messageLink, reportSettings, saveReportSettings, type ReportAction } from '../services/reports';
import { NEWCOMER_LABELS, lockGuild, raidHistory, raidLock, raidPerms, raidSettings, saveRaidSettings, unlockGuild, type NewcomerAction } from '../services/raidGuard';
import { setStatsEnabled, statsEnabled, statsReport } from '../services/serverStats';
import { NOTE_KINDS, addNote, memberHistory, notedMembers, removeNote } from '../services/memberNotes';
import { addRule, endTempRole, giveTempRole, previewRule, removeRule, roleRules, ruleText, runRules, tempRoles, toggleRule } from '../services/autoRoles';
import { decideSub, listForms, listSubs, postForm, removeForm, saveForm, setFormOpen } from '../services/forms';
import { intIn, logOps, textChannelOf, type Actor } from '../services/opsShared';
import { parseDuration } from '../utils/duration';

// 웹 대시보드: 신고함·레이드 방어·서버 통계·관리자 메모·자동 역할·지원서. 디스코드 명령어와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const actor = (c: Ctx): Actor => ({ id: c.userId, member: c.member });
const bool = (v: unknown, what: string) => { if (typeof v !== 'boolean') throw new Error(`${what} 값을 확인해주세요.`); return v; };
const user = (v: unknown) => { const s = String(v ?? ''); if (!/^\d{5,25}$/.test(s)) throw new Error('멤버를 골라주세요.'); return s; };
const chan = (c: Ctx, v: unknown) => { if (!v) return undefined; const ch = textChannelOf(c.guild, String(v)); if (!ch) throw new Error('채팅 채널을 선택해주세요.'); return ch.id; };
const roleId = (c: Ctx, v: unknown) => { if (!v) return undefined; const r = c.guild.roles.cache.get(String(v)); if (!r || r.id === c.guild.id) throw new Error('역할을 다시 골라주세요.'); return r.id; };

/** 화면 데이터와, 이름을 불러와야 하는 사용자 ID */
export function opsPlusState(guild: Guild) {
    const id = guild.id, all = listReports(id), open = all.filter(r => r.status === 'open'), closed = all.filter(r => r.status !== 'open');
    const reports = [...open.slice(0, 50), ...closed.slice(0, 30)].map(r => ({ ...r, link: messageLink(id, r) }));
    const subsAll = listSubs(id), subs = [...subsAll.filter(s => s.status === 'pending').slice(0, 50), ...subsAll.filter(s => s.status !== 'pending').slice(0, 30)];
    const temps = tempRoles(id).slice(0, 100), notes = notedMembers(id).slice(0, 50), lock = raidLock(id) ?? null, history = raidHistory(id).slice(0, 10);
    const state = {
        report: { settings: reportSettings(id), categories: REPORT_CATEGORIES, actions: REPORT_ACTIONS, list: reports, openCount: open.length },
        raid: { settings: raidSettings(id), lock, history, newcomers: NEWCOMER_LABELS, perms: raidPerms(guild) },
        stats: { enabled: statsEnabled(id) },
        notes: { members: notes, kinds: NOTE_KINDS },
        autoroles: { rules: roleRules(id).map(({ granted, ...r }) => ({ ...r, text: ruleText(r), givenCount: Object.keys(granted).length })), temps, tempCount: tempRoles(id).length },
        forms: { list: listForms(id).map(f => ({ ...f, pending: subsAll.filter(s => s.formId === f.id && s.status === 'pending').length, accepted: subsAll.filter(s => s.formId === f.id && s.status === 'accepted').length })), subs },
    };
    const ids = [...open.slice(0, 50).flatMap(r => [r.targetId, r.reporterId]), ...subs.map(s => s.userId), ...notes.map(n => n.userId), ...temps.map(t => t.userId), ...reports.flatMap(r => [r.targetId, r.reporterId, ...r.steps.map(s => s.by)]), ...subs.map(s => s.by ?? ''), lock?.by ?? '', ...history.flatMap(h => [h.by, h.endedBy])];
    return { state, userIds: [...new Set(ids)].filter(x => /^\d{5,25}$/.test(x)) };
}

export const opsPlusActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    // 신고함
    'report.set': async c => ({ made: (await saveReportSettings(c.guild, { enabled: bool(c.b.enabled, '신고'), channelId: chan(c, c.b.channelId), pingRoleId: roleId(c, c.b.pingRoleId), cooldownSec: intIn(c.b.cooldownSec, 0, 3600, '신고 간격(초)'), notifyReporter: bool(c.b.notifyReporter, '결과 알림') })).made }),
    'report.handle': async c => ({ text: await handleReport(c.guild, String(c.b.id || ''), c.b.do as ReportAction, actor(c)) }),
    // 레이드 방어
    'raid.set': async c => ({ made: (await saveRaidSettings(c.guild, {
        enabled: bool(c.b.enabled, '레이드 방어'), joinCount: intIn(c.b.joinCount, 3, 100, '가입 인원'), seconds: intIn(c.b.seconds, 5, 600, '시간(초)'), lockMinutes: intIn(c.b.lockMinutes, 1, 1440, '잠금 시간(분)'),
        pauseInvites: bool(c.b.pauseInvites, '초대 멈추기'), raiseVerification: bool(c.b.raiseVerification, '보안 수준 올리기'), newcomers: c.b.newcomers as NewcomerAction, newAccountDays: intIn(c.b.newAccountDays, 0, 365, '새 계정 기준(일)'),
        channelId: chan(c, c.b.channelId), pingRoleId: roleId(c, c.b.pingRoleId),
    })).made }),
    'raid.lock': async c => ({ problems: (await lockGuild(c.guild, c.userId, [], c.b.minutes ? intIn(c.b.minutes, 1, 1440, '잠금 시간(분)') : undefined)).problems }),
    'raid.unlock': c => unlockGuild(c.guild, c.userId),
    // 서버 통계
    'stats.info': c => statsReport(c.guild.id, Number(c.b.days)),
    'stats.enabled': c => setStatsEnabled(c.guild.id, bool(c.b.enabled, '서버 통계')),
    // 관리자 메모
    'note.info': async c => {
        const id = user(c.b.userId), m = await c.guild.members.fetch(id).catch(() => null), history = memberHistory(c.guild, id);
        const by = [...new Set(history.map(h => h.by).filter((x): x is string => !!x))].slice(0, 50);
        const miss = by.filter(x => !c.guild.members.cache.has(x)); if (miss.length) await c.guild.members.fetch({ user: miss }).catch(() => null);
        return { id, name: m?.displayName ?? '서버를 나간 멤버', username: m?.user.username ?? id, avatar: m?.displayAvatarURL({ size: 64 }) ?? null, joinedAt: m?.joinedTimestamp ?? null, history: history.slice(0, 100), names: Object.fromEntries(by.map(x => [x, c.guild.members.cache.get(x)?.displayName ?? '알 수 없는 관리자'])) };
    },
    'note.add': async c => {
        const id = user(c.b.userId), m = await c.guild.members.fetch(id).catch(() => null);
        if (m?.user.bot) throw new Error('봇에게는 메모를 남길 수 없어요.');
        const n = addNote(c.guild.id, id, c.userId, c.b.text, c.b.kind);
        await logOps(c.guild, 'opsNote', '📝 관리자 메모 추가', [{ name: '대상', value: `<@${id}>`, inline: true }, { name: '종류', value: NOTE_KINDS[n.kind], inline: true }, { name: '쓴 사람', value: `<@${c.userId}>`, inline: true }]);
    },
    'note.remove': c => { removeNote(c.guild.id, user(c.b.userId), String(c.b.id || ''), actor(c)); },
    // 자동 역할
    'autorole.preview': c => previewRule(c.guild, c.b, actor(c)),
    'autorole.add': c => { addRule(c.guild, c.b, actor(c)); },
    'autorole.toggle': c => toggleRule(c.guild.id, String(c.b.id || ''), bool(c.b.enabled, '자동 역할')),
    'autorole.remove': c => removeRule(c.guild.id, String(c.b.id || '')),
    'autorole.run': c => runRules(c.guild),
    'autorole.temp': async c => { const r = await giveTempRole(c.guild, user(c.b.userId), c.b.roleId, parseDuration(String(c.b.duration || '')), actor(c)); return { had: r.had }; },
    'autorole.temp.end': c => endTempRole(c.guild, String(c.b.id || ''), bool(c.b.take, '역할 거두기'), actor(c)),
    // 지원서
    'form.save': async c => { const r = await saveForm(c.guild, { ...c.b, reviewChannelId: chan(c, c.b.reviewChannelId) }, actor(c)); if (c.b.channelId) await postForm(c.guild, r.form.id, c.b.channelId); return { made: r.made }; },
    'form.post': c => postForm(c.guild, String(c.b.id || ''), c.b.channelId),
    'form.open': c => setFormOpen(c.guild, String(c.b.id || ''), bool(c.b.open, '신청 받기')),
    'form.remove': c => removeForm(c.guild, String(c.b.id || '')),
    'form.decide': async c => ({ text: await decideSub(c.guild, String(c.b.id || ''), bool(c.b.accept, '결과'), actor(c), String(c.b.reason || '')) }),
};
