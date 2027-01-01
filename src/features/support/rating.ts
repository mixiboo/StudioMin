import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { ticketSystem } from '../../utils/ticketSystem';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, featureStore, formSection, kstText, loadPeople, modal, nameOf, needStaff, paused, row, settingsReply, type Command, type Feature, type Section } from '../kit';

// 문의 만족도: 문의가 끝나면 문의한 사람에게 DM으로 별점을 물어봐요. 티켓 채널은 곧 사라져서 DM으로만 물어볼 수 있어요.

const WEEK = 7 * 86_400_000;
interface Ask { userId: string; by: string; type: string; at: number }
interface Rate { id: string; userId: string; by: string; type: string; n: number; text: string; at: number }
export const store = featureStore('rating', {
    enabled: F.toggle(false, '문의 만족도 사용', { slash: '켜기', hint: '문의가 끝나면 문의한 사람에게 DM으로 별점을 물어봐요' }),
    ask: F.area('문의가 잘 해결됐나요? 별점을 남겨 주시면 운영진에게 큰 도움이 돼요.', 500, '물어볼 글', { min: 1 }),
    channelId: F.channel('별점을 알릴 채널', { slash: '채널', hint: '비우면 대시보드에서만 볼 수 있어요' }),
    only: F.int(5, 1, 5, '이 점수 이하만 채널에 알리기', { unit: '점', slash: '알릴점수', hint: '5면 모두 알려요' }),
}, () => ({ asks: {} as Record<string, Ask>, rates: [] as Rate[] }));

export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);
/** 문의가 끝났을 때 불러요. DM이 막혀 있으면 조용히 넘어가요. */
export async function askRating(guild: Guild, x: { userId: string; by: string; type: string }, now = Date.now()): Promise<boolean> {
    const s = store.settings(guild.id); if (!s.enabled || paused('rating')) return false;
    const id = shortId();
    store.update(guild.id, d => { d.asks = Object.fromEntries(Object.entries({ ...d.asks, [id]: { ...x, at: now } }).filter(([, a]) => now - a.at < WEEK)); });
    try {
        const u = await guild.client.users.fetch(x.userId);
        await u.send({ embeds: [card('info', '⭐ 문의는 어떠셨나요?', `**${guild.name}** 서버의 ${x.type} 문의가 끝났어요.\n${s.ask}\n\n-# 별점과 한마디는 이 서버 운영진이 볼 수 있어요. 7일 안에 남겨 주세요.`)], components: [row(...[1, 2, 3, 4, 5].map(n => btn(`rating:s:${guild.id}:${id}:${n}`, `${n}점`, n > 3 ? 'green' : 'gray', { emoji: '⭐' })))] });
        return true;
    } catch { store.update(guild.id, d => { delete d.asks[id]; }); return false; }
}
function give(guildId: string, id: string, userId: string, n: number, now = Date.now()) {
    const a = store.get(guildId).asks[id]; if (!a || a.userId !== userId || now - a.at >= WEEK) throw new Error('별점을 남길 수 있는 시간이 지났거나 이미 남겼어요.');
    if (!(n >= 1 && n <= 5)) throw new Error('별점을 다시 골라 주세요.');
    store.update(guildId, d => { delete d.asks[id]; d.rates = [{ id, userId, by: a.by, type: a.type, n, text: '', at: now }, ...d.rates].slice(0, 500); });
}
async function tell(guild: Guild | undefined, r: Rate, more: boolean) {
    if (!guild) return; const s = store.settings(guild.id), ch = textChannelOf(guild, s.channelId); if (!ch || r.n > s.only) return;
    await ch.send({ embeds: [card(r.n <= 2 ? 'warn' : 'ok', more ? '⭐ 한마디가 도착했어요' : '⭐ 새 별점이 도착했어요', `${stars(r.n)} (${r.n}점)${r.text ? `\n> ${r.text.replace(/\n/g, '\n> ')}` : ''}`, [['문의한 멤버', `<@${r.userId}>`, true], ['문의 종류', r.type, true], ['담당', r.by ? `<@${r.by}>` : '정하지 않음', true]])], components: withDashboard([], 'support', guild.id), allowedMentions: { parse: [] } }).catch(e => console.error('[문의 만족도] 알림을 올리지 못함:', (e as Error)?.message));
}
const avg = (l: Rate[]) => l.length ? l.reduce((a, r) => a + r.n, 0) / l.length : 0;
const recent = (guildId: string, days = 90, now = Date.now()) => store.get(guildId).rates.filter(r => now - r.at < days * 86_400_000);
const data = new SlashCommandBuilder().setName('문의만족도').setDescription('끝난 문의의 별점을 봐요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('평균 별점과 최근 한마디를 봐요'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('켜거나 알림 채널을 정해요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        needStaff(actorOf(i as any), 'tickets'); if (i.options.getSubcommand() === '설정') return settingsReply(i, 'rating', store);
        const l = recent(i.guildId!), said = l.filter(r => r.text).slice(0, 5);
        return { embeds: [card('info', '⭐ 문의 만족도', l.length ? `최근 90일 평균 **${avg(l).toFixed(1)}점** (${l.length}건)` : store.settings(i.guildId!).enabled ? '아직 받은 별점이 없어요.' : '문의 만족도가 꺼져 있어요.', said.length ? [['최근 한마디', said.map(r => `${stars(r.n)} ${r.text.replace(/\n/g, ' ').slice(0, 150)}`).join('\n')]] : [])], components: withDashboard([], 'support', i.guildId!) };
    }),
};
export const rating: Feature = {
    id: 'rating', store, commands: [command],
    // DM에서 누르는 버튼이라 서버 ID를 버튼에 적어 둬요. 별점은 물어본 그 사람만 남길 수 있어요.
    interact: async (i, [what, guildId, id, n]) => {
        const guild = () => { const g = i.client.guilds.cache.get(guildId); return g && managerGuild(g); };
        if (what === 's') return answer(i, async () => {
            give(guildId, id, i.user.id, Number(n)); await tell(guild(), store.get(guildId).rates.find(r => r.id === id)!, false);
            return { embeds: [card('ok', '⭐ 별점을 남겨 주셔서 고마워요', `${stars(Number(n))}\n더 하고 싶은 말이 있으면 한마디를 남겨 주세요.`)], components: [row(btn(`rating:t:${guildId}:${id}`, '한마디 남기기', 'blue', { emoji: '✏️' }))] };
        }, { update: true });
        if (what === 't' && !i.isModalSubmit()) return i.showModal(modal(`rating:t:${guildId}:${id}`, '한마디 남기기', [{ id: 'text', label: '운영진에게 하고 싶은 말', max: 500, min: 1, para: true }]));
        if (what === 't') return answer(i, async () => {
            const r = store.get(guildId).rates.find(x => x.id === id && x.userId === i.user.id), text = i.fields.getTextInputValue('text').trim();
            if (!r) throw new Error('별점 기록을 찾지 못했어요.'); if (r.text) throw new Error('이미 한마디를 남겼어요.'); if (!text) throw new Error('내용을 적어 주세요.');
            store.update(guildId, d => { d.rates = d.rates.map(x => x.id === id ? { ...x, text } : x); }); await tell(guild(), { ...r, text }, true);
            return '한마디를 전했어요. 고마워요.';
        });
    },
    actions: { remove: c => { store.update(c.guild.id, d => { d.rates = d.rates.filter(r => r.id !== c.b.id); }); } },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), l = recent(guild.id), by = new Map<string, Rate[]>(); for (const r of l) if (r.by) by.set(r.by, [...(by.get(r.by) ?? []), r]);
        await loadPeople(guild, [...l.slice(0, 50).map(r => r.userId), ...by.keys()]);
        return [
            { kind: 'intro', on: s.enabled, text: '문의가 끝나면 문의한 사람에게 DM으로 별점을 물어봐요. DM을 막아 둔 사람에게는 물어보지 못해요.', commands: ['/문의만족도 보기', '/문의만족도 설정'], warn: ticketSystem.getSetup(guild.id) ? [] : ['아직 티켓을 설치하지 않았어요. 티켓 메뉴에서 먼저 설치해 주세요.'] },
            { kind: 'stats', items: [{ label: '평균 별점', value: l.length ? `${avg(l).toFixed(1)}점` : '-', hint: '최근 90일' }, { label: '받은 별점', value: `${l.length}건` }, { label: '2점 이하', value: `${l.filter(r => r.n <= 2).length}건` }] },
            formSection('설정', store.fields, s, guild, { action: 'rating.save' }),
            { kind: 'bars', title: '점수별', empty: '아직 받은 별점이 없어요.', items: l.length ? [5, 4, 3, 2, 1].map(n => ({ label: stars(n), value: l.filter(r => r.n === n).length, text: `${l.filter(r => r.n === n).length}건` })) : [] },
            { kind: 'bars', title: '담당자별 평균', note: '"내가 맡을게요"를 누른 사람을 담당으로 봐요.', empty: '담당이 정해진 문의의 별점이 아직 없어요.', items: [...by].map(([id, r]) => ({ label: nameOf(guild, id), value: Math.round(avg(r) * 10) / 10, text: `${avg(r).toFixed(1)}점 (${r.length}건)` })).sort((a, b) => b.value - a.value).slice(0, 15) },
            { kind: 'list', title: '최근 별점', empty: '아직 없어요.', items: l.slice(0, 50).map(r => ({ title: r.userId ? nameOf(guild, r.userId) : '정보를 지운 멤버', avatar: r.userId ? avatarOf(guild, r.userId) : null, sub: `${r.type} · ${kstText(r.at)}`, text: r.text || undefined, badge: `${r.n}점`, tone: r.n <= 2 ? 'warn' as const : 'ok' as const, buttons: [{ label: '지우기', tone: 'danger' as const, action: 'rating.remove', data: { id: r.id }, confirm: '이 별점을 지울까요?', ok: '지웠어요' }] })) },
        ] as Section[];
    },
};
// 점수는 이름 없이 남기고, 누가 남겼는지와 한마디는 지워요.
onUserDelete('문의 만족도', (guildId, userId) => {
    const d = store.get(guildId); if (!Object.values(d.asks).some(a => a.userId === userId || a.by === userId) && !d.rates.some(r => r.userId === userId || r.by === userId)) return false;
    store.update(guildId, x => {
        x.asks = Object.fromEntries(Object.entries(x.asks).filter(([, a]) => a.userId !== userId).map(([k, a]) => [k, a.by === userId ? { ...a, by: '' } : a]));
        x.rates = x.rates.map(r => ({ ...r, ...(r.userId === userId ? { userId: '', text: '' } : {}), ...(r.by === userId ? { by: '' } : {}) }));
    }); return true;
});
