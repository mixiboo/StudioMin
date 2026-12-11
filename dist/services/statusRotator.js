"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATUS_INTERVAL_MS = exports.STATUS_MESSAGES = void 0;
exports.formatStatus = formatStatus;
exports.pickStatus = pickStatus;
exports.startStatusRotator = startStatusRotator;
const discord_js_1 = require("discord.js");
exports.STATUS_MESSAGES = [
    '🔊 한국어 음성 읽기',
    '🔊 채팅을 목소리로 읽어 드려요',
    '🗣️ 목소리는 대시보드에서 골라요',
    '🎵 /음악으로 노래 틀기',
    '🎧 유튜브·스포티파이 음악 재생',
    '🏆 /실시간-랭킹 확인하기',
    '⭐ 채팅하고 /레벨 올리기',
    '🛡️ 욕설 필터·자동 관리 중',
    '📢 예약 공지도 맡겨 주세요',
    '🗳️ /투표로 의견 모으기',
    '🎁 /추첨으로 경품 이벤트',
    '🖥️ 웹 대시보드에서 설정하기',
    '🍑 올인원 봇 모모',
    '💜 {servers}개 서버와 함께하는 중',
];
exports.STATUS_INTERVAL_MS = 10000;
function formatStatus(text, client) {
    return text.replace('{servers}', String(client.guilds?.cache?.size ?? 0));
}
function pickStatus(previous, random = Math.random, count = exports.STATUS_MESSAGES.length) {
    if (count <= 1)
        return 0;
    let next = Math.floor(random() * (count - 1));
    if (next >= previous && previous >= 0)
        next += 1;
    return next;
}
let timer;
function startStatusRotator(client, intervalMs = exports.STATUS_INTERVAL_MS) {
    if (timer)
        clearInterval(timer);
    let index = -1;
    const update = () => {
        index = pickStatus(index);
        const state = formatStatus(exports.STATUS_MESSAGES[index], client);
        try {
            client.user?.setPresence({ activities: [{ name: state, state, type: discord_js_1.ActivityType.Custom }], status: 'online' });
        }
        catch (error) {
            console.error('[상태] 상태 멘트 변경 실패:', error);
        }
    };
    update();
    timer = setInterval(update, intervalMs);
    timer.unref?.();
    return () => { if (timer)
        clearInterval(timer); timer = undefined; };
}
