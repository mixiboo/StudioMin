"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const settingWatch_1 = require("./utils/settingWatch");
const autoDelete_1 = require("./services/autoDelete");
const ttsPanel_1 = require("./services/ttsPanel");
const consent_1 = require("./services/consent");
const blocklist_1 = require("./services/blocklist");
const firstHello_1 = require("./services/firstHello");
const crashGuard_1 = require("./services/crashGuard");
const dataBackup_1 = require("./services/dataBackup");
const consentGate_1 = require("./services/consentGate");
const tts_1 = require("./services/tts");
const dashboardAccess_1 = require("./services/dashboardAccess");
const permInteraction_1 = require("./services/permInteraction");
const liveRanking_1 = require("./services/liveRanking");
const discord_js_1 = require("discord.js");
const bots_1 = require("./bots");
const maintenance_1 = require("./services/maintenance");
const panelNotice_1 = require("./services/panelNotice");
const serverLog_1 = require("./services/serverLog");
const talk_1 = require("./utils/talk");
const liveSync_1 = require("./services/liveSync");
const config_1 = require("./config");
const commands_1 = require("./commands");
const deploy_commands_1 = require("./deploy-commands");
const scheduler_1 = require("./scheduler");
const updateNotice_1 = require("./services/updateNotice");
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
const manage_template_1 = require("./commands/manage-template");
const guide_1 = require("./commands/guide");
const message_format_1 = require("./commands/message-format");
const momo_setup_1 = require("./commands/momo-setup");
const permission_1 = require("./commands/permission");
const temp_voice_1 = require("./commands/temp-voice");
const tempVoice_1 = require("./services/tempVoice");
const announcements_1 = require("./services/announcements");
const verification_1 = require("./services/verification");
const sticky_1 = require("./services/sticky");
const serverBackup_1 = require("./services/serverBackup");
const voteUnlock_1 = require("./services/voteUnlock");
const botPerms_1 = require("./utils/botPerms");
const vote_1 = require("./features/vote");
const context_1 = require("./commands/context");
const reports_1 = require("./services/reports");
const raidGuard_1 = require("./services/raidGuard");
const serverStats_1 = require("./services/serverStats");
const featureUsage_1 = require("./services/featureUsage");
const autoRoles_1 = require("./services/autoRoles");
const joinRoles_1 = require("./services/joinRoles");
const forms_1 = require("./services/forms");
const inquiry_1 = require("./services/inquiry");
const features_1 = require("./features");
const botHealth_1 = require("./services/botHealth");
const memoryCare_1 = require("./services/memoryCare");
const commandSpeed_1 = require("./services/commandSpeed");
const guildMemberAdd_1 = require("./events/guildMemberAdd");
const guildMemberRemove_1 = require("./events/guildMemberRemove");
const guildBoost_1 = require("./events/guildBoost");
const statusRotator_1 = require("./services/statusRotator");
const funGames_1 = require("./services/funGames");
const funViews_1 = require("./services/funViews");
const funBirthday_1 = require("./services/funBirthday");
const playData_1 = require("./services/playData");
const playViews_1 = require("./services/playViews");
const petRun_1 = require("./services/petRun");
const petViews_1 = require("./services/petViews");
const playRun_1 = require("./services/playRun");
const dataCleanup_1 = require("./services/dataCleanup");
const delete_my_data_1 = require("./commands/delete-my-data");
const clientOptions = {
    intents: ["Guilds", "GuildMessages", "DirectMessages", "GuildMembers", "GuildVoiceStates", "GuildMessageReactions", "GuildEmojisAndStickers", "GuildIntegrations", "GuildWebhooks", "GuildInvites", "GuildModeration", "MessageContent", "GuildScheduledEvents", "AutoModerationExecution"],
    partials: [discord_js_1.Partials.Message, discord_js_1.Partials.Channel, discord_js_1.Partials.Reaction, discord_js_1.Partials.User, discord_js_1.Partials.GuildMember, discord_js_1.Partials.ThreadMember, discord_js_1.Partials.GuildScheduledEvent]
};
const client = new discord_js_1.Client({ intents: [...clientOptions.intents], partials: [...clientOptions.partials] });
const manager = config_1.config.MANAGER_DISCORD_TOKEN ? new discord_js_1.Client({ intents: [...clientOptions.intents], partials: [...clientOptions.partials] }) : null;
(0, bots_1.setBots)(client, manager);
(0, talk_1.installTalk)();
for (const bot of [client, manager])
    bot?.setMaxListeners(40);
const managerReady = !manager ? Promise.resolve(false) : new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 60000);
    timer.unref?.();
    manager.once(discord_js_1.Events.ClientReady, () => { clearTimeout(timer); resolve(true); });
    manager.login(config_1.config.MANAGER_DISCORD_TOKEN).catch(error => {
        clearTimeout(timer);
        console.error(`❌ ${bots_1.BOT_NAMES.manager} 로그인 실패: MANAGER_DISCORD_TOKEN과 개발자 포털의 Privileged Gateway Intents(Server Members, Message Content)를 확인해주세요. 민쭌봇이 모든 기능을 대신 맡아요.`, error?.message ?? '');
        resolve(false);
    });
});
globalThis.__studioTicketSystem = ticketSystem_1.ticketSystem;
client.once(discord_js_1.Events.ClientReady, async () => {
    console.log(`디스코드 봇이 준비되었습니다! 🤖`);
    console.log(`${client.user.tag} 계정으로 연결했습니다!`);
    (0, statusRotator_1.startStatusRotator)(client);
    void managerReady.then(async (split) => {
        try {
            console.log("슬래시 명령어를 등록합니다.");
            await (0, deploy_commands_1.deployCommands)(split);
            console.log(split ? `슬래시 명령어 등록을 완료했습니다. (${bots_1.BOT_NAMES.member}/${bots_1.BOT_NAMES.manager} 나눠서)` : "슬래시 명령어 등록을 완료했습니다.");
        }
        catch (error) {
            console.error("❌ 슬래시 명령어 배포 실패:", error);
        }
    });
    (0, ttsPanel_1.startPanels)(client);
    (0, panelNotice_1.startPanelNotices)([client, manager]);
    (0, autoDelete_1.startAutoDelete)(client);
    (0, scheduler_1.startScheduledJobs)(client);
    (0, updateNotice_1.startUpdateNotices)(client);
    (0, giveaway_utils_1.restoreGiveaways)(client);
    (0, webPanel_1.startWebPanel)(client);
    (0, levels_1.startLevels)(client);
    (0, liveRanking_1.startLiveRanking)(client);
    (0, polls_1.startPolls)(client);
    (0, announcements_1.startAnnouncements)(client);
    (0, funBirthday_1.startBirthdays)(client);
    (0, playRun_1.startPlay)(client);
    (0, petRun_1.startPets)(client);
    (0, serverBackup_1.startAutoBackups)(client);
    (0, voteUnlock_1.startVotes)();
    (0, raidGuard_1.startRaidGuard)(client);
    (0, serverStats_1.startServerStats)(client);
    (0, featureUsage_1.startFeatureUsage)();
    (0, botHealth_1.startHealth)();
    (0, memoryCare_1.startMemoryCare)([client, manager]);
    (0, dataBackup_1.startDataBackup)();
    void (0, blocklist_1.leaveBlocked)(client);
    (0, autoRoles_1.startAutoRoles)(client);
    (0, joinRoles_1.startJoinRoles)(client);
    (0, features_1.startFeatures)(client);
    (0, inquiry_1.startInquiries)();
    void (0, tempVoice_1.startTempVoice)(client).catch(() => console.error('음성방 정리 실패'));
    console.log("스케줄러가 시작되었습니다.");
});
(0, dashboardAccess_1.onAccessChange)(guildId => { (0, deploy_commands_1.refreshOpenedCommands)(); (0, liveSync_1.accessChanged)(guildId); });
const ALWAYS_OPEN = new Set(['문의', '상태']);
async function handleInteraction(interaction) {
    const done = interaction.isChatInputCommand() || interaction.isContextMenuCommand() ? (0, commandSpeed_1.guardSlow)(interaction) : null;
    try {
        if (await (0, inquiry_1.handleInquiryInteraction)(interaction))
            return;
        if (await (0, blocklist_1.blockGate)(interaction))
            return;
        if ('customId' in interaction && typeof interaction.customId === 'string') {
            const target = (0, maintenance_1.featureForCustomId)(interaction.customId), part = target ? (0, maintenance_1.partForCustomId)(interaction.customId) : undefined;
            if (target && (0, maintenance_1.isFeatureBlocked)(target.role, target.feature, { userId: interaction.user.id, guildId: interaction.guildId, part })) {
                if (interaction.isMessageComponent())
                    (0, panelNotice_1.notePanel)(interaction.message);
                if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
                    await interaction.reply((0, maintenance_1.maintenanceReply)(target.role, target.feature, { guildId: interaction.guildId, part }));
                }
                return;
            }
            (0, permInteraction_1.applyButtonPerms)(interaction, interaction.customId);
        }
        if (await (0, consentGate_1.consentGate)(interaction))
            return;
        if (interaction.isAutocomplete())
            (0, permInteraction_1.applyCommandPerms)(interaction, interaction.commandName, null);
        if (await (0, permission_1.handlePermissionInteraction)(interaction))
            return;
        if ('customId' in interaction && interaction.guildId && interaction.isRepliable()) {
            const perk = (0, voteUnlock_1.perkForCustomId)(interaction.customId) ?? (interaction.isStringSelectMenu() && interaction.customId === 'tts:voice' ? (0, voteUnlock_1.voicePerk)(interaction.guildId, interaction.user.id, { preset: interaction.values[0] }) : null);
            if (perk && !(0, voteUnlock_1.perkOpen)(perk, interaction.guildId, interaction.user.id)) {
                await interaction.reply({ ...(0, vote_1.voteMessage)(voteUnlock_1.PERKS[perk].bot, interaction.guildId, interaction.user.id), content: `🔒 ${(0, voteUnlock_1.lockedText)(perk)}`, ephemeral: true });
                return;
            }
        }
        if ('customId' in interaction)
            (0, featureUsage_1.countUse)(interaction.guildId, (0, featureUsage_1.usageForCustomId)(interaction.customId), interaction.user.id);
        if (interaction.isContextMenuCommand()) {
            const menu = features_1.features.menus.find(m => m.data.name === interaction.commandName);
            const why = menu?.command ? (0, permInteraction_1.applyCommandPerms)(interaction, menu.command, menu.data.default_member_permissions, (0, deploy_commands_1.shownToAll)((0, bots_1.managerClient)() ? menu.bot : 'member', menu.command)) : null;
            if (why) {
                await interaction.reply({ content: why, ephemeral: true });
                return;
            }
        }
        if (interaction.isContextMenuCommand() && features_1.features.menus.some(m => m.data.name === interaction.commandName))
            (0, featureUsage_1.countUse)(interaction.guildId, (0, featureUsage_1.usageForMenu)(interaction.commandName), interaction.user.id);
        if (await features_1.features.interact(interaction))
            return;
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
        if (await (0, manage_template_1.handleManageTemplateInteraction)(interaction))
            return;
        if (await (0, guide_1.handleGuideInteraction)(interaction))
            return;
        if (await (0, message_format_1.handleMessageFormatInteraction)(interaction))
            return;
        if (await (0, momo_setup_1.handleMomoSetupInteraction)(interaction))
            return;
        if (await (0, temp_voice_1.handleTempVoiceInteraction)(interaction))
            return;
        if (await (0, funViews_1.handleFunInteraction)(interaction))
            return;
        if (await (0, funGames_1.handleGameInteraction)(interaction))
            return;
        if (await (0, playViews_1.handlePlayInteraction)(interaction))
            return;
        if (await (0, petViews_1.handlePetInteraction)(interaction))
            return;
        if (await (0, verification_1.handleVerifyInteraction)(interaction))
            return;
        if (await (0, reports_1.handleReportInteraction)(interaction))
            return;
        if (await (0, raidGuard_1.handleRaidInteraction)(interaction))
            return;
        if (await (0, forms_1.handleFormInteraction)(interaction))
            return;
        if (interaction.isContextMenuCommand()) {
            const menu = context_1.contextCommands.find(c => c.data.name === interaction.commandName);
            if (!menu)
                return;
            const part = menu.command ? (0, maintenance_1.partForCommand)(menu.command, 'manager') : undefined;
            if ((0, maintenance_1.isFeatureBlocked)('manager', menu.feature, { userId: interaction.user.id, guildId: interaction.guildId, part })) {
                await interaction.reply((0, maintenance_1.maintenanceReply)('manager', menu.feature, { guildId: interaction.guildId, part }));
                return;
            }
            if (menu.command) {
                const why = (0, permInteraction_1.applyCommandPerms)(interaction, menu.command, menu.data.default_member_permissions, (0, deploy_commands_1.shownToAll)((0, bots_1.managerClient)() ? 'manager' : 'member', menu.command));
                if (why) {
                    await interaction.reply({ content: why, ephemeral: true });
                    return;
                }
            }
            (0, featureUsage_1.countUse)(interaction.guildId, (0, featureUsage_1.usageForMenu)(interaction.commandName), interaction.user.id);
            await menu.execute(interaction);
            return;
        }
        if (interaction.isChatInputCommand()) {
            const receivedRole = (0, bots_1.managerClient)() && interaction.client === (0, bots_1.managerClient)() ? 'manager' : 'member';
            const maintTarget = (0, maintenance_1.featureForCommand)(interaction.commandName, receivedRole);
            const maintPart = maintTarget ? (0, maintenance_1.partForCommand)(interaction.commandName, receivedRole) : undefined;
            if (maintTarget && !ALWAYS_OPEN.has(interaction.commandName) && (0, maintenance_1.isFeatureBlocked)(maintTarget.role, maintTarget.feature, { userId: interaction.user.id, guildId: interaction.guildId, part: maintPart })) {
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply((0, maintenance_1.maintenanceReply)(maintTarget.role, maintTarget.feature, { guildId: interaction.guildId, part: maintPart }));
                }
                return;
            }
            const command = Object.values(commands_1.commands).find(c => c.data.name === interaction.commandName);
            if (!command) {
                console.error(`❌ 등록되지 않은 명령어 실행: ${interaction.commandName}`);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "❌ 이 명령어를 찾을 수 없습니다. 봇을 다시 시작해주세요.", ephemeral: true });
                }
                return;
            }
            try {
                const why = (0, permInteraction_1.applyCommandPerms)(interaction, interaction.commandName, command.data.default_member_permissions, (0, deploy_commands_1.shownToAll)(receivedRole, interaction.commandName));
                if (why) {
                    await interaction.reply({ content: why, ephemeral: true, allowedMentions: { parse: [] } });
                    return;
                }
                const perk = (0, voteUnlock_1.perkForCommand)(interaction.commandName, interaction.options.getSubcommand(false), interaction.options.getBoolean('켜기') === false)
                    ?? (interaction.commandName === '음성' && interaction.guildId ? (0, voteUnlock_1.voicePerk)(interaction.guildId, interaction.user.id, { preset: interaction.options.getString('이름'), shuffle: interaction.options.getString('목소리섞기'), effect: interaction.options.getString('효과') }) : null);
                if (perk && interaction.guildId && !(0, voteUnlock_1.perkOpen)(perk, interaction.guildId, interaction.user.id)) {
                    await interaction.reply({ ...(0, vote_1.voteMessage)(voteUnlock_1.PERKS[perk].bot, interaction.guildId, interaction.user.id), content: `🔒 ${(0, voteUnlock_1.lockedText)(perk)}`, ephemeral: true });
                    return;
                }
                const lack = (0, botPerms_1.permProblem)(interaction);
                if (lack) {
                    await interaction.reply({ content: lack, ephemeral: true });
                    return;
                }
                (0, featureUsage_1.countUse)(interaction.guildId, (0, featureUsage_1.usageForCommand)(interaction.commandName), interaction.user.id);
                await command.execute(interaction);
            }
            catch (error) {
                console.error(`❌ 명령어 실행 오류 ${interaction.commandName}:`, error);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: (0, botPerms_1.whyFailed)(error, "❌ 명령어 실행 중 오류가 발생했습니다."), ephemeral: true }).catch(console.error);
                }
                else if (interaction.deferred) {
                    await interaction.editReply({ content: (0, botPerms_1.whyFailed)(error, "❌ 명령어 실행 중 오류가 발생했습니다.") }).catch(console.error);
                }
            }
            return;
        }
        if (interaction.isStringSelectMenu() && interaction.customId === 'create-ticket-menu') {
            await (0, ticketInteractions_1.handleTicketMenuInteraction)(interaction);
            return;
        }
        if (interaction.isButton() && await (0, delete_my_data_1.handleDeleteMyDataButton)(interaction)) {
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
            await interaction.reply({ content: (0, botPerms_1.whyFailed)(error, '❌ 요청을 처리하는 중 오류가 발생했습니다.'), ephemeral: true }).catch(console.error);
        }
        else if (interaction.deferred) {
            await interaction.editReply({ content: (0, botPerms_1.whyFailed)(error, '❌ 요청을 처리하는 중 오류가 발생했습니다.') }).catch(console.error);
        }
    }
    finally {
        done?.();
    }
}
const onInteraction = (i) => { void (0, settingWatch_1.asDoer)(i.user.id, false, () => handleInteraction(i)); };
client.on(discord_js_1.Events.InteractionCreate, onInteraction);
manager?.on(discord_js_1.Events.InteractionCreate, onInteraction);
const onGuildRemoved = (guild) => {
    if (client.guilds.cache.has(guild.id) || manager?.guilds.cache.has(guild.id))
        return;
    if (manager && !manager.isReady()) {
        console.warn(`[데이터 정리] 만준봇 연결을 확인할 수 없어서 서버(${guild.id}) 데이터를 남겨 뒀어요.`);
        return;
    }
    const count = (0, dataCleanup_1.deleteGuildData)(guild.id);
    console.log(`[데이터 정리] 서버(${guild.id})에서 봇이 제거되어 저장소 ${count}곳을 정리했어요.`);
};
client.on(discord_js_1.Events.GuildDelete, onGuildRemoved);
manager?.on(discord_js_1.Events.GuildDelete, onGuildRemoved);
for (const [bot, role] of [[client, 'member'], [manager, 'manager']])
    bot?.on(discord_js_1.Events.GuildCreate, async (guild) => {
        try {
            if (await (0, blocklist_1.leaveIfBlocked)(guild))
                return;
            if (Date.now() - guild.joinedTimestamp < 10 * 60000)
                await (0, firstHello_1.sayHello)(guild, role);
        }
        catch (e) {
            console.error('첫 안내 실패:', e?.message);
        }
    });
client.on(discord_js_1.Events.MessageCreate, messageCreate_1.handleMessageCreate);
const mayUse = (message) => (0, consent_1.mayRecord)(message.author, !!message.webhookId);
client.on(discord_js_1.Events.MessageCreate, message => {
    if (mayUse(message) || message.system || (0, blocklist_1.userBlock)(message.author.id))
        return;
    const tts = !(0, maintenance_1.isFeatureBlocked)('member', 'tts', { userId: message.author.id, guildId: message.guildId, part: 'read' }) && (0, tts_1.ttsListens)(message), game = !(0, maintenance_1.isFeatureBlocked)('member', 'fun', { userId: message.author.id, guildId: message.guildId, part: 'games' }) && (0, funGames_1.gameHere)(message.channelId);
    if (tts || game)
        void (0, consentGate_1.askInChat)(message).catch(() => console.error('약관 안내 실패'));
});
client.on(discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('member', 'levels', { userId: message.author?.id, guildId: message.guildId, part: 'chatxp' }) || !mayUse(message))
    return; void (0, levels_1.handleLevelMessage)(message).catch(() => console.error('레벨 처리 실패')); });
client.on(discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('member', 'fun', { userId: message.author?.id, guildId: message.guildId, part: 'games' }) || !mayUse(message))
    return; void (0, funGames_1.handleFunMessage)(message).catch(() => console.error('미니게임 처리 실패')); });
client.on(discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('member', 'play', { userId: message.author?.id, guildId: message.guildId, part: 'activity' }) || !mayUse(message))
    return; try {
    (0, playRun_1.handlePlayMessage)(message);
}
catch {
    console.error('활동 기록 처리 실패');
} });
client.on(discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('member', 'tts', { userId: message.author?.id, guildId: message.guildId, part: 'read' }) || !mayUse(message))
    return; void (0, tts_1.readAutomatic)(message).catch(() => console.error('자동 읽기 처리 실패')); });
client.on(discord_js_1.Events.VoiceStateUpdate, (o, n) => { if ((0, maintenance_1.isFeatureBlocked)('member', 'tts', { userId: n.id, guildId: n.guild.id, part: 'read' }) || !(0, consent_1.mayRecord)((n.member ?? o.member)?.user))
    return; try {
    (0, tts_1.announceVoiceEvents)(o, n);
}
catch {
    console.error('음성 채널 알림 처리 실패');
} });
client.on(discord_js_1.Events.VoiceStateUpdate, tts_1.checkVoiceMembers);
client.on(discord_js_1.Events.VoiceStateUpdate, (o, n) => { if ((0, maintenance_1.isFeatureBlocked)('member', 'tempvoice', { userId: n.id, guildId: n.guild.id, part: 'tempvoice' }))
    return; void (0, tempVoice_1.handleTempVoice)(o, n, (member, creator) => { if ((0, blocklist_1.userBlock)(member.id))
    return true; if ((0, consent_1.agreed)(member.id))
    return false; void (0, consentGate_1.askInVoice)(creator, member.id).catch(() => console.error('약관 안내 실패')); return true; }).catch(() => console.error('음성방 처리 실패')); });
for (const [bot, role] of [[client, 'member'], [manager, 'manager']])
    bot?.on(discord_js_1.Events.MessageCreate, message => { if (!message.guildId)
        void (0, inquiry_1.handleDm)(message, role).catch(e => console.error('DM 문의 처리 실패:', e?.message)); });
for (const bot of manager ? [client, manager] : [client]) {
    (0, features_1.registerFeatureEvents)(bot);
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'moderation', { userId: message.author?.id }))
        return; void (0, moderation_1.handleAutoMod)(message).catch(() => console.error('자동 관리 처리 실패')); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'moderation'))
        return; try {
        (0, autoDelete_1.scheduleDeletion)(message);
    }
    catch {
        console.error('자동 삭제 예약 저장 실패');
    } });
    (0, serverLog_1.registerServerLog)(bot);
    (0, liveSync_1.registerLiveSync)(bot);
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberAdd, member => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: member.id }))
        return; return (0, guildMemberAdd_1.handleGuildMemberAdd)(member); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberAdd, member => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: member.id }))
        return; void (0, verification_1.handleVerifyJoin)(member).catch(() => console.error('입장 인증 역할 주기 실패')); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'announce'))
        return; try {
        (0, sticky_1.handleSticky)(message);
    }
    catch {
        console.error('고정 메시지 처리 실패');
    } });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberAdd, member => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'safety'))
        return; void (0, raidGuard_1.handleRaidJoin)(member).catch(e => console.error('레이드 방어 처리 실패:', e?.message)); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberAdd, member => { if (!member.user.bot && !(0, maintenance_1.isFeatureBlocked)('manager', 'stats'))
        (0, serverStats_1.countJoin)(member.guild.id, member.guild.memberCount); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberRemove, member => { if (!member.user?.bot && !(0, maintenance_1.isFeatureBlocked)('manager', 'stats'))
        (0, serverStats_1.countLeave)(member.guild.id, member.guild.memberCount); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageCreate, message => { if (!(0, maintenance_1.isFeatureBlocked)('manager', 'stats'))
        (0, serverStats_1.handleStatsMessage)(message); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberRemove, member => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: member.id }))
        return; return (0, guildMemberRemove_1.handleGuildMemberRemove)(member); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberUpdate, (_before, after) => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: after.id }))
        return; void (0, joinRoles_1.handleJoinRules)(after).catch(() => console.error('규칙 동의 뒤 역할 주기 실패')); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.GuildMemberUpdate, (before, after) => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: after.id }))
        return; void (0, guildBoost_1.handleBoostUpdate)(before, after).catch(() => console.error('부스트 감사 글 보내기 실패')); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageCreate, message => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: message.author?.id }))
        return; void (0, guildBoost_1.handleBoostMessage)(message).catch(() => console.error('부스트 감사 글 보내기 실패')); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageReactionAdd, (reaction, user) => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: user?.id }))
        return; return (0, messageReactionAdd_1.handleMessageReactionAdd)(reaction, user); });
    (0, bots_1.onFor)(bot, 'manager', discord_js_1.Events.MessageReactionRemove, (reaction, user) => { if ((0, maintenance_1.isFeatureBlocked)('manager', 'welcome', { userId: user?.id }))
        return; return (0, messageReactionRemove_1.handleMessageReactionRemove)(reaction, user); });
}
manager?.once(discord_js_1.Events.ClientReady, async () => {
    console.log(`${(0, bots_1.withGa)(bots_1.BOT_NAMES.manager)} 준비되었습니다: ${manager.user.tag}`);
    try {
        await (0, deploy_commands_1.deployManagerCommands)();
    }
    catch (error) {
        console.error(`❌ ${bots_1.BOT_NAMES.manager} 슬래시 명령어 배포 실패:`, error);
    }
    (0, statusRotator_1.startManagerStatus)(manager);
    void (0, blocklist_1.leaveBlocked)(manager);
});
function shutDown(code) {
    try {
        features_1.features.flush();
    }
    catch {
        console.error('기능 기록 저장 실패');
    }
    try {
        (0, levels_1.flushLevels)();
    }
    catch {
        console.error('레벨 저장 실패');
    }
    try {
        (0, serverStats_1.flushStats)();
    }
    catch {
        console.error('서버 통계 저장 실패');
    }
    try {
        (0, featureUsage_1.flushUsage)();
    }
    catch {
        console.error('기능 사용 횟수 저장 실패');
    }
    try {
        (0, playData_1.flushPlay)();
    }
    catch {
        console.error('함께 놀기 저장 실패');
    }
    try {
        (0, botHealth_1.flushHealth)();
    }
    catch {
        console.error('봇 상태 저장 실패');
    }
    try {
        for (const session of tts_1.sessions.values())
            session.destroy();
        void client.destroy();
        void manager?.destroy();
    }
    catch { }
    process.exit(code);
}
for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => shutDown(0));
(0, crashGuard_1.guardCrashes)([client, manager], () => shutDown(1));
client.login(config_1.config.DISCORD_TOKEN).then(() => console.log("봇이 시작되었습니다.")).catch((error) => ((process.exitCode = 1), console.error("❌ 봇 로그인 실패: 토큰과 네트워크를 확인해주세요.")));
