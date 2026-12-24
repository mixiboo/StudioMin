"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.newMessages = exports.newDesign = void 0;
exports.setNewDesign = setNewDesign;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const file = node_path_1.default.resolve(process.env.NEW_DESIGN_FILE || 'data/new-design.json');
const state = { messages: false };
try {
    if (node_fs_1.default.existsSync(file))
        state.messages = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8')).messages === true;
}
catch (error) {
    console.error('메시지 모양 설정을 읽지 못했어요. 원래 모양으로 시작해요:', error);
}
const newDesign = () => ({ ...state });
exports.newDesign = newDesign;
const newMessages = () => state.messages;
exports.newMessages = newMessages;
function setNewDesign(next) {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
    node_fs_1.default.writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2));
    node_fs_1.default.renameSync(`${file}.tmp`, file);
    Object.assign(state, next);
    return (0, exports.newDesign)();
}
