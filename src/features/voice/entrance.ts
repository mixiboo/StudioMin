import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember, type VoiceState } from 'discord.js';
import { isStaff } from '../../services/opsShared';
import { findProfanity } from '../../services/profanity';
import { joinTts, SPEAK_PERMS, sessions } from '../../services/tts';
import { isExcluded } from '../../services/ttsDictionary';
import { prepareReading } from '../../services/ttsReading';
import { personal } from '../../services/ttsSettings';
import { dropKey, onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, avatarOf, card, featureStore, formSection, loadPeople, missingPerms, nameOf, needStaff, settingsReply, type Command, type Feature, type Section, modal, pbtn, panelId, row, PanelBody } from '../kit';
import { withDashboard } from '../../utils/dashboardLink';

// 입장 멘트: 음성방에 들어오면 본인이 정한 말을 본인 목소리로 읽어요. 들어옴 알림("○○님이 들어왔어요")을 켜 둔 서버에서는 그 뒤에 이어서 읽어요.

export const LINE_MAX = 60;
export const store = featureStore('entrance', {
    enabled: F.toggle(true, '입장 멘트 사용', { slash: '켜기' }),
    visit: F.toggle(false, '봇이 음성방에 없어도 잠깐 들어와서 읽기', { slash: '잠깐입장', hint: '다 읽으면 바로 나가요. 다른 방에서 읽고 있으면 가지 않아요' }),
    wait: F.int(10, 1, 1440, '한 사람이 다시 들릴 때까지', { unit: '분', slash: '간격', hint: '들락날락해도 이 시간 안에는 한 번만 읽어요' }),
}, () => ({ lines: {} as Record<string, string>, /** 관리진이 쓰지 못하게 한 사람 */ blocked: [] as string[] }));
const last = new Map<string, number>();
export const resetEntrance = () => last.clear();

/** 읽어도 되는 글인지 보고, 저장할 모양으로 돌려줘요. */
function checkLine(guildId: string, userId: string, raw: string) {
    const text = raw.trim().replace(/\s+/g, ' '); if (text.length < 1 || text.length > LINE_MAX) throw new Error(`입장 멘트는 1~${LINE_MAX}자로 적어 주세요.`);
    if (store.get(guildId).blocked.includes(userId)) throw new Error('관리진이 입장 멘트를 쓰지 못하게 해 두었어요.');
    const r = prepareReading(guildId, text); if (!r.text) throw new Error('읽을 수 있는 글자를 적어 주세요.');
    if (findProfanity(r.text, guildId) || findProfanity(r.reading, guildId)) throw new Error('이 서버는 욕설 필터가 켜져 있어서 그 말은 쓸 수 없어요.');
    return text;
}
function setLine(guildId: string, userId: string, raw: string | null) {
    const text = raw === null ? null : checkLine(guildId, userId, raw);
    store.update(guildId, d => { if (text) d.lines[userId] = text; else delete d.lines[userId]; }); return text;
}
/** 들어온 사람의 멘트를 읽어요. 읽었으면 true예요. */
export async function greet(m: GuildMember, channelId: string, now = Date.now()): Promise<boolean> {
    const guild = m.guild, s = store.settings(guild.id), d = store.get(guild.id), line = d.lines[m.id], key = `${guild.id}:${m.id}`;
    if (!s.enabled || !line || d.blocked.includes(m.id) || isExcluded(guild.id, m.id) || now - (last.get(key) ?? 0) < s.wait * 60_000) return false;
    // 저장한 뒤에 욕설 필터나 발음 사전이 바뀌었을 수 있어서 읽기 직전에 다시 봐요.
    const { text, reading } = prepareReading(guild.id, line); if (!text || findProfanity(text, guild.id) || findProfanity(reading, guild.id)) return false;
    let session = sessions.get(guild.id); if (session && session.voiceChannelId !== channelId) return false;
    if (!session) {
        const ch = guild.channels.cache.get(channelId), me = guild.members.me; if (!s.visit || !me || !ch?.permissionsFor(me)?.has(SPEAK_PERMS)) return false;
        session = await joinTts(guild, channelId, true).catch(() => undefined); if (!session || session.voiceChannelId !== channelId) return false;
    }
    try { session.add({ text: reading.slice(0, 200), channelId: '', userId: m.id, settings: personal(guild.id, m.id) }); } catch { return false; }
    last.set(key, now); if (last.size > 2000) for (const [k, t] of last) if (now - t > 86_400_000) last.delete(k);
    return true;
}
function myText(guild: Guild, userId: string) { const line = store.get(guild.id).lines[userId]; return line ? `지금 내 멘트: **${line}**` : '아직 정하지 않았어요. `/입장멘트 정하기`로 정해 보세요.'; }
const data = new SlashCommandBuilder().setName('입장멘트').setDescription('음성방에 들어가면 내가 정한 말을 읽어 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('정하기').setDescription('들어갈 때 읽을 말을 정해요').addStringOption(o => o.setName('말').setDescription('예: 오늘도 즐겁게 놀아요').setRequired(true).setMaxLength(LINE_MAX)))
    .addSubcommand(s => s.setName('보기').setDescription('내 입장 멘트를 봐요'))
    .addSubcommand(s => s.setName('지우기').setDescription('내 입장 멘트를 지워요'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('서버에서 쓸지 정해요 (관리진)'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, () => {
        const sub = i.options.getSubcommand(), guild = i.guild!; if (sub === '설정') { needStaff(actorOf(i as any), 'tts'); return settingsReply(i, 'entrance', store); }
        if (sub === '정하기') setLine(guild.id, i.user.id, i.options.getString('말', true)); if (sub === '지우기') setLine(guild.id, i.user.id, null);
        const s = store.settings(guild.id), off = s.enabled ? s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽어요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.' : '이 서버는 입장 멘트를 꺼 두었어요.';
        return { embeds: [card(sub === '정하기' ? 'ok' : 'info', '🎤 내 입장 멘트', `${myText(guild, i.user.id)}\n\n-# ${off}`)], components: withDashboard([], 'voiceplay', guild.id), allowedMentions: { parse: [] } };
    }),
};
const MINE = { line: F.text('', LINE_MAX, '읽을 말', { ph: '예: 오늘도 즐겁게 놀아요', hint: '비우고 저장하면 지워요. 목소리는 내 TTS 설정을 따라요' }) };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => { const s = store.settings(g.id); return { embeds: [card('info', '🎤 입장 멘트', s.enabled ? `음성방에 들어갈 때 내가 정한 말을 내 TTS 목소리로 읽어 드려요.\n${s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽어요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.'}` : '지금은 입장 멘트를 꺼 두었어요.')], components: withDashboard([row(pbtn('entrance', 'set', '내 멘트 정하기', '🎤', 'blue'), pbtn('entrance', 'mine', '내 멘트 보기', '👀'), pbtn('entrance', 'off', '내 멘트 지우기', '🧹'))], 'voiceplay', g.id) }; },
    press: {
        set: i => i.showModal(modal(panelId('entrance', 'save'), '내 입장 멘트 정하기', [{ id: 't', label: '읽을 말', max: LINE_MAX, ph: '예: 오늘도 즐겁게 놀아요', value: store.get(i.guildId).lines[i.user.id] }])),
        save: i => answer(i, () => { setLine(i.guildId, i.user.id, i.fields.getTextInputValue('t')); return card('ok', '🎤 내 입장 멘트', myText(i.guild, i.user.id)); }),
        mine: i => answer(i, () => card('info', '🎤 내 입장 멘트', store.get(i.guildId).lines[i.user.id] ? myText(i.guild, i.user.id) : '아직 정하지 않았어요. 위의 내 멘트 정하기 버튼을 눌러 주세요.')),
        off: i => answer(i, () => { if (!store.get(i.guildId).lines[i.user.id]) throw new Error('정해 둔 입장 멘트가 없어요.'); setLine(i.guildId, i.user.id, null); return '내 입장 멘트를 지웠어요.'; }),
    },
};
export const entrance: Feature = {
    id: 'entrance', store, panel: JOIN, commands: [command],
    on: {
        voiceStateUpdate: (a: VoiceState, b: VoiceState) => {
            const m = b.member; if (!b.channelId || a.channelId === b.channelId || !m || m.user.bot || !store.get(b.guild.id).lines[m.id]) return;
            // '○○님이 들어왔어요'를 먼저 읽게 조금 기다려요. 그사이 나갔으면 읽지 않아요.
            const ch = b.channelId; setTimeout(() => { if (b.guild.members.cache.get(m.id)?.voice.channelId === ch) void greet(m, ch).catch(() => {}); }, 300).unref();
        },
    },
    userActions: { mine: c => { const v = String(c.b.line ?? ''); const t = setLine(c.guild.id, c.userId, v.trim() ? v : null); return { toast: t ? '입장 멘트를 저장했어요.' : '입장 멘트를 지웠어요.' }; } },
    actions: {
        remove: c => { const id = String(c.b.id ?? ''); store.update(c.guild.id, d => { delete d.lines[id]; if (c.b.block === true && !d.blocked.includes(id)) d.blocked.push(id); }); },
        unblock: c => { store.update(c.guild.id, d => { d.blocked = d.blocked.filter(x => x !== String(c.b.id)); }); },
    },
    sections: async c => {
        const s = store.settings(c.guild.id), d = store.get(c.guild.id), staff = isStaff(c.member, 'tts'), list = Object.entries(d.lines).slice(-100).reverse(); if (staff) await loadPeople(c.guild, [...list.map(x => x[0]), ...d.blocked]);
        return [
            { kind: 'intro', on: s.enabled, text: '음성방에 들어가면 내가 정한 말을 내 TTS 목소리로 읽어 줘요.', commands: ['/입장멘트 정하기', '/입장멘트 보기'], warn: staff && s.visit ? missingPerms(c.guild, 'Connect', 'Speak') : [], buttons: [{ label: '내 목소리 바꾸기', go: 'mytts' }] },
            formSection('내 입장 멘트', MINE, { line: d.lines[c.userId] ?? '' }, c.guild, { action: 'entrance.mine', ok: '저장했어요' }),
            { kind: 'note', title: '언제 들려요?', text: `${s.visit ? '봇이 음성방에 없으면 잠깐 들어와서 읽고 나가요.' : '봇이 그 음성방에 들어와 있을 때 읽어요.'} 나갔다가 바로 다시 들어오면 ${s.wait}분 안에는 다시 읽지 않아요.` },
            ...(staff ? [formSection('서버 설정', store.fields, s, c.guild, { action: 'entrance.save' }),
                { kind: 'list', title: '멤버들의 멘트', empty: '아직 없어요.', items: list.map(([id, text]) => ({ title: nameOf(c.guild, id), text, avatar: avatarOf(c.guild, id), buttons: [{ label: '지우기', action: 'entrance.remove', data: { id }, ok: '지웠어요' }, { label: '지우고 막기', tone: 'danger', action: 'entrance.remove', data: { id, block: true }, confirm: '이 멤버가 입장 멘트를 쓰지 못하게 할까요?', ok: '막았어요' }] })) },
                ...(d.blocked.length ? [{ kind: 'list', title: '쓰지 못하게 한 멤버', empty: '', items: d.blocked.map(id => ({ title: nameOf(c.guild, id), avatar: avatarOf(c.guild, id), buttons: [{ label: '다시 쓰게 하기', action: 'entrance.unblock', data: { id }, ok: '풀었어요' }] })) }] : [])] : []),
        ] as Section[];
    },
};
// 막은 기록은 서버 안전을 위한 것이라 남겨요(경고·제재와 같아요).
onUserDelete('입장 멘트', (guildId, userId) => { if (!store.get(guildId).lines[userId]) return false; store.update(guildId, d => { dropKey(d.lines, userId); }); return true; });
