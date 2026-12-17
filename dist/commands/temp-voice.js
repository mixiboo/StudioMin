"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleTempVoiceInteraction = handleTempVoiceInteraction;
const discord_js_1 = require("discord.js");
const tempVoice_1 = require("../services/tempVoice");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('음성방')
    .setDescription('들어가면 내 전용 음성채널이 생기는 기능을 설정해요. 서버 관리 권한 필요')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('세팅').setDescription('생성 채널과 관리 패널 채널을 만들거나 골라서 한 번에 설치해요.')
    .addChannelOption(o => o.setName('생성채널').setDescription('들어가면 방이 생기는 음성채널 (비우면 새로 만들어요)').addChannelTypes(discord_js_1.ChannelType.GuildVoice))
    .addChannelOption(o => o.setName('패널채널').setDescription('관리 패널을 올릴 채팅 채널 (비우면 새로 만들어요)').addChannelTypes(discord_js_1.ChannelType.GuildText))
    .addChannelOption(o => o.setName('카테고리').setDescription('새 음성채널이 생길 카테고리 (비우면 생성 채널과 같은 곳)').addChannelTypes(discord_js_1.ChannelType.GuildCategory)))
    .addSubcommand(s => s.setName('패널').setDescription('관리 패널을 다시 올리거나 새로 고쳐요.'))
    .addSubcommand(s => s.setName('켜기').setDescription('음성채널 자동 생성을 켜요.'))
    .addSubcommand(s => s.setName('끄기').setDescription('음성채널 자동 생성을 꺼요. 이미 만들어진 방은 그대로 둬요.'));
async function execute(i) {
    if (!i.inCachedGuild())
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand();
    try {
        if (sub === '세팅') {
            await i.deferReply({ ephemeral: true });
            const r = await (0, tempVoice_1.setupTempVoice)(i.guild, { creatorId: i.options.getChannel('생성채널')?.id, panelChannelId: i.options.getChannel('패널채널')?.id, categoryId: i.options.getChannel('카테고리')?.id }, i.user.username);
            const e = new discord_js_1.EmbedBuilder().setColor(tempVoice_1.TV_COLOR).setTitle('🎧 음성채널 자동 생성 설치 완료')
                .setDescription([`생성 채널: <#${r.creatorId}>`, `관리 패널: <#${r.panelChannelId}>`, r.created.length ? `\n새로 만든 것: ${r.created.join(', ')}` : '', '\n이름 모양·기본 인원·음질·지역은 웹 대시보드의 \'음성채널 자동 생성\' 화면에서 바꿀 수 있어요.'].join('\n'));
            return i.editReply({ embeds: [e], components: (0, dashboardLink_1.dashboardRows)([['tempvoice', '대시보드에서 설정', '🌐'], ['myvoice', '내 음성채널', '🎧']], i.guildId) });
        }
        if (sub === '패널') {
            await i.deferReply({ ephemeral: true });
            await (0, tempVoice_1.postPanel)(i.guild);
            return i.editReply({ content: '패널을 올렸어요.', components: (0, dashboardLink_1.dashboardRows)([['tempvoice', '대시보드에서 설정', '🌐']], i.guildId) });
        }
        (0, tempVoice_1.setTvSettings)(i.guildId, { enabled: sub === '켜기' });
        return i.reply({ content: sub === '켜기' ? '음성채널 자동 생성을 켰어요.' : '음성채널 자동 생성을 껐어요. 이미 있는 방은 그대로 두고, 비면 지워져요.', ephemeral: true });
    }
    catch (e) {
        const content = `❌ ${e instanceof tempVoice_1.TvError ? e.message : '설정하지 못했어요. 민쭌봇에게 채널 관리 권한이 있는지 확인해 주세요.'}`;
        if (!(e instanceof tempVoice_1.TvError))
            console.error('음성방 세팅 실패:', e instanceof Error ? e.message : e);
        return i.deferred ? i.editReply(content) : i.reply({ content, ephemeral: true });
    }
}
const MEMBER_OPS = { mute: '마이크를 음소거하거나 풀 멤버', deaf: '헤드셋을 음소거하거나 풀 멤버', kick: '연결을 끊을 멤버', transfer: '관리자를 넘길 멤버' };
const errText = (e) => `❌ ${e instanceof tempVoice_1.TvError ? e.message : '처리하지 못했어요. 민쭌봇에게 음성채널 관리 권한이 있는지 확인해 주세요.'}`;
const select = (id, placeholder, options) => new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).addOptions(options.slice(0, 25)));
async function handleTempVoiceInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('tv:'))
        return false;
    if (!i.inCachedGuild() || !i.isRepliable())
        return true;
    const guild = i.guild, [, kind, sub = ''] = i.customId.split(':');
    const reply = async (content, components = []) => {
        if (i.isStringSelectMenu() || (i.isModalSubmit() && i.isFromMessage())) {
            if (i.message?.flags.has('Ephemeral'))
                return i.update({ content, components, allowedMentions: { parse: [] } });
        }
        if (i.deferred || i.replied)
            return i.followUp({ content, components, ephemeral: true, allowedMentions: { parse: [] } });
        return i.reply({ content, components, ephemeral: true, allowedMentions: { parse: [] } });
    };
    try {
        if (i.isButton()) {
            if (kind === 'claim')
                return void await reply(await (0, tempVoice_1.claimRoom)(guild, i.user.id)), true;
            const { room, channel } = (0, tempVoice_1.managedRoom)(guild, i.user.id);
            if (MEMBER_OPS[kind]) {
                const list = [...channel.members.values()].filter(m => m.id !== i.user.id && !(kind === 'transfer' && (m.user.bot || m.id === room.ownerId)) && m.id !== guild.members.me?.id);
                if (!list.length)
                    return void await reply('지금 내 음성채널에 다른 멤버가 없어요.'), true;
                const st = (m) => kind === 'mute' ? (room.muted.includes(m.id) ? '지금 마이크 음소거 중 · 고르면 풀어요' : '고르면 마이크를 음소거해요')
                    : kind === 'deaf' ? (room.deafened.includes(m.id) ? '지금 헤드셋 음소거 중 · 고르면 풀어요' : '고르면 헤드셋을 음소거해요') : m.user.username;
                return void await reply(`${channel.name} · ${MEMBER_OPS[kind]}을 골라 주세요.`, [select(`tv:pick:${kind}`, '멤버 고르기', list.map(m => ({ label: m.displayName.slice(0, 100), value: m.id, description: st(m).slice(0, 100) })))]), true;
            }
            const owner = guild.members.cache.get(room.ownerId) ?? i.member;
            const pref = (0, tempVoice_1.prefOf)(guild.id, room.ownerId), s = (0, tempVoice_1.tvSettings)(guild.id);
            if (kind === 'name') {
                const opts = s.templates.map(t => ({ label: (0, tempVoice_1.renderName)(t, owner).slice(0, 100), value: `t:${s.templates.indexOf(t)}`, description: t.slice(0, 100), default: (pref.name ?? s.defaultTemplate) === t }));
                opts.push({ label: '✏️ 직접 입력하기', value: 'custom', description: '원하는 이름을 직접 적어요', default: false });
                return void await reply('음성채널 이름 모양을 골라 주세요. 다음에 만들 방도 이 모양으로 만들어요.', [select('tv:pick:name', '이름 모양 고르기', opts.slice(0, 25))]), true;
            }
            if (kind === 'limit')
                return void await reply(`최대 인원을 골라 주세요. (지금 ${channel.userLimit || '제한 없음'})`, [select('tv:pick:limit', '인원 고르기', [...tempVoice_1.LIMITS.map(n => ({ label: n ? `${n}명` : '제한 없음', value: String(n), default: channel.userLimit === n })), { label: '✏️ 직접 입력하기', value: 'custom', default: false }])]), true;
            if (kind === 'bitrate')
                return void await reply(`음질(비트레이트)을 골라 주세요. 높을수록 소리가 좋아요. (지금 ${Math.round(channel.bitrate / 1000)}kbps)`, [select('tv:pick:bitrate', '음질 고르기', (0, tempVoice_1.bitrateChoices)(guild).map(k => ({ label: `${k}kbps`, value: String(k), description: k <= 32 ? '데이터 절약' : k <= 64 ? '기본' : k <= 96 ? '좋음' : '아주 좋음 (서버 부스트)', default: Math.round(channel.bitrate / 1000) === k })))]), true;
            if (kind === 'region')
                return void await reply(`음성 서버 지역을 골라 주세요. (지금 ${(0, tempVoice_1.regionName)(channel.rtcRegion)})`, [select('tv:pick:region', '지역 고르기', tempVoice_1.REGIONS.map(([id, n]) => ({ label: n, value: id || 'auto', default: (channel.rtcRegion ?? '') === id })))]), true;
            if (kind === 'lock')
                return void await reply(await (0, tempVoice_1.roomOp)(guild, i.user.id, { op: 'lock', locked: !room.locked })), true;
            if (kind === 'info') {
                const d = (0, tempVoice_1.describeRoom)(guild, room);
                const e = new discord_js_1.EmbedBuilder().setColor(tempVoice_1.TV_COLOR).setTitle(`🎧 ${d.name}`).setDescription([
                    `관리자: <@${d.ownerId}>`, `인원: ${d.members.length}명${d.limit ? ` / 최대 ${d.limit}명` : ''}`, `음질: ${d.bitrate}kbps · 지역: ${(0, tempVoice_1.regionName)(d.region)}`, `잠금: ${d.locked ? '🔒 잠김' : '🔓 열림'}`,
                    '', ...d.members.map(m => `${m.owner ? '👑' : '•'} ${m.name}${m.roomMute ? ' 🔇' : ''}${m.roomDeaf ? ' 🎧✕' : ''}`),
                ].join('\n'));
                return void await i.reply({ embeds: [e], ephemeral: true, allowedMentions: { parse: [] } }), true;
            }
            return true;
        }
        if (i.isStringSelectMenu() && kind === 'pick') {
            const v = i.values[0] ?? '';
            if (MEMBER_OPS[sub])
                return void await reply(await (0, tempVoice_1.roomOp)(guild, i.user.id, { op: sub, targetId: v })), true;
            if ((sub === 'name' || sub === 'limit') && v === 'custom') {
                (0, tempVoice_1.managedRoom)(guild, i.user.id);
                const input = sub === 'name'
                    ? new discord_js_1.TextInputBuilder().setCustomId('v').setLabel('이름 ({name}을 쓰면 내 닉네임으로 바뀌어요)').setStyle(discord_js_1.TextInputStyle.Short).setMaxLength(100).setPlaceholder('{name}의 비밀기지').setRequired(true)
                    : new discord_js_1.TextInputBuilder().setCustomId('v').setLabel('최대 인원 (0~99, 0은 제한 없음)').setStyle(discord_js_1.TextInputStyle.Short).setMaxLength(2).setRequired(true);
                await i.showModal(new discord_js_1.ModalBuilder().setCustomId(`tv:modal:${sub}`).setTitle(sub === 'name' ? '음성채널 이름' : '최대 인원').addComponents(new discord_js_1.ActionRowBuilder().addComponents(input)));
                return true;
            }
            let op = null;
            if (sub === 'name') {
                const t = (0, tempVoice_1.tvSettings)(guild.id).templates[Number(v.slice(2))];
                if (!t)
                    throw new tempVoice_1.TvError('이름 모양을 다시 골라 주세요.');
                op = { op: 'name', name: t };
            }
            if (sub === 'limit')
                op = { op: 'limit', limit: Number(v) };
            if (sub === 'bitrate')
                op = { op: 'bitrate', kbps: Number(v) };
            if (sub === 'region')
                op = { op: 'region', region: v === 'auto' ? '' : v };
            if (op)
                return void await reply(await (0, tempVoice_1.roomOp)(guild, i.user.id, op)), true;
            return true;
        }
        if (i.isModalSubmit() && kind === 'modal') {
            const v = i.fields.getTextInputValue('v').trim();
            if (sub === 'limit' && !/^\d{1,2}$/.test(v))
                throw new tempVoice_1.TvError('인원은 0~99 사이 숫자로 적어 주세요.');
            const op = sub === 'name' ? { op: 'name', name: v } : { op: 'limit', limit: Number(v) };
            return void await reply(await (0, tempVoice_1.roomOp)(guild, i.user.id, op)), true;
        }
    }
    catch (e) {
        if (!(e instanceof tempVoice_1.TvError))
            console.error('음성방 패널 처리 실패:', e instanceof Error ? e.message : e);
        await reply(errText(e)).catch(() => { });
    }
    return true;
}
