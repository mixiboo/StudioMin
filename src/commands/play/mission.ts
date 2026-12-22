import { ChannelType, ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { playSettings, setPlaySettings } from '../../services/playData';
import { missionEmbed } from '../../services/playViews';
import { progress, takeNews } from '../../services/playRun';
import { withDashboard } from '../../utils/dashboardLink';
import { guarded, needManager } from './common';

export const data = new SlashCommandBuilder().setName('미션').setDescription('이번 주 미션을 깨고 포인트를 받아요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('이번 주 미션과 내 진행도를 봐요.'))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 미션 보상과 소식 채널을 정해요. 미션 종류는 대시보드에서 골라요.')
        .addIntegerOption(o => o.setName('보상').setDescription('미션 하나 보상 (기본 150)').setMinValue(0).setMaxValue(100000))
        .addIntegerOption(o => o.setName('보너스').setDescription('모두 끝냈을 때 보너스 (기본 300)').setMinValue(0).setMaxValue(100000))
        .addChannelOption(o => o.setName('소식채널').setDescription('미션 완료·뱃지 획득을 올릴 채널').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
        .addBooleanOption(o => o.setName('소식끄기').setDescription('소식을 채널에 올리지 않아요')));

export const execute = (raw: ChatInputCommandInteraction) => guarded(raw, async i => {
    const g = i.guildId, me = i.user.id;
    if (i.options.getSubcommand() === '보기') { progress(g, me); return i.reply({ content: takeNews(g, me).join('\n'), embeds: [missionEmbed(g, me)], components: withDashboard([], 'missions', g, '미션 화면', '🎯'), ephemeral: true }); }
    needManager(i);
    const patch: Record<string, unknown> = {}, r = i.options.getInteger('보상'), b = i.options.getInteger('보너스'), ch = i.options.getChannel('소식채널');
    if (r !== null) patch.missionReward = r; if (b !== null) patch.missionBonus = b; if (ch) patch.noticeChannelId = ch.id; if (i.options.getBoolean('소식끄기')) patch.noticeChannelId = null;
    const s = Object.keys(patch).length ? setPlaySettings(g, patch) : playSettings(g);
    return i.reply({ content: `🎯 미션 보상 ${s.missionReward} · 모두 완료 보너스 ${s.missionBonus} · 소식 ${s.noticeChannelId ? `<#${s.noticeChannelId}>` : '올리지 않음'}` + (s.missionMode === 'custom' ? '\n지금은 대시보드에서 직접 정한 미션을 쓰고 있어서, 미션마다 정한 보상이 적용돼요.' : ''), components: withDashboard([], 'missions', g, '미션 화면', '🎯'), ephemeral: true });
});
