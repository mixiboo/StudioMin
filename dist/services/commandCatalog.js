"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandInfo = void 0;
exports.commandCatalog = commandCatalog;
const bots_1 = require("../bots");
const permCategories_1 = require("./permCategories");
let cache;
function commandCatalog() {
    if (cache)
        return cache;
    try {
        const { commands } = require('../commands');
        cache = Object.values(commands).map(c => ({
            name: c.data.name, description: c.data.description, defaultPerm: c.data.default_member_permissions ?? null,
            category: (0, permCategories_1.categoryForCommand)(c.data.name), bot: bots_1.COMMAND_BOT[c.data.name] ?? 'member',
        })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    }
    catch (e) {
        console.error('명령어 목록을 읽지 못했어요:', e?.message);
        return [];
    }
    return cache;
}
const commandInfo = (name) => commandCatalog().find(c => c.name === name);
exports.commandInfo = commandInfo;
