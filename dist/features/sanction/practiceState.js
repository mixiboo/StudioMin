"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.store = void 0;
exports.practising = practising;
exports.note = note;
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const HOUR = 3600000;
exports.store = (0, kit_1.featureStore)('practice', {
    enabled: kit_1.F.toggle(false, '연습 모드 켜기', { slash: '사용', hint: '켜 둔 동안 자동 관리가 글을 지우거나 경고하지 않고, 했을 일만 적어 둬요' }),
    hours: kit_1.F.int(24, 1, 72, '몇 시간 뒤에 저절로 끌까요', { slash: '시간', unit: '시간', hint: '끄는 걸 잊어도 서버가 무방비로 남지 않아요' }),
    security: kit_1.F.toggle(false, '피싱 차단과 해킹 계정도 연습하기', { slash: '보안도', hint: '켜면 진짜 피싱 링크도 지우지 않아요. 시험할 때만 잠깐 켜 주세요' }),
}, () => ({ until: 0, log: [] }), {
    after: (guild, n, b) => { if (!n.enabled) {
        if (b.enabled)
            exports.store.update(guild.id, d => { d.until = 0; });
        return;
    } if (!b.enabled)
        exports.store.update(guild.id, d => { d.until = Date.now() + n.hours * HOUR; d.log = []; });
    else if (n.hours !== b.hours)
        exports.store.update(guild.id, d => { d.until = Date.now() + n.hours * HOUR; }); return `${n.hours}시간 뒤에 저절로 꺼져요. 그동안 자동 관리는 아무도 제재하지 않아요.`; },
});
function practising(guildId, security = false, now = Date.now()) { const s = exports.store.settings(guildId); return s.enabled && exports.store.get(guildId).until > now && (!security || s.security); }
function note(m, why, result, warn = false) {
    const g = m.guild;
    exports.store.update(g.id, d => { d.log = [{ at: Date.now(), userId: m.author.id, name: m.member?.displayName ?? m.author.username, why, result, url: `https://discord.com/channels/${g.id}/${m.channelId}/${m.id}`, warn }, ...d.log].slice(0, 60); });
}
(0, jsonStore_1.onUserDelete)('연습 모드 기록', (guildId, userId) => { if (!exports.store.get(guildId).log.some(x => x.userId === userId))
    return false; exports.store.update(guildId, d => { d.log = d.log.filter(x => x.userId !== userId); }); return true; });
