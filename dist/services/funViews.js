"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkinText = checkinText;
exports.doCheckin = doCheckin;
exports.profileEmbed = profileEmbed;
exports.boardEmbed = boardEmbed;
exports.shopView = shopView;
exports.buyItem = buyItem;
exports.titleView = titleView;
exports.panelMessage = panelMessage;
exports.handleFunInteraction = handleFunInteraction;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const funGames_1 = require("./funGames");
const playRun_1 = require("./playRun");
const petInvite_1 = require("../utils/petInvite");
const dashboardLink_1 = require("../utils/dashboardLink");
function checkinText(r) {
    if (r.already)
        return `✅ 오늘은 이미 출석했어요. 지금 **${r.streak}일 연속** 출석 중이고, **${r.points.toLocaleString()}포인트**가 있어요. 내일 또 만나요!`;
    return `📅 출석 완료! **+${r.gained.toLocaleString()}포인트**${r.bonus ? ` (연속 보너스 ${r.bonus.toLocaleString()} 포함)` : ''}\n🔥 **${r.streak}일 연속** 출석 · 지금 **${r.points.toLocaleString()}포인트**`;
}
function doCheckin(guildId, userId) { return checkinText((0, fun_1.checkin)(guildId, userId)) + (0, playRun_1.newsText)(guildId, userId); }
function profileEmbed(guild, userId, name, avatar) {
    const u = (0, fun_1.funUser)(guild.id, userId), r = (0, fun_1.pointRank)(guild.id, userId);
    const wins = fun_1.GAME_KINDS.filter(k => u.wins[k]).map(k => `${fun_1.GAME_NAMES[k]} ${u.wins[k]}승`).join(' · ') || '아직 없어요';
    return new discord_js_1.EmbedBuilder().setColor(funGames_1.COLOR).setAuthor({ name: (u.title ? `[${u.title}] ` : '') + name, iconURL: avatar })
        .addFields({ name: '💰 포인트', value: `${u.points.toLocaleString()}`, inline: true }, { name: '🏅 순위', value: r.rank ? `${r.rank}위 / ${r.total}명` : '-', inline: true }, { name: '🔥 연속 출석', value: `${u.streak}일 (최고 ${u.bestStreak}일)`, inline: true }, { name: '📅 출석 횟수', value: `${u.checkins}번`, inline: true }, { name: '🎂 생일', value: u.birthday ? u.birthday.replace('-', '월 ') + '일' : '등록 안 함', inline: true }, { name: '🏷️ 칭호', value: u.titles.length ? u.titles.map(t => (t === u.title ? `**${(0, discord_js_1.escapeMarkdown)(t)}**` : (0, discord_js_1.escapeMarkdown)(t))).join(', ') : '없어요', inline: true }, { name: '🎮 게임 전적', value: wins });
}
function boardEmbed(guild) {
    const list = (0, fun_1.pointBoard)(guild.id, 10);
    return new discord_js_1.EmbedBuilder().setColor(funGames_1.COLOR).setTitle(`🏅 ${guild.name} 포인트 순위`)
        .setDescription(list.length ? list.map((x, i) => `${['🥇', '🥈', '🥉'][i] || `**${i + 1}.**`} <@${x.id}>${x.title ? ` [${(0, discord_js_1.escapeMarkdown)(x.title)}]` : ''} · **${x.points.toLocaleString()}**포인트`).join('\n') : '아직 포인트를 모은 사람이 없어요. /출석 으로 시작해 보세요!');
}
function shopView(guild, userId) {
    const items = (0, fun_1.shopItems)(guild.id), u = (0, fun_1.funUser)(guild.id, userId);
    const embed = new discord_js_1.EmbedBuilder().setColor(funGames_1.COLOR).setTitle('🛍️ 포인트 상점').setFooter({ text: `내 포인트: ${u.points.toLocaleString()}` })
        .setDescription(items.length ? items.map(it => `**${(0, discord_js_1.escapeMarkdown)(it.name)}** · ${it.price.toLocaleString()}포인트 · ${it.kind === 'role' ? `<@&${it.roleId}> 역할` : `칭호 [${(0, discord_js_1.escapeMarkdown)(it.title)}]`}` + (it.stock !== null ? ` · 남은 수량 ${Math.max(0, it.stock - it.sold)}개` : '') + (it.desc ? `\n└ ${(0, discord_js_1.escapeMarkdown)(it.desc)}` : '')).join('\n') : '아직 상점에 물건이 없어요. 관리자가 /상점 추가 나 대시보드에서 올릴 수 있어요.');
    const rows = [];
    if (items.length)
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('fun:buy').setPlaceholder('살 물건을 골라 주세요')
            .addOptions(items.slice(0, 25).map(it => ({ label: it.name.slice(0, 100), value: it.id, description: `${it.price.toLocaleString()}포인트 · ${it.kind === 'role' ? '역할' : '칭호'}`.slice(0, 100) })))));
    return { embeds: [embed], components: (0, dashboardLink_1.withDashboard)(rows, 'shop', guild.id, '대시보드 상점', '🛍️') };
}
async function buyItem(member, itemId) {
    const it = (0, fun_1.checkPurchase)(member.guild.id, member.id, itemId, rid => member.roles.cache.has(rid));
    if (it.kind === 'role') {
        const role = member.guild.roles.cache.get(it.roleId);
        const me = member.guild.members.me;
        if (!role)
            throw new Error('상점에 연결된 역할이 지워졌어요. 관리자에게 알려 주세요.');
        if (!me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles) || role.position >= me.roles.highest.position)
            throw new Error('봇이 이 역할을 줄 수 없어요. 봇 역할을 상점 역할보다 위로 올려 달라고 관리자에게 알려 주세요.');
        await member.roles.add(role, `포인트 상점에서 구매 (${it.price}포인트)`);
    }
    const r = (0, fun_1.finishPurchase)(member.guild.id, member.id, itemId);
    return `🛍️ **${r.item.name}**을(를) 샀어요! 남은 포인트: **${r.points.toLocaleString()}**` + (r.item.kind === 'title' ? `\n칭호 **[${r.item.title}]**를 달았어요. /상점 칭호 에서 바꿀 수 있어요.` : '');
}
function titleView(guildId, userId) {
    const u = (0, fun_1.funUser)(guildId, userId);
    if (!u.titles.length)
        return { content: '아직 가진 칭호가 없어요. 상점에서 칭호를 사 보세요!', components: [] };
    return { content: `지금 칭호: **${u.title ? (0, discord_js_1.escapeMarkdown)(u.title) : '없음'}**\n달 칭호를 골라 주세요.`, components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('fun:title').setPlaceholder('칭호 고르기')
                .addOptions([{ label: '칭호 떼기', value: '__none__' }, ...u.titles.slice(0, 24).map(t => ({ label: t.slice(0, 100), value: t.slice(0, 100), default: t === u.title }))]))] };
}
function panelMessage(guild) {
    const s = (0, fun_1.funSettings)(guild.id);
    const embed = new discord_js_1.EmbedBuilder().setColor(funGames_1.COLOR).setTitle('📅 출석체크 · 포인트')
        .setDescription(`매일 아래 **출석하기** 버튼을 눌러 포인트를 받아요.\n• 출석 포인트: **${s.checkinPoints.toLocaleString()}**\n• 연속 출석 보너스: 하루에 **+${s.streakBonus.toLocaleString()}** (최대 ${s.streakBonusMax.toLocaleString()})\n• 미니게임에서 이기면 **${s.gameReward.toLocaleString()}**포인트${s.gameDailyLimit ? ` (하루 ${s.gameDailyLimit}번까지)` : ''}\n\n모은 포인트로 상점에서 역할이나 칭호를 살 수 있어요.`);
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('fun:checkin').setLabel('출석하기').setEmoji('📅').setStyle(discord_js_1.ButtonStyle.Primary), new discord_js_1.ButtonBuilder().setCustomId('fun:me').setLabel('내 포인트').setEmoji('💰').setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder().setCustomId('fun:shop').setLabel('상점').setEmoji('🛍️').setStyle(discord_js_1.ButtonStyle.Secondary), new discord_js_1.ButtonBuilder().setCustomId('fun:board').setLabel('순위').setEmoji('🏅').setStyle(discord_js_1.ButtonStyle.Secondary));
    return { embeds: [embed], components: [row, ...(0, dashboardLink_1.dashboardRows)([['points', '대시보드', '🌐']], guild.id)] };
}
async function handleFunInteraction(i) {
    if (i.isAutocomplete() && (i.commandName === '상점' || i.commandName === '퀴즈')) {
        const q = String(i.options.getFocused() || '').toLowerCase(), gid = i.guildId || '';
        const list = i.commandName === '상점' ? (0, fun_1.shopItems)(gid).map(x => ({ name: `${x.name} (${x.price}포인트)`, value: x.id })) : (0, fun_1.quizList)(gid).map(x => ({ name: `${x.id} · ${x.question}`, value: x.id }));
        await i.respond(list.filter(x => x.name.toLowerCase().includes(q)).slice(0, 25).map(x => ({ name: x.name.slice(0, 100), value: x.value }))).catch(() => { });
        return true;
    }
    if (!(i.isButton() || i.isStringSelectMenu()) || !i.customId.startsWith('fun:'))
        return false;
    if (!i.inCachedGuild()) {
        if (i.isRepliable())
            await i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true }).catch(() => { });
        return true;
    }
    try {
        const id = i.customId.slice(4);
        if (id === 'checkin')
            await i.reply({ content: doCheckin(i.guildId, i.user.id), components: (0, petInvite_1.petInvite)(i.guildId, i.user.id), ephemeral: true });
        else if (id === 'me')
            await i.reply({ embeds: [profileEmbed(i.guild, i.user.id, i.member.displayName, i.member.displayAvatarURL())], ephemeral: true });
        else if (id === 'shop')
            await i.reply({ ...shopView(i.guild, i.user.id), ephemeral: true });
        else if (id === 'board')
            await i.reply({ embeds: [boardEmbed(i.guild)], ephemeral: true, allowedMentions: { parse: [] } });
        else if (id === 'buy' && i.isStringSelectMenu()) {
            await i.deferReply({ ephemeral: true });
            await i.editReply(await buyItem(i.member, i.values[0]));
        }
        else if (id === 'title' && i.isStringSelectMenu()) {
            const v = i.values[0] === '__none__' ? null : i.values[0];
            (0, fun_1.setTitle)(i.guildId, i.user.id, v);
            await i.update({ content: v ? `🏷️ 칭호 **[${(0, discord_js_1.escapeMarkdown)(v)}]**를 달았어요.` : '칭호를 뗐어요.', components: [] });
        }
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요.');
        if (i.deferred)
            await i.editReply(content).catch(() => { });
        else if (i.replied)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
