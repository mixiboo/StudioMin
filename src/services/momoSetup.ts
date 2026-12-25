import { whyFailed } from '../utils/botPerms';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Client, type Guild, type OverwriteResolvable, type TextChannel } from 'discord.js';
import { baseName } from './serverDecor';
import { panelMessage as recruitPanel, assertCanPing } from './gameRecruit';
import { panelGameKey, panelMessage as tierPanel, rememberPanel } from './gameTiers';
import { liveRanking, refreshRanking, setLiveRanking } from './liveRanking';
import { postUpdateNow, setUpdateNotice, updateNotice } from './updateNotice';
import { configurePanel } from './ttsPanel';
import { setLevelSettings } from './levels';
import { peekPets, petSettings } from './petData';
import { setPetChannel } from './petRun';

// 민쭌봇 채널 세팅: 카테고리 하나에 민쭌봇 전용 채널 7개를 만들고, 채널마다 맞는 패널을 자동으로 올려요.
// 이미 같은 이름의 카테고리·채널이 있으면 새로 만들지 않고 그대로 써요. 다시 눌러도 패널이 겹쳐 올라가지 않아요.

export const MOMO_COLOR = 0xB9A3E3;
export const MOMO_CATEGORY = '✦ ❤️ 민쭌봇 ✦';
// 이름이 모모였을 때 만든 카테고리·채널도 그대로 찾아 써요.
const LEGACY_CATEGORIES = ['✦ ❤️ 모모 MOMO ✦'];
const LEGACY_CHANNELS: Partial<Record<MomoKey, string[]>> = { tts: ['tts-모모'] };
export const RECRUIT_ROLE = '🎮 게임모집';

export type MomoKey = 'recruit' | 'tier' | 'ranking' | 'update' | 'tts' | 'levelup' | 'pet';
export interface MomoChannel { key: MomoKey; name: string; emoji: string; panel: string; topic: string; readOnly: boolean }
export const MOMO_CHANNELS: MomoChannel[] = [
    { key: 'recruit', name: '게임모집', emoji: '👾', panel: '게임 모집 패널', topic: '버튼을 눌러 같이 게임할 사람을 불러요.', readOnly: true },
    { key: 'tier', name: '게임티어', emoji: '💙', panel: '게임 티어 패널', topic: '버튼으로 내 게임 티어를 등록하고 랭크를 봐요.', readOnly: true },
    { key: 'ranking', name: '실시간-랭킹', emoji: '🏅', panel: '실시간 랭킹 패널', topic: '음성 시간·채팅 횟수·레벨 랭킹이 5분마다 새로 고쳐져요.', readOnly: true },
    { key: 'update', name: '업데이트', emoji: '💙', panel: '업데이트 공지', topic: '민쭌봇의 새 기능 소식이 올라와요.', readOnly: true },
    { key: 'tts', name: 'tts-민쭌봇', emoji: '🟣', panel: 'TTS 패널', topic: '여기에 쓴 글을 민쭌봇이 음성 채널에서 읽어 줘요.', readOnly: false },
    { key: 'levelup', name: '레벨업', emoji: '✨', panel: '레벨업 알림', topic: '레벨이 오르면 여기에 축하 멘트가 올라와요.', readOnly: true },
    { key: 'pet', name: '펫-키우기', emoji: '🐾', panel: '펫 키우기 패널', topic: '대시보드에서 펫을 키우고, 여기서는 레이드와 대항전 소식을 봐요.', readOnly: true },
];
export const channelName = (c: MomoChannel) => `ʚ${c.emoji}ɞ${c.name}`;

// ── 기록 (다시 세팅할 때 패널이 겹치지 않게) ──
type Record_ = { at: number; by?: string; categoryId: string; channels: Partial<Record<MomoKey, string>>; messages: Partial<Record<MomoKey, string>> };
const file = () => path.resolve(process.env.MOMO_SETUP_FILE || 'data/momo-setup.json');
function load(): Record<string, Record_> {
    try { const d = JSON.parse(fs.readFileSync(file(), 'utf8')); if (d && typeof d === 'object') return d; } catch { /* 처음이면 빈 파일 */ }
    return {};
}
function save(d: Record<string, Record_>) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file() + '.tmp', JSON.stringify(d, null, 2)); fs.renameSync(file() + '.tmp', file());
}
export const momoSetupRecord = (guildId: string): Record_ | undefined => load()[guildId];

const norm = (s: string) => baseName(s).toLowerCase().replace(/[\s\-_]+/g, '');
const findCategory = (guild: Guild) => [...guild.channels.cache.values()].find(c => c.type === ChannelType.GuildCategory && [MOMO_CATEGORY, ...LEGACY_CATEGORIES].some(n => norm(c.name) === norm(n)));
const findChannel = (guild: Guild, parentId: string | undefined, c: MomoChannel) => parentId
    ? [...guild.channels.cache.values()].find(x => x.type === ChannelType.GuildText && x.parentId === parentId && [c.name, ...(LEGACY_CHANNELS[c.key] ?? [])].some(n => norm(x.name) === norm(n))) as TextChannel | undefined
    : undefined;
const findRecruitRole = (guild: Guild) => [...guild.roles.cache.values()].find(r => !r.managed && r.id !== guild.id && norm(r.name) === norm(RECRUIT_ROLE));

/** 적용하면 무엇이 만들어지는지 알려 줘요. */
export function momoSetupPlan(guild: Guild, recruitRoleId?: string) {
    const cat = findCategory(guild);
    const role = recruitRoleId ? guild.roles.cache.get(recruitRoleId) : findRecruitRole(guild);
    return {
        category: { name: cat?.name ?? MOMO_CATEGORY, existingId: cat?.id ?? null },
        channels: MOMO_CHANNELS.map(c => {
            const found = findChannel(guild, cat?.id, c);
            return { key: c.key, name: found?.name ?? channelName(c), panel: c.panel, topic: c.topic, readOnly: c.readOnly, existingId: found?.id ?? null };
        }),
        recruitRole: role ? { id: role.id, name: role.name, existing: true } : { id: null, name: RECRUIT_ROLE, existing: false },
        done: !!momoSetupRecord(guild.id),
    };
}

export function planEmbed(plan: ReturnType<typeof momoSetupPlan>) {
    const lines = plan.channels.map(c => `${c.existingId ? '♻️' : '➕'} **#${c.name}** → ${c.panel}`);
    return new EmbedBuilder().setColor(MOMO_COLOR).setTitle('✨ 민쭌봇 채널 세팅')
        .setDescription([
            `**${plan.category.name}** 카테고리${plan.category.existingId ? '(이미 있어요)' : ''} 안에 다음 채널이 생성돼요.`, '',
            ...lines, '',
            `🎮 게임 모집 패널은 **${plan.recruitRole.name}** 역할을 불러요.${plan.recruitRole.existing ? '' : ' (역할이 없어서 새로 만들어요)'}`,
            '🔒 게임모집·게임티어·랭킹·업데이트·레벨업·펫 채널은 멤버가 글을 못 쓰고 버튼만 눌러요.',
            '♻️ 표시는 이미 있는 채널이라 그대로 쓰고, 패널만 설치해요.',
        ].join('\n'))
        .setFooter({ text: '적용하기를 누르면 바로 만들어요. 대시보드 > 민쭌봇 채널 세팅에서도 할 수 있어요.' });
}

export interface StepResult { key: MomoKey | 'category' | 'role'; label: string; ok: boolean; note: string; channelId?: string }

/** 카테고리와 채널을 만들고 패널을 설치해요. 한 단계가 실패해도 나머지는 계속해요. */
export async function applyMomoSetup(client: Client, guild: Guild, opts: { recruitRoleId?: string; readOnly?: boolean } = {}, by?: string) {
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) throw new Error('봇에 채널 관리 권한이 필요해요.');
    const readOnly = opts.readOnly !== false;
    const all = load();
    const prev = all[guild.id];
    const results: StepResult[] = [];

    // 1) 카테고리
    let cat = findCategory(guild) ?? (prev?.categoryId ? guild.channels.cache.get(prev.categoryId) : undefined);
    if (!cat || cat.type !== ChannelType.GuildCategory) {
        cat = await guild.channels.create({ name: MOMO_CATEGORY, type: ChannelType.GuildCategory, reason: '민쭌봇 채널 세팅' });
        results.push({ key: 'category', label: '카테고리', ok: true, note: `${cat.name} 카테고리를 만들었어요.`, channelId: cat.id });
    } else results.push({ key: 'category', label: '카테고리', ok: true, note: `${cat.name} 카테고리를 그대로 써요.`, channelId: cat.id });
    const rec: Record_ = { at: Date.now(), by, categoryId: cat.id, channels: { ...prev?.channels }, messages: { ...prev?.messages } };

    // 2) 채널
    const chans: Partial<Record<MomoKey, TextChannel>> = {};
    for (const c of MOMO_CHANNELS) {
        try {
            let ch = findChannel(guild, cat.id, c);
            const recorded = rec.channels[c.key] ? guild.channels.cache.get(rec.channels[c.key]!) : undefined;
            if (!ch && recorded?.type === ChannelType.GuildText && recorded.parentId === cat.id) ch = recorded as TextChannel;
            if (!ch) {
                const overwrites: OverwriteResolvable[] = [{ id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory] }];
                if (readOnly && c.readOnly) overwrites.push({ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] });
                ch = await guild.channels.create({ name: channelName(c), type: ChannelType.GuildText, parent: cat.id, topic: c.topic, permissionOverwrites: overwrites, reason: '민쭌봇 채널 세팅' }) as TextChannel;
                if (rec.channels[c.key] !== ch.id) delete rec.messages[c.key];
            }
            rec.channels[c.key] = ch.id;
            chans[c.key] = ch;
        } catch (e) {
            results.push({ key: c.key, label: channelName(c), ok: false, note: `채널을 만들지 못했어요: ${whyFailed(e)}` });
        }
    }

    // 3) 패널
    const existsMsg = async (ch: TextChannel, id?: string) => !!id && !!(await ch.messages.fetch(id).catch(() => null));
    const steps: Record<MomoKey, (ch: TextChannel) => Promise<string>> = {
        recruit: async ch => {
            let role = opts.recruitRoleId ? guild.roles.cache.get(opts.recruitRoleId) : findRecruitRole(guild);
            if (!role) {
                if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) throw new Error('게임 모집 역할을 만들려면 봇에 역할 관리 권한이 필요해요.');
                role = await guild.roles.create({ name: RECRUIT_ROLE, mentionable: true, colors: { primaryColor: MOMO_COLOR }, reason: '민쭌봇 채널 세팅: 게임 모집 알림 역할' });
                results.push({ key: 'role', label: '역할', ok: true, note: `${role.name} 역할을 만들었어요. 알림을 받고 싶은 멤버에게 주세요.` });
            }
            await assertCanPing(guild, role.id);
            if (await existsMsg(ch, rec.messages.recruit)) return '패널이 이미 있어요.';
            const m = await ch.send(recruitPanel(role.id));
            rec.messages.recruit = m.id;
            return `게임 모집 패널을 올렸어요. (<@&${role.id}> 역할을 불러요)`;
        },
        tier: async ch => {
            if (await existsMsg(ch, rec.messages.tier)) return '패널이 이미 있어요.';
            const key = panelGameKey(guild.id);
            const m = await ch.send(tierPanel(guild.id, key, guild));
            rememberPanel(m.id, { guildId: guild.id, channelId: ch.id, game: key });
            rec.messages.tier = m.id;
            return '게임 티어 패널을 올렸어요.';
        },
        ranking: async ch => {
            const old = liveRanking(guild.id);
            setLiveRanking(guild.id, { channelId: ch.id, messageId: old?.channelId === ch.id ? old.messageId : undefined });
            await refreshRanking(client, guild.id);
            return '실시간 랭킹을 띄웠어요. 5분마다 새로 고쳐져요.';
        },
        update: async ch => {
            const already = updateNotice(guild.id).enabled && updateNotice(guild.id).channelId === ch.id;
            setUpdateNotice(guild.id, { channelId: ch.id, enabled: true });
            if (already && rec.messages.update) return '업데이트 공지가 이미 이 채널로 정해져 있어요.';
            const e = await postUpdateNow(client, guild);
            rec.messages.update = e.id;
            return `업데이트 공지 채널로 정하고 최근 소식 "${e.title}"을 올렸어요.`;
        },
        tts: async ch => { await configurePanel(guild, ch); return 'TTS 전용 채널로 정하고 패널을 올렸어요. 여기에 쓰면 자동으로 읽어요.'; },
        levelup: async ch => {
            setLevelSettings(guild.id, { announceChannelId: ch.id });
            if (!(await existsMsg(ch, rec.messages.levelup))) {
                const m = await ch.send({ embeds: [new EmbedBuilder().setColor(MOMO_COLOR).setTitle('✨ 레벨업 알림')
                    .setDescription('채팅하거나 음성 채널에서 함께 놀면 경험치가 쌓여요.\n레벨이 오르면 이 채널에 축하 멘트가 올라와요! 🎉\n\n내 레벨은 `/레벨`, 순위는 `/순위`로 볼 수 있어요.')] });
                rec.messages.levelup = m.id;
            }
            return '레벨업 알림 채널로 정했어요.';
        },
        pet: async ch => {
            const cur = petSettings(guild.id).channelId;
            if (cur && cur !== ch.id && guild.channels.cache.has(cur)) return `펫 패널은 이미 <#${cur}> 채널에 있어서 그대로 뒀어요. 옮기려면 /펫관리 패널 을 써 주세요.`;
            if (cur === ch.id && await existsMsg(ch, peekPets(guild.id).panelId ?? undefined)) return '패널이 이미 있어요.';
            await setPetChannel(guild, ch);
            return '펫 키우기 패널을 올렸어요. 레이드 소식도 여기에 올라와요.';
        },
    };
    for (const c of MOMO_CHANNELS) {
        const ch = chans[c.key];
        if (!ch) continue;
        try { results.push({ key: c.key, label: ch.name, ok: true, note: await steps[c.key](ch), channelId: ch.id }); }
        catch (e) { results.push({ key: c.key, label: ch.name, ok: false, note: whyFailed(e), channelId: ch.id }); }
    }
    all[guild.id] = rec;
    save(all);
    return { categoryId: cat.id, results, ok: results.every(r => r.ok) };
}

export function resultText(r: { results: StepResult[] }) {
    return r.results.map(x => `${x.ok ? '✅' : '⚠️'} ${x.channelId && x.key !== 'category' ? `<#${x.channelId}>` : x.label} ${x.note}`).join('\n');
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => { const d = load(); return dropKey(d, id) && (save(d), true); });
