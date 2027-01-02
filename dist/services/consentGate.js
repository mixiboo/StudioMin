"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FREE_COMMANDS = void 0;
exports.consentCard = consentCard;
exports.termsMessage = termsMessage;
exports.consentGate = consentGate;
exports.resetAsked = resetAsked;
exports.askInChat = askInChat;
exports.askInVoice = askInVoice;
const discord_js_1 = require("discord.js");
const consent_1 = require("./consent");
const credits_1 = require("../utils/credits");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.FREE_COMMANDS = new Set(['도움말', '약관', '내정보삭제', '이의제기', '문의', '상태']);
const TERMS = 1, PRIVACY = 2, BOTH = 3;
const docUrl = (page, doc) => (0, dashboardLink_1.publicUrl)(page)?.toString() ?? `${credits_1.REPO_URL}/blob/main/docs/${encodeURIComponent(doc)}`;
const docButtons = () => [
    new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(docUrl('/terms', '이용약관.md')).setLabel('이용약관 읽기').setEmoji('📜'),
    new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(docUrl('/privacy', '개인정보처리방침.md')).setLabel('개인정보 처리방침 읽기').setEmoji('🔐'),
];
const row = (...b) => new discord_js_1.ActionRowBuilder().addComponents(b);
function consentCard(checked = 0) {
    const e = new discord_js_1.EmbedBuilder().setColor(0x8c6fff).setTitle('📜 처음 오셨다면 약관을 먼저 읽어 주세요')
        .setDescription('민쭌봇과 만준봇을 쓰려면 이용약관과 개인정보 처리방침에 동의해야 해요.\n한 번만 동의하면 두 봇과 대시보드를 모든 서버에서 쓸 수 있어요.')
        .addFields({ name: '저장하는 정보', value: '디스코드 사용자 ID와 서버 ID, 내가 정한 설정, 레벨·포인트·펫 같은 활동 기록, 투표·지원서·신고처럼 직접 남긴 내용이에요. 비밀번호와 이메일은 받지 않아요.' }, { name: '쓰는 이유', value: '봇 기능을 제공하고 서버를 안전하게 운영하는 데에만 써요. 광고나 판매에는 쓰지 않아요.' }, { name: '보관 기간', value: '내가 지우거나 두 봇이 모두 서버에서 나갈 때까지예요. `/내정보삭제`로 직접 지울 수 있어요. 경고·제재 기록처럼 따로 정한 것은 처리방침에 있어요.' }, { name: '맡기는 곳', value: '데이터는 일본(오사카)의 Oracle 서버에 보관해요. TTS로 읽을 글은 Microsoft로 보내 목소리로 바꿔요.' }, { name: '동의하지 않으면', value: '동의하지 않아도 괜찮지만 봇 기능은 쓸 수 없어요. `/도움말`, `/약관`, `/내정보삭제`, `/이의제기`, `/문의`, `/상태`는 그대로 쓸 수 있어요.' }).setFooter({ text: '만 14세 미만은 보호자가 동의해야 쓸 수 있어요.' });
    const box = (bit, label) => new discord_js_1.ButtonBuilder().setCustomId(`consent:check:${checked ^ bit}`).setLabel(label)
        .setEmoji(checked & bit ? '✅' : '⬜').setStyle(checked & bit ? discord_js_1.ButtonStyle.Success : discord_js_1.ButtonStyle.Secondary);
    return { content: '', embeds: [e], components: [
            row(...docButtons()),
            row(box(TERMS, '이용약관을 읽었고 동의해요'), box(PRIVACY, '개인정보 처리방침을 읽었고 동의해요')),
            row(new discord_js_1.ButtonBuilder().setCustomId('consent:agree').setLabel('동의하고 시작하기').setStyle(discord_js_1.ButtonStyle.Primary).setDisabled(checked !== BOTH), new discord_js_1.ButtonBuilder().setCustomId('consent:no').setLabel('동의하지 않기').setStyle(discord_js_1.ButtonStyle.Secondary)),
        ] };
}
function termsMessage(userId) {
    const c = (0, consent_1.consentOf)(userId);
    if (!c || !(0, consent_1.agreed)(userId))
        return consentCard();
    const e = new discord_js_1.EmbedBuilder().setColor(0x5fd3a0).setTitle('📜 이용약관과 개인정보 처리방침')
        .setDescription(`<t:${Math.floor(c.at / 1000)}:f>에 ${c.from === 'dashboard' ? '대시보드' : '디스코드'}에서 동의했어요.\n동의를 취소하면 두 봇과 대시보드를 다시 쓸 때 새로 동의해야 해요.`);
    return { content: '', embeds: [e], components: [row(...docButtons()), row(new discord_js_1.ButtonBuilder().setCustomId('consent:withdraw').setLabel('동의 취소하기').setStyle(discord_js_1.ButtonStyle.Danger))] };
}
const onlyText = (content) => ({ content, embeds: [], components: [] });
async function press(i, action, value) {
    if (!i.isButton())
        return;
    const id = i.user.id;
    if (action === 'open') {
        await i.reply({ ...((0, consent_1.agreed)(id) ? onlyText('이미 동의했어요. 바로 쓰시면 돼요.') : consentCard()), ephemeral: true });
        return;
    }
    if (action === 'check') {
        await i.update(consentCard((Number(value) || 0) & BOTH));
        return;
    }
    if (action === 'agree') {
        (0, consent_1.agree)(id, 'discord');
        await i.update(onlyText('✅ 동의했어요. 이제 두 봇과 대시보드를 모두 쓸 수 있어요.\n조금 전에 쓰려던 명령어나 버튼을 다시 눌러 주세요. 동의는 `/약관`에서 취소할 수 있어요.'));
        return;
    }
    if (action === 'no') {
        await i.update(onlyText('동의하지 않았어요. 마음이 바뀌면 `/약관`에서 동의할 수 있어요.'));
        return;
    }
    if (action === 'withdraw') {
        (0, consent_1.withdraw)(id);
        await i.update(onlyText('동의를 취소했어요. 이제 봇이 레벨이나 활동을 새로 기록하지 않아요.\n이미 저장된 기록은 남아 있어요. 서버마다 `/내정보삭제`로 지울 수 있어요.'));
    }
}
async function consentGate(i) {
    const customId = 'customId' in i && typeof i.customId === 'string' ? i.customId : '';
    if (customId.startsWith('consent:')) {
        const [, action, value] = customId.split(':');
        await press(i, action, value);
        return true;
    }
    if (customId.startsWith('delete-my-data:') || customId.startsWith('dm:') || customId.startsWith('weekly:stop:') || (0, consent_1.agreed)(i.user.id))
        return false;
    if (i.isAutocomplete()) {
        await i.respond([]);
        return true;
    }
    if (i.isChatInputCommand() && exports.FREE_COMMANDS.has(i.commandName))
        return false;
    if (i.isRepliable())
        await i.reply({ ...consentCard(), ephemeral: true });
    return true;
}
const ASK_GAP = 30 * 60000, ASK_STAY = 30000;
const asked = new Map();
function resetAsked() { asked.clear(); }
function due(guildId, userId, now) {
    const key = `${guildId}:${userId}`;
    if ((asked.get(key) ?? 0) > now - ASK_GAP)
        return false;
    if (asked.size > 2000)
        for (const [k, at] of asked)
            if (at <= now - ASK_GAP)
                asked.delete(k);
    asked.set(key, now);
    return true;
}
const askRow = () => [row(new discord_js_1.ButtonBuilder().setCustomId('consent:open').setLabel('약관 읽고 동의하기').setEmoji('📜').setStyle(discord_js_1.ButtonStyle.Primary))];
const vanish = (m) => { if (m)
    setTimeout(() => { void m.delete().catch(() => { }); }, ASK_STAY).unref(); };
async function askInChat(message, now = Date.now()) {
    if (!message.guildId || !due(message.guildId, message.author.id, now))
        return;
    vanish(await message.reply({ content: '약관에 동의하면 이 채널의 봇 기능을 쓸 수 있어요. 한 번만 하면 돼요.', components: askRow(), allowedMentions: { repliedUser: true, parse: [] } }).catch(() => null));
}
async function askInVoice(channel, userId, now = Date.now()) {
    if (!due(channel.guild.id, userId, now))
        return;
    vanish(await channel.send({ content: `<@${userId}>님, 약관에 동의하면 내 음성방을 만들 수 있어요. 동의한 뒤 이 채널에 다시 들어와 주세요.`, components: askRow(), allowedMentions: { users: [userId] } }).catch(() => null));
}
