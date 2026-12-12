"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const autoDelete_1 = require("./services/autoDelete");
const ttsPanel_1 = require("./services/ttsPanel");
const panel_1 = require("./services/music/panel");
const tts_1 = require("./services/tts");
const dashboardAccess_1 = require("./services/dashboardAccess");
const liveRanking_1 = require("./services/liveRanking");
const discord_js_1 = require("discord.js");
const config_1 = require("./config");
const commands_1 = require("./commands");
const deploy_commands_1 = require("./deploy-commands");
const scheduler_1 = require("./scheduler");
const webPanel_1 = require("./webPanel");
const messageReactionAdd_1 = require("./events/messageReactionAdd");
const messageReactionRemove_1 = require("./events/messageReactionRemove");
const ticketInteractions_1 = require("./events/ticketInteractions");
const ticket_1 = require("./commands/ticket");
const giveaway_utils_1 = require("./giveaway-utils");
const ticketSystem_1 = require("./utils/ticketSystem");
const messageCreate_1 = require("./events/messageCreate");
const moderation_1 = require("./services/moderation");
const levels_1 = require("./services/levels");
const polls_1 = require("./services/polls");
const gameRecruit_1 = require("./services/gameRecruit");
const gameTiers_1 = require("./services/gameTiers");
const decor_1 = require("./commands/decor");
const announcements_1 = require("./services/announcements");
const messageDelete_1 = require("./events/messageDelete");
const messageUpdate_1 = require("./events/messageUpdate");
const messageDeleteBulk_1 = require("./events/messageDeleteBulk");
const guildMemberAdd_1 = require("./events/guildMemberAdd");
const guildMemberRemove_1 = require("./events/guildMemberRemove");
const guildMemberUpdate_1 = require("./events/guildMemberUpdate");
const guildBanAdd_1 = require("./events/guildBanAdd");
const guildBanRemove_1 = require("./events/guildBanRemove");
const channelCreate_1 = require("./events/channelCreate");
const channelDelete_1 = require("./events/channelDelete");
const channelUpdate_1 = require("./events/channelUpdate");
const roleCreate_1 = require("./events/roleCreate");
const roleDelete_1 = require("./events/roleDelete");
const roleUpdate_1 = require("./events/roleUpdate");
const voiceStateUpdate_1 = require("./events/voiceStateUpdate");
const inviteCreate_1 = require("./events/inviteCreate");
const inviteDelete_1 = require("./events/inviteDelete");
const emojiCreate_1 = require("./events/emojiCreate");
const emojiDelete_1 = require("./events/emojiDelete");
const emojiUpdate_1 = require("./events/emojiUpdate");
const statusRotator_1 = require("./services/statusRotator");
const stickerCreate_1 = require("./events/stickerCreate");
const stickerDelete_1 = require("./events/stickerDelete");
const stickerUpdate_1 = require("./events/stickerUpdate");
const client = new discord_js_1.Client({
    intents: ["Guilds", "GuildMessages", "DirectMessages", "GuildMembers", "GuildVoiceStates", "GuildMessageReactions", "GuildEmojisAndStickers", "GuildIntegrations", "GuildWebhooks", "GuildInvites", "GuildBans", "GuildModeration", "MessageContent"],
    partials: [discord_js_1.Partials.Message, discord_js_1.Partials.Channel, discord_js_1.Partials.Reaction, discord_js_1.Partials.User, discord_js_1.Partials.GuildMember, discord_js_1.Partials.ThreadMember, discord_js_1.Partials.GuildScheduledEvent]
});
globalThis.__studioTicketSystem = ticketSystem_1.ticketSystem;
client.once(discord_js_1.Events.ClientReady, async () => {
    console.log(`디스코드 봇이 준비되었습니다! 🤖`);
    console.log(`${client.user.tag} 계정으로 연결했습니다!`);
    (0, statusRotator_1.startStatusRotator)(client);
    try {
        console.log("슬래시 명령어를 등록합니다.");
        await (0, deploy_commands_1.deployCommands)();
        console.log("슬래시 명령어 등록을 완료했습니다.");
    }
    catch (error) {
        console.error("❌ 슬래시 명령어 배포 실패:", error);
    }
    (0, ttsPanel_1.startPanels)(client);
    (0, panel_1.startMusic)(client);
    (0, autoDelete_1.startAutoDelete)(client);
    (0, scheduler_1.startScheduledJobs)(client);
    (0, giveaway_utils_1.restoreGiveaways)(client);
    (0, webPanel_1.startWebPanel)(client);
    (0, levels_1.startLevels)(client);
    (0, liveRanking_1.startLiveRanking)(client);
    (0, polls_1.startPolls)(client);
    (0, announcements_1.startAnnouncements)(client);
    console.log("스케줄러가 시작되었습니다.");
});
client.on(discord_js_1.Events.InteractionCreate, async (interaction) => {
    try {
        if (await (0, ttsPanel_1.handleTtsPanel)(interaction))
            return;
        if (await (0, polls_1.handlePollInteraction)(interaction))
            return;
        if (await (0, gameRecruit_1.handleRecruitInteraction)(interaction))
            return;
        if (await (0, gameTiers_1.handleTierInteraction)(interaction))
            return;
        if (await (0, decor_1.handleDecorInteraction)(interaction))
            return;
        if (await (0, panel_1.handleMusicInteraction)(interaction))
            return;
        if (interaction.isChatInputCommand()) {
            const command = Object.values(commands_1.commands).find(c => c.data.name === interaction.commandName);
            if (!command) {
                console.error(`❌ 등록되지 않은 명령어 실행: ${interaction.commandName}`);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 이 명령어를 찾을 수 없습니다. 봇을 다시 시작해주세요.", ephemeral: true });
                }
                return;
            }
            try {
                const member = interaction.inCachedGuild() ? interaction.member : null;
                const tier = member ? (0, dashboardAccess_1.commandAllowed)(member, interaction.commandName) : null;
                if (tier === false) {
                    await interaction.reply({ content: '이 서버에서 이 명령어는 더 높은 등급만 쓸 수 있어요.', ephemeral: true });
                    return;
                }
                if (tier === null && command.data.default_member_permissions && !interaction.memberPermissions?.has(BigInt(command.data.default_member_permissions))) {
                    await interaction.reply({ content: '이 명령어를 사용할 권한이 없습니다.', ephemeral: true });
                    return;
                }
                await command.execute(interaction);
            }
            catch (error) {
                console.error(`❌ 명령어 실행 오류 ${interaction.commandName}:`, error);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 명령어 실행 중 오류가 발생했습니다.", ephemeral: true }).catch(console.error);
                }
                else if (interaction.deferred) {
                    await interaction.editReply({ content: "❌ 명령어 실행 중 오류가 발생했습니다." }).catch(console.error);
                }
            }
            return;
        }
        if (interaction.isStringSelectMenu() && interaction.customId === 'create-ticket-menu') {
            await (0, ticketInteractions_1.handleTicketMenuInteraction)(interaction);
            return;
        }
        if (interaction.isButton() && interaction.customId === 'close-ticket-button') {
            await interaction.deferReply();
            await (0, ticket_1.closeTicket)(interaction);
        }
    }
    catch (error) {
        console.error('❌ interaction 처리 오류:', error);
        if (!interaction.isRepliable())
            return;
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: '❌ 요청을 처리하는 중 오류가 발생했습니다.', ephemeral: true }).catch(console.error);
        }
        else if (interaction.deferred) {
            await interaction.editReply({ content: '❌ 요청을 처리하는 중 오류가 발생했습니다.' }).catch(console.error);
        }
    }
});
client.on(discord_js_1.Events.MessageCreate, messageCreate_1.handleMessageCreate);
client.on(discord_js_1.Events.MessageCreate, message => { void (0, levels_1.handleLevelMessage)(message).catch(() => console.error('레벨 처리 실패')); });
client.on(discord_js_1.Events.MessageCreate, message => { void (0, moderation_1.handleAutoMod)(message).catch(() => console.error('자동 관리 처리 실패')); });
client.on(discord_js_1.Events.MessageCreate, message => { try {
    (0, autoDelete_1.scheduleDeletion)(message);
}
catch {
    console.error('자동 삭제 예약 저장 실패');
} });
client.on(discord_js_1.Events.MessageCreate, message => { void (0, tts_1.readAutomatic)(message).catch(() => console.error('자동 읽기 처리 실패')); });
client.on(discord_js_1.Events.VoiceStateUpdate, (o, n) => { try {
    (0, tts_1.announceVoiceEvents)(o, n);
}
catch {
    console.error('음성 채널 알림 처리 실패');
} });
client.on(discord_js_1.Events.VoiceStateUpdate, tts_1.checkVoiceMembers);
client.on(discord_js_1.Events.MessageDelete, messageDelete_1.handleMessageDelete);
client.on(discord_js_1.Events.MessageUpdate, messageUpdate_1.handleMessageUpdate);
client.on(discord_js_1.Events.MessageBulkDelete, messageDeleteBulk_1.handleMessageDeleteBulk);
client.on(discord_js_1.Events.GuildMemberAdd, guildMemberAdd_1.handleGuildMemberAdd);
client.on(discord_js_1.Events.GuildMemberRemove, guildMemberRemove_1.handleGuildMemberRemove);
client.on(discord_js_1.Events.GuildMemberUpdate, guildMemberUpdate_1.handleGuildMemberUpdate);
client.on(discord_js_1.Events.GuildBanAdd, guildBanAdd_1.handleGuildBanAdd);
client.on(discord_js_1.Events.GuildBanRemove, guildBanRemove_1.handleGuildBanRemove);
client.on(discord_js_1.Events.ChannelCreate, channelCreate_1.handleChannelCreate);
client.on(discord_js_1.Events.ChannelDelete, channelDelete_1.handleChannelDelete);
client.on(discord_js_1.Events.ChannelUpdate, channelUpdate_1.handleChannelUpdate);
client.on(discord_js_1.Events.GuildRoleCreate, roleCreate_1.handleRoleCreate);
client.on(discord_js_1.Events.GuildRoleDelete, roleDelete_1.handleRoleDelete);
client.on(discord_js_1.Events.GuildRoleUpdate, roleUpdate_1.handleRoleUpdate);
client.on(discord_js_1.Events.VoiceStateUpdate, voiceStateUpdate_1.handleVoiceStateUpdate);
client.on(discord_js_1.Events.InviteCreate, inviteCreate_1.handleInviteCreate);
client.on(discord_js_1.Events.InviteDelete, inviteDelete_1.handleInviteDelete);
client.on(discord_js_1.Events.GuildEmojiCreate, emojiCreate_1.handleEmojiCreate);
client.on(discord_js_1.Events.GuildEmojiDelete, emojiDelete_1.handleEmojiDelete);
client.on(discord_js_1.Events.GuildEmojiUpdate, emojiUpdate_1.handleEmojiUpdate);
client.on(discord_js_1.Events.GuildStickerCreate, stickerCreate_1.handleStickerCreate);
client.on(discord_js_1.Events.GuildStickerDelete, stickerDelete_1.handleStickerDelete);
client.on(discord_js_1.Events.GuildStickerUpdate, stickerUpdate_1.handleStickerUpdate);
client.on(discord_js_1.Events.MessageReactionAdd, messageReactionAdd_1.handleMessageReactionAdd);
client.on(discord_js_1.Events.MessageReactionRemove, messageReactionRemove_1.handleMessageReactionRemove);
for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => { try {
        (0, levels_1.flushLevels)();
    }
    catch {
        console.error('레벨 저장 실패');
    } for (const session of tts_1.sessions.values())
        session.destroy(); client.destroy(); process.exit(0); });
client.login(config_1.config.DISCORD_TOKEN).then(() => console.log("봇이 시작되었습니다.")).catch((error) => ((process.exitCode = 1), console.error("❌ 봇 로그인 실패: 토큰과 네트워크를 확인해주세요.")));
