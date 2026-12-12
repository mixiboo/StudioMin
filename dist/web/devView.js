"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewingAsUser = viewingAsUser;
exports.setViewAsUser = setViewAsUser;
const viewers = new Set();
function viewingAsUser(userId) { return viewers.has(userId); }
function setViewAsUser(userId, on) {
    if (on)
        viewers.add(userId);
    else
        viewers.delete(userId);
    return on;
}
