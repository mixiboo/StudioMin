import fs from 'node:fs';
import path from 'node:path';
import type { APIEmbed } from 'discord.js';
import { BOT_NAMES, COMMAND_BOT, actionBot, type BotRole } from '../bots';
import { FEATURE_COMMAND, SCREENS, tabOf } from '../features/meta';

// 개발자 설정에서 민쭌봇·만준봇을 따로 점검 모드로 전환해요.
// 점검 시간 동안은 개발자가 허용한 기능 외에는 '점검 중' 안내와 함께 나중에 다시 시도하도록 막아요.

export interface FeatureDef {
    id: string;
    label: string;
    desc: string;
}

export const MAINTENANCE_FEATURES: Record<BotRole, readonly FeatureDef[]> = {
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

export interface BotMaintenance {
    enabled: boolean;
    /** 긴급 점검이면 안내를 빨간색으로 보여 줘요 */
    urgent: boolean;
    /** 점검 시작 시각 (Unix ms). null이면 즉시 시작 */
    startAt: number | null;
    /** 점검 종료 시각 (Unix ms). null이면 직접 끌 때까지 유지 */
    endAt: number | null;
    /** 점검 사유 안내 문구 (선택) */
    reason: string;
    /** 점검 중에도 허용할 기능 ID 목록 */
    allowedFeatures: string[];
    /** 개발자 계정은 점검 중에도 우회 허용 여부 */
    allowDeveloperBypass: boolean;
}

/** 기능 하나만 따로 거는 점검. 봇 전체 점검과 별개라서 시간과 사유도 따로 정해요. */
export interface FeatureMaintenance { /** 긴급 점검(빨간색) */ urgent: boolean; startAt: number; endAt: number | null; reason: string }
/** 봇 전체 점검 두 개와, 기능 id → 기능 점검 */
export type MaintenanceData = Record<BotRole, BotMaintenance> & { features: Record<string, FeatureMaintenance> };
export type MaintenanceStatus = 'off' | 'scheduled' | 'active';

const DEFAULT_ONE = (): BotMaintenance => ({
    enabled: false,
    urgent: false,
    startAt: null,
    endAt: null,
    reason: '',
    allowedFeatures: [],
    allowDeveloperBypass: true,
});

const file = () => path.resolve(process.env.MAINTENANCE_FILE || 'data/maintenance.json');
let cache: MaintenanceData | undefined;
let loadedPath: string | undefined, loadedAt = 0, checkedAt = 0;
const mtime = (f: string) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
/** 기능 id는 두 봇에서 겹치지 않아요. */
export const roleOfFeature = (id: string): BotRole | null => (['member', 'manager'] as const).find(r => MAINTENANCE_FEATURES[r].some(f => f.id === id)) ?? null;
function normalizeFeatures(raw: any): Record<string, FeatureMaintenance> {
    return Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([id, x]: [string, any]) => roleOfFeature(id) && Number.isFinite(x?.startAt)).map(([id, x]: [string, any]) =>
        [id, { urgent: x.urgent === true, startAt: x.startAt, endAt: Number.isFinite(x.endAt) ? x.endAt : null, reason: typeof x.reason === 'string' ? x.reason.trim().slice(0, 200) : '' }]));
}

function validFeatureIds(role: BotRole): Set<string> {
    return new Set(MAINTENANCE_FEATURES[role].map(f => f.id));
}

function normalizeOne(role: BotRole, raw: any): BotMaintenance {
    const valid = validFeatureIds(role);
    const startAt = typeof raw?.startAt === 'number' && Number.isFinite(raw.startAt) ? raw.startAt : null;
    const endAt = typeof raw?.endAt === 'number' && Number.isFinite(raw.endAt) ? raw.endAt : null;
    const allowedFeatures = Array.isArray(raw?.allowedFeatures)
        ? Array.from(new Set<string>((raw.allowedFeatures as unknown[]).map(String).filter(id => valid.has(id))))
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

/** 서버에서 scripts/maintenance.cjs로 바꾼 것도 바로 알아채게, 파일이 바뀌었는지 1초에 한 번까지 봐요. */
function load(fresh = false): MaintenanceData {
    const f = file(), now = Date.now();
    if (cache && loadedPath === f) {
        if (!fresh && Math.abs(now - checkedAt) < 1000) return cache;
        checkedAt = now; if (mtime(f) === loadedAt) return cache;
    }
    loadedPath = f; checkedAt = now; loadedAt = mtime(f);
    try {
        if (fs.existsSync(f)) {
            const parsed = JSON.parse(fs.readFileSync(f, 'utf8'));
            cache = {
                member: normalizeOne('member', parsed?.member),
                manager: normalizeOne('manager', parsed?.manager),
                features: normalizeFeatures(parsed?.features),
            };
            return cache;
        }
    } catch {
        console.error('[점검] 저장 파일을 읽지 못해 기본 설정을 써요.');
    }
    cache = { member: DEFAULT_ONE(), manager: DEFAULT_ONE(), features: {} };
    return cache;
}

function save(data: MaintenanceData) {
    const f = file();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(data, null, 2));
    fs.renameSync(f + '.tmp', f);
    loadedAt = mtime(f);
}

/** 테스트 등에서 캐시를 비울 때 써요. */
export function resetMaintenanceCache() {
    cache = undefined;
    loadedPath = undefined;
}

export function isDeveloperId(userId?: string | null): boolean {
    if (!userId) return false;
    const raw = process.env.DASHBOARD_DEVELOPER_IDS || '';
    const ids = raw.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    return ids.includes(userId);
}

export function getBotMaintenance(role: BotRole): BotMaintenance {
    const m = load()[role];
    return { ...m, allowedFeatures: [...m.allowedFeatures] };
}

export function maintenanceStatus(role: BotRole, now = Date.now()): MaintenanceStatus {
    const m = load()[role];
    if (!m.enabled) return 'off';
    if (m.endAt !== null && now >= m.endAt) return 'off';
    if (m.startAt !== null && now < m.startAt) return 'scheduled';
    return 'active';
}

export function isMaintenanceActive(role: BotRole, now = Date.now()): boolean {
    return maintenanceStatus(role, now) === 'active';
}

export interface ActiveMaintenance { urgent: boolean; startAt: number | null; endAt: number | null; reason: string }
/** 이 기능에 지금 걸려 있는 점검. 긴급 점검이 먼저, 그다음은 기능만 따로 건 점검이 먼저예요. */
export function maintenanceOf(role: BotRole, feature: string, now = Date.now()): ActiveMaintenance | null {
    const d = load(), one = d.features[feature], bot = d[role];
    const mine = one && roleOfFeature(feature) === role && now >= one.startAt && (one.endAt === null || now < one.endAt) ? one : null;
    const all = isMaintenanceActive(role, now) && !bot.allowedFeatures.includes(feature) ? { urgent: bot.urgent, startAt: bot.startAt, endAt: bot.endAt, reason: bot.reason } : null;
    return mine && (mine.urgent || !all?.urgent) ? mine : all;
}
/** 지금 점검 중인 것이 하나라도 있나요? */
export const anyMaintenance = (now = Date.now()) => (['member', 'manager'] as const).some(r => MAINTENANCE_FEATURES[r].some(f => maintenanceOf(r, f.id, now)));

/** 이 봇의 이 기능이 지금 점검으로 막혀 있는지 확인해요. */
export function isFeatureBlocked(
    role: BotRole,
    feature: string,
    opts?: { userId?: string | null; isDeveloper?: boolean; now?: number }
): boolean {
    if (!maintenanceOf(role, feature, opts?.now ?? Date.now())) return false;
    if (!load()[role].allowDeveloperBypass) return true;
    return !(opts?.isDeveloper !== undefined ? opts.isDeveloper : isDeveloperId(opts?.userId));
}

function formatKst(ts: number): string {
    return new Date(ts).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul',
        month: 'numeric',
        day: 'numeric',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/** 점검 카드의 색. 점검은 노란색, 긴급 점검은 빨간색이에요. */
export const MAINT_COLOR = { normal: 0xFEE75C, urgent: 0xED4245 } as const;
export const featureLabel = (role: BotRole, feature: string) => MAINTENANCE_FEATURES[role].find(f => f.id === feature)?.label ?? BOT_NAMES[role];
/** 제목 (사용자가 정한 문구) */
export const maintTitle = (name: string, urgent: boolean) => `${name} 기능은 ${urgent ? '긴급 점검중' : '점검중'}입니다.`;

/** 디스코드에 보여 줄 점검 카드. 패널과, 막힌 버튼·명령어의 대답이 같이 써요. 점검 중이 아니면 null이에요. */
export function maintenanceEmbed(role: BotRole, feature: string, name = featureLabel(role, feature), now = Date.now()): APIEmbed | null {
    const m = maintenanceOf(role, feature, now); if (!m) return null;
    const at = (t: number, left = false) => `<t:${Math.floor(t / 1000)}:f>${left ? ` (<t:${Math.floor(t / 1000)}:R>)` : ''}`;
    return {
        color: m.urgent ? MAINT_COLOR.urgent : MAINT_COLOR.normal, title: `${m.urgent ? '🚨' : '🛠️'} ${maintTitle(name, m.urgent)}`,
        fields: [...(m.startAt ? [{ name: '점검일시', value: at(m.startAt) }] : []), { name: '점검종료', value: m.endAt ? at(m.endAt, true) : '아직 정해지지 않았어요' }, ...(m.reason ? [{ name: '점검사유', value: m.reason }] : [])],
        footer: { text: '점검하는 동안 이 기능은 잠시 멈춰요. 끝나면 저절로 다시 열려요.' },
    };
}
/** 점검 중인 버튼·명령어를 눌렀을 때의 대답(나만 보여요) */
export function maintenanceReply(role: BotRole, feature: string) {
    const e = maintenanceEmbed(role, feature);
    return e ? { embeds: [e], ephemeral: true as const } : { content: maintenanceMessage(role), ephemeral: true as const };
}

/** 글로만 쓰는 안내 문구. 기능을 적으면 그 기능에 걸린 점검을 알려 줘요. */
export function maintenanceMessage(role: BotRole, now = Date.now(), feature?: string): string {
    const one = feature ? maintenanceOf(role, feature, now) : null, m = one ?? load()[role];
    const timePart = m.endAt && m.endAt > now ? ` (예정 종료: ${formatKst(m.endAt)})` : '';
    const reasonPart = m.reason ? `\n사유: ${m.reason}` : '';
    const head = one ? maintTitle(featureLabel(role, feature!), one.urgent) : `현재 **${BOT_NAMES[role]}** ${m.urgent ? '긴급 ' : ''}점검 중이에요.`;
    return `${m.urgent ? '🚨' : '🛠️'} ${head}${timePart}${reasonPart}\n점검이 끝난 뒤 나중에 다시 시도해 주세요.`;
}

/** 웹 대시보드용 마크다운 없는 평문 안내 문구 */
export function maintenancePlainMessage(role: BotRole, now = Date.now(), feature?: string): string {
    return maintenanceMessage(role, now, feature).replace(/\*\*/g, '');
}

/** 개발자 설정 화면에 내려 줄 전체 점검 상태 + 기능 목록 */
export function maintenanceSettings(now = Date.now()) {
    const d = load();
    const one = (role: BotRole) => ({
        ...d[role],
        allowedFeatures: [...d[role].allowedFeatures],
        status: maintenanceStatus(role, now),
        name: BOT_NAMES[role],
    });
    return {
        member: one('member'),
        manager: one('manager'),
        features: MAINTENANCE_FEATURES,
        /** 기능만 따로 건 점검(끝난 것은 빼요) */
        single: Object.fromEntries(Object.entries(d.features).filter(([, x]) => x.endAt === null || x.endAt > now)),
    };
}

/** 일반 유저 포함 /api/me에 내려 줄 현재 점검 요약 */
export function publicMaintenanceState(now = Date.now()) {
    const d = load();
    const one = (role: BotRole) => {
        const status = maintenanceStatus(role, now);
        const m = d[role];
        return {
            active: status === 'active',
            status,
            urgent: m.urgent,
            /** 기능만 따로 건 점검. 아직 시작하지 않은 것도 있어요(화면이 시각을 봐요). */
            features: Object.fromEntries(Object.entries(d.features).filter(([id, x]) => roleOfFeature(id) === role && (x.endAt === null || x.endAt > now))),
            startAt: m.startAt,
            endAt: m.endAt,
            reason: m.reason,
            allowedFeatures: [...m.allowedFeatures],
            allowDeveloperBypass: m.allowDeveloperBypass,
            message: status === 'active' ? maintenancePlainMessage(role, now) : '',
        };
    };
    return { member: one('member'), manager: one('manager') };
}

export interface MaintenanceUpdateInput {
    enabled?: unknown;
    urgent?: unknown;
    startAt?: unknown;
    endAt?: unknown;
    reason?: unknown;
    allowedFeatures?: unknown;
    allowDeveloperBypass?: unknown;
    reset?: boolean;
}

function parseTimestamp(v: unknown, label: string): number | null {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} 형식을 확인해 주세요.`);
    return Math.floor(n);
}

const changeListeners: (() => void)[] = [];
/** 점검 설정을 저장할 때마다 불러요(패널의 점검 안내를 바로 고치려고요). */
export function onMaintenanceChange(fn: () => void) { changeListeners.push(fn); }
const changed = () => { for (const fn of changeListeners) try { fn(); } catch (e) { console.error('[점검] 바뀐 설정을 알리지 못했어요:', e); } };

/** 특정 봇(민쭌봇 또는 만준봇)의 점검 설정을 저장해요. */
export function setMaintenance(role: BotRole, input: MaintenanceUpdateInput) {
    if (role !== 'member' && role !== 'manager') throw new Error('대상 봇을 확인해 주세요.');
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
    // 시작 시각을 비우면 지금 시작해요. 안내에 점검일시를 보여 주려고 적어 둬요.
    const startAt = (input.startAt !== undefined ? parseTimestamp(input.startAt, '점검 시작 시각') : cur.startAt) ?? (enabled ? Date.now() : null);
    const endAt = input.endAt !== undefined ? parseTimestamp(input.endAt, '점검 종료 시각') : cur.endAt;
    if (startAt !== null && endAt !== null && endAt <= startAt) {
        throw new Error('점검 종료 시각은 시작 시각보다 뒤여야 해요.');
    }
    let reason = cur.reason;
    if (input.reason !== undefined) {
        if (typeof input.reason !== 'string') throw new Error('점검 사유를 문자로 적어 주세요.');
        if (input.reason.trim().length > 200) throw new Error('점검 사유는 200자까지 쓸 수 있어요.');
        reason = input.reason.trim();
    }
    let allowedFeatures = cur.allowedFeatures;
    if (input.allowedFeatures !== undefined) {
        if (!Array.isArray(input.allowedFeatures)) throw new Error('허용 기능 목록 형식이 잘못됐어요.');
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

export interface FeatureMaintenanceInput { /** true면 바로 풀어요 */ off?: boolean; urgent?: unknown; startAt?: unknown; endAt?: unknown; reason?: unknown }
/** 기능 몇 개에만 점검을 걸거나 풀어요. 시작 시각을 비우면 지금부터, 종료 시각을 비우면 직접 풀 때까지예요. */
export function setFeatureMaintenance(ids: string[], input: FeatureMaintenanceInput, now = Date.now()) {
    const data = load(true), bad = ids.filter(id => typeof id !== 'string' || !roleOfFeature(id));
    if (!ids.length || bad.length) throw new Error(`점검할 기능을 확인해 주세요.${bad.length ? ` 없는 기능: ${bad.join(', ')}` : ''}`);
    const next = Object.fromEntries(Object.entries(data.features).filter(([, x]) => x.endAt === null || x.endAt > now));
    if (input.off) for (const id of ids) delete next[id];
    else {
        const startAt = parseTimestamp(input.startAt, '점검 시작 시각') ?? now, endAt = parseTimestamp(input.endAt, '점검 종료 시각');
        if (endAt !== null && endAt <= startAt) throw new Error('점검 종료 시각은 시작 시각보다 뒤여야 해요.');
        if (endAt !== null && endAt <= now) throw new Error('점검 종료 시각이 이미 지났어요.');
        const reason = String(input.reason ?? '').trim(); if (reason.length > 200) throw new Error('점검 사유는 200자까지 쓸 수 있어요.');
        for (const id of ids) next[id] = { urgent: input.urgent === true, startAt, endAt, reason };
    }
    save({ ...data, features: next }); data.features = next;
    changed();
    return maintenanceSettings(now);
}

// ── 슬래시 명령어 / 인터랙션 / 웹 액션 / 대시보드 페이지 → (봇, 기능 ID) 매핑 ──

const COMMAND_FEATURE: Record<string, string> = {
    // 민쭌봇
    '음성': 'tts', '욕설필터': 'tts', '발음사전': 'tts', '읽기제외': 'tts',
    '음성방': 'tempvoice',
    '레벨': 'levels', '순위': 'levels', '실시간-랭킹': 'levels', '레벨설정': 'levels',
    '게임모집': 'games_recruit', '티어': 'games_recruit',
    '투표': 'events', '추첨': 'events',
    '출석': 'fun', '포인트': 'fun', '상점': 'fun', '게임': 'fun', '퀴즈': 'fun', '생일': 'fun',
    '펫': 'play', '펫관리': 'play', '업적': 'play', '프로필': 'play', '단짝': 'play', '미션': 'play', '활동': 'play', '고민': 'confess',
    '민쭌봇채널': 'info', '유저정보': 'info', '서버정보': 'info', '메시지꾸미기': 'info', '내정보삭제': 'info',
    // 만준봇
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

export function featureForCommand(commandName: string, receivedRole: BotRole = 'member'): { role: BotRole; feature: string } | null {
    const bot = COMMAND_BOT[commandName];
    if (!bot) return null;
    if (bot === 'both') {
        return { role: receivedRole, feature: receivedRole === 'manager' ? 'basic' : 'info' };
    }
    const feature = COMMAND_FEATURE[commandName] ?? FEATURE_COMMAND[commandName]?.maint;
    return feature ? { role: bot, feature } : null;
}

export function featureForCustomId(customId: string): { role: BotRole; feature: string } | null {
    if (customId.startsWith('tts:')) return { role: 'member', feature: 'tts' };
    if (customId.startsWith('level:')) return { role: 'member', feature: 'levels' };
    if (customId.startsWith('tv:')) return { role: 'member', feature: 'tempvoice' };
    if (customId.startsWith('poll:')) return { role: 'member', feature: 'events' };
    if (customId.startsWith('recruit:') || customId.startsWith('tier:')) return { role: 'member', feature: 'games_recruit' };
    if (customId.startsWith('fun:') || customId.startsWith('rps:')) return { role: 'member', feature: 'fun' };
    if (customId.startsWith('pet:')) return { role: 'member', feature: 'play' };
    if (customId.startsWith('play:')) return { role: 'member', feature: 'play' };
    if (customId.startsWith('confess:')) return { role: 'member', feature: 'confess' };
    if (customId.startsWith('msgfmt:')) return { role: 'member', feature: 'info' };
    if (customId.startsWith('momosetup:')) return { role: 'member', feature: 'info' };
    if (customId.startsWith('decor:') || customId.startsWith('mtpl:')) return { role: 'manager', feature: 'decor' };
    if (customId.startsWith('mtr:')) return { role: 'manager', feature: 'welcome' }; // 관리 템플릿으로 올린 역할 받기 버튼·목록
    if (customId.startsWith('verify:')) return { role: 'manager', feature: 'welcome' };
    if (customId.startsWith('report:') || customId.startsWith('raid:')) return { role: 'manager', feature: 'safety' };
    if (customId.startsWith('form:')) return { role: 'manager', feature: 'forms' };
    if (customId === 'create-ticket-menu' || customId === 'close-ticket-button') return { role: 'manager', feature: 'tickets' };
    const tab = tabOf(customId, ':');
    return tab ? { role: tab.bot, feature: tab.maint } : null;
}

export function featureForAction(action: string): { role: BotRole; feature: string } | null {
    // 개발자 전용 작업과 권한 관리(어드민)는 점검 차단 대상에서 제외해요.
    if (action.startsWith('dev.') || action.startsWith('access.')) return null;

    if (action.startsWith('me.tts.') || action.startsWith('tts.') || action.startsWith('profanity.') || action.startsWith('dictionary.') || action.startsWith('exclude.')) {
        return { role: 'member', feature: 'tts' };
    }
    if (action.startsWith('tv.')) return { role: 'member', feature: 'tempvoice' };
    if (action.startsWith('levels.') || action.startsWith('ranking.')) return { role: 'member', feature: 'levels' };
    if (action.startsWith('recruit.') || action.startsWith('tier.') || action.startsWith('me.tier.')) return { role: 'member', feature: 'games_recruit' };
    if (action.startsWith('poll.') || action.startsWith('giveaway.')) return { role: 'member', feature: 'events' };
    if (action.startsWith('fun.')) return { role: 'member', feature: 'fun' };
    if (action.startsWith('pet.')) return { role: 'member', feature: 'play' };
    if (action.startsWith('play.')) return { role: 'member', feature: 'play' };
    if (action.startsWith('confess.')) return { role: 'member', feature: 'confess' };
    if (action.startsWith('momosetup.')) return { role: 'member', feature: 'info' };

    if (action.startsWith('autoDelete.') || action.startsWith('automod.') || action.startsWith('member.') || action.startsWith('warn.')) {
        return { role: 'manager', feature: 'moderation' };
    }
    if (action.startsWith('welcome.') || action.startsWith('leave.') || action.startsWith('reactionRole.') || action.startsWith('verify.')) {
        return { role: 'manager', feature: 'welcome' };
    }
    if (action.startsWith('logs.') || action.startsWith('livesync.')) return { role: 'manager', feature: 'logs' };
    if (action.startsWith('ticket.')) return { role: 'manager', feature: 'tickets' };
    if (action.startsWith('decor.') || action.startsWith('mtpl.')) return { role: 'manager', feature: 'decor' };
    if (action.startsWith('message.') || action.startsWith('embed.') || action.startsWith('announcement.') || action.startsWith('sticky.') || action.startsWith('updatenotice.')) {
        return { role: 'manager', feature: 'announce' };
    }
    if (action.startsWith('report.') || action.startsWith('raid.')) return { role: 'manager', feature: 'safety' };
    if (action.startsWith('stats.')) return { role: 'manager', feature: 'stats' };
    if (action.startsWith('note.')) return { role: 'manager', feature: 'moderation' };
    if (action.startsWith('autorole.')) return { role: 'manager', feature: 'welcome' };
    if (action.startsWith('form.')) return { role: 'manager', feature: 'forms' };
    if (action.startsWith('backup.')) return { role: 'manager', feature: 'backup' };

    const tab = tabOf(action, '.'); if (tab) return { role: tab.bot, feature: tab.maint };
    const role = actionBot(action);
    return { role, feature: role === 'manager' ? 'basic' : 'info' };
}

export const PAGE_FEATURE: Record<string, { role: BotRole; feature: string }> = {
    ...Object.fromEntries(SCREENS.map(s => [s.id, { role: s.bot, feature: s.maint }])),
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
