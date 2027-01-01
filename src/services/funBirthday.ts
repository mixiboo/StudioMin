import { isFeatureBlocked } from './maintenance';
import { EmbedBuilder, type Client, type Guild } from 'discord.js';
import { addPoints, birthdayState, birthdaysOn, funGuildIds, funSettings, kstDate, kstHour, markBirthdayDone, setBirthdayRole } from './fun';
import { withDashboard } from '../utils/dashboardLink';

// 생일 알림: 정한 시각(한국 시간)에 오늘 생일인 멤버를 축하하고, 생일 역할을 하루 동안 줘요.
// 10분마다 확인하고, 서버마다 하루 한 번만 축하해요(data/fun.json bdayDone).

/** 생일 메시지의 {멤버}·{이름}을 바꿔요. */
export function birthdayText(template: string, mentions: string, names: string) {
    return template.replace(/\{멤버\}/g, mentions).replace(/\{이름\}/g, names);
}

/** 한 서버의 생일 처리. 축하한 사람 수를 돌려줘요. force면 시각·오늘 축하 여부를 무시해요(대시보드 '지금 보내기'). */
export async function runBirthdays(guild: Guild, now = Date.now(), force = false) {
    const s = funSettings(guild.id), today = kstDate(now), st = birthdayState(guild.id);
    // 어제 준 생일 역할은 빼요.
    for (const [uid, date] of Object.entries(st.roles)) {
        if (date === today) continue;
        if (s.birthdayRoleId) await guild.members.fetch(uid).then(m => m.roles.remove(s.birthdayRoleId!, '생일이 지나서 생일 역할 빼기')).catch(() => {});
        setBirthdayRole(guild.id, uid, null);
    }
    const already = st.done === today; // '지금 보내기'로 다시 보낼 때는 포인트·역할을 또 주지 않아요.
    if (!force && (already || kstHour(now) < s.birthdayHour)) return 0;
    const ids = birthdaysOn(guild.id, today);
    markBirthdayDone(guild.id, today);
    if (!ids.length) return 0;
    const members = (await Promise.all(ids.map(id => guild.members.fetch(id).catch(() => null)))).filter(m => m !== null);
    if (!members.length) return 0;
    for (const m of members) {
        if (already) break;
        if (s.birthdayPoints > 0) addPoints(guild.id, m.id, s.birthdayPoints, '생일 선물');
        if (s.birthdayRoleId) { await m.roles.add(s.birthdayRoleId, '생일 축하 역할').catch(e => console.error('생일 역할 주기 실패:', e?.message || e)); setBirthdayRole(guild.id, m.id, today); }
    }
    if (s.birthdayChannelId) {
        const ch = guild.channels.cache.get(s.birthdayChannelId);
        if (ch?.isTextBased() && 'send' in ch) {
            const text = birthdayText(s.birthdayMessage, members.map(m => `<@${m.id}>`).join(', '), members.map(m => m.displayName).join(', '));
            await ch.send({ content: members.map(m => `<@${m.id}>`).join(' '), embeds: [new EmbedBuilder().setColor(0xf7a8c8).setTitle('🎂 생일 축하해요!').setDescription(text + (s.birthdayPoints > 0 ? `\n\n🎁 생일 선물로 **${s.birthdayPoints.toLocaleString()}포인트**를 드렸어요.` : ''))],
                components: withDashboard([], 'birthdays', guild.id, '생일 등록하기', '🎂'), allowedMentions: { users: members.map(m => m.id) } }).catch(e => console.error('생일 축하 메시지 실패:', e?.message || e));
        }
    }
    return members.length;
}

export function startBirthdays(client: Client) {
    const tick = async () => {
        if (isFeatureBlocked('member', 'fun')) return;
        for (const id of funGuildIds()) {
            const guild = client.guilds.cache.get(id);
            if (guild) await runBirthdays(guild).catch(() => console.error('생일 알림 처리 실패'));
        }
    };
    void tick(); setInterval(() => { void tick(); }, 600_000).unref();
}
