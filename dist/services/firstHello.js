"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.helloMessage = helloMessage;
exports.helloChannel = helloChannel;
exports.sayHello = sayHello;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const credits_1 = require("../utils/credits");
const dashboardLink_1 = require("../utils/dashboardLink");
const josa_1 = require("../utils/josa");
const STEPS = {
    member: [
        ['1. 채널 한 번에 준비하기', '`/민쭌봇채널 세팅`을 쓰면 TTS, 게임 모집, 랭킹 같은 채널과 패널을 만들어요. 만들기 전에 먼저 보여 드려요.'],
        ['2. 채팅을 목소리로 듣기', '음성 채널에 들어가서 `/음성 입장`을 쓰면 봇이 따라 들어와요.'],
        ['3. 더 알아보기', '`/도움말`에서 명령어를, `/가이드`에서 쓰는 방법을 볼 수 있어요.'],
    ],
    manager: [
        ['1. 환영 인사와 규칙 꾸미기', '`/관리템플릿 시작`에서 분위기만 고르면 환영, 퇴장, 규칙, 역할 받기 글을 한 번에 만들어요.'],
        ['2. 서버 지키기', '도배와 욕설은 `/자동관리`, 수상한 링크는 `/보안`에서 켜요. 처음에는 꺼져 있어요.'],
        ['3. 더 알아보기', '`/도움말`에서 명령어를, `/가이드`에서 쓰는 방법을 볼 수 있어요.'],
    ],
};
function helloMessage(role, guildId) {
    const other = role === 'member' ? 'manager' : 'member', o = (0, bots_1.guildBots)(guildId)[other];
    const e = new discord_js_1.EmbedBuilder().setColor(role === 'manager' ? 0x7FB4E8 : 0xB9A3E3).setTitle(`👋 ${bots_1.BOT_NAMES[role]} 첫 안내`)
        .setDescription(`${(0, josa_1.josa)(bots_1.BOT_NAMES[role], '을', '를')} 초대해 주셔서 고마워요. 이 순서대로 하면 금방 준비돼요.`)
        .addFields(STEPS[role].map(([name, value]) => ({ name, value })))
        .setFooter({ text: '처음 쓸 때 약관을 읽고 한 번 동의하면 돼요. 이 글은 지워도 괜찮아요.' });
    const dash = (0, dashboardLink_1.dashboardButton)('guide', guildId, '대시보드에서 설정하기');
    const row = new discord_js_1.ActionRowBuilder().addComponents(...(dash ? [dash] : []), ...(!o.in && o.invite && (other === 'member' || (0, bots_1.managerClient)()?.isReady()) ? [new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(o.invite).setLabel(`${bots_1.BOT_NAMES[other]}도 초대하기`).setEmoji('➕')] : []), new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(credits_1.SUPPORT_URL).setLabel('지원 서버').setEmoji('💬'));
    return { embeds: [e], components: [row] };
}
function helloChannel(guild) {
    const me = guild.members.me;
    if (!me)
        return null;
    const ok = (c) => !!c?.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages]);
    if (ok(guild.systemChannel))
        return guild.systemChannel;
    return [...guild.channels.cache.values()].filter(c => c.type === discord_js_1.ChannelType.GuildText && ok(c)).sort((a, b) => a.rawPosition - b.rawPosition)[0] ?? null;
}
async function sayHello(guild, role) {
    const ch = helloChannel(guild);
    if (!ch)
        return false;
    const m = helloMessage(role, guild.id);
    const plain = !ch.permissionsFor(guild.members.me)?.has(discord_js_1.PermissionFlagsBits.EmbedLinks), e = m.embeds[0].data;
    await ch.send(plain ? { content: [`**${e.title}**`, e.description, ...(e.fields ?? []).map(f => `**${f.name}**\n${f.value}`), e.footer?.text].join('\n\n'), components: m.components } : m);
    return true;
}
