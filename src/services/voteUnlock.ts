import fs from 'node:fs';
import path from 'node:path';
import { BOT_NAMES, allGuilds, managerClient, memberClient, type BotRole } from '../bots';
import { cleanOnLeave } from '../utils/jsonStore';

// 한국 디스코드 리스트(koreanbots.dev)에서 추천하면 추가 기능을 열어 줘요. 봇마다 따로예요(다른 봇의 보상을 주는 것은 그 사이트 규칙에서 금지예요).
// - 한 사람이 추천하면 고른 서버 하나가 12시간 열려요. 여러 명이 하면 쌓이고, 최대 72시간이에요.
// - 처음에는 꺼져 있고 모든 기능이 열려 있어요. 봇마다 토큰(.env)을 넣은 뒤 개발자 설정에서 켜요.
// - 처음 켤 때 봇이 들어가 있던 서버는 '항상 열어 둘 서버'로 적어요. 개발자가 목록을 고칠 수 있어요.
// - 닫혀도 설정과 기록은 지우지 않아요. 기능만 멈춰요.
// - 추천을 한 번 쓴 기록(사용자 ID와 시각)은 다시 쓰지 못하게 하는 데만 쓰고, 13시간 뒤에 지워요.

export const HOUR = 3_600_000, VOTE_HOURS = 12, MAX_HOURS = 72;
const SITE = 'https://koreanbots.dev', TOKEN_ENV: Record<BotRole, string> = { member: 'KOREANBOTS_TOKEN_MEMBER', manager: 'KOREANBOTS_TOKEN_MANAGER' };
const CLIENT_ENV: Record<BotRole, string> = { member: 'DISCORD_CLIENT_ID', manager: 'MANAGER_CLIENT_ID' };
export const VOTE_ROLES: BotRole[] = ['member', 'manager'];
export type Perk = 'voice' | 'backup' | 'stats' | 'decor';
export const PERKS: Record<Perk, { bot: BotRole; label: string; desc: string; free: string }> = {
    voice: { bot: 'member', label: '고급 음성', desc: 'TTS가 더 자연스러운 Azure 목소리로 읽어요.', free: '닫혀 있을 때는 기본 목소리로 읽어요.' },
    backup: { bot: 'manager', label: '서버 백업', desc: '백업을 새로 만들고, 매일 자동으로 백업해요.', free: '이미 만든 백업을 보고 복원하는 것은 언제나 돼요.' },
    stats: { bot: 'manager', label: '서버 통계', desc: '채팅량, 가입과 퇴장, 붐비는 시간대를 봐요.', free: '닫혀 있어도 숫자는 계속 세어 둬요.' },
    decor: { bot: 'manager', label: '꾸미기 고급 기능', desc: '서버 템플릿과 역할·채널 전체 다시 만들기를 써요.', free: '이름, 색, 메시지 꾸미기와 되돌리기는 언제나 돼요.' },
};

interface BotState { on: boolean; /** 처음 켠 때. 있으면 서버 목록을 다시 저절로 적지 않아요 */ since?: number; always: string[]; /** 서버 → 열려 있는 끝 시각 */ until: Record<string, number>; /** 사용자 → 마지막으로 쓴 추천의 시각 */ used: Record<string, number> }
type Data = Record<BotRole, BotState>;
const file = () => path.resolve(process.env.VOTES_FILE || 'data/votes.json');
const empty = (): BotState => ({ on: false, always: [], until: {}, used: {} });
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
export function voteState(role: BotRole, guildId: string, now = Date.now()): VoteState {
    const s = load()[role], on = votingOn(role), always = s.always.includes(guildId), until = (s.until[guildId] ?? 0) > now ? s.until[guildId] : null;
    return { on, always, until, open: !on || always || !!until };
}
export const perkOpen = (perk: Perk, guildId: string, now = Date.now()) => voteState(PERKS[perk].bot, guildId, now).open;
export const lockedText = (perk: Perk) => `'${PERKS[perk].label}' 기능은 추천하면 ${VOTE_HOURS}시간 동안 열려요. ${PERKS[perk].free}`;

// ── 어떤 명령어와 대시보드 작업이 추가 기능인지 ──
const COMMAND_PERK: Record<string, [Perk, string[]?]> = { '서버백업': ['backup', ['만들기', '자동']], '서버통계': ['stats'], '꾸미기': ['decor', ['템플릿', '다시만들기']] };
export function perkForCommand(name: string, sub?: string | null, turnOff = false): Perk | null {
    const x = Object.prototype.hasOwnProperty.call(COMMAND_PERK, name) ? COMMAND_PERK[name] : undefined;
    return x && !turnOff && (!x[1] || (!!sub && x[1].includes(sub))) ? x[0] : null;
}
export function perkForAction(action: string, body: { auto?: unknown } = {}): Perk | null {
    if (action === 'backup.create' || (action === 'backup.auto' && body.auto !== false)) return 'backup';
    if (action === 'stats.info') return 'stats';
    if (action.startsWith('decor.template.') || action.startsWith('decor.rebuild.')) return 'decor';
    return null;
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
/** 추천을 확인하고 이 서버를 열어요. 추천 한 번은 서버 하나에만 써요. */
export async function claimVote(role: BotRole, guildId: string, userId: string, now = Date.now()): Promise<{ until: number; added: number }> {
    const st = voteState(role, guildId, now);
    if (!st.on) throw new Error('지금은 추천 없이 모든 기능을 쓸 수 있어요.');
    if (st.always) throw new Error('이 서버는 추천하지 않아도 항상 열려 있어요. 추천은 다른 서버에 써 주세요.');
    const at = await lastVote(role, userId);
    if (at === null) throw new Error(`아직 ${BOT_NAMES[role]} 추천이 보이지 않아요. 추천 페이지에서 추천한 뒤 다시 눌러 주세요.`);
    // 여기부터는 기다리는 일이 없어서, 버튼을 여러 번 빨리 눌러도 한 번만 쳐요.
    return change(d => {
        const s = d[role], used = s.used[userId];
        for (const [u, t] of Object.entries(s.used)) if (t < now - (VOTE_HOURS + 1) * HOUR) delete s.used[u];
        if (used !== undefined && used >= at) throw new Error(`이번 추천은 이미 썼어요. ${Math.max(1, Math.ceil((at + VOTE_HOURS * HOUR - now) / HOUR))}시간쯤 뒤에 다시 추천할 수 있어요.`);
        const from = Math.max(now, s.until[guildId] ?? 0), until = Math.min(now + MAX_HOURS * HOUR, from + VOTE_HOURS * HOUR);
        if (until - from < HOUR) throw new Error(`이미 ${MAX_HOURS}시간이 가득 찼어요. 추천은 쓰지 않았으니 시간이 줄어들면 다시 눌러 주세요.`);
        s.until[guildId] = until; s.used[userId] = at;
        return { until, added: until - from };
    });
}
/** 지난 기록을 지워요. */
export function pruneVotes(now = Date.now()) {
    const d = load(), old = VOTE_ROLES.some(r => Object.values(d[r].used).some(t => t < now - (VOTE_HOURS + 1) * HOUR) || Object.values(d[r].until).some(t => t < now));
    if (old) change(x => { for (const r of VOTE_ROLES) { for (const [u, t] of Object.entries(x[r].used)) if (t < now - (VOTE_HOURS + 1) * HOUR) delete x[r].used[u]; for (const [g, t] of Object.entries(x[r].until)) if (t < now) delete x[r].until[g]; } });
}

// ── 개발자 설정 ──
export function voteAdmin() {
    const guilds = allGuilds(), d = load();
    return VOTE_ROLES.map(role => ({
        role, name: BOT_NAMES[role], on: d[role].on, token: !!token(role), env: TOKEN_ENV[role], since: d[role].since ?? null, open: Object.keys(d[role].until).filter(g => d[role].until[g] > Date.now()).length,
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
export function startVotes() {
    setTimeout(() => { void sendCounts(); }, 60_000).unref();
    setInterval(() => { void sendCounts(); }, 6 * HOUR).unref();
    setInterval(() => { try { pruneVotes(); } catch (e) { console.error('[추천] 지난 기록을 지우지 못했어요:', (e as Error)?.message); } }, HOUR).unref();
}

cleanOnLeave(id => {
    const d = load(); if (!VOTE_ROLES.some(r => d[r].always.includes(id) || id in d[r].until)) return false;
    change(x => { for (const r of VOTE_ROLES) { x[r].always = x[r].always.filter(g => g !== id); delete x[r].until[id]; } }); return true;
});
