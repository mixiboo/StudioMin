import { MessageType, type GuildMember, type Message, type PartialGuildMember } from 'discord.js';
import { justBoosted, sendBoostThanks } from '../services/manageTemplates';

// 부스트는 두 가지로 알 수 있어요: 멤버의 부스트 시작 시각이 생기거나, 디스코드가 부스트 안내 글을 올리거나.
// 안내 글을 꺼 둔 서버도 있고 두 번째 부스트는 시각이 그대로라서, 둘 다 보고 sendBoostThanks가 겹치는 것을 걸러요.
const BOOST_TYPES = [MessageType.GuildBoost, MessageType.GuildBoostTier1, MessageType.GuildBoostTier2, MessageType.GuildBoostTier3];

export async function handleBoostUpdate(before: GuildMember | PartialGuildMember, after: GuildMember): Promise<void> {
    if (justBoosted(before, after)) await sendBoostThanks(after);
}
export async function handleBoostMessage(message: Message): Promise<void> {
    if (!BOOST_TYPES.includes(message.type) || !message.guild) return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member) await sendBoostThanks(member);
}
