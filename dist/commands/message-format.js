"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.showRaw = exports.data = void 0;
exports.formatEmbeds = formatEmbeds;
exports.execute = execute;
exports.handleMessageFormatInteraction = handleMessageFormatInteraction;
const discord_js_1 = require("discord.js");
const textFormats_1 = require("../services/textFormats");
const dashboardLink_1 = require("../utils/dashboardLink");
const COLOR = 0xB9A3E3;
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('메시지꾸미기')
    .setDescription('굵게, 제목, 색 글자, 코드 상자 같은 디스코드 서식을 보고 복사해요. 나에게만 보여요.')
    .setDMPermission(false)
    .addStringOption(o => o.setName('찾기').setDescription('찾는 서식을 적어요. 예: 굵게, diff, 시간, 스포일러').setMaxLength(30));
const row = (c) => new discord_js_1.ActionRowBuilder().addComponents(c);
const showRaw = (s) => s.replace(/\u001b/g, '␛').replace(/[\\`*_~|>#<:@\-.[\]()+]/g, '\\$&');
exports.showRaw = showRaw;
function menus(group, picked) {
    return [
        row(new discord_js_1.StringSelectMenuBuilder().setCustomId('msgfmt:group').setPlaceholder('종류를 골라 주세요').addOptions(textFormats_1.FORMAT_GROUPS.map(g => ({ label: g.label, value: g.id, emoji: g.emoji, description: g.desc.slice(0, 100), default: g.id === group })))),
        row(new discord_js_1.StringSelectMenuBuilder().setCustomId('msgfmt:item').setPlaceholder('서식을 골라 주세요').addOptions(textFormats_1.FORMATS.filter(x => x.group === group).slice(0, 25).map(x => ({ label: x.name, value: x.id, description: x.desc.slice(0, 100), default: x.id === picked })))),
    ];
}
const homeEmbed = (group) => {
    const g = textFormats_1.FORMAT_GROUPS.find(x => x.id === group) ?? textFormats_1.FORMAT_GROUPS[0];
    return new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${g.emoji} ${g.label}`).setDescription(g.desc)
        .addFields({ name: '고를 수 있는 서식', value: textFormats_1.FORMATS.filter(x => x.group === g.id).map(x => `**${x.name}** ${x.desc}`).join('\n').slice(0, 1024) });
};
function formatEmbeds(x) {
    const how = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(x.name).setDescription(`${x.desc}\n\n**이렇게 적어요**\n${(0, exports.showRaw)(x.code)}`);
    if (x.note)
        how.addFields({ name: '알아 두면 좋아요', value: (0, exports.showRaw)(x.note) });
    return [how, new discord_js_1.EmbedBuilder().setColor(COLOR).setAuthor({ name: '이렇게 보여요' }).setDescription(x.code)];
}
function view(x, guildId) {
    const rows = [...menus(x.group, x.id), row(new discord_js_1.ButtonBuilder().setCustomId(`msgfmt:copy:${x.id}`).setLabel('복사할 글 열기').setEmoji('📋').setStyle(discord_js_1.ButtonStyle.Primary))];
    return { embeds: formatEmbeds(x), components: (0, dashboardLink_1.withDashboard)(rows, 'formats', guildId, '대시보드에서 써 보기') };
}
const home = (group, guildId) => ({ embeds: [homeEmbed(group)], components: (0, dashboardLink_1.withDashboard)(menus(group), 'formats', guildId, '대시보드에서 써 보기') });
async function execute(i) {
    if (!i.inGuild())
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const q = i.options.getString('찾기')?.trim() ?? '', first = textFormats_1.FORMAT_GROUPS[0].id;
    if (!q)
        return i.reply({ ...home(first, i.guildId), ephemeral: true });
    const found = (0, textFormats_1.searchFormats)(q);
    if (!found.length)
        return i.reply({ content: `'${(0, exports.showRaw)(q)}'에 맞는 서식을 찾지 못했어요. 아래에서 골라 주세요.`, ...home(first, i.guildId), ephemeral: true });
    return i.reply({ ...(found.length > 1 ? { content: `다른 서식도 있어요: ${found.slice(1, 6).map(x => x.name).join(', ')}` } : {}), ...view(found[0], i.guildId), ephemeral: true });
}
async function handleMessageFormatInteraction(i) {
    if (i.isModalSubmit() && i.customId === 'msgfmt:done') {
        await i.deferUpdate();
        return true;
    }
    if (!i.isMessageComponent() || !i.customId.startsWith('msgfmt:'))
        return false;
    const guildId = i.guildId ?? '';
    if (i.isStringSelectMenu()) {
        const x = i.customId === 'msgfmt:item' ? (0, textFormats_1.formatOf)(i.values[0]) : null;
        await i.update({ content: '', ...(x ? view(x, guildId) : home(textFormats_1.FORMAT_GROUPS.some(g => g.id === i.values[0]) ? i.values[0] : textFormats_1.FORMAT_GROUPS[0].id, guildId)) });
        return true;
    }
    const x = (0, textFormats_1.formatOf)(i.customId.split(':')[2] ?? '');
    if (!i.isButton() || !x) {
        await i.reply({ content: '이 서식을 찾지 못했어요. /메시지꾸미기를 다시 열어 주세요.', ephemeral: true });
        return true;
    }
    await i.showModal(new discord_js_1.ModalBuilder().setCustomId('msgfmt:done').setTitle('복사할 글').addLabelComponents(new discord_js_1.LabelBuilder().setLabel('모두 선택해서 복사해 주세요').setDescription('채팅 칸에 붙여 넣고 내용을 바꿔 쓰면 돼요.')
        .setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('code').setStyle(discord_js_1.TextInputStyle.Paragraph).setRequired(false).setValue(x.code))));
    return true;
}
