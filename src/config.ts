import dotenv from "dotenv";

dotenv.config();

const { DISCORD_TOKEN, DISCORD_CLIENT_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
    throw new Error("DISCORD_TOKEN과 DISCORD_CLIENT_ID 환경변수를 설정해주세요.");
}

export const config = {
    DISCORD_TOKEN,
    DISCORD_CLIENT_ID

};