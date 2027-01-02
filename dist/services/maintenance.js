"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAGE_FEATURE = exports.maintTitle = exports.featureLabel = exports.MAINT_COLOR = exports.anyMaintenance = exports.roleOfFeature = exports.partLabel = exports.PAGE_PART = exports.MAINTENANCE_PARTS = exports.NOTICE_CHOICES = exports.MAINTENANCE_FEATURES = void 0;
exports.resetMaintenanceCache = resetMaintenanceCache;
exports.isDeveloperId = isDeveloperId;
exports.getBotMaintenance = getBotMaintenance;
exports.maintenanceStatus = maintenanceStatus;
exports.isMaintenanceActive = isMaintenanceActive;
exports.maintenanceOf = maintenanceOf;
exports.upcomingMaintenanceOf = upcomingMaintenanceOf;
exports.isFeatureBlocked = isFeatureBlocked;
exports.maintenanceEmbed = maintenanceEmbed;
exports.upcomingNoticeEmbed = upcomingNoticeEmbed;
exports.maintenanceReply = maintenanceReply;
exports.maintenanceMessage = maintenanceMessage;
exports.maintenancePlainMessage = maintenancePlainMessage;
exports.maintenanceSettings = maintenanceSettings;
exports.publicMaintenanceState = publicMaintenanceState;
exports.onMaintenanceChange = onMaintenanceChange;
exports.setMaintenance = setMaintenance;
exports.setFeatureMaintenance = setFeatureMaintenance;
exports.extendFeatureMaintenance = extendFeatureMaintenance;
exports.extendBotMaintenance = extendBotMaintenance;
exports.featureForCommand = featureForCommand;
exports.featureForCustomId = featureForCustomId;
exports.featureForAction = featureForAction;
exports.registerCommandParts = registerCommandParts;
exports.partForCommand = partForCommand;
exports.partForCustomId = partForCustomId;
exports.partForAction = partForAction;
exports.partForPage = partForPage;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const bots_1 = require("../bots");
const meta_1 = require("../features/meta");
exports.MAINTENANCE_FEATURES = {
    member: [
        { id: 'tts', label: 'TTS·발음사전·욕설필터', desc: '음성 읽기, TTS 패널, 개인 목소리, 발음 사전, 욕설 필터' },
        { id: 'tempvoice', label: '음성방 자동 생성', desc: '생성 채널, 내 음성채널 관리, 음성방 패널' },
        { id: 'levels', label: '레벨·실시간 랭킹', desc: '채팅·음성 경험치, 레벨, 순위, 실시간 랭킹' },
        { id: 'games_recruit', label: '게임 모집·게임 티어', desc: '게임 모집 패널·참가, 게임 티어 등록·조회' },
        { id: 'events', label: '투표·추첨', desc: '투표 생성·참여, 추첨 이벤트' },
        { id: 'fun', label: '포인트·상점·미니게임·퀴즈·생일', desc: '출석, 포인트, 상점, 미니게임, 서버 퀴즈, 생일' },
        { id: 'play', label: '펫·업적·프로필·단짝·미션·활동', desc: '펫 키우기·대결·레이드·길드, 뱃지, 프로필 카드, 커플·친구, 주간 미션, 음성방 활동 통계' },
        { id: 'confess', label: '익명 고민함', desc: '고민 쓰기, 익명 답글' },
        { id: 'info', label: '정보·채널 세팅·기본', desc: '/유저정보, /서버정보, /민쭌봇채널, /메시지꾸미기, /핑, /대시보드, /가이드, /도움말, /약관, /추천 (/문의와 /상태는 점검 중에도 돼요)' },
    ],
    manager: [
        { id: 'moderation', label: '멤버 관리·자동 관리·자동 삭제·제재 도구', desc: '경고, 타임아웃, 킥·밴, 자동 검열, 자동 삭제, 관리자 메모, 제재 기준표, 기간 차단, 이의 제기, 골라 지우기, 채널 잠금, 연습 모드, 사진 전용 채널, 자동 스레드' },
        { id: 'safety', label: '신고함·레이드 방어·보안 지킴이', desc: '우클릭 신고, 신고 처리, 가입 폭주 자동 잠금, 피싱 차단, 해킹 계정, 관리자 보호, 사칭 찾기, 야간 모드' },
        { id: 'stats', label: '서버 통계', desc: '채팅량, 가입·퇴장, 시간대별 활동 집계, 주간 보고서, 일정표, 운영진 근무표와 할 일' },
        { id: 'forms', label: '지원서·신청 폼', desc: '지원서 만들기, 신청, 합격·불합격 처리' },
        { id: 'welcome', label: '환영·퇴장·입장 인증·반응 역할·자동 역할', desc: '환영·퇴장 메시지, 환영 인사, 부스트 감사, 입장 인증, 역할 받기, 자동·기간제 역할, 초대 추적, 길잡이, 규칙 퀴즈, 초대 이벤트' },
        { id: 'logs', label: '서버 로그·실시간 변경 알림', desc: '서버 로그 설정 및 이벤트 기록, 서버 변경사항 알림' },
        { id: 'tickets', label: '티켓·문의·건의', desc: '티켓 설치, 문의 생성·닫기, 자동 답변, 건의함, 공지 확인, 문의 만족도, 대화 보관' },
        { id: 'decor', label: '서버 꾸미기·관리 템플릿', desc: '서버 꾸미기, 관리 템플릿 편집·적용·되돌리기, 조용한 채널, 빈 역할, 별명 규칙' },
        { id: 'announce', label: '메시지·임베드·공지·고정 메시지', desc: '메시지·임베드, 예약 공지, 고정 메시지, 업데이트 공지, 제휴 서버, 여러 서버 공지' },
        { id: 'backup', label: '서버 백업', desc: '서버 백업 생성·복원·자동 백업, 설정 복사, 설정 되돌리기' },
        { id: 'basic', label: '기본 명령어', desc: '/핑, /대시보드, /가이드, /도움말, /약관, /추천 (/문의와 /상태는 점검 중에도 돼요)' },
    ],
};
const MAINT_WHERE = ['all', 'only', 'except'];
exports.NOTICE_CHOICES = [0, 10, 30, 60];
const LEGACY_PARTS = {
    tts: [
        { id: 'read', label: 'TTS 읽기', cmds: ['음성', '읽기제외'], ids: ['tts:'], acts: ['tts.', 'exclude.'], pages: ['tts', 'ttsread'] },
        { id: 'myvoice', label: '개인 목소리', acts: ['me.tts.'], pages: ['mytts', 'voices'] },
        { id: 'dict', label: '발음 사전', cmds: ['발음사전'], acts: ['dictionary.'] },
        { id: 'filter', label: '욕설 필터', cmds: ['욕설필터'], acts: ['profanity.'], pages: ['profanity'] },
    ],
    tempvoice: [
        { id: 'tempvoice', label: '음성방 자동 생성', cmds: ['음성방'], ids: ['tv:'], acts: ['tv.'], pages: ['myvoice', 'tempvoice'] },
    ],
    levels: [
        { id: 'level', label: '레벨·순위', cmds: ['레벨', '순위', '레벨설정'], ids: ['level:'], acts: ['levels.'], pages: ['levels'] },
        { id: 'chatxp', label: '채팅 경험치' },
        { id: 'voicexp', label: '음성 경험치' },
        { id: 'ranking', label: '실시간 랭킹', cmds: ['실시간-랭킹'], acts: ['ranking.'], pages: ['ranking'] },
    ],
    games_recruit: [
        { id: 'recruit', label: '게임 모집', cmds: ['게임모집'], ids: ['recruit:'], acts: ['recruit.'], pages: ['recruit'] },
        { id: 'tier', label: '게임 티어', cmds: ['티어'], ids: ['tier:'], acts: ['tier.', 'me.tier.'], pages: ['tiers'] },
    ],
    events: [
        { id: 'poll', label: '투표', cmds: ['투표'], ids: ['poll:'], acts: ['poll.'], pages: ['polls'] },
        { id: 'giveaway', label: '추첨', cmds: ['추첨'], acts: ['giveaway.'], pages: ['giveaways'] },
    ],
    fun: [
        { id: 'points', label: '출석·포인트', cmds: ['출석', '포인트'], ids: ['fun:checkin', 'fun:p:points:'], acts: ['fun.points', 'fun.checkin', 'fun.settings'], pages: ['points'] },
        { id: 'shop', label: '상점', cmds: ['상점'], ids: ['fun:shop', 'fun:p:shop:'], acts: ['fun.shop', 'fun.me.title'], pages: ['shop'] },
        { id: 'games', label: '미니게임', cmds: ['게임'], ids: ['fun:game', 'fun:p:games:', 'rps:'], acts: ['fun.game'], pages: ['games'] },
        { id: 'quiz', label: '퀴즈', cmds: ['퀴즈'], ids: ['fun:quiz'], acts: ['fun.quiz'], pages: ['quiz'] },
        { id: 'birthdays', label: '생일', cmds: ['생일'], ids: ['fun:bday', 'fun:p:birthdays:'], acts: ['fun.bday', 'fun.birthday'], pages: ['birthdays'] },
    ],
    play: [
        { id: 'pet', label: '펫 키우기', cmds: ['펫', '펫관리'], ids: ['pet:'], acts: ['pet.'], pages: ['pet'] },
        { id: 'badges', label: '업적·뱃지', cmds: ['업적'], ids: ['play:badge', 'play:p:badges:'], acts: ['play.badge'], pages: ['badges'] },
        { id: 'profile', label: '프로필 카드', cmds: ['프로필'], ids: ['play:profile', 'play:p:profile:'], acts: ['play.profile'], pages: ['profile'] },
        { id: 'friends', label: '커플·친구', cmds: ['단짝'], ids: ['play:couple', 'play:friend', 'play:p:friends:'], acts: ['play.friend', 'play.couple'], pages: ['friends'] },
        { id: 'missions', label: '주간 미션', cmds: ['미션'], ids: ['play:mission', 'play:p:missions:'], acts: ['play.mission'], pages: ['missions'] },
        { id: 'activity', label: '음성방 활동', cmds: ['활동'], ids: ['play:activity', 'play:p:activity:'], acts: ['play.activity'], pages: ['activity'] },
    ],
    moderation: [
        { id: 'members', label: '경고·제재', cmds: ['킥', '밴', '경고', '타임아웃'], acts: ['member.', 'warn.'], pages: ['members'] },
        { id: 'automod', label: '자동 관리', cmds: ['자동관리'], acts: ['automod.'], pages: ['moderation'] },
        { id: 'autodelete', label: '자동 삭제', cmds: ['자동삭제', '메시지삭제'], acts: ['autoDelete.'], pages: ['autodelete'] },
        { id: 'note', label: '관리자 메모', cmds: ['메모'], acts: ['note.'], pages: ['notes'] },
    ],
    safety: [
        { id: 'report', label: '신고함', cmds: ['신고함'], ids: ['report:'], acts: ['report.'], pages: ['reports'] },
        { id: 'raid', label: '레이드 방어', cmds: ['레이드방어'], ids: ['raid:'], acts: ['raid.'], pages: ['raid'] },
    ],
    stats: [
        { id: 'serverstats', label: '서버 통계', cmds: ['서버통계'], acts: ['stats.'], pages: ['serverstats'] },
    ],
    welcome: [
        { id: 'welcome', label: '환영·퇴장', cmds: ['환영설정', '퇴장설정'], acts: ['welcome.', 'leave.'], pages: ['welcome'] },
        { id: 'verify', label: '입장 인증', cmds: ['입장인증'], ids: ['verify:'], acts: ['verify.'], pages: ['verify'] },
        { id: 'reactionrole', label: '반응 역할', cmds: ['반응역할추가', '반응역할제거', '반응역할목록', '반응역할패널'], ids: ['mtr:'], acts: ['reactionRole.'], pages: ['reactionroles'] },
        { id: 'autorole', label: '자동 역할', cmds: ['자동역할'], acts: ['autorole.'], pages: ['autoroles'] },
    ],
    logs: [
        { id: 'logs', label: '서버 로그', cmds: ['로그-설정'], acts: ['logs.'], pages: ['logs'] },
        { id: 'livesync', label: '실시간 변경 알림', cmds: ['변경알림'], acts: ['livesync.'], pages: ['livesync'] },
    ],
    tickets: [
        { id: 'ticket', label: '티켓·문의', cmds: ['티켓', '티켓-설정'], ids: ['create-ticket-menu', 'close-ticket-button'], acts: ['ticket.'], pages: ['tickets'] },
    ],
    decor: [
        { id: 'decor', label: '서버 꾸미기', cmds: ['꾸미기'], ids: ['decor:'], acts: ['decor.'], pages: ['decor'] },
        { id: 'mtpl', label: '관리 템플릿', cmds: ['관리템플릿'], ids: ['mtpl:'], acts: ['mtpl.'], pages: ['mtemplates'] },
    ],
    announce: [
        { id: 'message', label: '메시지·임베드', cmds: ['메시지', '임베드'], acts: ['message.', 'embed.'], pages: ['messages'] },
        { id: 'announcement', label: '예약 공지', cmds: ['예약공지'], acts: ['announcement.'], pages: ['announcements'] },
        { id: 'sticky', label: '고정 메시지', cmds: ['고정메시지'], acts: ['sticky.'], pages: ['sticky'] },
        { id: 'updatenotice', label: '업데이트 공지', cmds: ['업데이트공지'], acts: ['updatenotice.'], pages: ['updatenotice'] },
    ],
    backup: [
        { id: 'backup', label: '서버 백업', cmds: ['서버백업'], acts: ['backup.'], pages: ['backup'] },
    ],
};
exports.MAINTENANCE_PARTS = (() => {
    var _a;
    const out = {};
    for (const [f, list] of Object.entries(LEGACY_PARTS))
        out[f] = list.map(({ id, label }) => ({ id, label }));
    for (const s of meta_1.SCREENS)
        for (const t of s.tabs) {
            const list = (out[_a = s.maint] ?? (out[_a] = []));
            if (!list.some(p => p.id === t.id))
                list.push({ id: t.id, label: t.name });
        }
    return out;
})();
exports.PAGE_PART = (() => {
    const out = {};
    for (const list of Object.values(LEGACY_PARTS))
        for (const p of list)
            for (const pg of p.pages ?? [])
                out[pg] = p.id;
    for (const s of meta_1.SCREENS)
        if (s.tabs.length === 1)
            out[s.id] = s.tabs[0].id;
    return out;
})();
const partLabel = (feature, id) => exports.MAINTENANCE_PARTS[feature]?.find(p => p.id === id)?.label ?? id;
exports.partLabel = partLabel;
function legacyPart(feature, kind, key) {
    return LEGACY_PARTS[feature]?.find(p => (p[kind] ?? []).some(x => (kind === 'cmds' ? key === x : key.startsWith(x))))?.id;
}
const ids = (v, max = 100) => Array.isArray(v) ? [...new Set(v.map(x => String(x).trim()).filter(x => /^\d{5,25}$/.test(x)))].slice(0, max) : [];
const DEFAULT_ONE = () => ({
    enabled: false,
    urgent: false,
    startAt: null,
    endAt: null,
    reason: '',
    allowedFeatures: [],
    allowDeveloperBypass: true,
});
const file = () => node_path_1.default.resolve(process.env.MAINTENANCE_FILE || 'data/maintenance.json');
let cache;
let loadedPath, loadedAt = 0, checkedAt = 0;
const mtime = (f) => { try {
    return node_fs_1.default.statSync(f).mtimeMs;
}
catch {
    return 0;
} };
const roleOfFeature = (id) => ['member', 'manager'].find(r => exports.MAINTENANCE_FEATURES[r].some(f => f.id === id)) ?? null;
exports.roleOfFeature = roleOfFeature;
function normalizeOneFeature(id, x) {
    const valid = new Set((exports.MAINTENANCE_PARTS[id] ?? []).map(p => p.id));
    const where = MAINT_WHERE.includes(x?.where) ? x.where : 'all', guilds = ids(x?.guilds, 200);
    return {
        urgent: x?.urgent === true, startAt: x.startAt, endAt: Number.isFinite(x?.endAt) ? x.endAt : null,
        reason: typeof x?.reason === 'string' ? x.reason.trim().slice(0, 200) : '',
        parts: Array.isArray(x?.parts) ? [...new Set(x.parts.map(String).filter((p) => valid.has(p)))] : [],
        where: guilds.length ? where : 'all', guilds: where === 'all' ? [] : guilds,
        users: ids(x?.users), devPass: x?.devPass !== false,
        notice: exports.NOTICE_CHOICES.includes(x?.notice) ? x.notice : 0,
    };
}
function normalizeFeatures(raw) {
    return Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([id, x]) => (0, exports.roleOfFeature)(id) && Number.isFinite(x?.startAt)).map(([id, x]) => [id, normalizeOneFeature(id, x)]));
}
function validFeatureIds(role) {
    return new Set(exports.MAINTENANCE_FEATURES[role].map(f => f.id));
}
function normalizeOne(role, raw) {
    const valid = validFeatureIds(role);
    const startAt = typeof raw?.startAt === 'number' && Number.isFinite(raw.startAt) ? raw.startAt : null;
    const endAt = typeof raw?.endAt === 'number' && Number.isFinite(raw.endAt) ? raw.endAt : null;
    const allowedFeatures = Array.isArray(raw?.allowedFeatures)
        ? Array.from(new Set(raw.allowedFeatures.map(String).filter(id => valid.has(id))))
        : [];
    return {
        enabled: raw?.enabled === true,
        urgent: raw?.urgent === true,
        startAt,
        endAt,
        reason: typeof raw?.reason === 'string' ? raw.reason.trim().slice(0, 200) : '',
        allowedFeatures,
        allowDeveloperBypass: raw?.allowDeveloperBypass !== false,
    };
}
function load(fresh = false) {
    const f = file(), now = Date.now();
    if (cache && loadedPath === f) {
        if (!fresh && Math.abs(now - checkedAt) < 1000)
            return cache;
        checkedAt = now;
        if (mtime(f) === loadedAt)
            return cache;
    }
    loadedPath = f;
    checkedAt = now;
    loadedAt = mtime(f);
    try {
        if (node_fs_1.default.existsSync(f)) {
            const parsed = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
            cache = {
                member: normalizeOne('member', parsed?.member),
                manager: normalizeOne('manager', parsed?.manager),
                features: normalizeFeatures(parsed?.features),
            };
            return cache;
        }
    }
    catch {
        console.error('[점검] 저장 파일을 읽지 못해 기본 설정을 써요.');
    }
    cache = { member: DEFAULT_ONE(), manager: DEFAULT_ONE(), features: {} };
    return cache;
}
function save(data) {
    const f = file();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
    node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(data, null, 2));
    node_fs_1.default.renameSync(f + '.tmp', f);
    loadedAt = mtime(f);
}
function resetMaintenanceCache() {
    cache = undefined;
    loadedPath = undefined;
}
function isDeveloperId(userId) {
    if (!userId)
        return false;
    const raw = process.env.DASHBOARD_DEVELOPER_IDS || '';
    const ids = raw.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    return ids.includes(userId);
}
function getBotMaintenance(role) {
    const m = load()[role];
    return { ...m, allowedFeatures: [...m.allowedFeatures] };
}
function maintenanceStatus(role, now = Date.now()) {
    const m = load()[role];
    if (!m.enabled)
        return 'off';
    if (m.endAt !== null && now >= m.endAt)
        return 'off';
    if (m.startAt !== null && now < m.startAt)
        return 'scheduled';
    return 'active';
}
function isMaintenanceActive(role, now = Date.now()) {
    return maintenanceStatus(role, now) === 'active';
}
function parseCheckOpts(nowOrOpts = Date.now()) {
    return typeof nowOrOpts === 'number' ? { now: nowOrOpts } : { ...nowOrOpts, now: nowOrOpts.now ?? Date.now() };
}
function matchScope(one, o) {
    if (one.where === 'only' && one.guilds.length) {
        if (!o.anyGuild && (!o.guildId || !one.guilds.includes(o.guildId)))
            return false;
    }
    else if (one.where === 'except' && one.guilds.length) {
        if (!o.anyGuild && o.guildId && one.guilds.includes(o.guildId))
            return false;
    }
    if (one.parts.length && !o.anyPart) {
        if (!o.part || !one.parts.includes(o.part))
            return false;
    }
    return true;
}
function maintenanceOf(role, feature, nowOrOpts = Date.now()) {
    const o = parseCheckOpts(nowOrOpts), now = o.now;
    const d = load(), one = d.features[feature], bot = d[role];
    const mine = one && (0, exports.roleOfFeature)(feature) === role && now >= one.startAt && (one.endAt === null || now < one.endAt) && matchScope(one, o) ? one : null;
    const all = isMaintenanceActive(role, now) && !bot.allowedFeatures.includes(feature)
        ? { urgent: bot.urgent, startAt: bot.startAt, endAt: bot.endAt, reason: bot.reason, devPass: bot.allowDeveloperBypass }
        : null;
    return mine && (mine.urgent || !all?.urgent) ? mine : all;
}
function upcomingMaintenanceOf(role, feature, nowOrOpts = Date.now()) {
    const o = parseCheckOpts(nowOrOpts), now = o.now;
    if (maintenanceOf(role, feature, o))
        return null;
    const one = load().features[feature];
    if (!one || (0, exports.roleOfFeature)(feature) !== role || !one.notice)
        return null;
    if (now >= one.startAt || now < one.startAt - one.notice * 60000)
        return null;
    if (one.endAt !== null && one.endAt <= one.startAt)
        return null;
    return matchScope(one, o) ? one : null;
}
const anyMaintenance = (now = Date.now()) => ['member', 'manager'].some(r => exports.MAINTENANCE_FEATURES[r].some(f => maintenanceOf(r, f.id, { now, anyGuild: true, anyPart: true })
    || upcomingMaintenanceOf(r, f.id, { now, anyGuild: true, anyPart: true })));
exports.anyMaintenance = anyMaintenance;
function isFeatureBlocked(role, feature, opts) {
    const m = maintenanceOf(role, feature, { now: opts?.now ?? Date.now(), guildId: opts?.guildId, part: opts?.part });
    if (!m)
        return false;
    if (opts?.userId && m.users?.includes(opts.userId))
        return false;
    const devPass = m.devPass !== undefined ? m.devPass : load()[role].allowDeveloperBypass;
    if (!devPass)
        return true;
    return !(opts?.isDeveloper !== undefined ? opts.isDeveloper : isDeveloperId(opts?.userId));
}
function formatKst(ts) {
    return new Date(ts).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul',
        month: 'numeric',
        day: 'numeric',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}
exports.MAINT_COLOR = { normal: 0xFEE75C, urgent: 0xED4245, notice: 0x5865F2 };
const featureLabel = (role, feature) => exports.MAINTENANCE_FEATURES[role].find(f => f.id === feature)?.label ?? bots_1.BOT_NAMES[role];
exports.featureLabel = featureLabel;
const maintTitle = (name, urgent) => `${name} 기능은 ${urgent ? '긴급 점검중' : '점검중'}입니다.`;
exports.maintTitle = maintTitle;
function maintenanceEmbed(role, feature, name = (0, exports.featureLabel)(role, feature), nowOrOpts = Date.now()) {
    const m = maintenanceOf(role, feature, nowOrOpts);
    if (!m)
        return null;
    const at = (t, left = false) => `<t:${Math.floor(t / 1000)}:f>${left ? ` (<t:${Math.floor(t / 1000)}:R>)` : ''}`;
    const partText = m.parts?.length ? m.parts.map(id => (0, exports.partLabel)(feature, id)).join(', ') : '';
    return {
        color: m.urgent ? exports.MAINT_COLOR.urgent : exports.MAINT_COLOR.normal, title: `${m.urgent ? '🚨' : '🛠️'} ${(0, exports.maintTitle)(name, m.urgent)}`,
        fields: [
            ...(m.startAt ? [{ name: '점검일시', value: at(m.startAt) }] : []),
            { name: '점검종료', value: m.endAt ? at(m.endAt, true) : '아직 정해지지 않았어요' },
            ...(partText ? [{ name: '점검항목', value: partText }] : []),
            ...(m.reason ? [{ name: '점검사유', value: m.reason }] : []),
        ],
        footer: { text: '점검하는 동안 이 기능은 잠시 멈춰요. 끝나면 저절로 다시 열려요.' },
    };
}
function upcomingNoticeEmbed(role, feature, name = (0, exports.featureLabel)(role, feature), nowOrOpts = Date.now()) {
    const m = upcomingMaintenanceOf(role, feature, nowOrOpts);
    if (!m)
        return null;
    const at = (t, left = false) => `<t:${Math.floor(t / 1000)}:f>${left ? ` (<t:${Math.floor(t / 1000)}:R>)` : ''}`;
    const partText = m.parts.length ? m.parts.map(id => (0, exports.partLabel)(feature, id)).join(', ') : '';
    return {
        color: exports.MAINT_COLOR.notice, title: `⏰ ${name} 기능이 곧 점검을 시작해요.`,
        fields: [
            { name: '점검일시', value: at(m.startAt, true) },
            { name: '점검종료', value: m.endAt ? at(m.endAt) : '아직 정해지지 않았어요' },
            ...(partText ? [{ name: '점검항목', value: partText }] : []),
            ...(m.reason ? [{ name: '점검사유', value: m.reason }] : []),
        ],
        footer: { text: '점검이 시작되기 전까지는 지금처럼 쓸 수 있어요.' },
    };
}
function maintenanceReply(role, feature, opts) {
    const e = maintenanceEmbed(role, feature, (0, exports.featureLabel)(role, feature), opts ?? Date.now());
    return e ? { embeds: [e], ephemeral: true } : { content: maintenanceMessage(role, opts?.now, feature, opts), ephemeral: true };
}
function maintenanceMessage(role, now = Date.now(), feature, opts) {
    const one = feature ? maintenanceOf(role, feature, { ...opts, now }) : null, m = one ?? load()[role];
    const timePart = m.endAt && m.endAt > now ? ` (예정 종료: ${formatKst(m.endAt)})` : '';
    const partText = one?.parts?.length && feature ? `\n점검 항목: ${one.parts.map(id => (0, exports.partLabel)(feature, id)).join(', ')}` : '';
    const reasonPart = m.reason ? `\n사유: ${m.reason}` : '';
    const head = one ? (0, exports.maintTitle)((0, exports.featureLabel)(role, feature), one.urgent) : `현재 **${bots_1.BOT_NAMES[role]}** ${m.urgent ? '긴급 ' : ''}점검 중이에요.`;
    return `${m.urgent ? '🚨' : '🛠️'} ${head}${timePart}${partText}${reasonPart}\n점검이 끝난 뒤 나중에 다시 시도해 주세요.`;
}
function maintenancePlainMessage(role, now = Date.now(), feature, opts) {
    return maintenanceMessage(role, now, feature, opts).replace(/\*\*/g, '');
}
function maintenanceSettings(now = Date.now()) {
    const d = load();
    const one = (role) => ({
        ...d[role],
        allowedFeatures: [...d[role].allowedFeatures],
        status: maintenanceStatus(role, now),
        name: bots_1.BOT_NAMES[role],
    });
    return {
        member: one('member'),
        manager: one('manager'),
        features: exports.MAINTENANCE_FEATURES,
        parts: exports.MAINTENANCE_PARTS,
        noticeChoices: exports.NOTICE_CHOICES,
        single: Object.fromEntries(Object.entries(d.features).filter(([, x]) => x.endAt === null || x.endAt > now)),
    };
}
function publicMaintenanceState(now = Date.now()) {
    const d = load();
    const one = (role) => {
        const status = maintenanceStatus(role, now);
        const m = d[role];
        return {
            active: status === 'active',
            status,
            urgent: m.urgent,
            features: Object.fromEntries(Object.entries(d.features).filter(([id, x]) => (0, exports.roleOfFeature)(id) === role && (x.endAt === null || x.endAt > now))),
            startAt: m.startAt,
            endAt: m.endAt,
            reason: m.reason,
            allowedFeatures: [...m.allowedFeatures],
            allowDeveloperBypass: m.allowDeveloperBypass,
            message: status === 'active' ? maintenancePlainMessage(role, now) : '',
        };
    };
    return { member: one('member'), manager: one('manager'), parts: exports.MAINTENANCE_PARTS, pagePart: exports.PAGE_PART };
}
function parseTimestamp(v, label) {
    if (v === null || v === undefined || v === '')
        return null;
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n) || n <= 0)
        throw new Error(`${label} 형식을 확인해 주세요.`);
    return Math.floor(n);
}
const changeListeners = [];
function onMaintenanceChange(fn) { changeListeners.push(fn); }
const changed = () => { for (const fn of changeListeners)
    try {
        fn();
    }
    catch (e) {
        console.error('[점검] 바뀐 설정을 알리지 못했어요:', e);
    } };
function setMaintenance(role, input) {
    if (role !== 'member' && role !== 'manager')
        throw new Error('대상 봇을 확인해 주세요.');
    const data = load(true);
    if (input.reset) {
        data[role] = DEFAULT_ONE();
        save(data);
        changed();
        return maintenanceSettings();
    }
    const cur = data[role];
    const enabled = input.enabled !== undefined ? Boolean(input.enabled) : cur.enabled;
    const urgent = input.urgent !== undefined ? input.urgent === true : cur.urgent;
    const startAt = (input.startAt !== undefined ? parseTimestamp(input.startAt, '점검 시작 시각') : cur.startAt) ?? (enabled ? Date.now() : null);
    const endAt = input.endAt !== undefined ? parseTimestamp(input.endAt, '점검 종료 시각') : cur.endAt;
    if (startAt !== null && endAt !== null && endAt <= startAt) {
        throw new Error('점검 종료 시각은 시작 시각보다 뒤여야 해요.');
    }
    let reason = cur.reason;
    if (input.reason !== undefined) {
        if (typeof input.reason !== 'string')
            throw new Error('점검 사유를 문자로 적어 주세요.');
        if (input.reason.trim().length > 200)
            throw new Error('점검 사유는 200자까지 쓸 수 있어요.');
        reason = input.reason.trim();
    }
    let allowedFeatures = cur.allowedFeatures;
    if (input.allowedFeatures !== undefined) {
        if (!Array.isArray(input.allowedFeatures))
            throw new Error('허용 기능 목록 형식이 잘못됐어요.');
        const valid = validFeatureIds(role);
        allowedFeatures = [...new Set(input.allowedFeatures.map(String).filter(id => valid.has(id)))];
    }
    const allowDeveloperBypass = input.allowDeveloperBypass !== undefined
        ? Boolean(input.allowDeveloperBypass)
        : cur.allowDeveloperBypass;
    data[role] = { enabled, urgent, startAt, endAt, reason, allowedFeatures, allowDeveloperBypass };
    save(data);
    changed();
    return maintenanceSettings();
}
function setFeatureMaintenance(featureIds, input, now = Date.now()) {
    const data = load(true), clean = [...new Set(featureIds)], bad = clean.filter(id => typeof id !== 'string' || !(0, exports.roleOfFeature)(id));
    if (!clean.length || bad.length)
        throw new Error(`점검할 기능을 확인해 주세요.${bad.length ? ` 없는 기능: ${bad.join(', ')}` : ''}`);
    const next = Object.fromEntries(Object.entries(data.features).filter(([, x]) => x.endAt === null || x.endAt > now));
    if (input.off)
        for (const id of clean)
            delete next[id];
    else {
        const startAt = parseTimestamp(input.startAt, '점검 시작 시각') ?? now, endAt = parseTimestamp(input.endAt, '점검 종료 시각');
        if (endAt !== null && endAt <= startAt)
            throw new Error('점검 종료 시각은 시작 시각보다 뒤여야 해요.');
        if (endAt !== null && endAt <= now)
            throw new Error('점검 종료 시각이 이미 지났어요.');
        const reason = String(input.reason ?? '').trim();
        if (reason.length > 200)
            throw new Error('점검 사유는 200자까지 쓸 수 있어요.');
        const where = MAINT_WHERE.includes(input.where) ? input.where : 'all';
        const guilds = where === 'all' ? [] : ids(input.guilds, 200);
        if (where !== 'all' && !guilds.length)
            throw new Error('점검을 적용하거나 뺄 서버를 하나 이상 골라 주세요.');
        const users = ids(input.users);
        const devPass = input.devPass !== false;
        const noticeNum = Number(input.notice ?? 0);
        const notice = exports.NOTICE_CHOICES.includes(noticeNum) ? noticeNum : 0;
        const rawParts = Array.isArray(input.parts) ? input.parts.map(String) : [];
        for (const id of clean) {
            const valid = new Set((exports.MAINTENANCE_PARTS[id] ?? []).map(p => p.id));
            const parts = [...new Set(rawParts.filter(p => valid.has(p)))];
            next[id] = { urgent: input.urgent === true, startAt, endAt, reason, parts, where, guilds, users, devPass, notice };
        }
    }
    save({ ...data, features: next });
    data.features = next;
    changed();
    return maintenanceSettings(now);
}
function extendFeatureMaintenance(featureIds, minutes, now = Date.now()) {
    const mins = Math.floor(Number(minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 24 * 60)
        throw new Error('늘릴 시간은 1분에서 24시간 사이로 정해 주세요.');
    const data = load(true), clean = [...new Set(featureIds)];
    if (!clean.length)
        throw new Error('늘릴 점검을 골라 주세요.');
    const next = Object.fromEntries(Object.entries(data.features).filter(([, x]) => x.endAt === null || x.endAt > now));
    let touched = 0;
    for (const id of clean) {
        const cur = next[id];
        if (!cur)
            continue;
        const base = cur.endAt && cur.endAt > now ? cur.endAt : Math.max(now, cur.startAt);
        next[id] = { ...cur, endAt: base + mins * 60000 };
        touched++;
    }
    if (!touched)
        throw new Error('늘릴 점검을 찾지 못했어요.');
    save({ ...data, features: next });
    data.features = next;
    changed();
    return maintenanceSettings(now);
}
function extendBotMaintenance(role, minutes, now = Date.now()) {
    if (role !== 'member' && role !== 'manager')
        throw new Error('대상 봇을 확인해 주세요.');
    const mins = Math.floor(Number(minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 24 * 60)
        throw new Error('늘릴 시간은 1분에서 24시간 사이로 정해 주세요.');
    const data = load(true), cur = data[role];
    if (!cur.enabled || (cur.endAt !== null && cur.endAt <= now))
        throw new Error('늘릴 점검을 찾지 못했어요.');
    const base = cur.endAt && cur.endAt > now ? cur.endAt : Math.max(now, cur.startAt ?? now);
    data[role] = { ...cur, endAt: base + mins * 60000 };
    save(data);
    changed();
    return maintenanceSettings(now);
}
const COMMAND_FEATURE = {
    '음성': 'tts', '욕설필터': 'tts', '발음사전': 'tts', '읽기제외': 'tts',
    '음성방': 'tempvoice',
    '레벨': 'levels', '순위': 'levels', '실시간-랭킹': 'levels', '레벨설정': 'levels',
    '게임모집': 'games_recruit', '티어': 'games_recruit',
    '투표': 'events', '추첨': 'events',
    '출석': 'fun', '포인트': 'fun', '상점': 'fun', '게임': 'fun', '퀴즈': 'fun', '생일': 'fun',
    '펫': 'play', '펫관리': 'play', '업적': 'play', '프로필': 'play', '단짝': 'play', '미션': 'play', '활동': 'play', '고민': 'confess',
    '민쭌봇채널': 'info', '유저정보': 'info', '서버정보': 'info', '메시지꾸미기': 'info', '내정보삭제': 'info',
    '자동삭제': 'moderation', '메시지삭제': 'moderation', '킥': 'moderation', '밴': 'moderation',
    '자동관리': 'moderation', '경고': 'moderation', '타임아웃': 'moderation',
    '환영설정': 'welcome', '퇴장설정': 'welcome', '입장인증': 'welcome',
    '반응역할추가': 'welcome', '반응역할제거': 'welcome', '반응역할목록': 'welcome', '반응역할패널': 'welcome',
    '로그-설정': 'logs', '변경알림': 'logs',
    '티켓': 'tickets', '티켓-설정': 'tickets',
    '꾸미기': 'decor', '관리템플릿': 'decor',
    '메시지': 'announce', '임베드': 'announce', '예약공지': 'announce', '고정메시지': 'announce', '업데이트공지': 'announce',
    '서버백업': 'backup',
    '신고함': 'safety', '레이드방어': 'safety', '서버통계': 'stats', '메모': 'moderation', '자동역할': 'welcome', '지원서': 'forms',
};
function featureForCommand(commandName, receivedRole = 'member') {
    const bot = bots_1.COMMAND_BOT[commandName];
    if (!bot)
        return null;
    if (bot === 'both') {
        return { role: receivedRole, feature: receivedRole === 'manager' ? 'basic' : 'info' };
    }
    const feature = COMMAND_FEATURE[commandName] ?? meta_1.FEATURE_COMMAND[commandName]?.maint;
    return feature ? { role: bot, feature } : null;
}
function featureForCustomId(customId) {
    if (customId.startsWith('tts:'))
        return { role: 'member', feature: 'tts' };
    if (customId.startsWith('level:'))
        return { role: 'member', feature: 'levels' };
    if (customId.startsWith('tv:'))
        return { role: 'member', feature: 'tempvoice' };
    if (customId.startsWith('poll:'))
        return { role: 'member', feature: 'events' };
    if (customId.startsWith('recruit:') || customId.startsWith('tier:'))
        return { role: 'member', feature: 'games_recruit' };
    if (customId.startsWith('fun:') || customId.startsWith('rps:'))
        return { role: 'member', feature: 'fun' };
    if (customId.startsWith('pet:'))
        return { role: 'member', feature: 'play' };
    if (customId.startsWith('play:'))
        return { role: 'member', feature: 'play' };
    if (customId.startsWith('confess:'))
        return { role: 'member', feature: 'confess' };
    if (customId.startsWith('msgfmt:'))
        return { role: 'member', feature: 'info' };
    if (customId.startsWith('momosetup:'))
        return { role: 'member', feature: 'info' };
    if (customId.startsWith('decor:') || customId.startsWith('mtpl:'))
        return { role: 'manager', feature: 'decor' };
    if (customId.startsWith('mtr:'))
        return { role: 'manager', feature: 'welcome' };
    if (customId.startsWith('verify:'))
        return { role: 'manager', feature: 'welcome' };
    if (customId.startsWith('report:') || customId.startsWith('raid:'))
        return { role: 'manager', feature: 'safety' };
    if (customId.startsWith('form:'))
        return { role: 'manager', feature: 'forms' };
    if (customId === 'create-ticket-menu' || customId === 'close-ticket-button')
        return { role: 'manager', feature: 'tickets' };
    const tab = (0, meta_1.tabOf)(customId, ':');
    return tab ? { role: tab.bot, feature: tab.maint } : null;
}
function featureForAction(action) {
    if (action.startsWith('dev.') || action.startsWith('access.'))
        return null;
    if (action.startsWith('me.tts.') || action.startsWith('tts.') || action.startsWith('profanity.') || action.startsWith('dictionary.') || action.startsWith('exclude.')) {
        return { role: 'member', feature: 'tts' };
    }
    if (action.startsWith('tv.'))
        return { role: 'member', feature: 'tempvoice' };
    if (action.startsWith('levels.') || action.startsWith('ranking.'))
        return { role: 'member', feature: 'levels' };
    if (action.startsWith('recruit.') || action.startsWith('tier.') || action.startsWith('me.tier.'))
        return { role: 'member', feature: 'games_recruit' };
    if (action.startsWith('poll.') || action.startsWith('giveaway.'))
        return { role: 'member', feature: 'events' };
    if (action.startsWith('fun.'))
        return { role: 'member', feature: 'fun' };
    if (action.startsWith('pet.'))
        return { role: 'member', feature: 'play' };
    if (action.startsWith('play.'))
        return { role: 'member', feature: 'play' };
    if (action.startsWith('confess.'))
        return { role: 'member', feature: 'confess' };
    if (action.startsWith('momosetup.'))
        return { role: 'member', feature: 'info' };
    if (action.startsWith('autoDelete.') || action.startsWith('automod.') || action.startsWith('member.') || action.startsWith('warn.')) {
        return { role: 'manager', feature: 'moderation' };
    }
    if (action.startsWith('welcome.') || action.startsWith('leave.') || action.startsWith('reactionRole.') || action.startsWith('verify.')) {
        return { role: 'manager', feature: 'welcome' };
    }
    if (action.startsWith('logs.') || action.startsWith('livesync.'))
        return { role: 'manager', feature: 'logs' };
    if (action.startsWith('ticket.'))
        return { role: 'manager', feature: 'tickets' };
    if (action.startsWith('decor.') || action.startsWith('mtpl.'))
        return { role: 'manager', feature: 'decor' };
    if (action.startsWith('message.') || action.startsWith('embed.') || action.startsWith('announcement.') || action.startsWith('sticky.') || action.startsWith('updatenotice.')) {
        return { role: 'manager', feature: 'announce' };
    }
    if (action.startsWith('report.') || action.startsWith('raid.'))
        return { role: 'manager', feature: 'safety' };
    if (action.startsWith('stats.'))
        return { role: 'manager', feature: 'stats' };
    if (action.startsWith('note.'))
        return { role: 'manager', feature: 'moderation' };
    if (action.startsWith('autorole.'))
        return { role: 'manager', feature: 'welcome' };
    if (action.startsWith('form.'))
        return { role: 'manager', feature: 'forms' };
    if (action.startsWith('backup.'))
        return { role: 'manager', feature: 'backup' };
    const tab = (0, meta_1.tabOf)(action, '.');
    if (tab)
        return { role: tab.bot, feature: tab.maint };
    const role = (0, bots_1.actionBot)(action);
    return { role, feature: role === 'manager' ? 'basic' : 'info' };
}
exports.PAGE_FEATURE = {
    ...Object.fromEntries(meta_1.SCREENS.map(s => [s.id, { role: s.bot, feature: s.maint }])),
    mytts: { role: 'member', feature: 'tts' },
    voices: { role: 'member', feature: 'tts' },
    ttsread: { role: 'member', feature: 'tts' },
    tts: { role: 'member', feature: 'tts' },
    profanity: { role: 'member', feature: 'tts' },
    myvoice: { role: 'member', feature: 'tempvoice' },
    tempvoice: { role: 'member', feature: 'tempvoice' },
    levels: { role: 'member', feature: 'levels' },
    ranking: { role: 'member', feature: 'levels' },
    recruit: { role: 'member', feature: 'games_recruit' },
    tiers: { role: 'member', feature: 'games_recruit' },
    polls: { role: 'member', feature: 'events' },
    giveaways: { role: 'member', feature: 'events' },
    points: { role: 'member', feature: 'fun' },
    shop: { role: 'member', feature: 'fun' },
    games: { role: 'member', feature: 'fun' },
    quiz: { role: 'member', feature: 'fun' },
    birthdays: { role: 'member', feature: 'fun' },
    pet: { role: 'member', feature: 'play' },
    badges: { role: 'member', feature: 'play' },
    profile: { role: 'member', feature: 'play' },
    friends: { role: 'member', feature: 'play' },
    missions: { role: 'member', feature: 'play' },
    activity: { role: 'member', feature: 'play' },
    confess: { role: 'member', feature: 'confess' },
    momosetup: { role: 'member', feature: 'info' },
    members: { role: 'manager', feature: 'moderation' },
    moderation: { role: 'manager', feature: 'moderation' },
    autodelete: { role: 'manager', feature: 'moderation' },
    welcome: { role: 'manager', feature: 'welcome' },
    reactionroles: { role: 'manager', feature: 'welcome' },
    verify: { role: 'manager', feature: 'welcome' },
    logs: { role: 'manager', feature: 'logs' },
    livesync: { role: 'manager', feature: 'logs' },
    tickets: { role: 'manager', feature: 'tickets' },
    decor: { role: 'manager', feature: 'decor' },
    mtemplates: { role: 'manager', feature: 'decor' },
    messages: { role: 'manager', feature: 'announce' },
    announcements: { role: 'manager', feature: 'announce' },
    updatenotice: { role: 'manager', feature: 'announce' },
    sticky: { role: 'manager', feature: 'announce' },
    backup: { role: 'manager', feature: 'backup' },
    reports: { role: 'manager', feature: 'safety' },
    raid: { role: 'manager', feature: 'safety' },
    serverstats: { role: 'manager', feature: 'stats' },
    notes: { role: 'manager', feature: 'moderation' },
    autoroles: { role: 'manager', feature: 'welcome' },
    forms: { role: 'manager', feature: 'forms' },
};
const featureCommandPart = {};
function registerCommandParts(map) { Object.assign(featureCommandPart, map); }
function partForCommand(commandName, receivedRole = 'member') {
    if (featureCommandPart[commandName])
        return featureCommandPart[commandName];
    const f = featureForCommand(commandName, receivedRole);
    if (!f)
        return undefined;
    const lp = legacyPart(f.feature, 'cmds', commandName);
    if (lp)
        return lp;
    const scr = meta_1.SCREENS.find(s => s.commands?.includes(commandName));
    return scr && scr.tabs.length === 1 ? scr.tabs[0].id : undefined;
}
function partForCustomId(customId) {
    if ((0, meta_1.tabOf)(customId, ':'))
        return customId.split(':')[0];
    const f = featureForCustomId(customId);
    return f ? legacyPart(f.feature, 'ids', customId) : undefined;
}
function partForAction(action) {
    if ((0, meta_1.tabOf)(action, '.'))
        return action.split('.')[0];
    const f = featureForAction(action);
    return f ? legacyPart(f.feature, 'acts', action) : undefined;
}
function partForPage(page) {
    return exports.PAGE_PART[page];
}
