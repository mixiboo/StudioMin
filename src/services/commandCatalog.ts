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
let cache: CommandInfo[] | undefined, over = new Set<string>();
export function commandCatalog(): CommandInfo[] {
    if (cache) return cache;
    try {
        // 명령어 파일들이 권한 확인 도구를 불러와서, 서로 물리지 않게 쓸 때 불러와요.
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { commands } = require('../commands') as { commands: Record<string, { data: { name: string; description: string; default_member_permissions?: string | null } }> };
        over = new Set(Object.values(commands).slice(COMMAND_MAX).map(c => c.data.name));
        cache = Object.values(commands).map(c => ({
            name: c.data.name, description: c.data.description, defaultPerm: c.data.default_member_permissions ?? null,
            category: categoryForCommand(c.data.name), bot: COMMAND_BOT[c.data.name] ?? 'member',
        })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    } catch (e) { console.error('명령어 목록을 읽지 못했어요:', (e as Error)?.message); return []; }
    return cache;
}
/** 디스코드는 봇 하나에 명령어를 100개까지만 받아요. 봇 하나로 모두 맡을 때 넘치는 명령어들이고(가장 나중에 넣은 것부터), 그 기능은 대시보드에서 써요. */
export const COMMAND_MAX = 100;
export const overCommands = () => { commandCatalog(); return over; };
export const commandInfo = (name: string) => commandCatalog().find(c => c.name === name);
