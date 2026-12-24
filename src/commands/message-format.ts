import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, LabelBuilder, ModalBuilder, SlashCommandBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, type ChatInputCommandInteraction, type Interaction, type MessageActionRowComponentBuilder } from 'discord.js';
import { FORMATS, FORMAT_GROUPS, formatOf, searchFormats, type TextFormat } from '../services/textFormats';
import { withDashboard } from '../utils/dashboardLink';

// /메시지꾸미기: 굵게, 제목, 코드 상자, 색 글자 같은 디스코드 서식을 실제 모양으로 보고 복사해요. 누구나 쓸 수 있고 나에게만 보여요.

const COLOR = 0xB9A3E3;
type Rows = ActionRowBuilder<MessageActionRowComponentBuilder>[];

export const data = new SlashCommandBuilder()
    .setName('메시지꾸미기')
    .setDescription('굵게, 제목, 색 글자, 코드 상자 같은 디스코드 서식을 보고 복사해요. 나에게만 보여요.')
    .setDMPermission(false)
    .addStringOption(o => o.setName('찾기').setDescription('찾는 서식을 적어요. 예: 굵게, diff, 시간, 스포일러').setMaxLength(30));

const row = (c: MessageActionRowComponentBuilder) => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(c);
/** 디스코드가 서식으로 바꾸지 않게 기호마다 \를 붙여요. 그러면 적는 글이 그대로 보여요. */
export const showRaw = (s: string) => s.replace(/\u001b/g, '␛').replace(/[\\`*_~|>#<:@\-.[\]()+]/g, '\\$&');

function menus(group: string, picked?: string): Rows {
    return [
        row(new StringSelectMenuBuilder().setCustomId('msgfmt:group').setPlaceholder('종류를 골라 주세요').addOptions(FORMAT_GROUPS.map(g => ({ label: g.label, value: g.id, emoji: g.emoji, description: g.desc.slice(0, 100), default: g.id === group })))),
        row(new StringSelectMenuBuilder().setCustomId('msgfmt:item').setPlaceholder('서식을 골라 주세요').addOptions(FORMATS.filter(x => x.group === group).slice(0, 25).map(x => ({ label: x.name, value: x.id, description: x.desc.slice(0, 100), default: x.id === picked })))),
    ];
}
const homeEmbed = (group: string) => {
    const g = FORMAT_GROUPS.find(x => x.id === group) ?? FORMAT_GROUPS[0];
    return new EmbedBuilder().setColor(COLOR).setTitle(`${g.emoji} ${g.label}`).setDescription(g.desc)
        .addFields({ name: '고를 수 있는 서식', value: FORMATS.filter(x => x.group === g.id).map(x => `**${x.name}** ${x.desc}`).join('\n').slice(0, 1024) });
};
export function formatEmbeds(x: TextFormat) {
    const how = new EmbedBuilder().setColor(COLOR).setTitle(x.name).setDescription(`${x.desc}\n\n**이렇게 적어요**\n${showRaw(x.code)}`);
    if (x.note) how.addFields({ name: '알아 두면 좋아요', value: showRaw(x.note) });
    // 실제 모양은 따로 둬요. 여러 줄 인용처럼 글 끝까지 이어지는 서식이 있어서예요.
    return [how, new EmbedBuilder().setColor(COLOR).setAuthor({ name: '이렇게 보여요' }).setDescription(x.code)];
}
function view(x: TextFormat, guildId: string) {
    const rows: Rows = [...menus(x.group, x.id), row(new ButtonBuilder().setCustomId(`msgfmt:copy:${x.id}`).setLabel('복사할 글 열기').setEmoji('📋').setStyle(ButtonStyle.Primary))];
    return { embeds: formatEmbeds(x), components: withDashboard(rows, 'formats', guildId, '대시보드에서 써 보기') };
}
const home = (group: string, guildId: string) => ({ embeds: [homeEmbed(group)], components: withDashboard(menus(group), 'formats', guildId, '대시보드에서 써 보기') });

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.inGuild()) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const q = i.options.getString('찾기')?.trim() ?? '', first = FORMAT_GROUPS[0].id;
    if (!q) return i.reply({ ...home(first, i.guildId), ephemeral: true });
    const found = searchFormats(q);
    if (!found.length) return i.reply({ content: `'${showRaw(q)}'에 맞는 서식을 찾지 못했어요. 아래에서 골라 주세요.`, ...home(first, i.guildId), ephemeral: true });
    return i.reply({ ...(found.length > 1 ? { content: `다른 서식도 있어요: ${found.slice(1, 6).map(x => x.name).join(', ')}` } : {}), ...view(found[0], i.guildId), ephemeral: true });
}

export async function handleMessageFormatInteraction(i: Interaction): Promise<boolean> {
    if (i.isModalSubmit() && i.customId === 'msgfmt:done') { await i.deferUpdate(); return true; }
    if (!i.isMessageComponent() || !i.customId.startsWith('msgfmt:')) return false;
    const guildId = i.guildId ?? '';
    if (i.isStringSelectMenu()) {
        const x = i.customId === 'msgfmt:item' ? formatOf(i.values[0]) : null;
        await i.update({ content: '', ...(x ? view(x, guildId) : home(FORMAT_GROUPS.some(g => g.id === i.values[0]) ? i.values[0] : FORMAT_GROUPS[0].id, guildId)) });
        return true;
    }
    const x = formatOf(i.customId.split(':')[2] ?? '');
    if (!i.isButton() || !x) { await i.reply({ content: '이 서식을 찾지 못했어요. /메시지꾸미기를 다시 열어 주세요.', ephemeral: true }); return true; }
    // 휴대폰에서도 통째로 복사할 수 있게 글이 채워진 칸을 열어요. 보내기를 눌러도 아무 일도 없어요.
    await i.showModal(new ModalBuilder().setCustomId('msgfmt:done').setTitle('복사할 글').addLabelComponents(
        new LabelBuilder().setLabel('모두 선택해서 복사해 주세요').setDescription('채팅 칸에 붙여 넣고 내용을 바꿔 쓰면 돼요.')
            .setTextInputComponent(new TextInputBuilder().setCustomId('code').setStyle(TextInputStyle.Paragraph).setRequired(false).setValue(x.code))));
    return true;
}
