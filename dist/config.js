"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const { DISCORD_TOKEN, DISCORD_CLIENT_ID } = process.env;
if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
    throw new Error("DISCORD_TOKEN과 DISCORD_CLIENT_ID 환경변수를 설정해주세요.");
}
const MANAGER_DISCORD_TOKEN = process.env.MANAGER_DISCORD_TOKEN?.trim() || undefined;
const MANAGER_CLIENT_ID = process.env.MANAGER_CLIENT_ID?.trim() || undefined;
exports.config = {
    DISCORD_TOKEN,
    DISCORD_CLIENT_ID,
    MANAGER_DISCORD_TOKEN: MANAGER_DISCORD_TOKEN && MANAGER_CLIENT_ID ? MANAGER_DISCORD_TOKEN : undefined,
    MANAGER_CLIENT_ID: MANAGER_DISCORD_TOKEN && MANAGER_CLIENT_ID ? MANAGER_CLIENT_ID : undefined,
};
