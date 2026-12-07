import { REST, Routes } from "discord.js";
import { config } from "./config";
import { commands } from "./commands";

const commandsData = Object.values(commands).map((command) => command.data.toJSON());
const rest = new REST({ version: "10" }).setToken(config.DISCORD_TOKEN);

export async function deployCommands() {
    console.log("전역 슬래시 명령어를 등록합니다.");

    await rest.put(
        Routes.applicationCommands(config.DISCORD_CLIENT_ID),
        { body: commandsData }
    );

    console.log("전역 슬래시 명령어 등록을 완료했습니다.");
}
