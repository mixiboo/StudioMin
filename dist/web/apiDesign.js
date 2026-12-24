"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.designDevActions = exports.designActions = void 0;
const newDesign_1 = require("../services/newDesign");
exports.designActions = {
    'dev.design.set': c => (0, newDesign_1.setNewDesign)({ messages: c.b.messages === true }),
};
exports.designDevActions = Object.keys(exports.designActions);
