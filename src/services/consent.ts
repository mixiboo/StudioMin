import fs from 'node:fs';
import path from 'node:path';
import { userBlock } from './blocklist';

// 이용약관과 개인정보 처리방침에 동의했는지 기억하는 곳이에요. 서버마다가 아니라 사람마다 한 번이고, 두 봇과 대시보드가 같이 써요.
// 동의가 있어야 하는 곳: 명령어·버튼·메뉴(services/consentGate.ts), 대시보드 API(webPanel.ts), 저절로 기록되는 멤버 기능(index.ts).
// 서버 보호와 운영 기능(자동 관리, 서버 로그, 환영 인사 등)은 서버 관리자가 켠 것이라 동의와 상관없이 돌아가요.

/** 약관이 크게 바뀌어 모두에게 다시 동의받아야 할 때만 1을 올려 주세요. */
export const CONSENT_VERSION = 1;
export type ConsentFrom = 'discord' | 'dashboard';
interface Consent { v: number; at: number; from: ConsentFrom }

const file = () => path.resolve(process.env.CONSENT_FILE || 'data/consent.json');
let users: Record<string, Consent> | undefined;

function load(): Record<string, Consent> {
    if (users) return users;
    const f = file();
    if (fs.existsSync(f)) {
        try { return users = (JSON.parse(fs.readFileSync(f, 'utf8')).users ?? {}) as Record<string, Consent>; }
        catch (e) {
            // 망가진 파일은 옆에 남겨 두고 새로 시작해요. 모르는 사람은 동의하지 않은 것으로 봐요.
            console.error('[동의] 저장 파일을 읽지 못해 다시 동의를 받아요:', (e as Error)?.message);
            try { fs.renameSync(f, `${f}.broken-${Date.now()}`); } catch { /* 옮기지 못하면 다음 저장 때 덮어써요 */ }
        }
    }
    return users = {};
}
function save(next: Record<string, Consent>) {
    const f = file();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(`${f}.tmp`, JSON.stringify({ users: next }), { mode: 0o600 });
    fs.renameSync(`${f}.tmp`, f);
    users = next;
}

export function consentOf(userId: string): Consent | null {
    const all = load();
    return Object.prototype.hasOwnProperty.call(all, userId) ? all[userId] : null;
}
export const agreed = (userId: string): boolean => consentOf(userId)?.v === CONSENT_VERSION;
export function agree(userId: string, from: ConsentFrom, now = Date.now()) {
    if (!agreed(userId)) save({ ...load(), [userId]: { v: CONSENT_VERSION, at: now, from } });
}
/** 동의를 취소해요. 동의 기록도 함께 지워요. 없었으면 false */
export function withdraw(userId: string): boolean {
    if (!consentOf(userId)) return false;
    const { [userId]: _gone, ...rest } = load();
    save(rest); return true;
}
/** 동의했고 이용이 막히지도 않은 사람인가요? 저절로 기록되는 멤버 기능에 써요. */
export const active = (userId: string): boolean => agreed(userId) && !userBlock(userId);
/** 저절로 기록되는 멤버 기능(레벨, TTS, 활동)을 이 사람에게 써도 되나요? 다른 봇과 웹훅은 사람이 아니라서 그대로 둬요. */
export const mayRecord = (user: { id: string; bot?: boolean } | null | undefined, webhook = false): boolean => !user || webhook || !!user.bot || active(user.id);
