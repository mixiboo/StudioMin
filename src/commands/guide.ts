import { ActionRowBuilder, EmbedBuilder, SlashCommandBuilder, StringSelectMenuBuilder, type ChatInputCommandInteraction, type GuildMember, type Interaction, type MessageActionRowComponentBuilder } from 'discord.js';
import { canManage, memberLevel } from '../services/dashboardAccess';
import { commandFor, guideOf, guidesFor, stepsFor, type Guide, type Viewer } from '../services/guides';
import { withDashboard } from '../utils/dashboardLink';

// /가이드: 대시보드 메뉴마다 있는 사용법을 디스코드에서도 봐요. 누구나 쓸 수 있고, 볼 수 있는 메뉴만 나와요.

const COLOR = 0xB9A3E3;
type Rows = ActionRowBuilder<MessageActionRowComponentBuilder>[];

export const data = new SlashCommandBuilder()
    .setName('가이드')
    .setDescription('메뉴마다 쓰는 방법을 순서대로 알려 드려요. 처음이면 여기부터 봐 주세요.')
    .setDMPermission(false)
    .addStringOption(o => o.setName('찾기').setDescription('하고 싶은 것을 적어요. 예: 환영, 역할, 투표').setMaxLength(30));

const viewer = (m: GuildMember): Viewer => { const level = memberLevel(m); return { level, can: c => canManage(m, c, level) }; };

/** 이름에 있으면 먼저, 설명이나 순서에 있으면 그다음으로 찾아요. */
export function searchGuides(list: Guide[], q: string) {
    const k = q.replace(/\s+/g, '').toLowerCase(); if (!k) return list;
    const has = (s: string) => s.replace(/\s+/g, '').toLowerCase().includes(k);
    const score = (x: Guide) => (has(x.label) ? 3 : has(x.what) ? 2 : has([x.steps.map(s => s.text), x.tips, x.faq.flat(), x.command ?? ''].flat().join(' ')) ? 1 : 0);
    return list.map(x => [x, score(x)] as const).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
function menus(list: Guide[], group: string | null, picked?: string): Rows {
    const groups = [...new Set(list.map(x => x.group))], now = group && groups.includes(group) ? group : groups[0], inGroup = list.filter(x => x.group === now).slice(0, 25);
    return [
        new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId('guide:group').setPlaceholder('묶음을 골라 주세요').addOptions(groups.slice(0, 25).map(x => ({ label: x, value: x, description: list.filter(y => y.group === x).map(y => y.label).join(', ').slice(0, 100), default: x === now })))),
        new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId('guide:menu').setPlaceholder('궁금한 메뉴를 골라 주세요').addOptions(inGroup.map(x => ({ label: x.label, value: x.id, emoji: x.emoji, description: x.what.slice(0, 100), default: x.id === picked })))),
    ];
}
export function guideEmbed(x: Guide, who: Viewer) {
    const cmd = commandFor(x, who);
    const e = new EmbedBuilder().setColor(COLOR).setTitle(`${x.emoji} ${x.label}`).setDescription(`${x.what}\n\n${stepsFor(x, who).map((s, n) => `**${n + 1}.** ${s.text}`).join('\n')}`);
    if (x.tips.length) e.addFields({ name: '알아 두면 좋아요', value: x.tips.map(t => `• ${t}`).join('\n').slice(0, 1024) });
    if (x.faq.length) e.addFields({ name: '자주 묻는 질문', value: x.faq.map(([q, a]) => `**${q}**\n${a}`).join('\n').slice(0, 1024) });
    if (cmd) e.addFields({ name: '디스코드 명령어', value: `\`${cmd}\`` });
    return e;
}
const home = (list: Guide[]) => new EmbedBuilder().setColor(COLOR).setTitle('📖 가이드')
    .setDescription('아래에서 묶음을 고르고, 궁금한 메뉴를 골라 주세요. 하는 순서를 하나씩 알려 드려요.\n대시보드에서는 눌러야 할 곳을 화면에서 바로 짚어 드려요.')
    .addFields([...new Set(list.map(x => x.group))].slice(0, 25).map(gr => ({ name: gr, value: list.filter(x => x.group === gr).map(x => `${x.emoji} ${x.label}`).join(' · ').slice(0, 1024) })));

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.inCachedGuild()) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const who = viewer(i.member), list = guidesFor(who), q = i.options.getString('찾기')?.trim() ?? '';
    if (!q) return i.reply({ embeds: [home(list)], components: withDashboard(menus(list, null), 'guide', i.guildId, '대시보드에서 따라 하기'), ephemeral: true });
    const found = searchGuides(list, q);
    if (!found.length) return i.reply({ content: `'${q}'에 맞는 가이드를 찾지 못했어요. 다른 말로 찾거나 아래에서 골라 주세요.`, embeds: [home(list)], components: withDashboard(menus(list, null), 'guide', i.guildId, '대시보드에서 따라 하기'), ephemeral: true });
    const x = found[0];
    return i.reply({ ...(found.length > 1 ? { content: `다른 가이드도 있어요: ${found.slice(1, 6).map(y => y.label).join(', ')}` } : {}), embeds: [guideEmbed(x, who)], components: withDashboard(menus(list, x.group, x.id), x.id, i.guildId, '이 화면 열기'), ephemeral: true });
}

export async function handleGuideInteraction(i: Interaction): Promise<boolean> {
    if (!i.isStringSelectMenu() || !i.customId.startsWith('guide:')) return false;
    if (!i.inCachedGuild()) { await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true }); return true; }
    const who = viewer(i.member as GuildMember), list = guidesFor(who);
    if (i.customId === 'guide:group') { await i.update({ content: '', embeds: [home(list.filter(x => x.group === i.values[0]))], components: withDashboard(menus(list, i.values[0]), 'guide', i.guildId, '대시보드에서 따라 하기') }); return true; }
    const x = guideOf(i.values[0]);
    if (!x || !list.includes(x)) { await i.reply({ content: '이 메뉴는 관리 권한이 있는 사람만 볼 수 있어요.', ephemeral: true }); return true; }
    await i.update({ content: '', embeds: [guideEmbed(x, who)], components: withDashboard(menus(list, x.group, x.id), x.id, i.guildId, '이 화면 열기') });
    return true;
}
