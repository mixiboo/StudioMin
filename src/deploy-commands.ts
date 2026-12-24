import { REST, Routes } from "discord.js";
import { config } from "./config";
import { commands } from "./commands";
import { contextCommands } from "./commands/context";
import { features } from "./features";
import { BOT_NAMES, COMMAND_BOT, type BotRole } from "./bots";

/**
 * 봇마다 맡은 명령어 목록. split이 false면(관리봇이 없으면) 민쭌봇이 모든 명령어를 가져요.
 */
export function commandsFor(role: BotRole, split: boolean) {
    return Object.values(commands).filter(c => {
        if (!split) return role === 'member';
        const owner = COMMAND_BOT[c.data.name] ?? 'member';
        return owner === 'both' || owner === role;
    });
}

/** 봇마다 맡은 우클릭 메뉴. 신고·메모는 운영 기능이라 관리봇이 없을 때만 민쭌봇이 가져요. */
export function menusFor(role: BotRole, split: boolean) {
    const own = (bot: BotRole) => split ? bot === role : role === 'member';
    return [...(own('manager') ? contextCommands : []), ...features.menus.filter(m => own(m.bot))];
}

async function put(token: string, clientId: string, list: { data: { toJSON(): unknown } }[]) {
    const rest = new REST({ version: "10" }).setToken(token);
    await rest.put(Routes.applicationCommands(clientId), { body: list.map(c => c.data.toJSON()) });
}

/** 민쭌봇 명령어를 등록해요. split이면 멤버용 명령어만, 아니면 전부예요. */
export async function deployCommands(split = false) {
    const list = commandsFor('member', split);
    console.log(`민쭌봇 전역 슬래시 명령어 ${list.length}개를 등록합니다.`);
    await put(config.DISCORD_TOKEN, config.DISCORD_CLIENT_ID, [...list, ...menusFor('member', split)]);
    console.log("민쭌봇 전역 슬래시 명령어 등록을 완료했습니다.");
}

/** 관리봇 명령어를 등록해요. */
export async function deployManagerCommands() {
    if (!config.MANAGER_DISCORD_TOKEN || !config.MANAGER_CLIENT_ID) return;
    const list = commandsFor('manager', true);
    console.log(`${BOT_NAMES.manager} 전역 슬래시 명령어 ${list.length}개를 등록합니다.`);
    await put(config.MANAGER_DISCORD_TOKEN, config.MANAGER_CLIENT_ID, [...list, ...menusFor('manager', true)]);
    console.log(`${BOT_NAMES.manager} 전역 슬래시 명령어 등록을 완료했습니다.`);
}
