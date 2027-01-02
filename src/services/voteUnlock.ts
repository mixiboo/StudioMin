import fs from 'node:fs';
import path from 'node:path';
import { BOT_NAMES, allGuilds, managerClient, memberClient, type BotRole } from '../bots';
import { cleanOnLeave } from '../utils/jsonStore';
import { BASIC_COUNT, isBasicVoice, isPaidEffect, personal, presets } from './ttsSettings';

// 한국 디스코드 리스트(koreanbots.dev)에서 추천하면 추가 기능을 열어 줘요. 봇마다 따로예요(다른 봇의 보상을 주는 것은 그 사이트 규칙에서 금지예요).
// - 추천한 계정에만 12시간 열려요. 그 사람은 두 봇이 있는 어느 서버에서든 쓸 수 있어요(1-1 사용자 결정, 그 전에는 서버마다 열렸어요).
// - 자동 백업이나 주간 보고서처럼 저절로 도는 일은 켤 때만 확인하고, 켠 뒤에는 계속 돌아요.
// - 처음에는 꺼져 있고 모든 기능이 열려 있어요. 봇마다 토큰(.env)을 넣은 뒤 개발자 설정에서 켜요.
// - 처음 켤 때 봇이 들어가 있던 서버는 '항상 열어 둘 서버'로 적어요. 개발자가 목록을 고칠 수 있어요.
// - 닫혀도 설정과 기록은 지우지 않아요. 기능만 멈춰요.
// - 추천을 한 번 쓴 기록(사용자 ID와 시각)은 다시 쓰지 못하게 하는 데만 쓰고, 13시간 뒤에 지워요.

export const HOUR = 3_600_000, VOTE_HOURS = 12;
const SITE = 'https://koreanbots.dev', TOKEN_ENV: Record<BotRole, string> = { member: 'KOREANBOTS_TOKEN_MEMBER', manager: 'KOREANBOTS_TOKEN_MANAGER' };
const CLIENT_ENV: Record<BotRole, string> = { member: 'DISCORD_CLIENT_ID', manager: 'MANAGER_CLIENT_ID' };
export const VOTE_ROLES: BotRole[] = ['member', 'manager'];
export type Perk = 'voice' | 'card' | 'play' | 'backup' | 'decor' | 'stats' | 'weekly' | 'emoji';
/** 닫혔을 때 화면 위에 띄우는 안내는 admin.html VOTE_NOTE에 있어요. */
export const PERKS: Record<Perk, { bot: BotRole; label: string; desc: string; free: string }> = {
    voice: { bot: 'member', label: '특별한 목소리와 효과', desc: '예쁜, 멋진, 웃긴, 변신, 로봇, Azure 목소리로 읽고, 내 목소리에 소리 효과를 넣어요.', free: `여성·남성 기본 목소리 ${BASIC_COUNT}가지와 속도, 피치, 변조는 언제나 쓸 수 있어요.` },
    card: { bot: 'member', label: '프로필 카드', desc: '레벨, 뱃지, 펫을 담은 카드를 보여 주고 꾸며요.', free: '산 배경과 적어 둔 한마디는 그대로 남아요.' },
    play: { bot: 'member', label: '놀이', desc: '미니게임, 서버 퀴즈, 펫 키우기·대결·모험·집, 길드를 해요.', free: '출석, 포인트, 상점, 레벨은 언제나 돼요.' },
    backup: { bot: 'manager', label: '서버 백업', desc: '백업을 새로 만들고, 매일 자동으로 백업해요.', free: '이미 만든 백업을 보고 복원하는 것은 언제나 되고, 켜 둔 자동 백업도 계속해요.' },
    decor: { bot: 'manager', label: '서버 꾸미기', desc: '채널과 역할 이름, 규칙·공지 메시지, 서버 템플릿으로 꾸며요.', free: '되돌리기와 진행 상황 보기는 언제나 돼요.' },
    stats: { bot: 'manager', label: '서버 통계', desc: '채팅량, 가입과 퇴장, 붐비는 시간대를 봐요.', free: '닫혀 있어도 숫자는 계속 세어 둬요.' },
    weekly: { bot: 'manager', label: '주간 보고서', desc: '서버 소식을 매주나 매일 정리해서 관리진 채널이나 DM으로 보내요.', free: '켜 둔 보고서는 닫혀 있어도 계속 보내요.' },
    emoji: { bot: 'manager', label: '이모지 묶음', desc: '준비된 이모지와 스티커를 서버에 한 번에 올려요.', free: '이미 올린 이모지와 스티커는 그대로 남아요.' },
};

interface BotState { on: boolean; /** 처음 켠 때. 있으면 서버 목록을 다시 저절로 적지 않아요 */ since?: number; always: string[]; /** 서버 → 끝 시각. 예전에 서버마다 열린 시간이고, 새로 늘어나지 않고 끝나면 지워요 */ until: Record<string, number>; /** 사용자 → 열려 있는 끝 시각 */ people: Record<string, number>; /** 사용자 → 마지막으로 쓴 추천의 시각 */ used: Record<string, number> }
type Data = Record<BotRole, BotState>;
const file = () => path.resolve(process.env.VOTES_FILE || 'data/votes.json');
const empty = (): BotState => ({ on: false, always: [], until: {}, people: {}, used: {} });
let data: Data | undefined;
function load(): Data {
    if (data) return data;
    const f = file();
    if (!fs.existsSync(f)) return data = { member: empty(), manager: empty() };
    const x = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!x || typeof x.member !== 'object' || typeof x.manager !== 'object') throw new Error('추천 기록 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
    return data = { member: { ...empty(), ...x.member }, manager: { ...empty(), ...x.manager } };
}
function change<T>(fn: (d: Data) => T): T {
    const old = structuredClone(load());
    try {
        const r = fn(data!), f = file();
        fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(data)); fs.renameSync(f + '.tmp', f);
        return r;
    } catch (e) { data = old; throw e; }
}

const token = (role: BotRole) => process.env[TOKEN_ENV[role]]?.trim() || '';
const botId = (role: BotRole) => process.env[CLIENT_ENV[role]]?.trim() || '';
/** 추천을 받고 있나요? 토큰이 빠지면 확인할 방법이 없으니 모두 열어 둬요. */
export const votingOn = (role: BotRole) => load()[role].on && !!token(role) && !!botId(role);
export const voteUrl = (role: BotRole) => `${SITE}/bots/${botId(role)}/vote`;
export const publicVotes = () => ({ member: votingOn('member'), manager: votingOn('manager') });

export interface VoteState { on: boolean; open: boolean; always: boolean; until: number | null }
/** 이 서버에서 이 사람에게 열려 있나요? */
export function voteState(role: BotRole, guildId: string, userId: string, now = Date.now()): VoteState {
    const s = load()[role], on = votingOn(role), always = s.always.includes(guildId), end = Math.max(s.people[userId] ?? 0, s.until[guildId] ?? 0), until = end > now ? end : null;
    return { on, always, until, open: !on || always || !!until };
}
export const perkOpen = (perk: Perk, guildId: string, userId: string, now = Date.now()) => voteState(PERKS[perk].bot, guildId, userId, now).open;
/** 추천해야 쓰는 목소리나 효과로 바꾸려는 건가요? 이미 골라 둔 값을 그대로 다시 저장하는 것은 막지 않아요. */
export function voicePerk(guildId: string, userId: string, want: { preset?: unknown; shuffle?: unknown; effect?: unknown }): Perk | null {
    const now = personal(guildId, userId), x = want.preset === now.preset ? undefined : presets.find(p => p.id === want.preset);
    return (x && !isBasicVoice(x)) || (want.shuffle === 'funny' && now.shuffle !== 'funny') || (isPaidEffect(want.effect) && want.effect !== now.effect) ? 'voice' : null;
}
export const lockedText = (perk: Perk) => `'${PERKS[perk].label}' 기능은 추천한 사람에게 ${VOTE_HOURS}시간 동안 열려요. ${PERKS[perk].free}`;

// ── 어떤 명령어와 대시보드 작업이 추가 기능인지 ──
// 끄기, 되돌리기, 지우기, 이미 시작한 게임을 마치는 것은 잠그지 않아요.
const COMMAND_PERK: Record<string, (sub: string) => Perk | null> = {
    '프로필': () => 'card',
    '게임': s => ['그만', '전적'].includes(s) ? null : 'play',
    '퀴즈': s => s === '출제' ? 'play' : null,
    '펫': s => ['설정', '보내주기'].includes(s) ? null : 'play',
    '펫관리': s => s === '설정' ? null : 'play',
    '서버백업': s => ['만들기', '자동'].includes(s) ? 'backup' : null,
    '서버통계': () => 'stats',
    '운영': s => s === '주간보고' ? 'weekly' : null,
    '꾸미기': s => s === '이모지묶음' ? 'emoji' : ['되돌리기', '진행상황', '다시시도'].includes(s) ? null : 'decor',
};
export function perkForCommand(name: string, sub?: string | null, turnOff = false): Perk | null {
    return !turnOff && Object.prototype.hasOwnProperty.call(COMMAND_PERK, name) ? COMMAND_PERK[name](sub ?? '') : null;
}
/** 예전에 올린 패널이나 카드의 버튼도 닫혀 있으면 막아요. 'pet:dv…'는 개발자용이라 빼요. */
export function perkForCustomId(id: string): Perk | null {
    if (/^play:(card|featured)(:|$)/.test(id)) return 'card';
    if (/^play:p:profile:/.test(id)) return 'card';
    if (/^fun:p:games:(?!stop|board)/.test(id)) return 'play'; // 참여 패널에서 놀이 시작하기
    return /^play:(feed|petplay)(:|$)/.test(id) || (id.startsWith('pet:') && !/^pet:dv/.test(id)) ? 'play' : null;
}
const FREE_ACTIONS = new Set(['play.me.release', 'pet.me.house.erase', 'pet.me.adv.dm', 'pet.me.club.leave', 'pet.house.erase', 'pet.settings', 'decor.undo', 'decor.status', 'decor.retry', 'decor.presets.delete']);
export function perkForAction(action: string, body: { auto?: unknown; v?: unknown; enabled?: unknown } = {}): Perk | null {
    if (action === 'stats.info') return 'stats';
    // 화면을 그리려고 불러오는 것(.info)은 막지 않아요. 화면 위에 추천 안내가 떠요.
    if (action.endsWith('.info') || FREE_ACTIONS.has(action)) return null;
    if (action === 'backup.create' || (action === 'backup.auto' && body.auto !== false)) return 'backup';
    if (['play.me.bg', 'play.me.bio', 'play.me.featured'].includes(action)) return 'card';
    if (/^play\.me\.(adopt|feed|play|rename)$/.test(action) || action.startsWith('pet.') || action === 'fun.game.start' || action === 'fun.quiz.start') return 'play';
    if (action === 'weekly.now' || (action === 'weekly.save' && ((body.v as { enabled?: unknown } | undefined)?.enabled ?? body.enabled) !== false)) return 'weekly';
    if (action.startsWith('decor.pack.')) return 'emoji';
    return action.startsWith('decor.') ? 'decor' : null;
}

// ── 추천 확인 ──
const LINE = '추천 사이트에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.';
async function lastVote(role: BotRole, userId: string): Promise<number | null> {
    let r: Response;
    try { r = await fetch(`${SITE}/api/v2/bots/${botId(role)}/vote?userID=${encodeURIComponent(userId)}`, { headers: { Authorization: token(role) }, signal: AbortSignal.timeout(8_000) }); }
    catch (e) { console.error('[추천] 확인 실패:', (e as Error)?.message); throw new Error(LINE); }
    const body = await r.json().catch(() => null) as { data?: { voted?: unknown; lastVote?: unknown } } | null;
    if (!r.ok || typeof body?.data?.voted !== 'boolean') { console.error('[추천] 확인 실패: 응답', r.status); throw new Error(LINE); }
    return body.data.voted ? Number(body.data.lastVote) || 0 : null;
}
/** 추천을 확인하고 이 계정에 열어 줘요. 추천 한 번으로 한 번만 열 수 있어요. */
export async function claimVote(role: BotRole, userId: string, now = Date.now()): Promise<{ until: number }> {
    if (!votingOn(role)) throw new Error('지금은 추천 없이 모든 기능을 쓸 수 있어요.');
    const at = await lastVote(role, userId);
    if (at === null) throw new Error(`아직 ${BOT_NAMES[role]} 추천이 보이지 않아요. 추천 페이지에서 추천한 뒤 다시 눌러 주세요.`);
    // 여기부터는 기다리는 일이 없어서, 버튼을 여러 번 빨리 눌러도 한 번만 쳐요.
    return change(d => {
        const s = d[role], used = s.used[userId];
        for (const [u, t] of Object.entries(s.used)) if (t < now - (VOTE_HOURS + 1) * HOUR) delete s.used[u];
        if (used !== undefined && used >= at) throw new Error(`이번 추천은 이미 썼어요. ${Math.max(1, Math.ceil((at + VOTE_HOURS * HOUR - now) / HOUR))}시간쯤 뒤에 다시 추천할 수 있어요.`);
        const until = now + VOTE_HOURS * HOUR;
        s.people[userId] = until; s.used[userId] = at;
        return { until };
    });
}
/** 지난 기록을 지워요. */
export function pruneVotes(now = Date.now()) {
    const d = load(), old = VOTE_ROLES.some(r => Object.values(d[r].used).some(t => t < now - (VOTE_HOURS + 1) * HOUR) || [d[r].until, d[r].people].some(m => Object.values(m).some(t => t < now)));
    if (old) change(x => { for (const r of VOTE_ROLES) { for (const [u, t] of Object.entries(x[r].used)) if (t < now - (VOTE_HOURS + 1) * HOUR) delete x[r].used[u]; for (const m of [x[r].until, x[r].people]) for (const [k, t] of Object.entries(m)) if (t < now) delete m[k]; } });
}

// ── 개발자 설정 ──
export function voteAdmin() {
    const guilds = allGuilds(), d = load();
    return VOTE_ROLES.map(role => ({
        role, name: BOT_NAMES[role], on: d[role].on, token: !!token(role), env: TOKEN_ENV[role], since: d[role].since ?? null, open: Object.values(d[role].people).filter(t => t > Date.now()).length,
        always: d[role].always.map(id => ({ id, name: guilds.find(g => g.id === id)?.name ?? '봇이 없는 서버' })), others: guilds.filter(g => !d[role].always.includes(g.id)).map(g => ({ id: g.id, name: g.name })),
    }));
}
const roleOf = (v: unknown): BotRole => { if (v !== 'member' && v !== 'manager') throw new Error('봇을 다시 골라 주세요.'); return v; };
export async function setVoting(roleIn: unknown, on: unknown, userId: string) {
    const role = roleOf(roleIn); if (typeof on !== 'boolean') throw new Error('켜기 값을 확인해 주세요.');
    if (on) {
        if (!token(role) || !botId(role)) throw new Error(`${BOT_NAMES[role]}의 추천 사이트 토큰이 없어요. 서버 .env에 ${TOKEN_ENV[role]}을 넣어 주세요.`);
        // 토큰이 틀리면 아무도 열 수 없으니, 켜기 전에 한 번 물어봐요.
        await lastVote(role, userId).catch(() => { throw new Error('추천 사이트에 물어보지 못해서 켜지 않았어요. 토큰이 맞는지, 봇 등록이 승인됐는지 확인해 주세요.'); });
    }
    change(d => { const s = d[role]; if (on && !s.since) { s.always = [...new Set([...s.always, ...allGuilds().map(g => g.id)])]; s.since = Date.now(); } s.on = on; });
}
export function setAlways(roleIn: unknown, guildId: unknown, on: unknown) {
    const role = roleOf(roleIn), id = String(guildId ?? ''); if (!/^\d{5,25}$/.test(id)) throw new Error('서버를 다시 골라 주세요.');
    change(d => { d[role].always = on === true ? [...new Set([...d[role].always, id])] : d[role].always.filter(x => x !== id); });
}

/** 추천 사이트에 서버 수를 알려요. 48시간 안에 한 번은 보내야 사이트에 온라인으로 보여요. */
export async function sendCounts() {
    for (const role of VOTE_ROLES) {
        const c = role === 'manager' ? managerClient() : memberClient();
        if (!token(role) || !botId(role) || !c?.isReady()) continue;
        try {
            const r = await fetch(`${SITE}/api/v2/bots/${botId(role)}/stats`, { method: 'POST', headers: { Authorization: token(role), 'Content-Type': 'application/json' }, body: JSON.stringify({ servers: c.guilds.cache.size }), signal: AbortSignal.timeout(8_000) });
            if (!r.ok) console.error(`[추천] ${BOT_NAMES[role]} 서버 수를 보내지 못했어요: 응답 ${r.status}`);
        } catch (e) { console.error(`[추천] ${BOT_NAMES[role]} 서버 수를 보내지 못했어요:`, (e as Error)?.message); }
    }
}
// 민쭌봇은 토큰이 들어오면 처음 한 번 저절로 켜요(12-30 사용자 결정). 개발자 설정에서 끄면 다시 켜지지 않아요.
// 만준봇은 등록이 승인된 뒤 개발자 설정에서 직접 켜요. 그 전에는 곧 바뀐다는 안내만 보여 줘요.
export async function autoStart() {
    if (load().member.since || load().member.on || !token('member') || !botId('member') || !memberClient()?.isReady()) return;
    try { await setVoting('member', true, botId('member')); console.log(`[추천] ${BOT_NAMES.member} 추천 기능을 켰어요.`); }
    catch (e) { console.error('[추천] 저절로 켜지 못했어요. 나중에 다시 해 볼게요:', (e as Error)?.message); }
}
export function startVotes() {
    const go = () => { void autoStart(); void sendCounts(); };
    setTimeout(go, 60_000).unref();
    setInterval(go, 6 * HOUR).unref();
    setInterval(() => { try { pruneVotes(); } catch (e) { console.error('[추천] 지난 기록을 지우지 못했어요:', (e as Error)?.message); } }, HOUR).unref();
}

cleanOnLeave(id => {
    const d = load(); if (!VOTE_ROLES.some(r => d[r].always.includes(id) || id in d[r].until)) return false;
    change(x => { for (const r of VOTE_ROLES) { x[r].always = x[r].always.filter(g => g !== id); delete x[r].until[id]; } }); return true;
});
