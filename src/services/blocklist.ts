import fs from 'node:fs';
import path from 'node:path';
import type { Client, Guild, Interaction } from 'discord.js';
import { SUPPORT_URL } from '../utils/credits';

// 봇을 악용하는 사람과 서버를 막아요(이용약관 제6조). 개발자만 정할 수 있어요.
// - 사람: 두 봇의 명령어·버튼·저절로 기록되는 기능과 대시보드를 모든 서버에서 쓸 수 없어요.
//   서버에 들어가거나 도움을 청하는 버튼(입장 인증, 문의 티켓)과 내 정보 지우기, 약관, 이의 제기, 개발자 문의는 그대로 돼요.
// - 서버: 두 봇이 그 서버에서 나가고, 다시 초대해도 바로 나가요.

export interface Blocked { reason: string; at: number; name: string }
export type BlockKind = 'users' | 'guilds';
type Data = Record<BlockKind, Record<string, Blocked>>;

const file = () => path.resolve(process.env.BLOCKLIST_FILE || 'data/blocklist.json');
let data: Data | undefined;
function load(): Data {
    if (data) return data;
    const f = file();
    if (fs.existsSync(f)) {
        try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return data = { users: d.users ?? {}, guilds: d.guilds ?? {} }; }
        catch (e) {
            console.error('[이용 제한] 저장 파일을 읽지 못했어요. 옆에 남겨 두고 새로 시작해요:', (e as Error)?.message);
            try { fs.renameSync(f, `${f}.broken-${Date.now()}`); } catch { /* 옮기지 못하면 다음 저장 때 덮어써요 */ }
        }
    }
    return data = { users: {}, guilds: {} };
}
function save(next: Data) {
    const f = file(); fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(next), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); data = next;
}
export function resetBlocklist() { data = undefined; }

const has = (kind: BlockKind, id: string) => Object.prototype.hasOwnProperty.call(load()[kind], id);
export const userBlock = (id: string): Blocked | null => has('users', id) ? load().users[id] : null;
export const guildBlock = (id: string): Blocked | null => has('guilds', id) ? load().guilds[id] : null;
export const blockedList = () => { const d = load(), rows = (k: BlockKind) => Object.entries(d[k]).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.at - a.at); return { users: rows('users'), guilds: rows('guilds') }; };

const ids = (env?: string) => (env || '').split(/[\s,]+/).filter(Boolean);
export function block(kind: BlockKind, id: unknown, reason: unknown, name: string, now = Date.now()) {
    const key = String(id ?? '').trim(), why = typeof reason === 'string' ? reason.trim() : '';
    if (!/^\d{5,25}$/.test(key)) throw new Error('ID를 확인해 주세요. 숫자로만 되어 있어요.');
    if (!why || why.length > 200) throw new Error('사유를 1~200자로 적어 주세요. 막힌 사람에게도 보여요.');
    if (kind === 'users' && [...ids(process.env.DASHBOARD_DEVELOPER_IDS), ...ids(process.env.DASHBOARD_ADMIN_IDS)].includes(key)) throw new Error('개발자 계정은 막을 수 없어요.');
    if (kind === 'guilds' && ids(process.env.DASHBOARD_DEV_GUILD_IDS).includes(key)) throw new Error('개발자 테스트 서버는 막을 수 없어요.');
    const d = load(); save({ ...d, [kind]: { ...d[kind], [key]: { reason: why, at: now, name: name.slice(0, 100) } } });
    return key;
}
export function unblock(kind: BlockKind, id: unknown) {
    const key = String(id ?? ''); if (!has(kind, key)) throw new Error('이미 풀려 있어요.');
    const d = load(), { [key]: _gone, ...rest } = d[kind]; save({ ...d, [kind]: rest });
}

export const blockedText = (b: Blocked) => `🚫 이 계정은 봇을 쓸 수 없게 되어 있어요.\n사유: ${b.reason}\n잘못된 것 같으면 \`/문의\`나 지원 서버로 알려 주세요.\n${SUPPORT_URL}`;
const COMMANDS = ['도움말', '약관', '내정보삭제', '이의제기', '문의', '상태'];
const BUTTONS = ['dm:', 'consent:', 'delete-my-data:', 'verify:', 'rulequiz:', 'weekly:stop:', 'create-ticket-menu', 'close-ticket-button'];
/** 막힌 사람이 눌렀으면 안내하고 true를 돌려줘요. */
export async function blockGate(i: Interaction): Promise<boolean> {
    const b = userBlock(i.user.id); if (!b) return false;
    if (i.isAutocomplete()) { await i.respond([]); return true; }
    if ('commandName' in i && COMMANDS.includes(i.commandName)) return false;
    if ('customId' in i && BUTTONS.some(p => i.customId.startsWith(p))) return false;
    if (i.isRepliable()) await i.reply({ content: blockedText(b), ephemeral: true, allowedMentions: { parse: [] } });
    return true;
}
/** 막힌 서버면 나가고 true를 돌려줘요. */
export async function leaveIfBlocked(guild: Guild): Promise<boolean> {
    if (!guildBlock(guild.id)) return false;
    await guild.leave(); console.log(`[이용 제한] 막아 둔 서버(${guild.id})에서 나왔어요.`); return true;
}
/** 봇이 꺼져 있는 사이에 막힌 서버에 초대됐을 수 있어서, 켤 때 한 번 훑어요. */
export async function leaveBlocked(bot: Client) {
    for (const g of [...bot.guilds.cache.values()]) await leaveIfBlocked(g).catch(e => console.error('[이용 제한] 서버에서 나오지 못했어요:', (e as Error)?.message));
}
