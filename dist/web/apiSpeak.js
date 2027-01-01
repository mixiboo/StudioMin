"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.speakDevActions = exports.speakActions = void 0;
const bots_1 = require("../bots");
const remoteSpeak_1 = require("../services/remoteSpeak");
const ttsSettings_1 = require("../services/ttsSettings");
const auth_1 = require("./auth");
const bot = (c) => (0, bots_1.botFor)('member', null, c.client);
const num = (v, lo, hi, what) => {
    const n = v === '' || v === null || v === undefined ? NaN : Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi)
        throw new Error(`${what}은(는) ${lo}~${hi} 사이로 정해주세요.`);
    return n;
};
exports.speakActions = {
    'dev.speak.info': c => ({ places: (0, remoteSpeak_1.speakPlaces)(bot(c)).filter(p => (0, auth_1.devGuildAllowed)(p.id)), jobs: (0, remoteSpeak_1.recentJobs)().filter(j => (0, auth_1.devGuildAllowed)(j.guildId)) }),
    'dev.speak.send': async (c) => {
        const guild = bot(c).guilds.cache.get(String(c.b.targetGuildId ?? ''));
        if (!guild)
            throw new Error('서버를 다시 골라 주세요.');
        if (!(0, auth_1.devGuildAllowed)(guild.id))
            throw new Error('원격 말하기는 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 쓸 수 있어요.');
        const text = typeof c.b.text === 'string' ? c.b.text.trim() : '';
        if (text.length > remoteSpeak_1.SPEAK_MAX)
            throw new Error(`말할 내용은 ${remoteSpeak_1.SPEAK_MAX}자까지 쓸 수 있어요.`);
        const preset = ttsSettings_1.presets.find(p => p.id === c.b.preset);
        if (!preset)
            throw new Error('목소리를 다시 골라주세요.');
        const settings = {
            ...ttsSettings_1.DEFAULT_PERSONAL, preset: preset.id,
            speed: Math.round(num(c.b.speed, 0.5, 2, '속도') * 100) / 100,
            pitch: Math.round(num(c.b.pitch, -50, 50, '피치')),
            volume: Math.round(num(c.b.volume, 0, 100, '음량')),
        };
        const user = bot(c).users?.cache.get(c.userId);
        const member = guild.members.cache.get(c.userId) ?? (c.b.intro === true ? await guild.members.fetch(c.userId).catch(() => null) : null);
        const name = member?.displayName || c.member?.displayName || user?.globalName || user?.username || '';
        const job = await (0, remoteSpeak_1.remoteSpeak)(guild, String(c.b.channelId ?? ''), { id: c.userId, name }, text, { settings, intro: c.b.intro === true, stay: c.b.stay === true, move: c.b.move === true });
        return { job };
    },
    'dev.speak.stop': c => ({ job: (0, remoteSpeak_1.stopJob)(String(c.b.id ?? '')) }),
};
exports.speakDevActions = Object.keys(exports.speakActions);
