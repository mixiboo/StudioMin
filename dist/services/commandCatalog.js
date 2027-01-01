"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandInfo = exports.overCommands = exports.COMMAND_MAX = void 0;
exports.commandCatalog = commandCatalog;
const bots_1 = require("../bots");
const permCategories_1 = require("./permCategories");
let cache, over = new Set();
function commandCatalog() {
    if (cache)
        return cache;
    try {
        const { commands } = require('../commands');
        over = new Set(Object.values(commands).slice(exports.COMMAND_MAX).map(c => c.data.name));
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
exports.COMMAND_MAX = 100;
const overCommands = () => { commandCatalog(); return over; };
exports.overCommands = overCommands;
const commandInfo = (name) => commandCatalog().find(c => c.name === name);
exports.commandInfo = commandInfo;
