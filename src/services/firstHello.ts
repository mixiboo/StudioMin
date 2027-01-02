import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits as P, type Guild, type GuildTextBasedChannel } from 'discord.js';
import { BOT_NAMES, guildBots, managerClient, type BotRole } from '../bots';
import { SUPPORT_URL } from '../utils/credits';
import { dashboardButton } from '../utils/dashboardLink';
import { josa } from '../utils/josa';

// 봇을 서버에 처음 초대하면 무엇부터 하면 되는지 채널에 한 번 알려 줘요. DM은 보내지 않아요.

const STEPS: Record<BotRole, [string, string][]> = {
    member: [
        ['1. 채널 한 번에 준비하기', '`/민쭌봇채널 세팅`을 쓰면 TTS, 게임 모집, 랭킹 같은 채널과 패널을 만들어요. 만들기 전에 먼저 보여 드려요.'],
        ['2. 채팅을 목소리로 듣기', '음성 채널에 들어가서 `/음성 입장`을 쓰면 봇이 따라 들어와요.'],
        ['3. 더 알아보기', '`/도움말`에서 명령어를, `/가이드`에서 쓰는 방법을 볼 수 있어요.'],
    ],
    manager: [
        ['1. 환영 인사와 규칙 꾸미기', '`/관리템플릿 시작`에서 분위기만 고르면 환영, 퇴장, 규칙, 역할 받기 글을 한 번에 만들어요.'],
        ['2. 서버 지키기', '도배와 욕설은 `/자동관리`, 수상한 링크는 `/보안`에서 켜요. 처음에는 꺼져 있어요.'],
        ['3. 더 알아보기', '`/도움말`에서 명령어를, `/가이드`에서 쓰는 방법을 볼 수 있어요.'],
    ],
};
export function helloMessage(role: BotRole, guildId: string) {
    const other: BotRole = role === 'member' ? 'manager' : 'member', o = guildBots(guildId)[other];
    const e = new EmbedBuilder().setColor(role === 'manager' ? 0x7FB4E8 : 0xB9A3E3).setTitle(`👋 ${BOT_NAMES[role]} 첫 안내`)
        .setDescription(`${josa(BOT_NAMES[role], '을', '를')} 초대해 주셔서 고마워요. 이 순서대로 하면 금방 준비돼요.`)
        .addFields(STEPS[role].map(([name, value]) => ({ name, value })))
        .setFooter({ text: '처음 쓸 때 약관을 읽고 한 번 동의하면 돼요. 이 글은 지워도 괜찮아요.' });
    const dash = dashboardButton('guide', guildId, '대시보드에서 설정하기');
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        ...(dash ? [dash] : []),
        ...(!o.in && o.invite && (other === 'member' || managerClient()?.isReady()) ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(o.invite).setLabel(`${BOT_NAMES[other]}도 초대하기`).setEmoji('➕')] : []),
        new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(SUPPORT_URL).setLabel('지원 서버').setEmoji('💬'));
    return { embeds: [e], components: [row] };
}
/** 안내를 올릴 채널: 디스코드가 알림을 올리는 채널, 없으면 봇이 쓸 수 있는 맨 위 채팅 채널 */
export function helloChannel(guild: Guild): GuildTextBasedChannel | null {
    const me = guild.members.me; if (!me) return null;
    const ok = (c: any) => !!c?.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages]);
    if (ok(guild.systemChannel)) return guild.systemChannel;
    return [...guild.channels.cache.values()].filter(c => c.type === ChannelType.GuildText && ok(c)).sort((a: any, b: any) => a.rawPosition - b.rawPosition)[0] as GuildTextBasedChannel ?? null;
}
export async function sayHello(guild: Guild, role: BotRole): Promise<boolean> {
    const ch = helloChannel(guild); if (!ch) return false;
    const m = helloMessage(role, guild.id);
    // 임베드를 못 쓰는 채널에서도 내용이 보이게 글로 보내요.
    const plain = !ch.permissionsFor(guild.members.me!)?.has(P.EmbedLinks), e = m.embeds[0].data;
    await ch.send(plain ? { content: [`**${e.title}**`, e.description, ...(e.fields ?? []).map(f => `**${f.name}**\n${f.value}`), e.footer?.text].join('\n\n'), components: m.components } : m);
    return true;
}
