import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { petOf } from '../services/playPets';
import { isFeatureBlocked } from '../services/maintenance';

/** 펫이 없는 멤버에게 보여 줄 '펫 데려오기' 버튼 줄. 이미 키우고 있거나 점검 중이면 빈 목록이에요. 누르면 나만 보이는 입양 화면이 열려요. */
export function petInvite(guildId: string, userId: string): ActionRowBuilder<ButtonBuilder>[] {
    if (petOf(guildId, userId) || isFeatureBlocked('member', 'play')) return [];
    return [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId('pet:open:home').setLabel('펫 데려오기').setEmoji('🥚').setStyle(ButtonStyle.Success))];
}
