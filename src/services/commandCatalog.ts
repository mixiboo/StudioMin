import { COMMAND_BOT, type BotRole } from '../bots';
import { categoryForCommand } from './permCategories';

// 권한 관리와 대시보드가 같이 쓰는 슬래시 명령어 목록이에요.
export interface CommandInfo {
    name: string;
    description: string;
    /** 디스코드에서 기본으로 필요한 권한(비트). null이면 누구나 써요. */
    defaultPerm: string | null;
    category: string | null;
    bot: BotRole | 'both';
}
let cache: CommandInfo[] | undefined;
export function commandCatalog(): CommandInfo[] {
    if (cache) return cache;
    try {
        // 명령어 파일들이 권한 확인 도구를 불러와서, 서로 물리지 않게 쓸 때 불러와요.
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { commands } = require('../commands') as { commands: Record<string, { data: { name: string; description: string; default_member_permissions?: string | null } }> };
        cache = Object.values(commands).map(c => ({
            name: c.data.name, description: c.data.description, defaultPerm: c.data.default_member_permissions ?? null,
            category: categoryForCommand(c.data.name), bot: COMMAND_BOT[c.data.name] ?? 'member',
        })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    } catch (e) { console.error('명령어 목록을 읽지 못했어요:', (e as Error)?.message); return []; }
    return cache;
}
export const commandInfo = (name: string) => commandCatalog().find(c => c.name === name);
