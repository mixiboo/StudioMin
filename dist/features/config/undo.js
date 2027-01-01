"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.undo = exports.store = void 0;
exports.remember = remember;
exports.lines = lines;
exports.back = back;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const levels_1 = require("../../services/levels");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const profanity_1 = require("../../services/profanity");
const raidGuard_1 = require("../../services/raidGuard");
const reports_1 = require("../../services/reports");
const ttsOptions_1 = require("../../services/ttsOptions");
const verification_1 = require("../../services/verification");
const configManager_1 = require("../../utils/configManager");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const settingWatch_1 = require("../../utils/settingWatch");
const lock_1 = require("../lock");
const meta_1 = require("../meta");
const kit_1 = require("../kit");
const MAX = 150, DAYS = 30, DAY = 86400000;
exports.store = (0, kit_1.featureStore)('undo', {}, () => ({ list: [] }));
const ON = { enabled: '사용' };
const PARTS = {
    automod: { name: '자동 관리', read: moderation_1.autoModSettings, write: moderation_1.setAutoMod, labels: { ...ON, profanity: '욕설 검사', links: '초대 링크 검사', spam: '도배 검사', mentions: '멘션 폭탄 검사', mentionLimit: '멘션 한도', allLinks: '모든 링크 막기', allowedDomains: '허용 도메인', caps: '대문자 도배 검사', ignoredChannelIds: '검사하지 않을 채널', exemptRoleIds: '예외 역할', punishments: '제재 단계', warnExpireDays: '경고 만료', dmNotice: '경고 DM', warnLimit: '경고 한도', timeoutMinutes: '타임아웃 시간' } },
    filter: { name: '욕설 필터', read: profanity_1.filterSettings, write: profanity_1.setFilter, labels: { ...ON, blocked: '막을 단어', allowed: '괜찮은 단어' } },
    raid: { name: '레이드 방어', read: raidGuard_1.raidSettings, write: raidGuard_1.setRaidSettings, labels: { ...ON, joinCount: '가입 인원', seconds: '시간', lockMinutes: '잠금 시간', pauseInvites: '초대 멈추기', raiseVerification: '보안 수준 올리기', newcomers: '몰려온 멤버 처리', newAccountDays: '새 계정 기준', channelId: '알림 채널', pingRoleId: '부를 역할' } },
    reports: { name: '신고함', read: reports_1.reportSettings, write: reports_1.setReportSettings, labels: { ...ON, channelId: '신고함 채널', pingRoleId: '부를 역할', cooldownSec: '신고 간격', notifyReporter: '처리 결과 알리기' } },
    verify: { name: '입장 인증', read: verification_1.verifySettings, write: verification_1.setVerify, labels: { ...ON, channelId: '인증 채널', roleId: '인증 역할', unverifiedRoleId: '미인증 역할', mode: '인증 방식', minAccountDays: '최소 계정 나이', title: '제목', message: '안내 문구' } },
    levels: { name: '레벨', read: levels_1.levelSettings, write: levels_1.setLevelSettings, labels: { ...ON, announceChannelId: '레벨 업 알림 채널', rewards: '레벨 보상' } },
    fun: { name: '포인트와 생일', read: fun_1.funSettings, write: fun_1.setFunSettings, labels: { checkinPoints: '출석 포인트', streakBonus: '연속 출석 보너스', streakBonusMax: '연속 보너스 최대치', gameReward: '게임 보상', gameDailyLimit: '하루 게임 보상 횟수', quizReward: '퀴즈 보상', quizSeconds: '퀴즈 제한 시간', birthdayPoints: '생일 선물 포인트', birthdayHour: '생일 알림 시각', gameChannels: '게임 채널', birthdayChannelId: '생일 채널', birthdayRoleId: '생일 역할', birthdayMessage: '생일 메시지' } },
    tts: { name: 'TTS 읽기', read: ttsOptions_1.ttsOptions, write: ttsOptions_1.setTtsOptions },
    logs: { name: '서버 로그', read: g => (0, configManager_1.readConfig)()[g] ?? {}, write: (g, v) => { const all = (0, configManager_1.readConfig)(), next = { ...all[g], ...v }; for (const k of Object.keys(next))
            if (next[k] === undefined)
                delete next[k]; next.toggles ?? (next.toggles = {}); (0, configManager_1.writeConfig)({ ...all, [g]: next }); }, labels: { logChannel: '기본 로그 채널', toggles: '로그 종류 켜고 끄기', channels: '종류별 채널', templates: '로그 문구', ignoreChannels: '남기지 않을 채널', ignoreRoles: '남기지 않을 역할' } },
};
const NAMES = { security: '보안 알림' };
const known = (part) => !!PARTS[part] || (kit_1.STORES.has(part) && part !== 'undo');
const nameOfPart = (part) => PARTS[part]?.name ?? NAMES[part] ?? meta_1.FEATURE_TAB[part]?.name ?? part;
const SKIP = new Set(['passed', 'failed', 'panelMessageId', 'panelChannelId']);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const readPart = (part, g) => PARTS[part] ? PARTS[part].read(g) : kit_1.STORES.get(part).settings(g);
function remember(c, at = Date.now()) {
    if (!known(c.part))
        return;
    const b = (c.before ?? {}), a = (c.after ?? {});
    const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter(k => !SKIP.has(k) && !same(b[k], a[k]));
    if (!keys.length)
        return;
    const pick = (o) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]));
    exports.store.update(c.guildId, d => { d.list = [{ id: (0, jsonStore_1.shortId)(), at, by: c.by, web: c.web, part: c.part, old: pick(b), now: pick(a) }, ...d.list.filter(x => at - x.at < DAYS * DAY)].slice(0, MAX); });
}
(0, settingWatch_1.onSettingChange)(remember);
const short = (s, n = 60) => { const x = s.replace(/\s+/g, ' '); return x.length > n ? x.slice(0, n) + '…' : x; };
function say(guild, part, key, v) {
    const f = kit_1.STORES.get(part)?.fields[key];
    if (f && !PARTS[part])
        return short((0, kit_1.showValue)(f, v ?? f.def, guild));
    if (typeof v === 'boolean')
        return v ? '켜짐' : '꺼짐';
    if (v === null || v === undefined || v === '')
        return '없음';
    if (Array.isArray(v))
        return `${v.length}개`;
    if (typeof v === 'object')
        return `${Object.keys(v).length}개`;
    const s = String(v), ch = guild.channels.cache.get(s), ro = guild.roles.cache.get(s);
    return ch ? `#${ch.name}` : ro ? `@${ro.name}` : short(s);
}
function lines(guild, c) {
    const label = (k) => PARTS[c.part]?.labels?.[k] ?? (PARTS[c.part] ? undefined : kit_1.STORES.get(c.part)?.fields[k]?.label), keys = Object.keys(c.now), named = keys.filter(label);
    return [...named.slice(0, 8).map(k => { const a = say(guild, c.part, k, c.old[k]), b = say(guild, c.part, k, c.now[k]); return a === b ? `${label(k)}: 내용을 고쳤어요` : `${label(k)}: ${a} → ${b}`; }), ...(keys.length - Math.min(8, named.length) > 0 ? [`그 밖에 ${keys.length - Math.min(8, named.length)}가지`] : [])];
}
async function back(guild, id, a) {
    const c = exports.store.get(guild.id).list.find(x => x.id === id);
    if (!c || !known(c.part))
        throw new Error('바꾼 기록을 찾지 못했어요. 30일이 지난 기록은 지워져요.');
    if (c.done)
        throw new Error('이미 되돌린 설정이에요.');
    return (0, lock_1.ensureNoRace)(`undo:${guild.id}:${c.part}`, async () => {
        const now = readPart(c.part, guild.id);
        if (Object.keys(c.now).some(k => !same(now[k], c.now[k])))
            throw new Error('그 뒤에 같은 설정이 또 바뀌었어요. 더 최근 것부터 되돌려 주세요.');
        let notes = [];
        if (PARTS[c.part])
            PARTS[c.part].write(guild.id, Object.fromEntries(Object.entries(c.old).map(([k, v]) => [k, v ?? (c.part === 'fun' ? null : undefined)])));
        else {
            const s = kit_1.STORES.get(c.part);
            notes = (await s.save(guild, Object.fromEntries(Object.entries(c.old).map(([k, v]) => [k, v ?? s.fields[k]?.def])), a)).notes;
        }
        exports.store.update(guild.id, d => { d.list = d.list.map(x => x.id === c.id ? { ...x, done: true } : x); });
        return { name: nameOfPart(c.part), notes };
    });
}
const recent = (guildId) => exports.store.get(guildId).list.filter(c => known(c.part) && Date.now() - c.at < DAYS * DAY);
const who = (guild, c) => c.by ? (0, kit_1.nameOf)(guild, c.by) : '알 수 없음';
const data = new discord_js_1.SlashCommandBuilder().setName('설정되돌리기').setDescription('누가 봇 설정을 바꿨는지 보고 되돌려요 (어드민)').setDMPermission(false).setDefaultMemberPermissions(8)
    .addStringOption(o => o.setName('기록').setDescription('되돌릴 기록. 비우면 최근에 바뀐 설정을 보여 줘요').setAutocomplete(true));
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()), g = (0, opsShared_1.managerGuild)(i.guild); await i.respond(recent(g.id).filter(c => !c.done).map(c => ({ name: `${(0, kit_1.kstText)(c.at)} ${nameOfPart(c.part)} · ${who(g, c)} · ${lines(g, c)[0] ?? ''}`.slice(0, 100), value: c.id })).filter(x => x.name.includes(q)).slice(0, 25)); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), id = i.options.getString('기록');
        if (id) {
            const r = await back(guild, id, (0, kit_1.actorOf)(i));
            return [`${r.name} 설정을 바꾸기 전으로 되돌렸어요.`, ...r.notes].join('\n');
        }
        const l = recent(guild.id).slice(0, 10);
        await (0, kit_1.loadPeople)(guild, l.map(c => c.by));
        return { embeds: [(0, kit_1.card)('info', '↩️ 최근에 바뀐 설정', l.map(c => `**${nameOfPart(c.part)}** · ${who(guild, c)} · ${(0, kit_1.stamp)(c.at)}${c.done ? ' · 되돌림' : ''}\n${lines(guild, c).slice(0, 3).map(x => `-# ${x}`).join('\n')}`).join('\n') || '아직 바뀐 설정이 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'setups', guild.id) };
    }),
};
exports.undo = {
    id: 'undo', store: exports.store, commands: [command], isOn: () => null,
    adminActions: { back: async (c) => { const r = await back((0, opsShared_1.managerGuild)(c.guild), c.b.id, (0, kit_1.actorOf)(c)); return { toast: `${r.name} 설정을 되돌렸어요.`, notes: r.notes }; } },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), l = recent(guild.id).slice(0, 60);
        await (0, kit_1.loadPeople)(guild, l.map(x => x.by));
        return [
            { kind: 'intro', text: '누가 언제 어떤 봇 설정을 바꿨는지 30일 동안 보여 드려요. 잘못 바꾼 설정은 바꾸기 전으로 되돌릴 수 있어요.', commands: ['/설정되돌리기'] },
            { kind: 'list', title: '바뀐 설정', note: '봇이 스스로 바꾼 것과 디스코드 채널, 역할 자체를 바꾼 것은 나오지 않아요.', empty: '아직 바뀐 설정이 없어요. 지금부터 바뀌는 설정을 적어 둘게요.', items: l.map((x) => ({
                    title: nameOfPart(x.part), sub: `${who(guild, x)} · ${(0, kit_1.kstText)(x.at)} · ${x.web ? '대시보드' : '디스코드'}`, text: lines(guild, x).join('\n'), avatar: x.by ? (0, kit_1.avatarOf)(guild, x.by) : null, ...(x.done ? { badge: '되돌림', tone: 'off' } : {}),
                    buttons: x.done || c.level !== 'admin' ? [] : [{ label: '되돌리기', action: 'undo.back', data: { id: x.id }, confirm: `${nameOfPart(x.part)} 설정을 바꾸기 전으로 되돌릴까요?` }],
                })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('설정을 바꾼 기록의 이름', (guildId, userId) => { const inside = (c) => JSON.stringify([c.old, c.now]).includes(`"${userId}"`); if (!exports.store.get(guildId).list.some(c => c.by === userId || inside(c)))
    return false; exports.store.update(guildId, d => { d.list = d.list.filter(c => !inside(c)).map(c => c.by === userId ? { ...c, by: '' } : c); }); return true; });
