"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.lockedText = exports.perkOpen = exports.publicVotes = exports.voteUrl = exports.votingOn = exports.PERKS = exports.VOTE_ROLES = exports.VOTE_HOURS = exports.HOUR = void 0;
exports.voteState = voteState;
exports.voicePerk = voicePerk;
exports.perkForCommand = perkForCommand;
exports.perkForCustomId = perkForCustomId;
exports.perkForAction = perkForAction;
exports.claimVote = claimVote;
exports.pruneVotes = pruneVotes;
exports.voteAdmin = voteAdmin;
exports.setVoting = setVoting;
exports.setAlways = setAlways;
exports.sendCounts = sendCounts;
exports.autoStart = autoStart;
exports.startVotes = startVotes;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const bots_1 = require("../bots");
const jsonStore_1 = require("../utils/jsonStore");
const ttsSettings_1 = require("./ttsSettings");
exports.HOUR = 3600000, exports.VOTE_HOURS = 12;
const SITE = 'https://koreanbots.dev', TOKEN_ENV = { member: 'KOREANBOTS_TOKEN_MEMBER', manager: 'KOREANBOTS_TOKEN_MANAGER' };
const CLIENT_ENV = { member: 'DISCORD_CLIENT_ID', manager: 'MANAGER_CLIENT_ID' };
exports.VOTE_ROLES = ['member', 'manager'];
exports.PERKS = {
    voice: { bot: 'member', label: '특별한 목소리와 효과', desc: '예쁜, 멋진, 웃긴, 변신, 로봇, Azure 목소리로 읽고, 내 목소리에 소리 효과를 넣어요.', free: `여성·남성 기본 목소리 ${ttsSettings_1.BASIC_COUNT}가지와 속도, 피치, 변조는 언제나 쓸 수 있어요.` },
    card: { bot: 'member', label: '프로필 카드', desc: '레벨, 뱃지, 펫을 담은 카드를 보여 주고 꾸며요.', free: '산 배경과 적어 둔 한마디는 그대로 남아요.' },
    play: { bot: 'member', label: '놀이', desc: '미니게임, 서버 퀴즈, 펫 키우기·대결·모험·집, 길드를 해요.', free: '출석, 포인트, 상점, 레벨은 언제나 돼요.' },
    backup: { bot: 'manager', label: '서버 백업', desc: '백업을 새로 만들고, 매일 자동으로 백업해요.', free: '이미 만든 백업을 보고 복원하는 것은 언제나 되고, 켜 둔 자동 백업도 계속해요.' },
    decor: { bot: 'manager', label: '서버 꾸미기', desc: '채널과 역할 이름, 규칙·공지 메시지, 서버 템플릿으로 꾸며요.', free: '되돌리기와 진행 상황 보기는 언제나 돼요.' },
    stats: { bot: 'manager', label: '서버 통계', desc: '채팅량, 가입과 퇴장, 붐비는 시간대를 봐요.', free: '닫혀 있어도 숫자는 계속 세어 둬요.' },
    weekly: { bot: 'manager', label: '주간 보고서', desc: '서버 소식을 매주나 매일 정리해서 관리진 채널이나 DM으로 보내요.', free: '켜 둔 보고서는 닫혀 있어도 계속 보내요.' },
    emoji: { bot: 'manager', label: '이모지 묶음', desc: '준비된 이모지와 스티커를 서버에 한 번에 올려요.', free: '이미 올린 이모지와 스티커는 그대로 남아요.' },
};
const file = () => node_path_1.default.resolve(process.env.VOTES_FILE || 'data/votes.json');
const empty = () => ({ on: false, always: [], until: {}, people: {}, used: {} });
let data;
function load() {
    if (data)
        return data;
    const f = file();
    if (!node_fs_1.default.existsSync(f))
        return data = { member: empty(), manager: empty() };
    const x = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
    if (!x || typeof x.member !== 'object' || typeof x.manager !== 'object')
        throw new Error('추천 기록 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
    return data = { member: { ...empty(), ...x.member }, manager: { ...empty(), ...x.manager } };
}
function change(fn) {
    const old = structuredClone(load());
    try {
        const r = fn(data), f = file();
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
        node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(data));
        node_fs_1.default.renameSync(f + '.tmp', f);
        return r;
    }
    catch (e) {
        data = old;
        throw e;
    }
}
const token = (role) => process.env[TOKEN_ENV[role]]?.trim() || '';
const botId = (role) => process.env[CLIENT_ENV[role]]?.trim() || '';
const votingOn = (role) => load()[role].on && !!token(role) && !!botId(role);
exports.votingOn = votingOn;
const voteUrl = (role) => `${SITE}/bots/${botId(role)}/vote`;
exports.voteUrl = voteUrl;
const publicVotes = () => ({ member: (0, exports.votingOn)('member'), manager: (0, exports.votingOn)('manager') });
exports.publicVotes = publicVotes;
function voteState(role, guildId, userId, now = Date.now()) {
    const s = load()[role], on = (0, exports.votingOn)(role), always = s.always.includes(guildId), end = Math.max(s.people[userId] ?? 0, s.until[guildId] ?? 0), until = end > now ? end : null;
    return { on, always, until, open: !on || always || !!until };
}
const perkOpen = (perk, guildId, userId, now = Date.now()) => voteState(exports.PERKS[perk].bot, guildId, userId, now).open;
exports.perkOpen = perkOpen;
function voicePerk(guildId, userId, want) {
    const now = (0, ttsSettings_1.personal)(guildId, userId), x = want.preset === now.preset ? undefined : ttsSettings_1.presets.find(p => p.id === want.preset);
    return (x && !(0, ttsSettings_1.isBasicVoice)(x)) || (want.shuffle === 'funny' && now.shuffle !== 'funny') || ((0, ttsSettings_1.isPaidEffect)(want.effect) && want.effect !== now.effect) ? 'voice' : null;
}
const lockedText = (perk) => `'${exports.PERKS[perk].label}' 기능은 추천한 사람에게 ${exports.VOTE_HOURS}시간 동안 열려요. ${exports.PERKS[perk].free}`;
exports.lockedText = lockedText;
const COMMAND_PERK = {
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
function perkForCommand(name, sub, turnOff = false) {
    return !turnOff && Object.prototype.hasOwnProperty.call(COMMAND_PERK, name) ? COMMAND_PERK[name](sub ?? '') : null;
}
function perkForCustomId(id) {
    if (/^play:(card|featured)(:|$)/.test(id))
        return 'card';
    if (/^play:p:profile:/.test(id))
        return 'card';
    if (/^fun:p:games:(?!stop|board)/.test(id))
        return 'play';
    return /^play:(feed|petplay)(:|$)/.test(id) || (id.startsWith('pet:') && !/^pet:dv/.test(id)) ? 'play' : null;
}
const FREE_ACTIONS = new Set(['play.me.release', 'pet.me.house.erase', 'pet.me.adv.dm', 'pet.me.club.leave', 'pet.house.erase', 'pet.settings', 'decor.undo', 'decor.status', 'decor.retry', 'decor.presets.delete']);
function perkForAction(action, body = {}) {
    if (action === 'stats.info')
        return 'stats';
    if (action.endsWith('.info') || FREE_ACTIONS.has(action))
        return null;
    if (action === 'backup.create' || (action === 'backup.auto' && body.auto !== false))
        return 'backup';
    if (['play.me.bg', 'play.me.bio', 'play.me.featured'].includes(action))
        return 'card';
    if (/^play\.me\.(adopt|feed|play|rename)$/.test(action) || action.startsWith('pet.') || action === 'fun.game.start' || action === 'fun.quiz.start')
        return 'play';
    if (action === 'weekly.now' || (action === 'weekly.save' && (body.v?.enabled ?? body.enabled) !== false))
        return 'weekly';
    if (action.startsWith('decor.pack.'))
        return 'emoji';
    return action.startsWith('decor.') ? 'decor' : null;
}
const LINE = '추천 사이트에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.';
async function lastVote(role, userId) {
    let r;
    try {
        r = await fetch(`${SITE}/api/v2/bots/${botId(role)}/vote?userID=${encodeURIComponent(userId)}`, { headers: { Authorization: token(role) }, signal: AbortSignal.timeout(8000) });
    }
    catch (e) {
        console.error('[추천] 확인 실패:', e?.message);
        throw new Error(LINE);
    }
    const body = await r.json().catch(() => null);
    if (!r.ok || typeof body?.data?.voted !== 'boolean') {
        console.error('[추천] 확인 실패: 응답', r.status);
        throw new Error(LINE);
    }
    return body.data.voted ? Number(body.data.lastVote) || 0 : null;
}
async function claimVote(role, userId, now = Date.now()) {
    if (!(0, exports.votingOn)(role))
        throw new Error('지금은 추천 없이 모든 기능을 쓸 수 있어요.');
    const at = await lastVote(role, userId);
    if (at === null)
        throw new Error(`아직 ${bots_1.BOT_NAMES[role]} 추천이 보이지 않아요. 추천 페이지에서 추천한 뒤 다시 눌러 주세요.`);
    return change(d => {
        const s = d[role], used = s.used[userId];
        for (const [u, t] of Object.entries(s.used))
            if (t < now - (exports.VOTE_HOURS + 1) * exports.HOUR)
                delete s.used[u];
        if (used !== undefined && used >= at)
            throw new Error(`이번 추천은 이미 썼어요. ${Math.max(1, Math.ceil((at + exports.VOTE_HOURS * exports.HOUR - now) / exports.HOUR))}시간쯤 뒤에 다시 추천할 수 있어요.`);
        const until = now + exports.VOTE_HOURS * exports.HOUR;
        s.people[userId] = until;
        s.used[userId] = at;
        return { until };
    });
}
function pruneVotes(now = Date.now()) {
    const d = load(), old = exports.VOTE_ROLES.some(r => Object.values(d[r].used).some(t => t < now - (exports.VOTE_HOURS + 1) * exports.HOUR) || [d[r].until, d[r].people].some(m => Object.values(m).some(t => t < now)));
    if (old)
        change(x => { for (const r of exports.VOTE_ROLES) {
            for (const [u, t] of Object.entries(x[r].used))
                if (t < now - (exports.VOTE_HOURS + 1) * exports.HOUR)
                    delete x[r].used[u];
            for (const m of [x[r].until, x[r].people])
                for (const [k, t] of Object.entries(m))
                    if (t < now)
                        delete m[k];
        } });
}
function voteAdmin() {
    const guilds = (0, bots_1.allGuilds)(), d = load();
    return exports.VOTE_ROLES.map(role => ({
        role, name: bots_1.BOT_NAMES[role], on: d[role].on, token: !!token(role), env: TOKEN_ENV[role], since: d[role].since ?? null, open: Object.values(d[role].people).filter(t => t > Date.now()).length,
        always: d[role].always.map(id => ({ id, name: guilds.find(g => g.id === id)?.name ?? '봇이 없는 서버' })), others: guilds.filter(g => !d[role].always.includes(g.id)).map(g => ({ id: g.id, name: g.name })),
    }));
}
const roleOf = (v) => { if (v !== 'member' && v !== 'manager')
    throw new Error('봇을 다시 골라 주세요.'); return v; };
async function setVoting(roleIn, on, userId) {
    const role = roleOf(roleIn);
    if (typeof on !== 'boolean')
        throw new Error('켜기 값을 확인해 주세요.');
    if (on) {
        if (!token(role) || !botId(role))
            throw new Error(`${bots_1.BOT_NAMES[role]}의 추천 사이트 토큰이 없어요. 서버 .env에 ${TOKEN_ENV[role]}을 넣어 주세요.`);
        await lastVote(role, userId).catch(() => { throw new Error('추천 사이트에 물어보지 못해서 켜지 않았어요. 토큰이 맞는지, 봇 등록이 승인됐는지 확인해 주세요.'); });
    }
    change(d => { const s = d[role]; if (on && !s.since) {
        s.always = [...new Set([...s.always, ...(0, bots_1.allGuilds)().map(g => g.id)])];
        s.since = Date.now();
    } s.on = on; });
}
function setAlways(roleIn, guildId, on) {
    const role = roleOf(roleIn), id = String(guildId ?? '');
    if (!/^\d{5,25}$/.test(id))
        throw new Error('서버를 다시 골라 주세요.');
    change(d => { d[role].always = on === true ? [...new Set([...d[role].always, id])] : d[role].always.filter(x => x !== id); });
}
async function sendCounts() {
    for (const role of exports.VOTE_ROLES) {
        const c = role === 'manager' ? (0, bots_1.managerClient)() : (0, bots_1.memberClient)();
        if (!token(role) || !botId(role) || !c?.isReady())
            continue;
        try {
            const r = await fetch(`${SITE}/api/v2/bots/${botId(role)}/stats`, { method: 'POST', headers: { Authorization: token(role), 'Content-Type': 'application/json' }, body: JSON.stringify({ servers: c.guilds.cache.size }), signal: AbortSignal.timeout(8000) });
            if (!r.ok)
                console.error(`[추천] ${bots_1.BOT_NAMES[role]} 서버 수를 보내지 못했어요: 응답 ${r.status}`);
        }
        catch (e) {
            console.error(`[추천] ${bots_1.BOT_NAMES[role]} 서버 수를 보내지 못했어요:`, e?.message);
        }
    }
}
async function autoStart() {
    if (load().member.since || load().member.on || !token('member') || !botId('member') || !(0, bots_1.memberClient)()?.isReady())
        return;
    try {
        await setVoting('member', true, botId('member'));
        console.log(`[추천] ${bots_1.BOT_NAMES.member} 추천 기능을 켰어요.`);
    }
    catch (e) {
        console.error('[추천] 저절로 켜지 못했어요. 나중에 다시 해 볼게요:', e?.message);
    }
}
function startVotes() {
    const go = () => { void autoStart(); void sendCounts(); };
    setTimeout(go, 60000).unref();
    setInterval(go, 6 * exports.HOUR).unref();
    setInterval(() => { try {
        pruneVotes();
    }
    catch (e) {
        console.error('[추천] 지난 기록을 지우지 못했어요:', e?.message);
    } }, exports.HOUR).unref();
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const d = load();
    if (!exports.VOTE_ROLES.some(r => d[r].always.includes(id) || id in d[r].until))
        return false;
    change(x => { for (const r of exports.VOTE_ROLES) {
        x[r].always = x[r].always.filter(g => g !== id);
        delete x[r].until[id];
    } });
    return true;
});
