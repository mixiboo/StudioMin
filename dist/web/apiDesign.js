"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.designDevActions = exports.designActions = void 0;
const newDesign_1 = require("../services/newDesign");
exports.designActions = {
    'dev.design.set': c => (0, newDesign_1.setNewDesign)({
        ...(c.b.stage !== undefined ? { stage: String(c.b.stage) } : {}),
        ...(c.b.messages !== undefined ? { messages: c.b.messages === true } : {}),
    }),
};
exports.designDevActions = Object.keys(exports.designActions);
