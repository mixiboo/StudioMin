import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { addPoints, checkedInToday, checkin, funUser, giveTitle, onFun } from '../../services/fun';
import { isStaff } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { dropKey, onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, btn, card, featureStore, formSection, kstDay, loadPeople, nameOf, needStaff, paused, row, settingsReply, type Command, type Feature, type Section, pbtn, PanelBody } from '../kit';

// 출석 달력: 출석하면 그날 칸에 도장이 찍혀요. 한 달에 정한 만큼 모으면 그달에만 받을 수 있는 한정 뱃지(칭호)와 포인트를 줘요.

const MONTH_BADGE = ['❄️ 눈꽃', '💌 러브레터', '🌱 새싹', '🌸 벚꽃', '🎈 풍선', '☔ 장마', '🌊 파도', '🍉 수박', '🌾 들판', '🍁 단풍', '🍂 낙엽', '🎄 트리'], KEEP = 12;
interface Data { /** 사람 → 달 → 출석한 날 */ days: Record<string, Record<string, number[]>>; /** 사람 → 뱃지를 받은 달 */ badges: Record<string, string[]> }
export const store = featureStore('stamps', {
    need: F.int(20, 3, 28, '한정 뱃지에 필요한 도장', { unit: '개', slash: '도장' }),
    reward: F.int(300, 0, 100_000, '뱃지와 함께 줄 포인트', { unit: '포인트', slash: '포인트' }),
}, (): Data => ({ days: {}, badges: {} }));
export const badgeName = (month: string) => `${MONTH_BADGE[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}.${Number(month.slice(5))}`;
const DAY = 86_400_000, dayBefore = (d: string, k: number) => new Date(Date.parse(d + 'T00:00:00Z') - k * DAY).toISOString().slice(0, 10);
/** 도장을 찍어요. 이 기능이 생기기 전부터 이어 온 연속 출석도 함께 채워요. */
export function stamp(guildId: string, userId: string) {
    const u = funUser(guildId, userId), today = u.lastCheckin; if (!today) return; const s = store.settings(guildId), month = today.slice(0, 7); let won = false;
    store.update(guildId, d => {
        const mine = d.days[userId] ??= {}, put = (x: string) => { const m = mine[x.slice(0, 7)] ??= [], n = Number(x.slice(8)); if (!m.includes(n)) m.push(n); };
        if (!Object.keys(mine).length) for (let k = 1; k < Math.min(u.streak, 62); k++) put(dayBefore(today, k)); put(today);
        d.days[userId] = Object.fromEntries(Object.entries(mine).sort((a, b) => b[0].localeCompare(a[0])).slice(0, KEEP));
        const b = d.badges[userId] ??= []; if (mine[month].length >= s.need && !b.includes(month)) { b.push(month); won = true; } if (!b.length) delete d.badges[userId];
    });
    if (won) { giveTitle(guildId, userId, badgeName(month)); if (s.reward) addPoints(guildId, userId, s.reward, `${Number(month.slice(5))}월 출석 도장`); }
}
onFun((event, guildId, userId) => { if (event === 'checkin' && !paused('stamps')) stamp(guildId, userId); });
function weeks(month: string) { const first = new Date(month + '-01T00:00:00Z').getUTCDay(), last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(), cells = [...Array(first).fill(0), ...Array.from({ length: last }, (_, k) => k + 1)]; while (cells.length % 7) cells.push(0); return Array.from({ length: cells.length / 7 }, (_, k) => cells.slice(k * 7, k * 7 + 7) as number[]); }
const daysOf = (guildId: string, userId: string, month: string) => store.get(guildId).days[userId]?.[month] ?? [];
/** 달력 한 장. 숫자 칸 폭이 같아지게 코드 칸에 그려요. */
export function calendar(guildId: string, userId: string, month = kstDay().slice(0, 7)) {
    const got = daysOf(guildId, userId, month); return ['일 월 화 수 목 금 토'.split(' ').join('  '), ...weeks(month).map(w => w.map(d => !d ? '   ' : got.includes(d) ? ' ● ' : String(d).padStart(2) + ' ').join(' '))].join('\n');
}
function progress(guildId: string, userId: string, month: string) { const s = store.settings(guildId), n = daysOf(guildId, userId, month).length, name = badgeName(month); return n >= s.need ? `도장 **${n}개**를 모아서 **${name}** 뱃지를 받았어요.` : `도장 **${n}개** · ${s.need - n}개 더 모으면 **${name}** 뱃지${s.reward ? `와 ${s.reward.toLocaleString('ko-KR')} 포인트` : ''}를 받아요.`; }
function view(guildId: string, userId: string, month: string) {
    const now = month === kstDay().slice(0, 7), mine = store.get(guildId).badges[userId] ?? [];
    return { embeds: [card('info', `📅 ${Number(month.slice(5))}월 출석 달력`, `\`\`\`\n${calendar(guildId, userId, month)}\n\`\`\`\n${progress(guildId, userId, month)}`, mine.length ? [['모은 한정 뱃지', mine.slice(-12).map(badgeName).join(' · ')]] : [])], components: withDashboard(now && !checkedInToday(guildId, userId) ? [row(btn('stamps:go', '오늘 출석하기', 'blue'))] : [], 'together', guildId) };
}
const readMonth = (v: number | null) => { const now = kstDay(), y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)); if (!v) return now.slice(0, 7); return `${v > m ? y - 1 : y}-${String(v).padStart(2, '0')}`; };
const data = new SlashCommandBuilder().setName('출석달력').setDescription('출석 도장을 모아 그달에만 나오는 뱃지를 받아요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 출석 달력을 봐요').addIntegerOption(o => o.setName('월').setDescription('비우면 이번 달').setMinValue(1).setMaxValue(12)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('필요한 도장과 포인트를 정해요 (관리진)'), store.fields));
const command: Command = { data, execute: (i: ChatInputCommandInteraction) => answer(i, () => { if (i.options.getSubcommand() === '설정') { needStaff(actorOf(i as any), 'fun'); return settingsReply(i, 'stamps', store); } return view(i.guildId!, i.user.id, readMonth(i.options.getInteger('월'))); }) };
const go = (guildId: string, userId: string) => { const r = checkin(guildId, userId); if (r.already) throw new Error('오늘은 이미 출석했어요. 내일 또 만나요.'); return r; };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => { const s = store.settings(g.id), m = kstDay().slice(0, 7); return { embeds: [card('info', `📅 ${Number(m.slice(5))}월 출석 달력`, `출석할 때마다 도장이 찍혀요. 이번 달에 **${s.need}개**를 모으면 **${badgeName(m)}** 뱃지${s.reward ? `와 ${s.reward.toLocaleString('ko-KR')} 포인트` : ''}를 드려요.`)], components: withDashboard([row(pbtn('stamps', 'go', '오늘 출석하기', '✅', 'blue'), pbtn('stamps', 'mine', '내 달력 보기', '📅'))], 'together', g.id) }; },
    press: { go: i => answer(i, () => { go(i.guildId, i.user.id); return view(i.guildId, i.user.id, kstDay().slice(0, 7)); }), mine: i => answer(i, () => view(i.guildId, i.user.id, kstDay().slice(0, 7))) },
};
export const stamps: Feature = {
    id: 'stamps', store, panel: JOIN, commands: [command], isOn: () => null,
    interact: i => answer(i, () => { go(i.guildId, i.user.id); return view(i.guildId, i.user.id, kstDay().slice(0, 7)); }, { update: true }),
    userActions: { go: c => ({ toast: `출석했어요. ${go(c.guild.id, c.userId).gained.toLocaleString('ko-KR')} 포인트를 받았어요.` }) },
    sections: async c => {
        const id = c.guild.id, month = kstDay().slice(0, 7), got = daysOf(id, c.userId, month), d = store.get(id), s = store.settings(id), today = checkedInToday(id, c.userId);
        const top = Object.entries(d.days).map(([u, m]) => [u, m[month]?.length ?? 0] as const).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 10); await loadPeople(c.guild, top.map(x => x[0]));
        return [
            { kind: 'intro', text: `한 달에 도장 ${s.need}개를 모으면 그달에만 나오는 뱃지를 받아요. 받은 뱃지는 칭호로 달 수 있어요.`, commands: ['/출석달력 보기'], buttons: today ? [] : [{ label: '오늘 출석하기', tone: 'primary', action: 'stamps.go' }] },
            { kind: 'table', title: `${Number(month.slice(5))}월 달력`, note: progress(id, c.userId, month).replace(/\*\*/g, ''), head: '일월화수목금토'.split(''), rows: weeks(month).map(w => w.map(x => !x ? '' : got.includes(x) ? '✅' : String(x))), empty: '' },
            { kind: 'list', title: '모은 한정 뱃지', grid: true, empty: '아직 없어요.', items: (d.badges[c.userId] ?? []).slice().reverse().map(m => ({ title: badgeName(m), sub: `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`, buttons: [{ label: '칭호로 달기', go: 'shop' }] })) },
            { kind: 'bars', title: '이번 달에 도장이 많은 멤버', empty: '아직 없어요.', items: top.map(([u, value]) => ({ label: nameOf(c.guild, u), value, text: `${value}개`, mine: u === c.userId })) },
            ...(isStaff(c.member, 'fun') ? [formSection('서버 설정', store.fields, s, c.guild, { action: 'stamps.save' })] : []),
        ] as Section[];
    },
};
onUserDelete('출석 달력', (guildId, userId) => { const d = store.get(guildId); if (!d.days[userId] && !d.badges[userId]) return false; store.update(guildId, x => { dropKey(x.days, userId); dropKey(x.badges, userId); }); return true; });
