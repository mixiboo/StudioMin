import { MessageReaction, User, PartialMessageReaction, PartialUser } from "discord.js";
import { db } from "../services/database";
import { enforceSingle } from "../services/manageTemplates";

export async function handleMessageReactionAdd(
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser
) {
    // Ignore bot reactions
    if (user.bot) return;

    // Fetch partial data
    if (reaction.partial) {
        try {
            await reaction.fetch();
        } catch (error) {
            console.error("반응 불러오기 실패:", error);
            return;
        }
    }

    if (!reaction.message.guildId) return;

    const emoji = reaction.emoji.id || reaction.emoji.name;
    if (!emoji) return;

    // Find reaction role
    const reactionRole = await db.reactionRole.findUnique({
        where: {
            messageId_emoji: {
                messageId: reaction.message.id,
                emoji: emoji,
            },
        },
    });

    if (!reactionRole) return;

    // Add role to user
    try {
        const guild = reaction.message.guild;
        if (!guild) return;

        const member = await guild.members.fetch(user.id);
        const role = guild.roles.cache.get(reactionRole.roleId);

        if (role && !member.roles.cache.has(role.id)) {
            await member.roles.add(role);
        }
        // 관리 템플릿에서 '하나만 고르기'로 올린 글이면 다른 역할과 반응을 빼요.
        if (role) await enforceSingle(member, reaction.message, role.id);
    } catch (error) {
        console.error("반응 역할 추가 실패:", error);
    }
}
