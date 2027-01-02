import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, type Interaction, type Message, type VoiceBasedChannel } from 'discord.js';
import { agree, agreed, consentOf, withdraw } from './consent';
import { REPO_URL } from '../utils/credits';
import { publicUrl } from '../utils/dashboardLink';

// 약관을 읽고 동의해야 봇을 쓸 수 있게 막는 곳이에요. index.ts가 명령어와 버튼을 처리하기 전에 consentGate를 먼저 불러요.
// 안내는 누른 사람에게만 보여서, 봇에 채널 권한이 없어도 나와요.

/** 동의하지 않아도 쓸 수 있는 명령어: 봇 소개, 약관 보기, 내 정보 지우기, 받은 제재에 이의 제기하기, 개발자 문의(따로 동의를 받아요), 봇 상태 */
export const FREE_COMMANDS = new Set(['도움말', '약관', '내정보삭제', '이의제기', '문의', '상태']);
const TERMS = 1, PRIVACY = 2, BOTH = 3;

const docUrl = (page: '/terms' | '/privacy', doc: string) => publicUrl(page)?.toString() ?? `${REPO_URL}/blob/main/docs/${encodeURIComponent(doc)}`;
const docButtons = () => [
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(docUrl('/terms', '이용약관.md')).setLabel('이용약관 읽기').setEmoji('📜'),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(docUrl('/privacy', '개인정보처리방침.md')).setLabel('개인정보 처리방침 읽기').setEmoji('🔐'),
];
const row = (...b: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(b);

/** 동의 화면. checked는 지금 체크한 것(1 이용약관, 2 처리방침)이에요. */
export function consentCard(checked = 0) {
    const e = new EmbedBuilder().setColor(0x8c6fff).setTitle('📜 처음 오셨다면 약관을 먼저 읽어 주세요')
        .setDescription('민쭌봇과 만준봇을 쓰려면 이용약관과 개인정보 처리방침에 동의해야 해요.\n한 번만 동의하면 두 봇과 대시보드를 모든 서버에서 쓸 수 있어요.')
        .addFields(
            { name: '저장하는 정보', value: '디스코드 사용자 ID와 서버 ID, 내가 정한 설정, 레벨·포인트·펫 같은 활동 기록, 투표·지원서·신고처럼 직접 남긴 내용이에요. 비밀번호와 이메일은 받지 않아요.' },
            { name: '쓰는 이유', value: '봇 기능을 제공하고 서버를 안전하게 운영하는 데에만 써요. 광고나 판매에는 쓰지 않아요.' },
            { name: '보관 기간', value: '내가 지우거나 두 봇이 모두 서버에서 나갈 때까지예요. `/내정보삭제`로 직접 지울 수 있어요. 경고·제재 기록처럼 따로 정한 것은 처리방침에 있어요.' },
            { name: '맡기는 곳', value: '데이터는 일본(오사카)의 Oracle 서버에 보관해요. TTS로 읽을 글은 Microsoft로 보내 목소리로 바꿔요.' },
            { name: '동의하지 않으면', value: '동의하지 않아도 괜찮지만 봇 기능은 쓸 수 없어요. `/도움말`, `/약관`, `/내정보삭제`, `/이의제기`, `/문의`, `/상태`는 그대로 쓸 수 있어요.' },
        ).setFooter({ text: '만 14세 미만은 보호자가 동의해야 쓸 수 있어요.' });
    const box = (bit: number, label: string) => new ButtonBuilder().setCustomId(`consent:check:${checked ^ bit}`).setLabel(label)
        .setEmoji(checked & bit ? '✅' : '⬜').setStyle(checked & bit ? ButtonStyle.Success : ButtonStyle.Secondary);
    return { content: '', embeds: [e], components: [
        row(...docButtons()),
        row(box(TERMS, '이용약관을 읽었고 동의해요'), box(PRIVACY, '개인정보 처리방침을 읽었고 동의해요')),
        row(new ButtonBuilder().setCustomId('consent:agree').setLabel('동의하고 시작하기').setStyle(ButtonStyle.Primary).setDisabled(checked !== BOTH),
            new ButtonBuilder().setCustomId('consent:no').setLabel('동의하지 않기').setStyle(ButtonStyle.Secondary)),
    ] };
}

/** /약관: 언제 동의했는지 보여 주고, 취소할 수 있어요. */
export function termsMessage(userId: string) {
    const c = consentOf(userId);
    if (!c || !agreed(userId)) return consentCard();
    const e = new EmbedBuilder().setColor(0x5fd3a0).setTitle('📜 이용약관과 개인정보 처리방침')
        .setDescription(`<t:${Math.floor(c.at / 1000)}:f>에 ${c.from === 'dashboard' ? '대시보드' : '디스코드'}에서 동의했어요.\n동의를 취소하면 두 봇과 대시보드를 다시 쓸 때 새로 동의해야 해요.`);
    return { content: '', embeds: [e], components: [row(...docButtons()), row(new ButtonBuilder().setCustomId('consent:withdraw').setLabel('동의 취소하기').setStyle(ButtonStyle.Danger))] };
}

const onlyText = (content: string) => ({ content, embeds: [], components: [] });

async function press(i: Interaction, action: string, value?: string): Promise<void> {
    if (!i.isButton()) return;
    const id = i.user.id;
    // 채널에 올린 안내의 버튼이에요. 그 글은 두고 누른 사람에게만 새로 보여 줘요.
    if (action === 'open') { await i.reply({ ...(agreed(id) ? onlyText('이미 동의했어요. 바로 쓰시면 돼요.') : consentCard()), ephemeral: true }); return; }
    if (action === 'check') { await i.update(consentCard((Number(value) || 0) & BOTH)); return; }
    if (action === 'agree') { agree(id, 'discord'); await i.update(onlyText('✅ 동의했어요. 이제 두 봇과 대시보드를 모두 쓸 수 있어요.\n조금 전에 쓰려던 명령어나 버튼을 다시 눌러 주세요. 동의는 `/약관`에서 취소할 수 있어요.')); return; }
    if (action === 'no') { await i.update(onlyText('동의하지 않았어요. 마음이 바뀌면 `/약관`에서 동의할 수 있어요.')); return; }
    if (action === 'withdraw') { withdraw(id); await i.update(onlyText('동의를 취소했어요. 이제 봇이 레벨이나 활동을 새로 기록하지 않아요.\n이미 저장된 기록은 남아 있어요. 서버마다 `/내정보삭제`로 지울 수 있어요.')); }
}

/** 동의 버튼을 처리하거나, 동의하지 않은 사람을 막았으면 true예요. true면 뒤 기능으로 넘기지 마세요. */
export async function consentGate(i: Interaction): Promise<boolean> {
    const customId = 'customId' in i && typeof i.customId === 'string' ? i.customId : '';
    if (customId.startsWith('consent:')) { const [, action, value] = customId.split(':'); await press(i, action, value); return true; }
    if (customId.startsWith('delete-my-data:') || customId.startsWith('dm:') || customId.startsWith('weekly:stop:') || agreed(i.user.id)) return false;
    if (i.isAutocomplete()) { await i.respond([]); return true; }
    if (i.isChatInputCommand() && FREE_COMMANDS.has(i.commandName)) return false;
    if (i.isRepliable()) await i.reply({ ...consentCard(), ephemeral: true });
    return true;
}

// ── 채팅·음성 기능: 누른 버튼이 없어서 본인에게만 보여 줄 수 없어요. 짧게 알리고 저절로 지워요. ──
const ASK_GAP = 30 * 60_000, ASK_STAY = 30_000;
const asked = new Map<string, number>();
export function resetAsked() { asked.clear(); }
function due(guildId: string, userId: string, now: number) {
    const key = `${guildId}:${userId}`;
    if ((asked.get(key) ?? 0) > now - ASK_GAP) return false;
    if (asked.size > 2000) for (const [k, at] of asked) if (at <= now - ASK_GAP) asked.delete(k);
    asked.set(key, now); return true;
}
const askRow = () => [row(new ButtonBuilder().setCustomId('consent:open').setLabel('약관 읽고 동의하기').setEmoji('📜').setStyle(ButtonStyle.Primary))];
const vanish = (m: Message | null) => { if (m) setTimeout(() => { void m.delete().catch(() => {}); }, ASK_STAY).unref(); };

/** 동의하지 않은 사람이 TTS 채널이나 게임 중인 채널에 글을 썼을 때 30분에 한 번만 알려요. */
export async function askInChat(message: Message, now = Date.now()) {
    if (!message.guildId || !due(message.guildId, message.author.id, now)) return;
    vanish(await message.reply({ content: '약관에 동의하면 이 채널의 봇 기능을 쓸 수 있어요. 한 번만 하면 돼요.', components: askRow(), allowedMentions: { repliedUser: true, parse: [] } }).catch(() => null));
}
/** 동의하지 않은 사람이 음성방 생성 채널에 들어왔을 때 그 채널의 채팅에 알려요. */
export async function askInVoice(channel: VoiceBasedChannel, userId: string, now = Date.now()) {
    if (!due(channel.guild.id, userId, now)) return;
    vanish(await channel.send({ content: `<@${userId}>님, 약관에 동의하면 내 음성방을 만들 수 있어요. 동의한 뒤 이 채널에 다시 들어와 주세요.`, components: askRow(), allowedMentions: { users: [userId] } }).catch(() => null));
}
