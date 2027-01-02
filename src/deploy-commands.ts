import { REST, Routes, type Guild } from "discord.js";
import { config } from "./config";
import { commands } from "./commands";
import { contextCommands } from "./commands/context";
import { features } from "./features";
import { BOT_NAMES, COMMAND_BOT, allGuilds, type BotRole } from "./bots";
import { guildAccess } from "./services/dashboardAccess";
import { commandCatalog, overCommands } from "./services/commandCatalog";
import { permCategory } from "./services/permCategories";

/**
 * 봇마다 맡은 명령어 목록. split이 false면(관리봇이 없으면) 민쭌봇이 모든 명령어를 가져요.
 */
export function commandsFor(role: BotRole, split: boolean) {
    const over = split ? null : overCommands();
    return Object.values(commands).filter(c => {
        if (over) return role === 'member' && !over.has(c.data.name);
        const owner = COMMAND_BOT[c.data.name] ?? 'member';
        return owner === 'both' || owner === role;
    });
}

/** 봇마다 맡은 우클릭 메뉴. 신고·메모는 운영 기능이라 관리봇이 없을 때만 민쭌봇이 가져요. */
export function menusFor(role: BotRole, split: boolean) {
    const own = (bot: BotRole) => split ? bot === role : role === 'member';
    return [...(own('manager') ? contextCommands : []), ...features.menus.filter(m => own(m.bot))];
}

/**
 * 권한 관리에서 디스코드 권한이 없는 사람에게 맡긴 관리 명령어들이에요.
 * 디스코드는 기본 권한이 없는 사람에게 명령어를 아예 숨겨서, 이 명령어들은 기본 권한 없이 등록해야 보여요.
 * 목록에는 모두에게 보이지만, 쓸 때마다 봇이 권한을 다시 확인해서 맡지 않은 사람은 쓸 수 없어요.
 */
export function openedCommands(guilds: Guild[] = allGuilds()): Set<string> {
    const out = new Set<string>(), list = commandCatalog().filter(c => c.defaultPerm);
    for (const g of guilds) {
        const a = guildAccess(g.id);
        if (!a.showOpened) continue;
        const lacks = (id: string, bits: bigint) => { const r = g.roles.cache.get(id); return !!r && !r.permissions.has(bits); };
        for (const c of list) {
            if (out.has(c.name)) continue;
            const bits = BigInt(c.defaultPerm!), cat = c.category ? permCategory(c.category) : undefined, rule = c.category ? a.categories[c.category] : undefined, tier = a.commands[c.name];
            const roles = [...(a.commandRoles[c.name] || []), ...(tier === 'admin' ? [] : rule?.roles || []), ...(tier === 'manager' || (!tier && cat?.base === 'admin' && rule?.min === 'manager') ? a.managerRoleIds : [])];
            const users = tier === 'admin' ? [] : rule?.users || [];
            if (roles.some(r => lacks(r, bits)) || users.some(u => !g.members.cache.get(u)?.permissions.has(bits))) out.add(c.name);
        }
    }
    return out;
}
type Cmd = { command?: string; data: { name: string; toJSON(): unknown } };
/** 디스코드에 보낼 모양. 맡긴 명령어는 기본 권한을 비워서 보이게 해요. */
export const commandBody = (list: Cmd[], opened: Set<string>) => list.map(c => {
    const j = c.data.toJSON() as Record<string, unknown>;
    return opened.has(c.command ?? c.data.name) ? { ...j, default_member_permissions: null } : j;
});

const signature = (list: Cmd[], opened: Set<string>) => list.map(c => c.command ?? c.data.name).filter(n => opened.has(n)).sort().join(',');
/** 봇마다 마지막으로 등록한 '맡긴 명령어' 목록 */
const last: Partial<Record<BotRole, string>> = {};
/** 지금 디스코드에 기본 권한 없이 올라가 있을 수 있는 명령어. 아직 등록 전이면 몰라서 비워 둬요. */
const shown: Partial<Record<BotRole, Set<string>>> = {};
/**
 * 이 명령어가 모두에게 보이고 있을 수 있나요? 그러면 봇이 권한을 직접 확인해야 해요.
 * 아니면 디스코드가 기본 권한과 '서버 설정 → 연동'에서 정한 권한으로 이미 걸러 줬어요.
 */
export const shownToAll = (role: BotRole, name: string) => !shown[role] || shown[role].has(name);
let isSplit = false;
const listOf = (role: BotRole): Cmd[] => { const split = role === 'manager' || isSplit; return [...commandsFor(role, split), ...menusFor(role, split)]; };

async function put(role: BotRole, token: string, clientId: string) {
    const rest = new REST({ version: "10" }).setToken(token), list = listOf(role), opened = openedCommands();
    // 등록하는 사이와 실패했을 때는 예전 것과 새것 모두 보이는 것으로 보고 확인해요.
    if (shown[role]) shown[role] = new Set([...shown[role], ...opened]);
    await rest.put(Routes.applicationCommands(clientId), { body: commandBody(list, opened) });
    last[role] = signature(list, opened); shown[role] = opened;
}

/** 민쭌봇 명령어를 등록해요. split이면 멤버용 명령어만, 아니면 전부예요. */
export async function deployCommands(split = false) {
    isSplit = split;
    console.log(`민쭌봇 전역 슬래시 명령어 ${commandsFor('member', split).length}개를 등록합니다.`);
    // 우클릭 메뉴(신고·메모)는 운영 기능이라 관리봇이 없을 때만 민쭌봇이 가져요.
    await put('member', config.DISCORD_TOKEN, config.DISCORD_CLIENT_ID);
    console.log("민쭌봇 전역 슬래시 명령어 등록을 완료했습니다.");
}

/** 관리봇 명령어를 등록해요. */
export async function deployManagerCommands() {
    if (!config.MANAGER_DISCORD_TOKEN || !config.MANAGER_CLIENT_ID) return;
    console.log(`${BOT_NAMES.manager} 전역 슬래시 명령어 ${commandsFor('manager', true).length}개를 등록합니다.`);
    await put('manager', config.MANAGER_DISCORD_TOKEN, config.MANAGER_CLIENT_ID);
    console.log(`${BOT_NAMES.manager} 전역 슬래시 명령어 등록을 완료했습니다.`);
}

/** 지금 이 봇이 디스코드에 올려 둬야 하는 명령어와 우클릭 메뉴 이름 */
export const expectedCommands = (role: BotRole) => commandBody(listOf(role), new Set()).map((c: any) => String(c.name));
/** 개발자 설정 '봇 상태'에서 두 봇의 명령어를 다시 올려요. 나누는 방식은 지금 그대로 써요. */
export async function redeployCommands() { await deployCommands(isSplit); await deployManagerCommands(); }

let timer: NodeJS.Timeout | undefined;
/** 권한이 바뀌어서 보여야 할 명령어가 달라졌으면 다시 등록해요. 여러 번 바꿔도 마지막에 한 번만 해요. */
export function refreshOpenedCommands(delay = 5_000) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
        const opened = openedCommands();
        for (const role of ['member', 'manager'] as const) {
            // 처음 등록이 아직 안 끝난 봇은 건너뛰어요(등록할 때 최신 목록을 써요).
            if (last[role] === undefined || last[role] === signature(listOf(role), opened)) continue;
            try { await (role === 'member' ? deployCommands(isSplit) : deployManagerCommands()); }
            catch (e) { console.error(`❌ ${BOT_NAMES[role]} 명령어 보이기 설정 실패:`, (e as Error)?.message); }
        }
    }, delay);
    timer.unref?.();
}
