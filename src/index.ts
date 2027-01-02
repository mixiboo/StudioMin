import { asDoer } from "./utils/settingWatch";
import { scheduleDeletion, startAutoDelete } from './services/autoDelete';
import { handleTtsPanel, startPanels } from './services/ttsPanel';
import { agreed, mayRecord } from './services/consent';
import { blockGate, leaveBlocked, leaveIfBlocked, userBlock } from './services/blocklist';
import { sayHello } from './services/firstHello';
import { guardCrashes } from './services/crashGuard';
import { startDataBackup } from './services/dataBackup';
import { askInChat, askInVoice, consentGate } from './services/consentGate';
import { readAutomatic, ttsListens, checkVoiceMembers, announceVoiceEvents, sessions } from './services/tts';
import { onAccessChange } from './services/dashboardAccess';
import { applyButtonPerms, applyCommandPerms } from './services/permInteraction';
import { startLiveRanking } from './services/liveRanking';
import { Client, Events, Partials, type Guild, type Interaction, type Message } from "discord.js";
import { BOT_NAMES, managerClient, onFor, setBots, withGa } from "./bots";
import { featureForCommand, featureForCustomId, isFeatureBlocked, maintenanceReply, partForCommand, partForCustomId } from "./services/maintenance";
import { notePanel, startPanelNotices } from "./services/panelNotice";
import { registerServerLog } from "./services/serverLog";
import { installTalk } from "./utils/talk";
import { accessChanged, registerLiveSync } from "./services/liveSync";
import { config } from "./config";
import { commands } from "./commands";
import { deployCommands, deployManagerCommands, refreshOpenedCommands, shownToAll } from "./deploy-commands";
import { startScheduledJobs } from "./scheduler";
import { startUpdateNotices } from "./services/updateNotice";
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
import { handleManageTemplateInteraction } from "./commands/manage-template";
import { handleGuideInteraction } from "./commands/guide";
import { handleMessageFormatInteraction } from "./commands/message-format";
import { handleMomoSetupInteraction } from "./commands/momo-setup";
import { handlePermissionInteraction } from "./commands/permission";
import { handleTempVoiceInteraction } from "./commands/temp-voice";
import { handleTempVoice, startTempVoice } from "./services/tempVoice";
import { startAnnouncements } from "./services/announcements";
import { handleVerifyInteraction, handleVerifyJoin } from "./services/verification";
import { handleSticky } from "./services/sticky";
import { startAutoBackups } from "./services/serverBackup";
import { PERKS, lockedText, perkForCommand, perkForCustomId, voicePerk, perkOpen, startVotes } from "./services/voteUnlock";
import { permProblem, whyFailed } from "./utils/botPerms";
import { voteMessage } from "./features/vote";
import { contextCommands } from "./commands/context";
import { handleReportInteraction } from "./services/reports";
import { handleRaidInteraction, handleRaidJoin, startRaidGuard } from "./services/raidGuard";
import { countJoin, countLeave, flushStats, handleStatsMessage, startServerStats } from "./services/serverStats";
import { countUse, flushUsage, startFeatureUsage, usageForCommand, usageForCustomId, usageForMenu } from "./services/featureUsage";
import { startAutoRoles } from "./services/autoRoles";
import { handleJoinRules, startJoinRoles } from "./services/joinRoles";
import { handleFormInteraction } from "./services/forms";
import { handleDm, handleInquiryInteraction, startInquiries } from "./services/inquiry";
import { features, registerFeatureEvents, startFeatures } from "./features";
import { flushHealth, startHealth } from './services/botHealth';
import { startMemoryCare } from './services/memoryCare';
import { guardSlow } from './services/commandSpeed';
import { handleGuildMemberAdd } from "./events/guildMemberAdd";
import { handleGuildMemberRemove } from "./events/guildMemberRemove";
import { handleBoostMessage, handleBoostUpdate } from "./events/guildBoost";
import { startManagerStatus, startStatusRotator } from "./services/statusRotator";
import { gameHere, handleFunMessage, handleGameInteraction } from "./services/funGames";
import { handleFunInteraction } from "./services/funViews";
import { startBirthdays } from "./services/funBirthday";
import { flushPlay } from "./services/playData";
import { handlePlayInteraction } from "./services/playViews";
import { startPets } from './services/petRun';
import { handlePetInteraction } from './services/petViews';
import { handlePlayMessage, startPlay } from "./services/playRun";
import { deleteGuildData } from "./services/dataCleanup";
import { handleDeleteMyDataButton } from "./commands/delete-my-data";

const clientOptions = {
    intents: ["Guilds","GuildMessages","DirectMessages","GuildMembers","GuildVoiceStates","GuildMessageReactions","GuildEmojisAndStickers","GuildIntegrations","GuildWebhooks","GuildInvites","GuildModeration","MessageContent","GuildScheduledEvents","AutoModerationExecution"],
    partials: [Partials.Message,Partials.Channel,Partials.Reaction,Partials.User,Partials.GuildMember,Partials.ThreadMember,Partials.GuildScheduledEvent]
} as const;
// 민쭌봇(멤버용). 관리봇이 없으면 혼자 모든 기능을 맡아요.
const client = new Client({ intents: [...clientOptions.intents], partials: [...clientOptions.partials] });
// 관리봇(운영용). .env에 MANAGER_DISCORD_TOKEN과 MANAGER_CLIENT_ID가 있을 때만 켜요.
const manager = config.MANAGER_DISCORD_TOKEN ? new Client({ intents: [...clientOptions.intents], partials: [...clientOptions.partials] }) : null;
setBots(client, manager);
installTalk();
// 메시지 하나를 여러 기능이 듣고 있어서, 듣는 곳이 10개를 넘으면 나오는 경고를 막아요.
for (const bot of [client, manager]) bot?.setMaxListeners(40);

// 관리봇이 디스코드에 붙었는지(true) 실패했는지(false). 민쭌봇이 명령어를 나눌지 정할 때 기다려요.
const managerReady: Promise<boolean> = !manager ? Promise.resolve(false) : new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 60_000); timer.unref?.();
    manager.once(Events.ClientReady, () => { clearTimeout(timer); resolve(true); });
    manager.login(config.MANAGER_DISCORD_TOKEN!).catch(error => {
        clearTimeout(timer);
        console.error(`❌ ${BOT_NAMES.manager} 로그인 실패: MANAGER_DISCORD_TOKEN과 개발자 포털의 Privileged Gateway Intents(Server Members, Message Content)를 확인해주세요. 민쭌봇이 모든 기능을 대신 맡아요.`, (error as Error)?.message ?? '');
        resolve(false);
    });
});

// Expose the ticket manager to the web admin panel without duplicating ticket state.
(globalThis as any).__studioTicketSystem = ticketSystem;

client.once(Events.ClientReady, async () => {
    console.log(`디스코드 봇이 준비되었습니다! 🤖`);
    console.log(`${client.user!.tag} 계정으로 연결했습니다!`);
    startStatusRotator(client);

    // 관리봇이 켜지면 명령어를 나눠서 등록하고, 아니면 민쭌봇이 전부 가져요. 기다리는 동안 다른 기능은 먼저 시작해요.
    void managerReady.then(async split => {
        try {
            console.log("슬래시 명령어를 등록합니다.");
            await deployCommands(split);
            console.log(split ? `슬래시 명령어 등록을 완료했습니다. (${BOT_NAMES.member}/${BOT_NAMES.manager} 나눠서)` : "슬래시 명령어 등록을 완료했습니다.");
        } catch (error) {
            console.error("❌ 슬래시 명령어 배포 실패:", error);
        }
    });

    startPanels(client);
    startPanelNotices([client, manager]);
    startAutoDelete(client);
    startScheduledJobs(client);
    startUpdateNotices(client);
    restoreGiveaways(client);
    startWebPanel(client);
    startLevels(client);
    startLiveRanking(client);
    startPolls(client);
    startAnnouncements(client);
    startBirthdays(client);
    startPlay(client);
    startPets(client);
    startAutoBackups(client);
    startVotes();
    startRaidGuard(client);
    startServerStats(client);
    startFeatureUsage();
    startHealth();
    startMemoryCare([client, manager]);
    startDataBackup();
    void leaveBlocked(client);
    startAutoRoles(client);
    startJoinRoles(client);
    startFeatures(client);
    startInquiries();
    void startTempVoice(client).catch(() => console.error('음성방 정리 실패'));
    console.log("스케줄러가 시작되었습니다.");
});

// 권한 관리에서 명령어를 맡기면, 맡은 사람에게 명령어가 보이게 다시 등록해요.
onAccessChange(guildId => { refreshOpenedCommands(); accessChanged(guildId); });

/** 점검 중에도 쓰는 명령어: 문의하기와 상태 보기 */
const ALWAYS_OPEN = new Set(['문의', '상태']);
// 버튼·메뉴는 그 메시지를 올린 봇에게만 오니까, 두 봇 모두 같은 처리기를 써요(예전에 민쭌봇이 올린 패널도 계속 동작).
async function handleInteraction(interaction: Interaction) {
    const done = interaction.isChatInputCommand() || interaction.isContextMenuCommand() ? guardSlow(interaction) : null; // 3초를 넘겨 실패하지 않게 해요
    try {
        // 개발자 문의는 DM에서 쓰고, 따로 동의를 받아서 점검과 약관 확인보다 먼저 봐요.
        if (await handleInquiryInteraction(interaction)) return;
        // 개발자가 이용을 막은 사람이면 여기서 멈춰요.
        if (await blockGate(interaction)) return;
        if ('customId' in interaction && typeof interaction.customId === 'string') {
            const target = featureForCustomId(interaction.customId), part = target ? partForCustomId(interaction.customId) : undefined;
            if (target && isFeatureBlocked(target.role, target.feature, { userId: interaction.user.id, guildId: interaction.guildId, part })) {
                if (interaction.isMessageComponent()) notePanel(interaction.message); // 아직 안내가 없는 패널이면 지금 붙여요
                if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
                    await interaction.reply(maintenanceReply(target.role, target.feature, { guildId: interaction.guildId, part }));
                }
                return;
            }
            applyButtonPerms(interaction, interaction.customId);
        }
        // 약관에 동의하지 않았으면 여기서 멈추고 동의 화면을 보여 줘요.
        if (await consentGate(interaction)) return;
        // 자동완성 목록도 맡은 사람에게는 관리자용으로 보여 줘요. 막을 때는 빈 목록이 되게 두고 실행할 때 안내해요.
        if (interaction.isAutocomplete()) applyCommandPerms(interaction, interaction.commandName, null);
        if (await handlePermissionInteraction(interaction)) return;
        // 추천하면 열리는 기능의 버튼이면 지금 열려 있는지 봐요.
        if ('customId' in interaction && interaction.guildId && interaction.isRepliable()) {
            const perk = perkForCustomId(interaction.customId) ?? (interaction.isStringSelectMenu() && interaction.customId === 'tts:voice' ? voicePerk(interaction.guildId, interaction.user.id, { preset: interaction.values[0] }) : null);
            if (perk && !perkOpen(perk, interaction.guildId, interaction.user.id)) { await interaction.reply({ ...voteMessage(PERKS[perk].bot, interaction.guildId, interaction.user.id), content: `🔒 ${lockedText(perk)}`, ephemeral: true }); return; }
        }
        // 막히지 않고 쓸 수 있는 기능만 '많이 쓰는 기능'에 세요.
        if ('customId' in interaction) countUse(interaction.guildId, usageForCustomId(interaction.customId), interaction.user.id);
        if (interaction.isContextMenuCommand()) {
            const menu = features.menus.find(m => m.data.name === interaction.commandName);
            const why = menu?.command ? applyCommandPerms(interaction, menu.command, menu.data.default_member_permissions, shownToAll(managerClient() ? menu.bot : 'member', menu.command)) : null;
            if (why) { await interaction.reply({ content: why, ephemeral: true }); return; }
        }
        if (interaction.isContextMenuCommand() && features.menus.some(m => m.data.name === interaction.commandName)) countUse(interaction.guildId, usageForMenu(interaction.commandName), interaction.user.id);
        if (await features.interact(interaction)) return;
        if (await handleTtsPanel(interaction)) return;
        if (await handlePollInteraction(interaction)) return;
        if (await handleRecruitInteraction(interaction)) return;
        if (await handleTierInteraction(interaction)) return;
        if (await handleDecorInteraction(interaction)) return;
        if (await handleManageTemplateInteraction(interaction)) return;
        if (await handleGuideInteraction(interaction)) return;
        if (await handleMessageFormatInteraction(interaction)) return;
        if (await handleMomoSetupInteraction(interaction)) return;
        if (await handleTempVoiceInteraction(interaction)) return;
        if (await handleFunInteraction(interaction)) return;
        if (await handleGameInteraction(interaction)) return;
        if (await handlePlayInteraction(interaction)) return;
        if (await handlePetInteraction(interaction)) return;
        if (await handleVerifyInteraction(interaction)) return;
        if (await handleReportInteraction(interaction)) return;
        if (await handleRaidInteraction(interaction)) return;
        if (await handleFormInteraction(interaction)) return;
        if (interaction.isContextMenuCommand()) {
            const menu = contextCommands.find(c => c.data.name === interaction.commandName);
            if (!menu) return;
            const part = menu.command ? partForCommand(menu.command, 'manager') : undefined;
            if (isFeatureBlocked('manager', menu.feature, { userId: interaction.user.id, guildId: interaction.guildId, part })) { await interaction.reply(maintenanceReply('manager', menu.feature, { guildId: interaction.guildId, part })); return; }
            if (menu.command) { const why = applyCommandPerms(interaction, menu.command, menu.data.default_member_permissions, shownToAll(managerClient() ? 'manager' : 'member', menu.command)); if (why) { await interaction.reply({ content: why, ephemeral: true }); return; } }
            countUse(interaction.guildId, usageForMenu(interaction.commandName), interaction.user.id);
            await menu.execute(interaction);
            return;
        }
        if (interaction.isChatInputCommand()) {
            const receivedRole = managerClient() && interaction.client === managerClient() ? 'manager' : 'member';
            const maintTarget = featureForCommand(interaction.commandName, receivedRole);
            const maintPart = maintTarget ? partForCommand(interaction.commandName, receivedRole) : undefined;
            if (maintTarget && !ALWAYS_OPEN.has(interaction.commandName) && isFeatureBlocked(maintTarget.role, maintTarget.feature, { userId: interaction.user.id, guildId: interaction.guildId, part: maintPart })) {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply(maintenanceReply(maintTarget.role, maintTarget.feature, { guildId: interaction.guildId, part: maintPart }));
                }
                return;
            }
            const command = Object.values(commands).find(c => c.data.name === interaction.commandName);

            if (!command) {
                console.error(`❌ 등록되지 않은 명령어 실행: ${interaction.commandName}`);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 이 명령어를 찾을 수 없습니다. 봇을 다시 시작해주세요.", ephemeral: true });
                }
                return;
            }

            try {
                // 권한 관리에서 정한 대로 허용하거나 막고, 따로 정한 게 없으면 디스코드 기본 권한을 따라요.
                const why = applyCommandPerms(interaction, interaction.commandName, command.data.default_member_permissions, shownToAll(receivedRole, interaction.commandName));
                if (why) { await interaction.reply({ content: why, ephemeral: true, allowedMentions: { parse: [] } }); return; }
                // 추천하면 열리는 기능이면 지금 열려 있는지 봐요(끄는 것은 언제나 돼요).
                const perk = perkForCommand(interaction.commandName, interaction.options.getSubcommand(false), interaction.options.getBoolean('켜기') === false)
                    ?? (interaction.commandName === '음성' && interaction.guildId ? voicePerk(interaction.guildId, interaction.user.id, { preset: interaction.options.getString('이름'), shuffle: interaction.options.getString('목소리섞기'), effect: interaction.options.getString('효과') }) : null);
                if (perk && interaction.guildId && !perkOpen(perk, interaction.guildId, interaction.user.id)) { await interaction.reply({ ...voteMessage(PERKS[perk].bot, interaction.guildId, interaction.user.id), content: `🔒 ${lockedText(perk)}`, ephemeral: true }); return; }
                // 봇에 권한이 모자라면 무엇이 필요한지 먼저 알려 줘요.
                const lack = permProblem(interaction);
                if (lack) { await interaction.reply({ content: lack, ephemeral: true }); return; }
                countUse(interaction.guildId, usageForCommand(interaction.commandName), interaction.user.id);
                await command.execute(interaction);
            } catch (error) {
                console.error(`❌ 명령어 실행 오류 ${interaction.commandName}:`, error);

                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: whyFailed(error, "❌ 명령어 실행 중 오류가 발생했습니다."), ephemeral: true }).catch(console.error);
                } else if (interaction.deferred) {
                    await interaction.editReply({ content: whyFailed(error, "❌ 명령어 실행 중 오류가 발생했습니다.") }).catch(console.error);
                }
            }
            return;
        }

        if (interaction.isStringSelectMenu() && interaction.customId === 'create-ticket-menu') {
            await handleTicketMenuInteraction(interaction);
            return;
        }

        if (interaction.isButton() && await handleDeleteMyDataButton(interaction)) {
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
            await interaction.reply({ content: whyFailed(error, '❌ 요청을 처리하는 중 오류가 발생했습니다.'), ephemeral: true }).catch(console.error);
        } else if (interaction.deferred) {
            await interaction.editReply({ content: whyFailed(error, '❌ 요청을 처리하는 중 오류가 발생했습니다.') }).catch(console.error);
        }
    } finally { done?.(); }
}
const onInteraction = (i: Interaction) => { void asDoer(i.user.id, false, () => handleInteraction(i)); }; // 누가 설정을 바꿨는지 알 수 있게 해요
client.on(Events.InteractionCreate, onInteraction);
manager?.on(Events.InteractionCreate, onInteraction);

// 두 봇 모두 해당 서버에서 나갔을 때만 서버 데이터를 정리해요.
const onGuildRemoved = (guild: { id: string; name?: string }) => {
    if (client.guilds.cache.has(guild.id) || manager?.guilds.cache.has(guild.id)) return;
    // 만준봇 연결이 끊겨 있으면 아직 서버에 있는지 알 수 없어서 지우지 않아요.
    if (manager && !manager.isReady()) { console.warn(`[데이터 정리] 만준봇 연결을 확인할 수 없어서 서버(${guild.id}) 데이터를 남겨 뒀어요.`); return; }
    const count = deleteGuildData(guild.id);
    console.log(`[데이터 정리] 서버(${guild.id})에서 봇이 제거되어 저장소 ${count}곳을 정리했어요.`);
};
client.on(Events.GuildDelete, onGuildRemoved);
manager?.on(Events.GuildDelete, onGuildRemoved);
// 새로 초대한 서버에는 무엇부터 하면 되는지 한 번 알려 주고, 막아 둔 서버면 바로 나와요.
for (const [bot, role] of [[client, 'member'], [manager, 'manager']] as const) bot?.on(Events.GuildCreate, async (guild: Guild) => {
    try {
        if (await leaveIfBlocked(guild)) return;
        // 디스코드가 잠깐 멈췄다 돌아온 서버는 새로 들어온 것이 아니에요.
        if (Date.now() - guild.joinedTimestamp < 10 * 60_000) await sayHello(guild, role);
    } catch (e) { console.error('첫 안내 실패:', (e as Error)?.message); }
});

client.on(Events.MessageCreate, handleMessageCreate);
// 저절로 기록되는 멤버 기능(레벨, 미니게임, 활동, TTS)은 약관에 동의한 사람 것만 다뤄요. 서버 보호·운영 기능은 아래에서 모두에게 똑같이 돌아가요.
const mayUse = (message: Message) => mayRecord(message.author, !!message.webhookId);
client.on(Events.MessageCreate, message => {
    if (mayUse(message) || message.system || userBlock(message.author.id)) return;
    const tts = !isFeatureBlocked('member', 'tts', { userId: message.author.id, guildId: message.guildId, part: 'read' }) && ttsListens(message), game = !isFeatureBlocked('member', 'fun', { userId: message.author.id, guildId: message.guildId, part: 'games' }) && gameHere(message.channelId);
    if (tts || game) void askInChat(message).catch(() => console.error('약관 안내 실패'));
});
client.on(Events.MessageCreate, message => { if (isFeatureBlocked('member', 'levels', { userId: message.author?.id, guildId: message.guildId, part: 'chatxp' }) || !mayUse(message)) return; void handleLevelMessage(message).catch(() => console.error('레벨 처리 실패')); });
client.on(Events.MessageCreate, message => { if (isFeatureBlocked('member', 'fun', { userId: message.author?.id, guildId: message.guildId, part: 'games' }) || !mayUse(message)) return; void handleFunMessage(message).catch(() => console.error('미니게임 처리 실패')); });
client.on(Events.MessageCreate, message => { if (isFeatureBlocked('member', 'play', { userId: message.author?.id, guildId: message.guildId, part: 'activity' }) || !mayUse(message)) return; try { handlePlayMessage(message); } catch { console.error('활동 기록 처리 실패'); } });
client.on(Events.MessageCreate, message => { if (isFeatureBlocked('member', 'tts', { userId: message.author?.id, guildId: message.guildId, part: 'read' }) || !mayUse(message)) return; void readAutomatic(message).catch(() => console.error('자동 읽기 처리 실패')); });
client.on(Events.VoiceStateUpdate, (o, n) => { if (isFeatureBlocked('member', 'tts', { userId: n.id, guildId: n.guild.id, part: 'read' }) || !mayRecord((n.member ?? o.member)?.user)) return; try { announceVoiceEvents(o, n); } catch { console.error('음성 채널 알림 처리 실패'); } });
client.on(Events.VoiceStateUpdate, checkVoiceMembers);
client.on(Events.VoiceStateUpdate, (o, n) => { if (isFeatureBlocked('member', 'tempvoice', { userId: n.id, guildId: n.guild.id, part: 'tempvoice' })) return; void handleTempVoice(o, n, (member, creator) => { if (userBlock(member.id)) return true; if (agreed(member.id)) return false; void askInVoice(creator, member.id).catch(() => console.error('약관 안내 실패')); return true; }).catch(() => console.error('음성방 처리 실패')); });
// 봇에게 온 DM은 개발자 문의로 받아요. 먼저 안내를 보여 주고, 동의한 글만 전달해요.
for (const [bot, role] of [[client, 'member'], [manager, 'manager']] as const) bot?.on(Events.MessageCreate, message => { if (!message.guildId) void handleDm(message, role).catch(e => console.error('DM 문의 처리 실패:', (e as Error)?.message)); });
// 운영 기능 이벤트: 관리봇이 그 서버에 있으면 관리봇이, 없으면 민쭌봇이 처리해요(한 번만).
for (const bot of manager ? [client, manager] : [client]) {
    // 피싱·해킹 계정 처리가 자동 관리보다 먼저 봐야 해서 맨 앞에 둬요.
    registerFeatureEvents(bot);
    onFor(bot, 'manager', Events.MessageCreate, message => { if (isFeatureBlocked('manager', 'moderation', { userId: message.author?.id })) return; void handleAutoMod(message).catch(() => console.error('자동 관리 처리 실패')); });
    onFor(bot, 'manager', Events.MessageCreate, message => { if (isFeatureBlocked('manager', 'moderation')) return; try { scheduleDeletion(message); } catch { console.error('자동 삭제 예약 저장 실패'); } });
    registerServerLog(bot);
    registerLiveSync(bot);
    onFor(bot, 'manager', Events.GuildMemberAdd, member => { if (isFeatureBlocked('manager', 'welcome', { userId: member.id })) return; return handleGuildMemberAdd(member); });
    onFor(bot, 'manager', Events.GuildMemberAdd, member => { if (isFeatureBlocked('manager', 'welcome', { userId: member.id })) return; void handleVerifyJoin(member).catch(() => console.error('입장 인증 역할 주기 실패')); });
    onFor(bot, 'manager', Events.MessageCreate, message => { if (isFeatureBlocked('manager', 'announce')) return; try { handleSticky(message); } catch { console.error('고정 메시지 처리 실패'); } });
    onFor(bot, 'manager', Events.GuildMemberAdd, member => { if (isFeatureBlocked('manager', 'safety')) return; void handleRaidJoin(member).catch(e => console.error('레이드 방어 처리 실패:', (e as Error)?.message)); });
    onFor(bot, 'manager', Events.GuildMemberAdd, member => { if (!member.user.bot && !isFeatureBlocked('manager', 'stats')) countJoin(member.guild.id, member.guild.memberCount); });
    onFor(bot, 'manager', Events.GuildMemberRemove, member => { if (!member.user?.bot && !isFeatureBlocked('manager', 'stats')) countLeave(member.guild.id, member.guild.memberCount); });
    onFor(bot, 'manager', Events.MessageCreate, message => { if (!isFeatureBlocked('manager', 'stats')) handleStatsMessage(message); });
    onFor(bot, 'manager', Events.GuildMemberRemove, member => { if (isFeatureBlocked('manager', 'welcome', { userId: member.id })) return; return handleGuildMemberRemove(member); });
    onFor(bot, 'manager', Events.GuildMemberUpdate, (_before, after) => { if (isFeatureBlocked('manager', 'welcome', { userId: after.id })) return; void handleJoinRules(after).catch(() => console.error('규칙 동의 뒤 역할 주기 실패')); });
    onFor(bot, 'manager', Events.GuildMemberUpdate, (before, after) => { if (isFeatureBlocked('manager', 'welcome', { userId: after.id })) return; void handleBoostUpdate(before, after).catch(() => console.error('부스트 감사 글 보내기 실패')); });
    onFor(bot, 'manager', Events.MessageCreate, message => { if (isFeatureBlocked('manager', 'welcome', { userId: message.author?.id })) return; void handleBoostMessage(message).catch(() => console.error('부스트 감사 글 보내기 실패')); });
    onFor(bot, 'manager', Events.MessageReactionAdd, (reaction, user) => { if (isFeatureBlocked('manager', 'welcome', { userId: user?.id })) return; return handleMessageReactionAdd(reaction, user); });
    onFor(bot, 'manager', Events.MessageReactionRemove, (reaction, user) => { if (isFeatureBlocked('manager', 'welcome', { userId: user?.id })) return; return handleMessageReactionRemove(reaction, user); });
}
manager?.once(Events.ClientReady, async () => {
    console.log(`${withGa(BOT_NAMES.manager)} 준비되었습니다: ${manager.user!.tag}`);
    try { await deployManagerCommands(); } catch (error) { console.error(`❌ ${BOT_NAMES.manager} 슬래시 명령어 배포 실패:`, error); }
    startManagerStatus(manager);
    void leaveBlocked(manager);
});
/** 모아 둔 기록을 모두 저장하고 꺼요. pm2가 돌보고 있으면 바로 다시 켜요. */
function shutDown(code: number) {
    try { features.flush(); } catch { console.error('기능 기록 저장 실패'); } try { flushLevels(); } catch { console.error('레벨 저장 실패'); } try { flushStats(); } catch { console.error('서버 통계 저장 실패'); } try { flushUsage(); } catch { console.error('기능 사용 횟수 저장 실패'); } try { flushPlay(); } catch { console.error('함께 놀기 저장 실패'); } try { flushHealth(); } catch { console.error('봇 상태 저장 실패'); } 
    try { for (const session of sessions.values()) session.destroy(); void client.destroy(); void manager?.destroy(); } catch { /* 끊지 못해도 꺼요 */ }
    process.exit(code);
}
for (const signal of ['SIGINT','SIGTERM'] as const) process.once(signal, () => shutDown(0));
// 오류 하나 때문에 두 봇이 꺼지지 않게 해요. 여기까지 오기 전(설정이 틀렸거나 기록 파일이 망가졌을 때)의 오류는 예전처럼 봇을 멈춰요.
guardCrashes([client, manager], () => shutDown(1));
client.login(config.DISCORD_TOKEN).then(() => console.log("봇이 시작되었습니다.")).catch((error) => ((process.exitCode = 1), console.error("❌ 봇 로그인 실패: 토큰과 네트워크를 확인해주세요.")));
