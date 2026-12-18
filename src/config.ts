import dotenv from "dotenv";

dotenv.config();

const { DISCORD_TOKEN, DISCORD_CLIENT_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
    throw new Error("DISCORD_TOKEN과 DISCORD_CLIENT_ID 환경변수를 설정해주세요.");
}

// 관리봇(운영용 두 번째 봇). 둘 다 있어야 켜져요. 없으면 민쭌봇 혼자 모든 기능을 맡아요.
const MANAGER_DISCORD_TOKEN = process.env.MANAGER_DISCORD_TOKEN?.trim() || undefined;
const MANAGER_CLIENT_ID = process.env.MANAGER_CLIENT_ID?.trim() || undefined;

export const config = {
    DISCORD_TOKEN,
    DISCORD_CLIENT_ID,
    MANAGER_DISCORD_TOKEN: MANAGER_DISCORD_TOKEN && MANAGER_CLIENT_ID ? MANAGER_DISCORD_TOKEN : undefined,
    MANAGER_CLIENT_ID: MANAGER_DISCORD_TOKEN && MANAGER_CLIENT_ID ? MANAGER_CLIENT_ID : undefined,
};
