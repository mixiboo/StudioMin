import { scheduleDeletion, startAutoDelete } from './services/autoDelete';
import { handleTtsPanel, startPanels } from './services/ttsPanel';
import { handleMusicInteraction, startMusic } from './services/music/panel';
import { readAutomatic, checkVoiceMembers, announceVoiceEvents, sessions } from './services/tts';
import { commandAllowed } from './services/dashboardAccess';
import { startLiveRanking } from './services/liveRanking';
import { Client, Events, Partials } from "discord.js";
import { config } from "./config";
import { commands } from "./commands";
import { deployCommands } from "./deploy-commands";
import { startScheduledJobs } from "./scheduler";
import { startWebPanel } from "./webPanel";
import { handleMessageReactionAdd } from "./events/messageReactionAdd";
import { handleMessageReactionRemove } from "./events/messageReactionRemove";
import { handleTicketMenuInteraction } from "./events/ticketInteractions";
import { closeTicket } from "./commands/ticket";
import { restoreGiveaways } from "./giveaway-utils";
import { ticketSystem } from "./utils/ticketSystem";

import { handleMessageCreate } from "./events/messageCreate";
import { handleAutoMod } from "./services/moderation";
import { flushLevels, handleLevelMessage, startLevels } from "./services/levels";
import { handlePollInteraction, startPolls } from "./services/polls";
import { handleRecruitInteraction } from "./services/gameRecruit";
import { handleTierInteraction } from "./services/gameTiers";
import { handleDecorInteraction } from "./commands/decor";
import { startAnnouncements } from "./services/announcements";
import { handleMessageDelete } from "./events/messageDelete";
import { handleMessageUpdate } from "./events/messageUpdate";
import { handleMessageDeleteBulk } from "./events/messageDeleteBulk";
import { handleGuildMemberAdd } from "./events/guildMemberAdd";
import { handleGuildMemberRemove } from "./events/guildMemberRemove";
import { handleGuildMemberUpdate } from "./events/guildMemberUpdate";
import { handleGuildBanAdd } from "./events/guildBanAdd";
import { handleGuildBanRemove } from "./events/guildBanRemove";
import { handleChannelCreate } from "./events/channelCreate";
import { handleChannelDelete } from "./events/channelDelete";
import { handleChannelUpdate } from "./events/channelUpdate";
import { handleRoleCreate } from "./events/roleCreate";
import { handleRoleDelete } from "./events/roleDelete";
import { handleRoleUpdate } from "./events/roleUpdate";
import { handleVoiceStateUpdate } from "./events/voiceStateUpdate";
import { handleInviteCreate } from "./events/inviteCreate";
import { handleInviteDelete } from "./events/inviteDelete";
import { handleEmojiCreate } from "./events/emojiCreate";
import { handleEmojiDelete } from "./events/emojiDelete";
import { handleEmojiUpdate } from "./events/emojiUpdate";
import { startStatusRotator } from "./services/statusRotator";
import { handleStickerCreate } from "./events/stickerCreate";
import { handleStickerDelete } from "./events/stickerDelete";
import { handleStickerUpdate } from "./events/stickerUpdate";

const client = new Client({
    intents: ["Guilds","GuildMessages","DirectMessages","GuildMembers","GuildVoiceStates","GuildMessageReactions","GuildEmojisAndStickers","GuildIntegrations","GuildWebhooks","GuildInvites","GuildBans","GuildModeration","MessageContent"],
    partials: [Partials.Message,Partials.Channel,Partials.Reaction,Partials.User,Partials.GuildMember,Partials.ThreadMember,Partials.GuildScheduledEvent]
});

// Expose the ticket manager to the web admin panel without duplicating ticket state.
(globalThis as any).__studioTicketSystem = ticketSystem;

client.once(Events.ClientReady, async () => {
    console.log(`디스코드 봇이 준비되었습니다! 🤖`);
    console.log(`${client.user!.tag} 계정으로 연결했습니다!`);
    startStatusRotator(client);

    try {
        console.log("슬래시 명령어를 등록합니다.");
        await deployCommands();
        console.log("슬래시 명령어 등록을 완료했습니다.");
    } catch (error) {
        console.error("❌ 슬래시 명령어 배포 실패:", error);
    }

    startPanels(client);
    startMusic(client);
    startAutoDelete(client);
    startScheduledJobs(client);
    restoreGiveaways(client);
    startWebPanel(client);
    startLevels(client);
    startLiveRanking(client);
    startPolls(client);
    startAnnouncements(client);
    console.log("스케줄러가 시작되었습니다.");
});

client.on(Events.InteractionCreate, async (interaction) => {
    try {
        if (await handleTtsPanel(interaction)) return;
        if (await handlePollInteraction(interaction)) return;
        if (await handleRecruitInteraction(interaction)) return;
        if (await handleTierInteraction(interaction)) return;
        if (await handleDecorInteraction(interaction)) return;
        if (await handleMusicInteraction(interaction)) return;
        if (interaction.isChatInputCommand()) {
            const command = Object.values(commands).find(c => c.data.name === interaction.commandName);

            if (!command) {
                console.error(`❌ 등록되지 않은 명령어 실행: ${interaction.commandName}`);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 이 명령어를 찾을 수 없습니다. 봇을 다시 시작해주세요.", ephemeral: true });
                }
                return;
            }

            try {
                // 대시보드 '권한' 탭에서 명령어 등급을 정했으면 그 등급을 따릅니다.
                const member = interaction.inCachedGuild() ? interaction.member : null;
                const tier = member ? commandAllowed(member, interaction.commandName) : null;
                if (tier === false) { await interaction.reply({content:'이 서버에서 이 명령어는 더 높은 등급만 쓸 수 있어요.',ephemeral:true}); return; }
                if (tier === null && command.data.default_member_permissions && !interaction.memberPermissions?.has(BigInt(command.data.default_member_permissions))) {
                    await interaction.reply({content:'이 명령어를 사용할 권한이 없습니다.',ephemeral:true}); return;
                }
                await command.execute(interaction);
            } catch (error) {
                console.error(`❌ 명령어 실행 오류 ${interaction.commandName}:`, error);

                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 명령어 실행 중 오류가 발생했습니다.", ephemeral: true }).catch(console.error);
                } else if (interaction.deferred) {
                    await interaction.editReply({ content: "❌ 명령어 실행 중 오류가 발생했습니다." }).catch(console.error);
                }
            }
            return;
        }

        if (interaction.isStringSelectMenu() && interaction.customId === 'create-ticket-menu') {
            await handleTicketMenuInteraction(interaction);
            return;
        }

        if (interaction.isButton() && interaction.customId === 'close-ticket-button') {
            await interaction.deferReply();
            await closeTicket(interaction);
        }
    } catch (error) {
        console.error('❌ interaction 처리 오류:', error);
        if (!interaction.isRepliable()) return;
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: '❌ 요청을 처리하는 중 오류가 발생했습니다.', ephemeral: true }).catch(console.error);
        } else if (interaction.deferred) {
            await interaction.editReply({ content: '❌ 요청을 처리하는 중 오류가 발생했습니다.' }).catch(console.error);
        }
    }
});

client.on(Events.MessageCreate, handleMessageCreate);
client.on(Events.MessageCreate, message => { void handleLevelMessage(message).catch(() => console.error('레벨 처리 실패')); });
client.on(Events.MessageCreate, message => { void handleAutoMod(message).catch(() => console.error('자동 관리 처리 실패')); });
client.on(Events.MessageCreate, message => { try { scheduleDeletion(message); } catch { console.error('자동 삭제 예약 저장 실패'); } });
client.on(Events.MessageCreate, message => { void readAutomatic(message).catch(() => console.error('자동 읽기 처리 실패')); });
client.on(Events.VoiceStateUpdate, (o, n) => { try { announceVoiceEvents(o, n); } catch { console.error('음성 채널 알림 처리 실패'); } });
client.on(Events.VoiceStateUpdate, checkVoiceMembers);
client.on(Events.MessageDelete, handleMessageDelete);
client.on(Events.MessageUpdate, handleMessageUpdate);
client.on(Events.MessageBulkDelete, handleMessageDeleteBulk);
client.on(Events.GuildMemberAdd, handleGuildMemberAdd);
client.on(Events.GuildMemberRemove, handleGuildMemberRemove);
client.on(Events.GuildMemberUpdate, handleGuildMemberUpdate);
client.on(Events.GuildBanAdd, handleGuildBanAdd);
client.on(Events.GuildBanRemove, handleGuildBanRemove);
client.on(Events.ChannelCreate, handleChannelCreate);
client.on(Events.ChannelDelete, handleChannelDelete);
client.on(Events.ChannelUpdate, handleChannelUpdate);
client.on(Events.GuildRoleCreate, handleRoleCreate);
client.on(Events.GuildRoleDelete, handleRoleDelete);
client.on(Events.GuildRoleUpdate, handleRoleUpdate);
client.on(Events.VoiceStateUpdate, handleVoiceStateUpdate);
client.on(Events.InviteCreate, handleInviteCreate);
client.on(Events.InviteDelete, handleInviteDelete);
client.on(Events.GuildEmojiCreate, handleEmojiCreate);
client.on(Events.GuildEmojiDelete, handleEmojiDelete);
client.on(Events.GuildEmojiUpdate, handleEmojiUpdate);
client.on(Events.GuildStickerCreate, handleStickerCreate);
client.on(Events.GuildStickerDelete, handleStickerDelete);
client.on(Events.GuildStickerUpdate, handleStickerUpdate);
client.on(Events.MessageReactionAdd, handleMessageReactionAdd);
client.on(Events.MessageReactionRemove, handleMessageReactionRemove);
for (const signal of ['SIGINT','SIGTERM'] as const) process.once(signal, () => { try { flushLevels(); } catch { console.error('레벨 저장 실패'); } for (const session of sessions.values()) session.destroy(); client.destroy(); process.exit(0); });
client.login(config.DISCORD_TOKEN).then(() => console.log("봇이 시작되었습니다.")).catch((error) => ((process.exitCode = 1), console.error("❌ 봇 로그인 실패: 토큰과 네트워크를 확인해주세요.")));
