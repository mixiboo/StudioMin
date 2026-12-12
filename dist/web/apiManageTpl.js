"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.manageTplActions = void 0;
exports.manageTplState = manageTplState;
const manageTemplates_1 = require("../services/manageTemplates");
function manageTplState(guild) {
    return { catalog: (0, manageTemplates_1.catalog)(), last: (0, manageTemplates_1.lastSummary)(guild.id) };
}
const sample = (c) => {
    const u = c.member?.user ?? c.client.users.cache.get(c.userId);
    return { mention: c.member ? `@${c.member.displayName}` : '@새 멤버', username: u?.username ?? '새 멤버', avatar: u?.displayAvatarURL?.() ?? null };
};
exports.manageTplActions = {
    'mtpl.preview': c => (0, manageTemplates_1.preview)(c.guild, c.b, sample(c)),
    'mtpl.apply': c => (0, manageTemplates_1.applyTemplate)(c.guild, c.b, c.userId),
    'mtpl.undo': c => (0, manageTemplates_1.undoTemplate)(c.guild),
};
