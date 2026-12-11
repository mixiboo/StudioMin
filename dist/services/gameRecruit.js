"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetCooldowns = exports.COOLDOWN_MS = exports.RECRUIT_COLOR = void 0;
exports.kstClock = kstClock;
exports.recruitMessage = recruitMessage;
exports.normalizePeople = normalizePeople;
exports.normalizeGame = normalizeGame;
exports.checkCooldown = checkCooldown;
exports.panelMessage = panelMessage;
exports.assertCanPing = assertCanPing;
exports.sendRecruit = sendRecruit;
exports.handleRecruitInteraction = handleRecruitInteraction;
const discord_js_1 = require("discord.js");
exports.RECRUIT_COLOR = 0xB9A3E3;
exports.COOLDOWN_MS = 60000;
const cooldowns = new Map();
function kstClock(at) {
    const d = new Date(at + 9 * 3600000);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getUTCHours())}시${p(d.getUTCMinutes())}분${p(d.getUTCSeconds())}초`;
}
function recruitMessage(r) {
    const embed = new discord_js_1.EmbedBuilder()
        .setColor(exports.RECRUIT_COLOR)
        .setTitle(`🎮 ${r.game}`)
        .addFields({ name: '부른 사람', value: `<@${r.userId}>`, inline: true }, { name: '대상', value: `<@&${r.roleId}>`, inline: true }, { name: '호출 시간', value: kstClock(r.at), inline: true }, { name: '게임', value: (0, discord_js_1.escapeMarkdown)(r.game), inline: true }, { name: '필요한 인원', value: r.people ? (0, discord_js_1.escapeMarkdown)(r.people) : '자유', inline: true })
        .setTimestamp(r.at);
    return {
        content: `<@${r.userId}> 님이 게임 모집을 시작했어요! <@&${r.roleId}>`,
        embeds: [embed],
        allowedMentions: { users: [r.userId], roles: [r.roleId] },
    };
}
function normalizePeople(raw) {
    const v = (raw ?? '').trim();
    if (!v)
        return undefined;
    if (/^\d{1,3}$/.test(v)) {
        const n = Number(v);
        if (n < 1 || n > 99)
            throw new Error('필요한 인원은 1~99명으로 입력해주세요.');
        return `${n}명`;
    }
    return v.slice(0, 30);
}
function normalizeGame(raw) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (!v)
        throw new Error('게임 이름을 입력해주세요.');
    return v.slice(0, 80);
}
function checkCooldown(guildId, userId, now = Date.now()) {
    const key = `${guildId}:${userId}`;
    const last = cooldowns.get(key);
    const left = last === undefined ? 0 : last + exports.COOLDOWN_MS - now;
    if (left > 0)
        return Math.ceil(left / 1000);
    cooldowns.set(key, now);
    return 0;
}
const resetCooldowns = () => cooldowns.clear();
exports.resetCooldowns = resetCooldowns;
function panelMessage(roleId, description) {
    const embed = new discord_js_1.EmbedBuilder()
        .setColor(exports.RECRUIT_COLOR)
        .setTitle('🎮 게임 모집')
        .setDescription((description?.trim() || '같이 게임할 사람을 부르고 싶다면 아래 버튼을 눌러주세요!') + `\n\n버튼을 누르면 <@&${roleId}> 역할을 가진 분들께 알림이 가요.`);
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`recruit:open:${roleId}`).setLabel('게임 모집').setEmoji('🎮').setStyle(discord_js_1.ButtonStyle.Primary));
    return { embeds: [embed], components: [row], allowedMentions: { parse: [] } };
}
function recruitModal(roleId) {
    return new discord_js_1.ModalBuilder().setCustomId(`recruit:modal:${roleId}`).setTitle('게임 모집').addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('game').setLabel('게임 이름').setPlaceholder('예: 리그 오브 레전드').setStyle(discord_js_1.TextInputStyle.Short).setRequired(true).setMaxLength(80)), new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('people').setLabel('필요한 인원 (선택)').setPlaceholder('예: 3 또는 2~3명').setStyle(discord_js_1.TextInputStyle.Short).setRequired(false).setMaxLength(30)));
}
async function assertCanPing(guild, roleId) {
    const role = guild.roles.cache.get(roleId) ?? await guild.roles.fetch(roleId).catch(() => null);
    if (!role)
        throw new Error('대상 역할을 찾지 못했어요. 관리자에게 패널을 다시 만들어 달라고 해주세요.');
    if (role.id === guild.id)
        throw new Error('@everyone 역할은 게임 모집 대상으로 쓸 수 없어요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!role.mentionable && !me.permissions.has(discord_js_1.PermissionFlagsBits.MentionEveryone)) {
        throw new Error(`봇이 <@&${role.id}> 역할을 태그할 수 없어요. 역할 설정에서 "누구나 이 역할을 @멘션하도록 허용"을 켜거나, 봇에 "@everyone, @here, 모든 역할 멘션하기" 권한을 주세요.`);
    }
    return role;
}
async function sendRecruit(i, roleId, gameRaw, peopleRaw) {
    if (!i.guild || !i.channel || !('send' in i.channel))
        throw new Error('서버 채팅 채널에서만 사용할 수 있어요.');
    const game = normalizeGame(gameRaw);
    const people = normalizePeople(peopleRaw);
    await assertCanPing(i.guild, roleId);
    const me = i.guild.members.me ?? await i.guild.members.fetchMe();
    if ('permissionsFor' in i.channel && !i.channel.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks])) {
        throw new Error('봇에 이 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
    }
    const left = checkCooldown(i.guild.id, i.user.id);
    if (left)
        throw new Error(`게임 모집은 ${left}초 뒤에 다시 할 수 있어요.`);
    return i.channel.send(recruitMessage({ userId: i.user.id, roleId, game, people, at: Date.now() }));
}
async function handleRecruitInteraction(i) {
    if (i.isButton() && i.customId.startsWith('recruit:open:')) {
        await i.showModal(recruitModal(i.customId.slice('recruit:open:'.length)));
        return true;
    }
    if (i.isModalSubmit() && i.customId.startsWith('recruit:modal:')) {
        try {
            await sendRecruit(i, i.customId.slice('recruit:modal:'.length), i.fields.getTextInputValue('game'), i.fields.getTextInputValue('people'));
            await i.reply({ content: '🎮 게임 모집 알림을 보냈어요.', ephemeral: true });
        }
        catch (error) {
            const content = error instanceof Error ? error.message : '게임 모집에 실패했어요.';
            if (i.replied || i.deferred)
                await i.followUp({ content, ephemeral: true }).catch(() => { });
            else
                await i.reply({ content, ephemeral: true }).catch(() => { });
        }
        return true;
    }
    return false;
}
