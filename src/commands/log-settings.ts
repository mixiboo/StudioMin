import { SlashCommandBuilder } from '@discordjs/builders';
import { ChannelType, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { LOG_CARDS, LOG_GROUPS, logSettings, setCardToggles, setLogChannelFor, toggleLogIgnore } from '../services/serverLog';

// 서버 로그 설정. 웹 대시보드 '서버 로그' 화면과 같은 설정을 바꿔요.
const CARD_CHOICES = [{ name: '전체', value: 'all' }, ...LOG_CARDS.map(c => ({ name: `${c.icon} ${c.title}`, value: c.id }))];

export const data = new SlashCommandBuilder()
    .setName('로그-설정')
    .setDescription('서버 로그를 설정해요')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('채널').setDescription('로그를 보낼 채널을 정해요. 종류를 고르면 그 로그만 따로 보내요.')
        .addChannelOption(o => o.setName('채널').setDescription('로그 채널').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
        .addStringOption(o => o.setName('종류').setDescription('비우면 기본 로그 채널이 돼요').addChoices(...CARD_CHOICES.slice(1))))
    .addSubcommand(s => s.setName('켜기').setDescription('로그 종류를 켜요')
        .addStringOption(o => o.setName('종류').setDescription('켤 로그').setRequired(true).addChoices(...CARD_CHOICES)))
    .addSubcommand(s => s.setName('끄기').setDescription('로그 종류를 꺼요')
        .addStringOption(o => o.setName('종류').setDescription('끌 로그').setRequired(true).addChoices(...CARD_CHOICES)))
    .addSubcommand(s => s.setName('제외채널').setDescription('이 채널(카테고리면 안의 채널 모두)의 활동은 로그에서 빼요. 다시 쓰면 풀려요.')
        .addChannelOption(o => o.setName('채널').setDescription('제외할 채널이나 카테고리').setRequired(true)))
    .addSubcommand(s => s.setName('제외역할').setDescription('이 역할을 가진 멤버의 활동은 로그에서 빼요. 다시 쓰면 풀려요.')
        .addRoleOption(o => o.setName('역할').setDescription('제외할 역할').setRequired(true)))
    .addSubcommand(s => s.setName('확인').setDescription('지금 로그 설정을 봐요'));

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.guildId) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand();
    const label = (id: string) => CARD_CHOICES.find(c => c.value === id)?.name || id;
    if (sub === '채널') {
        const ch = i.options.getChannel('채널', true), card = i.options.getString('종류');
        setLogChannelFor(i.guildId, card, ch.id);
        // 로그는 처음에 모두 꺼져 있어서, 채널만 정하면 아무것도 오지 않아요.
        const now = logSettings(i.guildId), off = !(card ? LOG_CARDS.filter(c => c.id === card) : LOG_CARDS).some(c => c.events.some(([k]) => now.toggles[k]));
        const hint = off ? `\n아직 켠 로그가 없어요. \`/로그-설정 켜기\`에서 ${card ? `'${label(card)}'` : "'전체'"}를 고르면 기록을 시작해요.` : '';
        return i.reply({ content: (card ? `✅ ${label(card)} 로그는 <#${ch.id}>로 보내요.` : `✅ 기본 로그 채널을 <#${ch.id}>로 정했어요. 따로 정하지 않은 로그는 모두 여기로 가요.`) + hint, ephemeral: true });
    }
    if (sub === '켜기' || sub === '끄기') {
        const card = i.options.getString('종류', true), on = sub === '켜기';
        setCardToggles(i.guildId, card, on);
        const s = logSettings(i.guildId);
        return i.reply({ content: `✅ ${label(card)} 로그를 ${on ? '켰어요' : '껐어요'}.${on && !s.channelId && (card === 'all' || !s.channels[card]) ? '\n로그 채널이 아직 없어요. `/로그-설정 채널`로 먼저 정해 주세요.' : ''}`, ephemeral: true });
    }
    if (sub === '제외채널') {
        const ch = i.options.getChannel('채널', true), added = toggleLogIgnore(i.guildId, 'channels', ch.id);
        return i.reply({ content: added ? `✅ <#${ch.id}>의 활동은 이제 로그에 남기지 않아요.` : `✅ <#${ch.id}>를 제외 목록에서 뺐어요.`, ephemeral: true });
    }
    if (sub === '제외역할') {
        const r = i.options.getRole('역할', true), added = toggleLogIgnore(i.guildId, 'roles', r.id);
        return i.reply({ content: added ? `✅ <@&${r.id}> 역할을 가진 멤버의 활동은 이제 로그에 남기지 않아요.` : `✅ <@&${r.id}> 역할을 제외 목록에서 뺐어요.`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    const s = logSettings(i.guildId);
    const e = new EmbedBuilder().setTitle('📋 서버 로그 설정').setColor(0xb9a7f5)
        .setDescription(`기본 로그 채널: ${s.channelId ? `<#${s.channelId}>` : '없음'}\n대시보드에서 템플릿과 세부 항목을 더 자세히 바꿀 수 있어요.`);
    for (const [g, name] of LOG_GROUPS) {
        const rows = LOG_CARDS.filter(c => c.group === g).map(c => {
            const on = c.events.filter(([k]) => s.toggles[k]).length, ch = s.channels[c.id] || s.channelId;
            return `${on ? '🟢' : '⚪'} ${c.title} ${on}/${c.events.length}${ch ? ` → <#${ch}>` : ''}`;
        });
        e.addFields({ name, value: rows.join('\n').slice(0, 1024) });
    }
    if (s.ignoreChannels.length || s.ignoreRoles.length) e.addFields({ name: '제외', value: [...s.ignoreChannels.map(x => `<#${x}>`), ...s.ignoreRoles.map(x => `<@&${x}>`)].join(' ').slice(0, 1024) });
    return i.reply({ embeds: [e], ephemeral: true, allowedMentions: { parse: [] } });
}
