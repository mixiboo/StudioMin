import type { Client, Guild, GuildMember } from 'discord.js';
import { botFor } from '../bots';
import { recentJobs, remoteSpeak, SPEAK_MAX, speakPlaces, stopJob } from '../services/remoteSpeak';
import { DEFAULT_PERSONAL, presets } from '../services/ttsSettings';
import { devGuildAllowed } from './auth';

// 개발자 설정 '원격 TTS 말하기'. DASHBOARD_DEV_GUILD_IDS가 있으면 그 테스트 서버에서만 쓸 수 있어요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const bot = (c: Ctx) => botFor('member', null, c.client);
const num = (v: unknown, lo: number, hi: number, what: string) => {
    const n = v === '' || v === null || v === undefined ? NaN : Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${what}은(는) ${lo}~${hi} 사이로 정해주세요.`);
    return n;
};

export const speakActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'dev.speak.info': c => ({ places: speakPlaces(bot(c)).filter(p => devGuildAllowed(p.id)), jobs: recentJobs().filter(j => devGuildAllowed(j.guildId)) }),
    'dev.speak.send': async c => {
        const guild = bot(c).guilds.cache.get(String(c.b.targetGuildId ?? ''));
        if (!guild) throw new Error('서버를 다시 골라 주세요.');
        if (!devGuildAllowed(guild.id)) throw new Error('원격 말하기는 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 쓸 수 있어요.');
        const text = typeof c.b.text === 'string' ? c.b.text.trim() : '';
        if (text.length > SPEAK_MAX) throw new Error(`말할 내용은 ${SPEAK_MAX}자까지 쓸 수 있어요.`);
        const preset = presets.find(p => p.id === c.b.preset);
        if (!preset) throw new Error('목소리를 다시 골라주세요.');
        const settings = {
            ...DEFAULT_PERSONAL, preset: preset.id,
            speed: Math.round(num(c.b.speed, 0.5, 2, '속도') * 100) / 100,
            pitch: Math.round(num(c.b.pitch, -50, 50, '피치')),
            volume: Math.round(num(c.b.volume, 0, 100, '음량')),
        };
        const user = bot(c).users?.cache.get(c.userId);
        const member = guild.members.cache.get(c.userId) ?? (c.b.intro === true ? await guild.members.fetch(c.userId).catch(() => null) : null);
        const name = member?.displayName || c.member?.displayName || user?.globalName || user?.username || '';
        const job = await remoteSpeak(guild, String(c.b.channelId ?? ''), { id: c.userId, name }, text, { settings, intro: c.b.intro === true, stay: c.b.stay === true, move: c.b.move === true });
        return { job };
    },
    'dev.speak.stop': c => ({ job: stopJob(String(c.b.id ?? '')) }),
};
export const speakDevActions = Object.keys(speakActions);
