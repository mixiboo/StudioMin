import { settingChanged } from '../utils/settingWatch';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle,
    type Guild, type GuildMember, type Interaction, type TextChannel,
} from 'discord.js';
import { logWarning } from './serverLog';
import { botFor } from '../bots';
import { handleJoinVerified } from './joinRoles';

// 입장 인증: 새 멤버가 인증 채널의 버튼(또는 간단한 계산 문제)을 통과해야 '인증 역할'을 받아요.
// 서버 채널은 @everyone이 못 보고 인증 역할만 보게 해 두면, 부계정·스팸 봇이 바로 채팅하지 못해요.

export type VerifyMode = 'button' | 'math';
export const VERIFY_MODES: Record<VerifyMode, string> = { button: '버튼 누르기', math: '계산 문제 풀기' };
export interface VerifySettings {
    enabled: boolean;
    channelId?: string;
    roleId?: string;            // 인증하면 줄 역할
    unverifiedRoleId?: string;  // 들어오면 주고, 인증하면 빼는 역할(선택)
    mode: VerifyMode;
    minAccountDays: number;     // 계정이 만들어진 지 며칠 안 된 사람은 막기(0이면 안 봄)
    title: string;
    message: string;
    panelMessageId?: string;
    panelChannelId?: string;
    passed: number;
    failed: number;
}
type Data = { guilds: Record<string, Partial<VerifySettings>> };
const file = path.resolve(process.env.VERIFY_FILE || 'data/verification.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('입장 인증 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }

export const DEFAULT_TITLE = '✅ 서버 입장 인증';
export const DEFAULT_MESSAGE = '아래 버튼을 눌러 사람인지 확인해 주세요. 인증하면 서버의 다른 채널이 열려요.';

export function verifySettings(guildId: string): VerifySettings {
    return { enabled: false, mode: 'button', minAccountDays: 0, title: DEFAULT_TITLE, message: DEFAULT_MESSAGE, passed: 0, failed: 0, ...data.guilds[guildId] };
}
export function setVerify(guildId: string, patch: Partial<VerifySettings>) {
    const next = { ...verifySettings(guildId), ...patch };
    if (!['button', 'math'].includes(next.mode)) throw new Error('인증 방식을 골라주세요.');
    if (!Number.isInteger(next.minAccountDays) || next.minAccountDays < 0 || next.minAccountDays > 365) throw new Error('최소 계정 나이는 0~365일로 입력해주세요.');
    if (!next.title.trim() || next.title.length > 200) throw new Error('제목은 1~200자로 입력해주세요.');
    if (!next.message.trim() || next.message.length > 2000) throw new Error('안내 문구는 1~2000자로 입력해주세요.');
    if (next.enabled && (!next.channelId || !next.roleId)) throw new Error('인증 채널과 인증 역할을 먼저 정해주세요.');
    if (next.roleId && next.roleId === next.unverifiedRoleId) throw new Error('인증 역할과 미인증 역할은 서로 달라야 해요.');
    const old = data.guilds[guildId];
    const before = verifySettings(guildId); data.guilds[guildId] = next;
    try { save(); } catch (e) { data.guilds[guildId] = old as VerifySettings; throw e; }
    settingChanged('verify', guildId, before, next); return next;
}
function bump(guildId: string, key: 'passed' | 'failed') {
    const s = verifySettings(guildId);
    data.guilds[guildId] = { ...s, [key]: s[key] + 1 };
    try { save(); } catch { /* 숫자만 못 셀 뿐이라 넘어가요 */ }
}

/** 인증 채널·역할이 없으면 만들어 줘요. 이미 있으면 그대로 써요. */
export async function ensureVerifySetup(guild: Guild, opts: { channelId?: string; roleId?: string }) {
    let roleId = opts.roleId, channelId = opts.channelId;
    const made: string[] = [];
    if (!roleId) {
        const existing = guild.roles.cache.find(r => r.name === '인증 완료');
        const role = existing ?? await guild.roles.create({ name: '인증 완료', reason: '입장 인증 역할 자동 생성' });
        roleId = role.id; if (!existing) made.push('역할 @인증 완료');
    }
    if (!channelId) {
        const existing = guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name.includes('인증'));
        const ch = existing ?? await guild.channels.create({
            name: '✅인증', type: ChannelType.GuildText, position: 0, reason: '입장 인증 채널 자동 생성',
            permissionOverwrites: [
                { id: guild.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions, PermissionFlagsBits.CreatePublicThreads] },
                { id: roleId, deny: [PermissionFlagsBits.ViewChannel] },
            ],
        });
        channelId = ch.id; if (!existing) made.push('채널 #✅인증');
    }
    return { roleId, channelId, made };
}

export function verifyPanel(s: VerifySettings) {
    const embed = new EmbedBuilder().setColor(0x57F287).setTitle(s.title).setDescription(s.message)
        .setFooter({ text: s.mode === 'math' ? '버튼을 누르면 간단한 계산 문제가 나와요.' : '버튼 한 번이면 끝나요.' });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId('verify:start').setStyle(ButtonStyle.Success).setLabel('인증하기').setEmoji('✅'));
    return { embeds: [embed], components: [row] };
}

/** 인증 채널에 패널을 올려요. 예전 패널이 있으면 지우고 새로 올려요. */
export async function postVerifyPanel(guild: Guild) {
    const s = verifySettings(guild.id);
    if (!s.channelId || !s.roleId) throw new Error('인증 채널과 인증 역할을 먼저 정해주세요.');
    const bot = botFor('manager', guild.id);
    const ch = await bot.channels.fetch(s.channelId).catch(() => null) as TextChannel | null;
    if (!ch || !ch.isTextBased() || !('send' in ch)) throw new Error('인증 채널을 찾지 못했어요.');
    if (s.panelMessageId && s.panelChannelId) {
        const old = await bot.channels.fetch(s.panelChannelId).catch(() => null) as TextChannel | null;
        await old?.messages?.delete(s.panelMessageId).catch(() => {});
    }
    const msg = await ch.send(verifyPanel(s)).catch(() => { throw new Error('인증 채널에 글을 올리지 못했어요. 봇의 보기·메시지 보내기·임베드 권한을 확인해주세요.'); });
    setVerify(guild.id, { panelMessageId: msg.id, panelChannelId: ch.id });
    return msg.id;
}

// 계산 문제 답과 실패 횟수는 메모리에만 둬요.
const pending = new Map<string, { answer: number; until: number }>();
const fails = new Map<string, { n: number; until: number }>();
export function makeQuestion() {
    const a = randomInt(2, 20), b = randomInt(2, 20), plus = randomInt(0, 2) === 0;
    const [x, y] = plus ? [a, b] : [Math.max(a, b), Math.min(a, b)];
    return { text: `${x} ${plus ? '+' : '-'} ${y}`, answer: plus ? x + y : x - y };
}
export function accountTooNew(createdAt: number, days: number, now = Date.now()) {
    return days > 0 && now - createdAt < days * 86_400_000;
}

/** 실제로 역할을 주고 받아요. 문제가 있으면 이유를 돌려줘요. */
export async function grantVerified(member: GuildMember): Promise<string | undefined> {
    const s = verifySettings(member.guild.id);
    if (!s.roleId) return '인증 역할이 정해지지 않았어요. 관리자에게 알려 주세요.';
    const role = member.guild.roles.cache.get(s.roleId);
    if (!role) return '인증 역할을 찾지 못했어요. 관리자에게 알려 주세요.';
    if (member.roles.cache.has(role.id)) return '이미 인증했어요.';
    try {
        await member.roles.add(role, '입장 인증 통과');
        if (s.unverifiedRoleId && member.roles.cache.has(s.unverifiedRoleId)) await member.roles.remove(s.unverifiedRoleId, '입장 인증 통과').catch(() => {});
    } catch { return '역할을 주지 못했어요. 봇 역할이 인증 역할보다 위에 있는지 관리자에게 알려 주세요.'; }
    bump(member.guild.id, 'passed');
    await handleJoinVerified(member).catch(() => console.error('인증 뒤 역할 주기 실패'));
    return undefined;
}

/** 규칙 퀴즈가 켜져 있으면 첫 문제를 돌려줘요(features/members/rulequiz.ts). 없으면 원래 인증을 해요. */
type VerifyQuiz = (guildId: string, userId: string) => object | null;
let quiz: VerifyQuiz = () => null;
export function setVerifyQuiz(fn: VerifyQuiz) { quiz = fn; }

export const verifyFailed = (member: GuildMember, why: string) => fail(member, why);
async function fail(member: GuildMember, why: string) {
    bump(member.guild.id, 'failed');
    await logWarning(member.guild, '🚫 입장 인증 실패', [
        { name: '멤버', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '이유', value: why, inline: true },
    ]).catch(() => {});
}

/** 인증 버튼과 문제 창을 처리해요. verify: 로 시작하는 것만 맡아요. */
export async function handleVerifyInteraction(i: Interaction): Promise<boolean> {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('verify:')) return false;
    if (!i.inCachedGuild() || !i.isRepliable()) return true;
    const s = verifySettings(i.guildId), key = `${i.guildId}:${i.user.id}`, now = Date.now();
    const say = (content: string) => i.reply({ content, ephemeral: true });
    if (!s.enabled) return void await say('지금은 입장 인증을 쓰지 않아요.'), true;
    const lock = fails.get(key);
    if (lock && lock.n >= 3 && lock.until > now) return void await say(`너무 많이 틀렸어요. <t:${Math.ceil(lock.until / 1000)}:R>에 다시 해 주세요.`), true;
    const member = i.member;
    if (i.isButton() && i.customId === 'verify:start') {
        if (s.roleId && member.roles.cache.has(s.roleId)) return void await say('이미 인증했어요. 🎉'), true;
        if (accountTooNew(i.user.createdTimestamp, s.minAccountDays, now)) {
            await fail(member, `계정 나이 ${Math.floor((now - i.user.createdTimestamp) / 86_400_000)}일 (최소 ${s.minAccountDays}일)`);
            return void await say(`디스코드 계정이 만들어진 지 ${s.minAccountDays}일이 지나야 인증할 수 있어요. 나중에 다시 해 주세요.`), true;
        }
        let first: object | null;
        try { first = quiz(i.guildId, i.user.id); } catch (e) { return void await say((e as Error).message), true; }
        if (first) return void await i.reply({ ...first, ephemeral: true }), true;
        if (s.mode === 'math') {
            const q = makeQuestion();
            pending.set(key, { answer: q.answer, until: now + 5 * 60_000 });
            if (pending.size > 2000) for (const [k, v] of pending) if (v.until < now) pending.delete(k);
            const modal = new ModalBuilder().setCustomId('verify:answer').setTitle('입장 인증 문제').addComponents(
                new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('answer').setLabel(`${q.text} = ?`).setStyle(TextInputStyle.Short).setMaxLength(4).setRequired(true).setPlaceholder('숫자만 적어 주세요')),
            );
            await i.showModal(modal);
            return true;
        }
        const err = await grantVerified(member);
        return void await say(err ?? '✅ 인증되었어요! 이제 서버를 둘러볼 수 있어요.'), true;
    }
    if (i.isModalSubmit() && i.customId === 'verify:answer') {
        const p = pending.get(key);
        if (!p || p.until < now) return void await say('문제 시간이 지났어요. 인증하기 버튼을 다시 눌러 주세요.'), true;
        const got = Number(i.fields.getTextInputValue('answer').trim());
        if (got !== p.answer) {
            pending.delete(key);
            const f = lock && lock.until > now ? { n: lock.n + 1, until: lock.until } : { n: 1, until: now + 10 * 60_000 };
            fails.set(key, f);
            await fail(member, `계산 문제 오답 (${f.n}번째)`);
            return void await say(f.n >= 3 ? '세 번 틀려서 10분 동안 인증할 수 없어요.' : `틀렸어요. 인증하기 버튼을 다시 눌러 주세요. (${f.n}/3)`), true;
        }
        pending.delete(key); fails.delete(key);
        const err = await grantVerified(member);
        return void await say(err ?? '✅ 정답이에요! 인증되었어요.'), true;
    }
    return true;
}

/** 새 멤버에게 미인증 역할을 줘요(정해 둔 경우만). */
export async function handleVerifyJoin(member: GuildMember) {
    const s = verifySettings(member.guild.id);
    if (!s.enabled || !s.unverifiedRoleId || member.user.bot) return;
    await member.roles.add(s.unverifiedRoleId, '입장 인증 대기').catch(() => {});
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => dropKey(data.guilds, id) && (save(), true));
