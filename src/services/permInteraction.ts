import { ApplicationCommandOptionType, PermissionFlagsBits, PermissionsBitField, type ChatInputCommandInteraction, type GuildMember, type Interaction, type Role } from 'discord.js';
import { canManage, commandDecision, guildAccess, memberLevel, minLevel, pressGranted, type CommandDecision } from './dashboardAccess';
import { commandInfo } from './commandCatalog';
import { categoryForCustomId, permCategory } from './permCategories';
import { giveRoleBlocker, isGivingOption } from './permRoleGuard';

// 권한 관리에서 맡긴 기능을 디스코드 명령어·버튼에 적용해요.
// 명령어 안쪽에는 '서버 관리 권한이 있나요?' 같은 확인이 따로 있어서,
// 맡은 사람에게는 그 명령어를 처리하는 동안만 그 권한이 있는 것처럼 보여 줘요(디스코드의 실제 권한은 그대로예요).

const HELD = PermissionFlagsBits.ManageGuild | PermissionFlagsBits.ManageMessages | PermissionFlagsBits.ManageChannels;
function setPerms(i: Interaction, change: (bits: bigint) => bigint) {
    const now = i.memberPermissions?.bitfield ?? 0n;
    (i as { memberPermissions: Readonly<PermissionsBitField> }).memberPermissions = new PermissionsBitField(change(now)).freeze();
}
const raise = (i: Interaction, bits = 0n) => setPerms(i, b => b | HELD | bits);
const lower = (i: Interaction, bits = 0n) => setPerms(i, b => b & ~(HELD | bits | PermissionFlagsBits.Administrator));

const isAdmin = (m: GuildMember) => memberLevel(m) === 'admin';
/** 등급 기준을 어드민으로 올려 둔 묶음인가요? (원래 어드민용인 서버 백업은 명령어가 디스코드 권한을 따라요) */
const locked = (m: GuildMember, cat: string) => guildAccess(m.guild.id).categories[cat]?.min === 'admin';

/** 버튼·메뉴·입력창: 맡은 묶음이면 열고, 잠긴 묶음이면 관리 기능만 막아요. */
export function applyButtonPerms(i: Interaction, customId: string) {
    if (!i.inCachedGuild()) return;
    const cat = categoryForCustomId(customId), m = i.member;
    if (!cat || isAdmin(m)) return;
    if (pressGranted(m, cat) || (permCategory(cat)?.base === 'admin' && canManage(m, cat))) raise(i);
    else if (locked(m, cat)) lower(i);
}

/** 거절할 때 보여 줄 문구 */
export function commandRefusal(m: GuildMember, command: string, d: CommandDecision): string {
    const info = commandInfo(command), cat = info?.category ? permCategory(info.category) : undefined, a = guildAccess(m.guild.id);
    if (d.why === 'command-locked') return `/${command}은(는) 정해 둔 역할만 쓸 수 있어요. (${(a.commandRoles[command] || []).map(r => `<@&${r}>`).join(' ')})`;
    const tag = cat ? ` (${cat.emoji} ${cat.label})` : '';
    if (d.why === 'tier') return `이 명령어는 ${a.commands[command] === 'admin' ? '어드민만' : '매니저부터'} 쓸 수 있어요.${tag}`;
    if (cat && minLevel(m.guild.id, cat.id) === 'admin') return `이 명령어는 어드민이나 이 기능을 맡은 사람만 쓸 수 있어요.${tag}`;
    return `이 명령어를 쓸 권한이 없어요.${cat ? ` 필요하면 어드민에게 **${cat.emoji} ${cat.label}** 기능을 맡겨 달라고 부탁해 주세요.` : ''}`;
}

/**
 * 명령어를 실행하기 전에 권한을 정해요. 막아야 하면 문구를, 써도 되면 null을 돌려줘요.
 * checkDefault가 false면 디스코드가 기본 권한을 이미 확인한 명령어예요('연동' 설정으로 허용한 역할도 그대로 쓸 수 있게요).
 */
export function applyCommandPerms(i: Interaction, command: string, defaultPerm: string | null | undefined, checkDefault = true): string | null {
    const bits = defaultPerm ? BigInt(defaultPerm) : 0n;
    if (!i.inCachedGuild()) return checkDefault && bits && !i.memberPermissions?.has(bits) ? '이 명령어를 쓸 권한이 없어요.' : null;
    const m = i.member, d = commandDecision(m, command), cat = commandInfo(command)?.category ?? null;
    if (d.allow === false) return commandRefusal(m, command, d);
    if (d.allow === null && checkDefault && bits && !i.memberPermissions.has(bits)) return commandRefusal(m, command, d);
    if (d.granted) raise(i, bits);
    else if (cat && !isAdmin(m) && locked(m, cat)) lower(i);
    return d.granted && memberLevel(m) === 'user' && i.isChatInputCommand() ? givenRoleBlocker(i, m) : null;
}
function givenRoleBlocker(i: ChatInputCommandInteraction, m: GuildMember): string | null {
    const walk = (list: readonly { type: number; name: string; options?: readonly any[]; role?: unknown }[]): string | null => {
        for (const o of list) {
            if (o.options) { const why = walk(o.options); if (why) return why; }
            if (o.type === ApplicationCommandOptionType.Role && isGivingOption(i.commandName, o.name)) {
                const r = m.guild.roles.cache.get((o.role as Role | undefined)?.id ?? ''), why = r && giveRoleBlocker(r, m);
                if (why) return why;
            }
        }
        return null;
    };
    return walk(i.options.data as any);
}
/** 패널에서 관리 기능을 눌렀을 때: 원래 권한(own)이 있어도 어드민만으로 잠갔으면 막고, 맡은 사람은 열어요. */
export const canManageHere = (m: GuildMember, cat: string, own: boolean) => isAdmin(m) || pressGranted(m, cat) || (own && !locked(m, cat));
