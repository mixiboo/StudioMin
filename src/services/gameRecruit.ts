import { whyFailed } from '../utils/botPerms';
import { cleanOnLeave } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, Interaction, LabelBuilder, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, escapeMarkdown, type Guild } from 'discord.js';
import { GAME_PRESETS, OTHER_GAME, findGameIcon, loadGameIcons, presetByValue } from './gameIcons';
import { withDashboard } from '../utils/dashboardLink';

// 게임 모집: 패널 버튼 → 게임 고르기·인원 입력 → 정한 역할을 태그해서 모집 알림.
// 모집 메시지의 수락/거절 상태는 data/recruits.json에 저장해서 봇이 다시 켜져도 이어집니다.

export const RECRUIT_COLOR = 0xB9A3E3;
export const DONE_COLOR = 0x7ED9A6;
export const CLOSED_COLOR = 0x8E8E9A;
export const COOLDOWN_MS = 60_000;
const KEEP_MS = 7 * 86_400_000;
const cooldowns = new Map<string, number>();

export interface Decline { id: string; reason: string }
export interface Recruit {
    guildId: string; channelId: string; userId: string; roleId: string;
    game: string; needed?: number; at: number; icon?: string;
    accepted: string[]; declined: Decline[]; closed?: boolean;
}

type Data = { recruits: Record<string, Recruit> };
const file = path.resolve(process.env.RECRUITS_FILE || 'data/recruits.json');
let data: Data = { recruits: {} };
try {
    if (fs.existsSync(file)) {
        const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (loaded && typeof loaded.recruits === 'object') data = loaded;
    }
} catch { console.error('[게임모집] 저장 파일을 읽지 못해 새로 시작해요.'); }
function save() {
    const now = Date.now();
    for (const [id, r] of Object.entries(data.recruits)) if (now - r.at > KEEP_MS) delete data.recruits[id];
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(data));
    fs.renameSync(file + '.tmp', file);
}
export const getRecruit = (id: string) => data.recruits[id];
export function saveRecruit(id: string, r: Recruit) { data.recruits[id] = r; save(); }
/** 서버의 최근 모집 (최근 것 먼저, 웹 대시보드용) */
export function listRecruits(guildId: string, limit = 30) {
    return Object.entries(data.recruits).filter(([, r]) => r.guildId === guildId).sort((a, b) => b[1].at - a[1].at).slice(0, limit);
}
/** 웹에서 마감: 저장하고 디스코드 메시지도 고칩니다. */
export async function closeRecruit(client: { channels: { fetch(id: string): Promise<any> } }, guildId: string, messageId: string) {
    const r = data.recruits[messageId];
    if (!r || r.guildId !== guildId) throw new Error('모집을 찾지 못했어요.');
    if (r.closed) throw new Error('이미 마감된 모집이에요.');
    r.closed = true; saveRecruit(messageId, r);
    try {
        const ch = await client.channels.fetch(r.channelId);
        const msg = await ch?.messages?.fetch(messageId);
        await msg?.edit({ embeds: [recruitEmbed(r)], components: recruitButtons(r), allowedMentions: { parse: [] } });
    } catch { /* 메시지가 지워졌으면 저장만 */ }
    return r;
}

/** 한국 시간 기준 "오후 9시 39분 39초" */
export function kstClock(at: number) {
    const d = new Date(at + 9 * 3_600_000);
    const h = d.getUTCHours();
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h < 12 ? '오전' : '오후'} ${h12}시 ${d.getUTCMinutes()}분 ${d.getUTCSeconds()}초`;
}

export const remaining = (r: Recruit) => r.needed === undefined ? undefined : Math.max(0, r.needed - r.accepted.length);
export const isFull = (r: Recruit) => r.needed !== undefined && r.accepted.length >= r.needed;

function peopleLine(r: Recruit) {
    if (r.needed === undefined) return '제한 없음';
    const left = remaining(r)!;
    return left ? `${left}명 (${r.accepted.length}/${r.needed})` : `모집 완료 (${r.accepted.length}/${r.needed})`;
}

export function recruitEmbed(r: Recruit) {
    const lines = [
        `**부른 사람** : <@${r.userId}>`,
        `**대상** : <@&${r.roleId}>`,
        `**호출 시간** : ${kstClock(r.at)}`,
        `**게임** : ${escapeMarkdown(r.game)}`,
        `**필요한 인원** : ${peopleLine(r)}`,
        `**수락한 인원** : ${r.accepted.length ? r.accepted.map(id => `<@${id}>`).join(', ') : '아직 없음'}`,
    ];
    if (r.declined.length) {
        lines.push('', '**거절한 인원**');
        for (const d of r.declined.slice(-10)) lines.push(`<@${d.id}> · ${escapeMarkdown(d.reason)}`);
        if (r.declined.length > 10) lines.push(`외 ${r.declined.length - 10}명`);
    }
    const embed = new EmbedBuilder()
        .setColor(r.closed ? CLOSED_COLOR : isFull(r) ? DONE_COLOR : RECRUIT_COLOR)
        .setTitle(`🎮 ${r.game}${r.closed ? ' · 모집 마감' : isFull(r) ? ' · 모집 완료' : ''}`)
        .setDescription(lines.join('\n'))
        .setFooter({ text: r.closed ? '마감된 모집이에요.' : '수락 또는 거절 버튼을 눌러 주세요. 수락은 한 번 더 누르면 취소돼요.' });
    if (r.icon) embed.setThumbnail(r.icon);
    return embed;
}

export function recruitButtons(r: Recruit) {
    const ended = Boolean(r.closed);
    return withDashboard([new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId('recruit:accept').setLabel('수락').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(ended || isFull(r)),
        new ButtonBuilder().setCustomId('recruit:decline').setLabel('거절').setEmoji('❌').setStyle(ButtonStyle.Danger).setDisabled(ended),
        new ButtonBuilder().setCustomId('recruit:close').setLabel('마감').setStyle(ButtonStyle.Secondary).setDisabled(ended),
    )], 'recruit', r.guildId, '모집 현황');
}

export function recruitMessage(r: Recruit) {
    return {
        content: `<@${r.userId}> 님이 게임 모집을 시작했어요! <@&${r.roleId}>`,
        embeds: [recruitEmbed(r)],
        components: recruitButtons(r),
        allowedMentions: { users: [r.userId], roles: [r.roleId] },
    };
}

/** 인원: 1~99 숫자. "2", "2명" 모두 받습니다. 비우면 제한 없음 */
export function parseNeeded(raw: string | number | null | undefined) {
    if (raw === null || raw === undefined) return undefined;
    const v = String(raw).trim().replace(/\s*명$/, '');
    if (!v) return undefined;
    if (!/^\d{1,2}$/.test(v) || Number(v) < 1) throw new Error('필요한 인원은 1~99 사이 숫자로 적어 주세요. 예: 2');
    return Number(v);
}

export function normalizeGame(raw: string) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (!v) throw new Error('게임 이름을 적어 주세요.');
    return v.slice(0, 80);
}

/** 고른 게임(목록 값)과 직접 적은 이름으로 최종 게임 이름을 정합니다. */
export function resolveGame(choice: string | null | undefined, custom: string | null | undefined) {
    if (choice && choice !== OTHER_GAME) {
        const p = presetByValue(choice);
        if (p) return p.label;
    }
    if (!custom?.trim()) throw new Error('"기타"를 골랐다면 게임 이름을 직접 적어 주세요.');
    return normalizeGame(custom);
}

/** 같은 사람이 너무 자주 역할을 태그하지 못하게 막습니다. 남은 초를 돌려주고, 0이면 통과 */
export function checkCooldown(guildId: string, userId: string, now = Date.now()) {
    const key = `${guildId}:${userId}`;
    const last = cooldowns.get(key);
    const left = last === undefined ? 0 : last + COOLDOWN_MS - now;
    if (left > 0) return Math.ceil(left / 1000);
    cooldowns.set(key, now);
    return 0;
}
export const resetCooldowns = () => cooldowns.clear();

export function panelMessage(roleId: string, description?: string | null, guildId?: string) {
    const embed = new EmbedBuilder()
        .setColor(RECRUIT_COLOR)
        .setTitle('🎮 게임 모집')
        .setDescription((description?.trim() || '같이 게임할 사람을 부르고 싶다면 아래 버튼을 눌러 주세요!') + `\n\n버튼을 누르면 <@&${roleId}> 역할을 가진 분들께 알림이 가요.`);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`recruit:open:${roleId}`).setLabel('게임 모집').setEmoji('🎮').setStyle(ButtonStyle.Primary),
    );
    return { embeds: [embed], components: withDashboard([row], 'recruit', guildId, '대시보드에서 모집'), allowedMentions: { parse: [] as [] } };
}

export function recruitModal(roleId: string) {
    return new ModalBuilder().setCustomId(`recruit:modal:${roleId}`).setTitle('게임 모집').addLabelComponents(
        new LabelBuilder().setLabel('게임').setDescription('목록에 없으면 "기타"를 고르고 아래에 직접 적어 주세요.').setStringSelectMenuComponent(
            new StringSelectMenuBuilder().setCustomId('game').setPlaceholder('게임을 골라 주세요').setRequired(true).addOptions(
                ...GAME_PRESETS.map(p => ({ label: p.label, value: p.value })),
                { label: '기타 (직접 입력)', value: OTHER_GAME },
            )),
        new LabelBuilder().setLabel('기타 게임 이름').setDescription('"기타"를 골랐을 때만 적어 주세요.').setTextInputComponent(
            new TextInputBuilder().setCustomId('custom').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(80).setPlaceholder('예: 몬스터 헌터 와일즈')),
        new LabelBuilder().setLabel('필요한 인원 (선택)').setDescription('비우면 인원 제한 없이 모집해요.').setTextInputComponent(
            new TextInputBuilder().setCustomId('people').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(4).setPlaceholder('예: 2')),
    );
}

export function declineModal(messageId: string) {
    return new ModalBuilder().setCustomId(`recruit:declined:${messageId}`).setTitle('게임 모집 거절').addLabelComponents(
        new LabelBuilder().setLabel('거절 사유').setTextInputComponent(
            new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100).setPlaceholder('예: 지금은 일이 있어서요')),
    );
}

/** 역할을 태그할 수 있는지 확인 (역할이 멘션 허용이거나 봇에 '모든 역할 멘션' 권한) */
export async function assertCanPing(guild: Guild, roleId: string) {
    const role = guild.roles.cache.get(roleId) ?? await guild.roles.fetch(roleId).catch(() => null);
    if (!role) throw new Error('대상 역할을 찾지 못했어요. 관리자에게 패널을 다시 만들어 달라고 해 주세요.');
    if (role.id === guild.id) throw new Error('@everyone 역할은 게임 모집 대상으로 쓸 수 없어요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!role.mentionable && !me.permissions.has(PermissionFlagsBits.MentionEveryone)) {
        throw new Error(`봇이 <@&${role.id}> 역할을 태그할 수 없어요. 역할 설정에서 "누구나 이 역할을 @멘션하도록 허용"을 켜거나, 봇에 "@everyone, @here, 모든 역할 멘션하기" 권한을 주세요.`);
    }
    return role;
}

/** 실제로 채널에 모집 알림을 보냅니다. */
export async function sendRecruit(i: { guild: Guild | null; channel: any; user: { id: string } }, roleId: string, game: string, needed?: number) {
    if (!i.guild || !i.channel || !('send' in i.channel)) throw new Error('서버 채팅 채널에서만 사용할 수 있어요.');
    await assertCanPing(i.guild, roleId);
    const me = i.guild.members.me ?? await i.guild.members.fetchMe();
    if ('permissionsFor' in i.channel && !i.channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        throw new Error('봇에 이 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
    }
    const left = checkCooldown(i.guild.id, i.user.id);
    if (left) throw new Error(`게임 모집은 ${left}초 뒤에 다시 할 수 있어요.`);
    let icon = findGameIcon(game);
    if (!icon) { await loadGameIcons().catch(() => {}); icon = findGameIcon(game); }
    const r: Recruit = { guildId: i.guild.id, channelId: i.channel.id, userId: i.user.id, roleId, game, needed, at: Date.now(), icon, accepted: [], declined: [] };
    const msg = await i.channel.send(recruitMessage(r));
    try { saveRecruit(msg.id, r); } catch { console.error('[게임모집] 모집 저장 실패'); }
    return msg;
}

/** 수락 버튼: 누르면 수락, 한 번 더 누르면 취소. 결과 안내 문구를 돌려줍니다. */
export function toggleAccept(r: Recruit, userId: string) {
    if (r.closed) throw new Error('이미 마감된 모집이에요.');
    if (userId === r.userId) throw new Error('모집한 사람은 수락하지 않아도 이미 포함돼 있어요.');
    if (r.accepted.includes(userId)) { r.accepted = r.accepted.filter(x => x !== userId); return '수락을 취소했어요.'; }
    if (isFull(r)) throw new Error('이미 인원이 다 찼어요.');
    r.accepted.push(userId);
    r.declined = r.declined.filter(d => d.id !== userId);
    return '✅ 수락했어요! 한 번 더 누르면 취소돼요.';
}

export function addDecline(r: Recruit, userId: string, reason: string) {
    if (r.closed) throw new Error('이미 마감된 모집이에요.');
    if (userId === r.userId) throw new Error('모집한 사람은 거절할 수 없어요. 그만하려면 마감 버튼을 눌러 주세요.');
    const text = reason.trim().replace(/\s+/g, ' ').slice(0, 100);
    if (!text) throw new Error('거절 사유를 적어 주세요.');
    r.accepted = r.accepted.filter(x => x !== userId);
    r.declined = [...r.declined.filter(d => d.id !== userId), { id: userId, reason: text }];
    return text;
}

async function replyError(i: any, error: unknown) {
    const content = whyFailed(error, '게임 모집 처리에 실패했어요.');
    if (!(error instanceof Error)) console.error('[게임모집] 처리 오류:', error);
    if (i.replied || i.deferred) await i.followUp({ content, ephemeral: true, allowedMentions: { parse: [] } }).catch(() => {});
    else await i.reply({ content, ephemeral: true, allowedMentions: { parse: [] } }).catch(() => {});
}

export async function handleRecruitInteraction(i: Interaction): Promise<boolean> {
    if (i.isButton() && i.customId.startsWith('recruit:open:')) {
        await i.showModal(recruitModal(i.customId.slice('recruit:open:'.length)));
        return true;
    }
    if (i.isModalSubmit() && i.customId.startsWith('recruit:modal:')) {
        try {
            const game = resolveGame(i.fields.getStringSelectValues('game')[0], i.fields.getTextInputValue('custom'));
            const needed = parseNeeded(i.fields.getTextInputValue('people'));
            await i.deferReply({ ephemeral: true });
            await sendRecruit(i as any, i.customId.slice('recruit:modal:'.length), game, needed);
            await i.editReply('🎮 게임 모집 알림을 보냈어요.');
        } catch (error) { await replyError(i, error); }
        return true;
    }
    if (i.isButton() && ['recruit:accept', 'recruit:decline', 'recruit:close'].includes(i.customId)) {
        try {
            const r = getRecruit(i.message.id);
            if (!r) throw new Error('오래됐거나 찾을 수 없는 모집이에요.');
            if (i.customId === 'recruit:decline') {
                if (r.closed) throw new Error('이미 마감된 모집이에요.');
                if (i.user.id === r.userId) throw new Error('모집한 사람은 거절할 수 없어요. 그만하려면 마감 버튼을 눌러 주세요.');
                await i.showModal(declineModal(i.message.id));
                return true;
            }
            if (i.customId === 'recruit:close') {
                if (i.user.id !== r.userId && !i.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) throw new Error('모집한 사람이나 메시지 관리 권한이 있는 사람만 마감할 수 있어요.');
                if (r.closed) throw new Error('이미 마감된 모집이에요.');
                r.closed = true; saveRecruit(i.message.id, r);
                await i.update({ embeds: [recruitEmbed(r)], components: recruitButtons(r), allowedMentions: { parse: [] } });
                return true;
            }
            const wasFull = isFull(r);
            const note = toggleAccept(r, i.user.id);
            saveRecruit(i.message.id, r);
            await i.update({ embeds: [recruitEmbed(r)], components: recruitButtons(r), allowedMentions: { parse: [] } });
            await i.followUp({ content: note, ephemeral: true });
            if (!wasFull && isFull(r) && i.channel && 'send' in i.channel) {
                await i.channel.send({ content: `🎉 <@${r.userId}> 님, **${escapeMarkdown(r.game)}** 모집 인원이 다 모였어요! (${r.accepted.map(id => `<@${id}>`).join(', ')})`, reply: { messageReference: i.message.id, failIfNotExists: false }, allowedMentions: { users: [r.userId, ...r.accepted], repliedUser: false } }).catch(() => {});
            }
        } catch (error) { await replyError(i, error); }
        return true;
    }
    if (i.isModalSubmit() && i.customId.startsWith('recruit:declined:')) {
        try {
            const id = i.customId.slice('recruit:declined:'.length);
            const r = getRecruit(id);
            if (!r) throw new Error('오래됐거나 찾을 수 없는 모집이에요.');
            const reason = addDecline(r, i.user.id, i.fields.getTextInputValue('reason'));
            saveRecruit(id, r);
            if (i.isFromMessage()) await i.update({ embeds: [recruitEmbed(r)], components: recruitButtons(r), allowedMentions: { parse: [] } });
            else await i.deferUpdate();
            if (i.channel && 'send' in i.channel) {
                await i.channel.send({ content: `<@${i.user.id}> 님이 게임 모집에 거절했어요.\n> 사유: ${escapeMarkdown(reason)}`, reply: { messageReference: id, failIfNotExists: false }, allowedMentions: { parse: [], repliedUser: false } });
            }
        } catch (error) { await replyError(i, error); }
        return true;
    }
    return false;
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const mine = Object.entries(data.recruits).filter(([, r]) => r.guildId === id);
    for (const [key] of mine) delete data.recruits[key];
    if (mine.length) save();
    return mine.length > 0;
});
