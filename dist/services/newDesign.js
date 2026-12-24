"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.newMessages = exports.newDesign = exports.STAGES = void 0;
exports.setNewDesign = setNewDesign;
exports.designFor = designFor;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.STAGES = ['dev', 'choose', 'all'];
const file = node_path_1.default.resolve(process.env.NEW_DESIGN_FILE || 'data/new-design.json');
const state = { stage: 'dev', messages: false };
try {
    if (node_fs_1.default.existsSync(file)) {
        const saved = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
        if (exports.STAGES.includes(saved.stage))
            state.stage = saved.stage;
        state.messages = saved.messages === true;
    }
}
catch (error) {
    console.error('새 디자인 설정을 읽지 못했어요. 예전 모양으로 시작해요:', error);
}
const newDesign = () => ({ ...state });
exports.newDesign = newDesign;
const newMessages = () => state.messages;
exports.newMessages = newMessages;
function setNewDesign(next) {
    const merged = { ...state, ...next };
    if (!exports.STAGES.includes(merged.stage))
        throw new Error('누구에게 보여 줄지 다시 골라 주세요.');
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
    node_fs_1.default.writeFileSync(`${file}.tmp`, JSON.stringify(merged, null, 2));
    node_fs_1.default.renameSync(`${file}.tmp`, file);
    Object.assign(state, merged);
    return (0, exports.newDesign)();
}
function designFor(developer) {
    const can = developer || state.stage !== 'dev';
    return { can, first: developer || state.stage === 'all', ...(developer ? (0, exports.newDesign)() : {}) };
}
