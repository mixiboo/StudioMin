"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLEAR_DELAYS = exports.presets = void 0;
exports.presetById = presetById;
exports.personal = personal;
exports.setPersonal = setPersonal;
exports.resetPersonal = resetPersonal;
exports.panelConfig = panelConfig;
exports.setPanel = setPanel;
exports.allPanels = allPanels;
exports.messageHistory = messageHistory;
exports.recordMessage = recordMessage;
exports.deleteUserTtsData = deleteUserTtsData;
exports.deleteGuildTtsData = deleteGuildTtsData;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.presets = [
    ...[['선히', '기본', 0, 0], ['선히-차분', '차분한', -12, -12], ['선히-밝음', '밝은', 12, 18], ['선히-낮음', '낮고 느린', -8, -28], ['선히-높음', '높은', 5, 32], ['선히-낭독', '또박또박', -20, 2], ['선히-빠름', '빠르고 경쾌한', 30, 8], ['선히-포근', '부드러운', -15, -6], ['선히-활기', '활기찬', 20, 25], ['선히-느긋', '느긋한', -30, -18]].map(([id, label, rate, pitch]) => ({ id: String(id), label: `여성 · ${label}`, voice: 'ko-KR-SunHiNeural', rate: Number(rate), pitch: Number(pitch), robot: 'none' })),
    ...[['인준', '기본 인준', 0, 0], ['인준-차분', '차분한 인준', -15, -12], ['인준-밝음', '밝은 인준', 12, 18], ['인준-낮음', '낮은 인준', -8, -30], ['인준-빠름', '경쾌한 인준', 25, 8], ['현수', '기본 현수', 0, 0], ['현수-낭독', '낭독 현수', -20, -4], ['현수-중저음', '중저음 현수', -10, -28], ['현수-활기', '활기찬 현수', 20, 18], ['현수-느긋', '느긋한 현수', -28, -15]].map(([id, label, rate, pitch]) => ({ id: String(id), label: `남성 · ${label}`, voice: String(id).startsWith('현수') ? 'ko-KR-HyunsuMultilingualNeural' : 'ko-KR-InJoonNeural', rate: Number(rate), pitch: Number(pitch), robot: 'none' })),
    ...[['지민', '지민 (밝은 여성)', 'ko-KR-JiMinNeural', 'ko-KR-SunHiNeural'], ['서현', '서현 (어린이)', 'ko-KR-SeoHyeonNeural', 'ko-KR-SunHiNeural'], ['유진', '유진 (차분한 여성)', 'ko-KR-YuJinNeural', 'ko-KR-SunHiNeural'], ['순복', '순복 (할머니)', 'ko-KR-SoonBokNeural', 'ko-KR-SunHiNeural'], ['봉진', '봉진 (남성)', 'ko-KR-BongJinNeural', 'ko-KR-InJoonNeural'], ['국민', '국민 (남성)', 'ko-KR-GookMinNeural', 'ko-KR-InJoonNeural']].map(([id, label, voice, edgeVoice]) => ({ id, label: `Azure · ${label}`, voice, rate: 0, pitch: 0, robot: 'none', edgeVoice })),
    { id: '로봇-메탈', label: '로봇 · 메탈', voice: 'ko-KR-InJoonNeural', rate: -5, pitch: -25, robot: 'metal' },
    { id: '로봇-디지털', label: '로봇 · 디지털', voice: 'ko-KR-SunHiNeural', rate: 8, pitch: 18, robot: 'digital' },
    ...[
        ['다람쥐', '다람쥐 수다쟁이', '선히', 45, 65, 'none'], ['꼬마요정', '꼬마 요정', '선히', 18, 50, 'none'],
        ['거인', '동굴 속 거인', '인준', -30, -65, 'none'], ['잠꾸러기', '꾸벅꾸벅 잠꾸러기', '현수', -45, -30, 'none'],
        ['속사포', '속사포 아나운서', '인준', 65, 10, 'none'], ['초슬로우', '세상 느긋한 나무늘보', '선히', -55, -20, 'none'],
        ['외계인', '우주 외계인', '선히', 12, 45, 'metal'], ['게임NPC', '게임 속 NPC', '현수', 5, -10, 'digital'],
        ['떨림', '덜덜 떨리는 목소리', '선히', -5, 12, 'wobble'], ['전화기', '옛날 전화기', '인준', 0, 0, 'telephone'],
        ['고장로봇', '뚝뚝 끊기는 고장 로봇', '인준', -8, -18, 'glitch'], ['우주선장', '우주선 방송 선장', '현수', -10, -40, 'metal']
    ].map(([id, label, base, rate, pitch, robot]) => ({ id: String(id), label: `웃긴 · ${label}`, voice: base === '선히' ? 'ko-KR-SunHiNeural' : base === '현수' ? 'ko-KR-HyunsuMultilingualNeural' : 'ko-KR-InJoonNeural', rate: Number(rate), pitch: Number(pitch), robot: robot }))
];
exports.CLEAR_DELAYS = [0, 30, 60, 180, 300, 600, 1200, 1800, 3600, 7200, 14400, 21600, 28800, 36000, 43200, 86400];
const file = node_path_1.default.resolve(process.env.TTS_SETTINGS_FILE || 'data/tts-settings.json');
let data = { users: {}, guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.users !== 'object' || typeof loaded.guilds !== 'object')
        throw new Error('TTS 설정 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
function presetById(id) { const found = exports.presets.find(p => p.id === id); if (!found)
    throw new Error('목소리를 다시 선택해주세요.'); return found; }
function personal(guildId, userId) { return { preset: '선히', speed: 1, pitch: 0, volume: 80, enabled: true, announce: false, ...data.users[`${guildId}:${userId}`] }; }
function setPersonal(guildId, userId, patch) {
    const next = { ...personal(guildId, userId), ...patch };
    presetById(next.preset);
    if (!Number.isFinite(next.speed) || next.speed < 0.5 || next.speed > 2 || !Number.isFinite(next.pitch) || next.pitch < -50 || next.pitch > 50 || !Number.isFinite(next.volume) || next.volume < 0 || next.volume > 100)
        throw new Error('속도 0.5~2배, 피치 -50~50Hz, 음량 0~100 범위로 입력해주세요.');
    const key = `${guildId}:${userId}`, old = data.users[key];
    data.users[key] = next;
    try {
        save();
    }
    catch (e) {
        if (old)
            data.users[key] = old;
        else
            delete data.users[key];
        throw e;
    }
    return next;
}
function resetPersonal(guildId, userId) { return setPersonal(guildId, userId, { preset: '선히', speed: 1, pitch: 0, volume: 80, enabled: true, announce: false }); }
function panelConfig(guildId) { return data.guilds[guildId]; }
function setPanel(guildId, value) { const old = data.guilds[guildId]; if (value)
    data.guilds[guildId] = value;
else
    delete data.guilds[guildId]; try {
    save();
}
catch (e) {
    if (old)
        data.guilds[guildId] = old;
    else
        delete data.guilds[guildId];
    throw e;
} }
function allPanels() { return Object.entries(data.guilds); }
function messageHistory(guildId) { return data.histories?.[guildId] || []; }
function recordMessage(guildId, userId, text) {
    const old = messageHistory(guildId);
    data.histories ?? (data.histories = {});
    data.histories[guildId] = [{ userId, text, at: Date.now() }, ...old].slice(0, 10);
    try {
        save();
    }
    catch (e) {
        data.histories[guildId] = old;
        throw e;
    }
}
function deleteUserTtsData(guildId, userId) {
    let changed = false;
    const key = `${guildId}:${userId}`;
    if (key in data.users) {
        delete data.users[key];
        changed = true;
    }
    if (data.histories?.[guildId]) {
        const before = data.histories[guildId].length;
        data.histories[guildId] = data.histories[guildId].filter(h => h.userId !== userId);
        if (data.histories[guildId].length !== before)
            changed = true;
    }
    if (changed)
        save();
    return changed;
}
function deleteGuildTtsData(guildId) {
    let changed = false;
    if (guildId in data.guilds) {
        delete data.guilds[guildId];
        changed = true;
    }
    if (data.histories && guildId in data.histories) {
        delete data.histories[guildId];
        changed = true;
    }
    const prefix = `${guildId}:`;
    for (const k of Object.keys(data.users))
        if (k.startsWith(prefix)) {
            delete data.users[k];
            changed = true;
        }
    if (changed)
        save();
    return changed;
}
