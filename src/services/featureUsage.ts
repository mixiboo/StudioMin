import { FEATURE_MENU, SCREENS, tabOf } from '../features/meta';
import type { BotRole } from '../bots';
import { guildStore } from '../utils/jsonStore';
import { kstParts } from './serverStats';

// 많이 쓰는 기능: 기능을 하루에 몇 번 썼는지 서버별로 숫자만 세고, 화면에는 모든 서버를 더한 순위를 보여 줘요. 누가 썼는지는 저장하지 않아요.
// 그래서 /내정보삭제로 지울 개인 기록이 없고, 봇이 서버에서 나가면 guildStore가 숫자도 지워요.
// 같은 사람이 같은 기능을 1분 안에 여러 번 눌러도 한 번으로 세요(그 확인은 메모리에서만 하고 저장하지 않아요).
//
// 새 기능을 만들면 아래 USAGE에 한 줄을 더해 주세요. src/features의 기능은 meta.ts 표에서 저절로 들어와요.

export interface UsageDef {
    id: string; label: string; bot: BotRole;
    /** 누르면 열리는 대시보드 화면. 없으면 이름만 보여 줘요 */
    page?: string;
    /** user면 모든 멤버에게, manager면 그 화면을 볼 수 있는 사람에게만 순위에 보여요 */
    level: 'user' | 'manager';
    commands?: string[];
    /** 우클릭 메뉴 이름 */
    menus?: string[];
    /** 버튼·메뉴·입력 창 customId의 앞부분 */
    ids?: string[];
    /** 대시보드 작업 이름의 앞부분. 멤버 기능은 멤버가 직접 쓰는 작업만 적어요(설정 바꾸기는 빼요) */
    actions?: string[];
}

export const USAGE: readonly UsageDef[] = [
    // 민쭌봇
    { id: 'tts', label: 'TTS 글 읽기', bot: 'member', page: 'mytts', level: 'user', commands: ['음성'], ids: ['tts:'], actions: ['me.tts.'] },
    { id: 'tempvoice', label: '내 음성채널', bot: 'member', page: 'myvoice', level: 'user', commands: ['음성방'], ids: ['tv:'], actions: ['tv.me.'] },
    { id: 'levels', label: '레벨', bot: 'member', page: 'levels', level: 'user', commands: ['레벨'], ids: ['level:'] },
    { id: 'ranking', label: '순위', bot: 'member', page: 'ranking', level: 'user', commands: ['순위'] },
    { id: 'recruit', label: '게임 모집', bot: 'member', page: 'recruit', level: 'user', commands: ['게임모집'], ids: ['recruit:'], actions: ['recruit.send'] },
    { id: 'tiers', label: '게임 티어', bot: 'member', page: 'tiers', level: 'user', commands: ['티어'], ids: ['tier:'], actions: ['me.tier.'] },
    { id: 'polls', label: '투표', bot: 'member', page: 'polls', level: 'user', commands: ['투표'], ids: ['poll:'], actions: ['poll.create'] },
    { id: 'giveaways', label: '추첨', bot: 'member', page: 'giveaways', level: 'user', commands: ['추첨'], actions: ['giveaway.start'] },
    { id: 'shop', label: '포인트 상점', bot: 'member', page: 'shop', level: 'user', commands: ['상점'], ids: ['fun:p:shop:', 'fun:shop', 'fun:buy', 'fun:title'], actions: ['fun.me.buy', 'fun.me.title'] },
    { id: 'games', label: '미니게임', bot: 'member', page: 'games', level: 'user', commands: ['게임'], ids: ['rps:', 'fun:p:games:'], actions: ['fun.game.start'] },
    { id: 'birthdays', label: '생일', bot: 'member', page: 'birthdays', level: 'user', commands: ['생일'], ids: ['fun:p:birthdays:'], actions: ['fun.me.birthday'] },
    { id: 'points', label: '출석·포인트', bot: 'member', page: 'points', level: 'user', commands: ['출석', '포인트'], ids: ['fun:'], actions: ['fun.me.'] },
    { id: 'quiz', label: '서버 퀴즈', bot: 'member', page: 'quiz', level: 'user', commands: ['퀴즈'], actions: ['fun.quiz.start'] },
    { id: 'profile', label: '프로필 카드', bot: 'member', page: 'profile', level: 'user', commands: ['프로필'], ids: ['play:card', 'play:p:profile:'], actions: ['play.me.card', 'play.me.bg', 'play.me.bio'] },
    { id: 'friends', label: '커플·친구', bot: 'member', page: 'friends', level: 'user', commands: ['단짝'], ids: ['play:bond', 'play:p:friends:'], actions: ['play.me.bond.'] },
    { id: 'badges', label: '뱃지', bot: 'member', page: 'badges', level: 'user', commands: ['업적'], ids: ['play:featured', 'play:p:badges:'], actions: ['play.me.featured'] },
    { id: 'missions', label: '주간 미션', bot: 'member', page: 'missions', level: 'user', commands: ['미션'], ids: ['play:p:missions:'] },
    { id: 'activity', label: '음성방 활동', bot: 'member', page: 'activity', level: 'user', commands: ['활동'], ids: ['play:p:activity:'] },
    { id: 'confess', label: '익명 고민함', bot: 'member', page: 'confess', level: 'user', commands: ['고민'], ids: ['confess:'], actions: ['confess.me.'] },
    { id: 'pet', label: '펫 키우기', bot: 'member', page: 'pet', level: 'user', commands: ['펫'], ids: ['pet:', 'play:petplay', 'play:feed'], actions: ['pet.me.', 'play.me.adopt', 'play.me.feed', 'play.me.play', 'play.me.rename'] },
    { id: 'formats', label: '메시지 꾸미기', bot: 'member', page: 'formats', level: 'user', commands: ['메시지꾸미기'], ids: ['msgfmt:'] },
    { id: 'info', label: '유저·서버 정보', bot: 'member', level: 'user', commands: ['유저정보', '서버정보'] },
    { id: 'levelset', label: '레벨 설정', bot: 'member', page: 'levels', level: 'manager', commands: ['레벨설정'], actions: ['levels.'] },
    { id: 'liveranking', label: '실시간 랭킹 설정', bot: 'member', page: 'ranking', level: 'manager', commands: ['실시간-랭킹'], actions: ['ranking.'] },
    { id: 'dictionary', label: '발음 사전', bot: 'member', page: 'tts', level: 'manager', commands: ['발음사전', '읽기제외'], actions: ['dictionary.', 'exclude.'] },
    { id: 'profanity', label: '욕설 필터', bot: 'member', page: 'profanity', level: 'manager', commands: ['욕설필터'], actions: ['profanity.'] },
    { id: 'petadmin', label: '펫 관리', bot: 'member', page: 'pet', level: 'manager', commands: ['펫관리'], actions: ['pet.'] },
    { id: 'momosetup', label: '채널 세팅', bot: 'member', page: 'momosetup', level: 'manager', commands: ['민쭌봇채널'], ids: ['momosetup:'], actions: ['momosetup.'] },
    // 만준봇
    { id: 'tickets', label: '티켓', bot: 'manager', page: 'tickets', level: 'user', commands: ['티켓'], ids: ['create-ticket-menu', 'close-ticket-button'], actions: ['ticket.close'] },
    { id: 'verify', label: '입장 인증', bot: 'manager', page: 'verify', level: 'user', ids: ['verify:'] },
    { id: 'roles', label: '역할 받기', bot: 'manager', page: 'reactionroles', level: 'user', ids: ['mtr:'] },
    { id: 'forms', label: '지원서', bot: 'manager', page: 'forms', level: 'user', commands: ['지원서'], ids: ['form:'], actions: ['form.'] },
    { id: 'reports', label: '신고함', bot: 'manager', page: 'reports', level: 'manager', commands: ['신고함'], menus: ['메시지 신고', '멤버 신고'], ids: ['report:'], actions: ['report.'] },
    { id: 'members', label: '경고·제재', bot: 'manager', page: 'members', level: 'manager', commands: ['경고', '타임아웃', '킥', '밴'], actions: ['member.', 'warn.'] },
    { id: 'notes', label: '관리자 메모', bot: 'manager', page: 'notes', level: 'manager', commands: ['메모'], menus: ['관리자 메모'], actions: ['note.'] },
    { id: 'moderation', label: '자동 관리', bot: 'manager', page: 'moderation', level: 'manager', commands: ['자동관리'], actions: ['automod.'] },
    { id: 'autodelete', label: '메시지 삭제', bot: 'manager', page: 'autodelete', level: 'manager', commands: ['자동삭제', '메시지삭제'], actions: ['autoDelete.'] },
    { id: 'raid', label: '레이드 방어', bot: 'manager', page: 'raid', level: 'manager', commands: ['레이드방어'], ids: ['raid:'], actions: ['raid.'] },
    { id: 'welcome', label: '환영·퇴장', bot: 'manager', page: 'welcome', level: 'manager', commands: ['환영설정', '퇴장설정'], actions: ['welcome.', 'leave.'] },
    { id: 'verifyset', label: '입장 인증 설정', bot: 'manager', page: 'verify', level: 'manager', commands: ['입장인증'], actions: ['verify.'] },
    { id: 'reactionroles', label: '반응 역할 설정', bot: 'manager', page: 'reactionroles', level: 'manager', commands: ['반응역할추가', '반응역할제거', '반응역할목록', '반응역할패널'], actions: ['reactionRole.'] },
    { id: 'autoroles', label: '자동 역할', bot: 'manager', page: 'autoroles', level: 'manager', commands: ['자동역할'], actions: ['autorole.'] },
    { id: 'ticketset', label: '티켓 설정', bot: 'manager', page: 'tickets', level: 'manager', commands: ['티켓-설정'], actions: ['ticket.setup'] },
    { id: 'logs', label: '서버 로그', bot: 'manager', page: 'logs', level: 'manager', commands: ['로그-설정'], actions: ['logs.'] },
    { id: 'livesync', label: '변경 알림', bot: 'manager', page: 'livesync', level: 'manager', commands: ['변경알림'], actions: ['livesync.'] },
    { id: 'serverstats', label: '서버 통계', bot: 'manager', page: 'serverstats', level: 'manager', commands: ['서버통계'], actions: ['stats.'] },
    { id: 'decor', label: '서버 꾸미기', bot: 'manager', page: 'decor', level: 'manager', commands: ['꾸미기'], ids: ['decor:'], actions: ['decor.'] },
    { id: 'mtemplates', label: '관리 템플릿', bot: 'manager', page: 'mtemplates', level: 'manager', commands: ['관리템플릿'], ids: ['mtpl:'], actions: ['mtpl.'] },
    { id: 'messages', label: '메시지·임베드', bot: 'manager', page: 'messages', level: 'manager', commands: ['메시지', '임베드'], actions: ['message.', 'embed.'] },
    { id: 'announcements', label: '예약 공지', bot: 'manager', page: 'announcements', level: 'manager', commands: ['예약공지'], actions: ['announcement.'] },
    { id: 'sticky', label: '고정 메시지', bot: 'manager', page: 'sticky', level: 'manager', commands: ['고정메시지'], actions: ['sticky.'] },
    { id: 'updatenotice', label: '업데이트 공지', bot: 'manager', page: 'updatenotice', level: 'manager', commands: ['업데이트공지'], actions: ['updatenotice.'] },
    { id: 'backup', label: '서버 백업', bot: 'manager', page: 'backup', level: 'manager', commands: ['서버백업'], actions: ['backup.'] },
    { id: 'permissions', label: '권한 관리', bot: 'manager', page: 'permissions', level: 'manager', commands: ['권한'], ids: ['perm:'], actions: ['access.'] },
    // src/features 기능(추천은 기능이라기보다 여는 방법이라 세지 않아요)
    ...SCREENS.filter(s => !s.id.startsWith('vote')).map((s): UsageDef => ({ id: s.id, label: s.name, bot: s.bot, page: s.id, level: s.level, commands: s.commands, menus: Object.keys(s.menus ?? {}) })),
];
/** 기능이 아니라 안내나 내 정보 명령어라서 세지 않아요. */
export const NOT_COUNTED = ['핑', '대시보드', '가이드', '도움말', '약관', '추천', '문의', '상태', '내정보삭제'];

const DEFS = new Map(USAGE.map(d => [d.id, d]));
const byKey = (pick: (d: UsageDef) => string[] | undefined) => new Map(USAGE.flatMap(d => (pick(d) ?? []).map((k): [string, string] => [k, d.id])));
const COMMANDS = byKey(d => d.commands), MENUS = byKey(d => d.menus);
// 가장 길게 맞는 앞부분을 써요('fun:shop'이 'fun:'보다 먼저).
const longest = (pick: (d: UsageDef) => string[] | undefined) => [...byKey(pick)].sort((a, b) => b[0].length - a[0].length);
const IDS = longest(d => d.ids), ACTIONS = longest(d => d.actions);
const find = (list: [string, string][], key: string) => list.find(([p]) => key.startsWith(p))?.[1];

export const usageForCommand = (name: string) => COMMANDS.get(name) ?? null;
export const usageForMenu = (name: string) => MENUS.get(name) ?? COMMANDS.get(FEATURE_MENU[name] ?? '') ?? null;
const screenOf = (key: string, sep: ':' | '.') => { const s = tabOf(key, sep)?.screen; return s && DEFS.has(s) ? s : null; };
export const usageForCustomId = (customId: string) => find(IDS, customId) ?? screenOf(customId, ':');
/** 화면을 열거나 미리 보기만 하는 작업과 개발자 작업은 세지 않아요. */
export function usageForAction(action: string) {
    if (action.startsWith('dev.') || /\.(info|state|status|preview|data)$/.test(action)) return null;
    return find(ACTIONS, action) ?? screenOf(action, '.');
}

// ── 세기 ──
type Data = { days: Record<string, Record<string, number>> };
export const USAGE_KEEP_DAYS = 90;
const SAME_MS = 60_000, DAY = 86_400_000;
const store = guildStore<Data>('FEATURE_USAGE_FILE', 'data/feature-usage.json', () => ({ days: {} }));
const last = new Map<string, number>();

/** 기능을 한 번 썼다고 적어요. 셌으면 true예요. 여기서 나는 오류가 기능을 막지 않게 해요. */
export function countUse(guildId: string | null | undefined, feature: string | null, userId: string, at = Date.now()): boolean {
    if (!guildId || !feature || !DEFS.has(feature)) return false;
    try {
        const key = `${guildId}:${feature}:${userId}`, before = last.get(key);
        if (before !== undefined && at - before < SAME_MS) return false;
        if (last.size >= 5000) for (const [k, t] of last) if (at - t >= SAME_MS) last.delete(k);
        last.set(key, at);
        store.touch(guildId, g => {
            const day = kstParts(at).day;
            if (!g.days[day]) {
                const old = kstParts(at - USAGE_KEEP_DAYS * DAY).day;
                for (const k of Object.keys(g.days)) if (k <= old) delete g.days[k];
                g.days[day] = {};
            }
            g.days[day][feature] = (g.days[day][feature] || 0) + 1;
        });
        return true;
    } catch (e) { console.error('기능 사용 횟수 기록 실패:', (e as Error)?.message); return false; }
}

export interface UsageRow { id: string; label: string; bot: BotRole; page: string | null; count: number }
export const USAGE_PERIODS = [7, 30] as const;
/** 기간마다 많이 쓴 순서. 봇을 쓰는 모든 서버의 횟수를 더해요. canSee는 매니저용 기능을 이 사람에게 보여 줘도 되는지 알려 줘요. */
export function usageReport(canSee: (page: string) => boolean, now = Date.now()) {
    const guilds = store.ids().map(id => store.get(id).days);
    const rank = (days: number): UsageRow[] => {
        const sum: Record<string, number> = {};
        for (let n = 0; n < days; n++) { const day = kstParts(now - n * DAY).day; for (const g of guilds) for (const [k, v] of Object.entries(g[day] ?? {})) sum[k] = (sum[k] || 0) + v; }
        return Object.entries(sum).flatMap(([id, count]) => {
            const d = DEFS.get(id);
            if (!d || (d.level === 'manager' && !(d.page && canSee(d.page)))) return [];
            return [{ id, label: d.label, bot: d.bot, page: d.page ?? null, count }];
        }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));
    };
    return { periods: Object.fromEntries(USAGE_PERIODS.map(d => [d, rank(d)])) as Record<number, UsageRow[]> };
}

/** 개발자 설정 '봇 상태'에 보여 줄 봇별·서버별 사용 횟수 */
export function usageTotals(now = Date.now(), skip: string[] = []) {
    const zero = (): Record<BotRole, number> => ({ member: 0, manager: 0 }), today = zero(), week = zero(), guilds: Record<string, number> = {};
    for (const id of store.ids().filter(x => !skip.includes(x))) for (let n = 0; n < 7; n++) for (const [k, v] of Object.entries(store.get(id).days[kstParts(now - n * DAY).day] ?? {})) {
        const bot = DEFS.get(k)?.bot; if (!bot) continue;
        week[bot] += v; if (!n) { today[bot] += v; guilds[id] = (guilds[id] || 0) + v; }
    }
    return { today, week, guilds };
}

export function flushUsage() { store.flushIfDirty(); }
export function startFeatureUsage() {
    const t = setInterval(() => { try { flushUsage(); } catch { console.error('기능 사용 횟수 저장 실패'); } }, 30_000); t.unref();
}
