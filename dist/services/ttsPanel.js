"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPOST_MS = void 0;
exports.sampleRow = sampleRow;
exports.voiceMenu = voiceMenu;
exports.settingsUrl = settingsUrl;
exports.panelPayload = panelPayload;
exports.refreshPanel = refreshPanel;
exports.schedulePanel = schedulePanel;
exports.repostPanel = repostPanel;
exports.startPanels = startPanels;
exports.configurePanel = configurePanel;
exports.disablePanel = disablePanel;
exports.handleTtsPanel = handleTtsPanel;
const maintenance_1 = require("./maintenance");
const discord_js_1 = require("discord.js");
const ttsSettings_1 = require("./ttsSettings");
const tts_1 = require("./tts");
const permInteraction_1 = require("./permInteraction");
const dashboardLink_1 = require("../utils/dashboardLink");
const voteUnlock_1 = require("./voteUnlock");
const timers = new Map();
const updating = new Map();
let client;
function button(id, label, style = discord_js_1.ButtonStyle.Secondary) { return new discord_js_1.ButtonBuilder().setCustomId('tts:' + id).setLabel(label).setStyle(style); }
function sampleRow(guildId) { return (0, dashboardLink_1.withDashboard)([new discord_js_1.ActionRowBuilder().addComponents(button('sample', '미리듣기', discord_js_1.ButtonStyle.Primary))], 'mytts', guildId, '웹에서 바로 듣기', '🎧'); }
function sampleReply(guildId, text) { const components = (0, dashboardLink_1.dashboardRows)([['mytts', '웹에서 바로 듣기', '🎧']], guildId); return { content: components.length ? `${text}\n웹 대시보드에서는 음성 채널에 들어가지 않아도, 음량을 맞추고 바로 미리들을 수 있어요.` : text, components, allowedMentions: { parse: [] } }; }
function voiceMenu(category, open = true) {
    const names = { pretty: '예쁜', handsome: '멋진', female: '여성', male: '남성', azure: 'Azure', robot: '로봇', funny: '웃긴', morph: '변신' };
    const group = names[category];
    if (!group)
        throw new Error('목소리 분류를 다시 선택해주세요.');
    return new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('tts:voice').setPlaceholder('내 목소리를 선택하세요').addOptions(ttsSettings_1.presets.filter(p => p.label.startsWith(group + ' ·')).map(p => ({ label: p.label, value: p.id, description: open || (0, ttsSettings_1.isBasicVoice)(p) ? `한국어 음성 프리셋 · ${p.id}` : '추천하면 12시간 동안 쓸 수 있어요' }))));
}
const count = (group) => ttsSettings_1.presets.filter(p => p.label.startsWith(group + ' ·')).length;
function settingsUrl(guildId) {
    const raw = process.env.PUBLIC_DASHBOARD_URL?.trim();
    if (!raw || !process.env.DISCORD_CLIENT_SECRET)
        return;
    try {
        const u = new URL(raw);
        if (u.protocol !== 'https:' && u.protocol !== 'http:')
            return;
        return `${u.origin}/settings?guild=${guildId}`;
    }
    catch {
        return;
    }
}
function panelPayload(guildId) {
    const config = (0, ttsSettings_1.panelConfig)(guildId), s = tts_1.sessions.get(guildId);
    const text = config?.showText && s?.current ? (0, discord_js_1.escapeMarkdown)(s.current.text).slice(0, 180) : s?.current ? '문장 표시 숨김' : '지금 읽는 문장이 없어요.';
    const status = s ? (s.player.state.status === 'paused' ? '일시정지' : s.phase || '대기') : '';
    const e = new discord_js_1.EmbedBuilder().setColor(0x8B7CF8).setTitle('🔊 스튜디오 민 · TTS')
        .addFields({ name: '연결', value: s ? `<#${s.voiceChannelId}> · ${status}` : config?.automatic ? '음성 채널에 들어간 뒤 이 채널에 글을 쓰면 자동으로 들어가요.' : '음성 채널에 들어간 뒤 입장 버튼을 눌러주세요.' }, { name: '💬 지금 읽는 말', value: text });
    if (s?.queue.length)
        e.addFields({ name: `📚 대기 ${s.queue.length}개`, value: s.queue.slice(0, 3).map((x, n) => `${n + 1}. <@${x.userId}> · ${config?.showText ? (0, discord_js_1.escapeMarkdown)(x.text).slice(0, 50) : '읽기 대기'}`).join('\n') });
    if (s?.warning)
        e.addFields({ name: '⚠️ 안내', value: s.warning });
    const url = settingsUrl(guildId);
    e.setFooter({ text: url ? '목소리·피치·속도·음량은 설정 버튼에서 바꿀 수 있어요.' : '목소리는 아래 메뉴에서, 속도·피치·음량은 내 설정에서 바꿀 수 있어요.' });
    const rows = [], v = (0, voteUnlock_1.voteState)('member', guildId, ''), lock = v.on && !v.always ? { description: '추천하면 열려요' } : {};
    if (!url)
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId('tts:category').setPlaceholder(`🎙 내 목소리 선택 · ${ttsSettings_1.presets.length}종`).addOptions({ label: `🌸 예쁜 목소리 · ${count('예쁜')}종`, value: 'pretty', ...lock }, { label: `😎 멋진 목소리 · ${count('멋진')}종`, value: 'handsome', ...lock }, { label: `여성 목소리 · ${count('여성')}종`, value: 'female' }, { label: `남성 목소리 · ${count('남성')}종`, value: 'male' }, { label: `✨ Azure 새 목소리 · ${count('Azure')}종`, value: 'azure', ...lock }, { label: `로봇 목소리 · ${count('로봇')}종`, value: 'robot', ...lock }, { label: `🤪 웃긴 목소리 · ${count('웃긴')}종`, value: 'funny', ...lock }, { label: `🎭 변신 목소리 · ${count('변신')}종`, value: 'morph', ...lock })));
    rows.push(new discord_js_1.ActionRowBuilder().addComponents(button('join', '입장', discord_js_1.ButtonStyle.Success), button('leave', '퇴장'), button('skip', '건너뛰기'), button('stop', '모두 중지', discord_js_1.ButtonStyle.Danger)));
    rows.push(new discord_js_1.ActionRowBuilder().addComponents(url ? new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setLabel('⚙️ 설정').setURL(url) : button('settings', '내 설정', discord_js_1.ButtonStyle.Primary), button('sample', '미리듣기'), button('enabled', '내 읽기 켜기 / 끄기')));
    return { embeds: [e], components: rows, allowedMentions: { parse: [] } };
}
async function refreshPanel(guildId) {
    if (updating.has(guildId))
        return updating.get(guildId);
    const task = (async () => {
        const cfg = (0, ttsSettings_1.panelConfig)(guildId);
        if (!cfg || !client || (0, maintenance_1.isFeatureBlocked)('member', 'tts'))
            return;
        const channel = await client.channels.fetch(cfg.channelId).catch(() => null);
        if (!channel || channel.type !== discord_js_1.ChannelType.GuildText)
            return;
        let old = null;
        if (cfg.messageId) {
            try {
                old = await channel.messages.fetch(cfg.messageId);
            }
            catch (error) {
                if (error.code !== 10008)
                    throw error;
            }
        }
        if (old && old.author.id === client.user?.id) {
            await old.edit(panelPayload(guildId));
            return;
        }
        const msg = await channel.send(panelPayload(guildId));
        (0, ttsSettings_1.setPanel)(guildId, { ...cfg, messageId: msg.id });
    })();
    updating.set(guildId, task);
    try {
        await task;
    }
    finally {
        updating.delete(guildId);
    }
}
function schedulePanel(guildId) {
    if (timers.has(guildId) || !(0, ttsSettings_1.panelConfig)(guildId))
        return;
    const timer = setTimeout(() => { timers.delete(guildId); void refreshPanel(guildId).catch(() => console.error('TTS 패널 갱신 실패: 채널 권한을 확인해주세요.')); }, 3000);
    timer.unref();
    timers.set(guildId, timer);
}
async function repostPanel(guildId) {
    if (updating.has(guildId))
        await updating.get(guildId);
    const cfg = (0, ttsSettings_1.panelConfig)(guildId);
    if (!cfg?.messageId || !client || (0, maintenance_1.isFeatureBlocked)('member', 'tts'))
        return false;
    const channel = await client.channels.fetch(cfg.channelId).catch(() => null);
    if (!channel || channel.type !== discord_js_1.ChannelType.GuildText)
        return false;
    const last = await channel.messages.fetch({ limit: 1 }).then(m => m.values().next().value).catch(() => undefined);
    if (!last || last.id === cfg.messageId)
        return false;
    const task = (async () => {
        const msg = await channel.send(panelPayload(guildId));
        const old = cfg.messageId;
        (0, ttsSettings_1.setPanel)(guildId, { ...(0, ttsSettings_1.panelConfig)(guildId), messageId: msg.id });
        if (old) {
            const prev = await channel.messages.fetch(old).catch(() => null);
            if (prev && prev.author.id === client.user?.id)
                await prev.delete().catch(() => { });
        }
    })();
    updating.set(guildId, task);
    try {
        await task;
    }
    finally {
        updating.delete(guildId);
    }
    return true;
}
exports.REPOST_MS = 3 * 60000;
function startPanels(c) {
    client = c;
    tts_1.ttsEvents.on('changed', schedulePanel);
    for (const [id] of (0, ttsSettings_1.allPanels)())
        schedulePanel(id);
    const repost = setInterval(() => { for (const [id] of (0, ttsSettings_1.allPanels)())
        void repostPanel(id).catch(() => console.error('TTS 패널 다시 보내기 실패: 채널 권한을 확인해주세요.')); }, exports.REPOST_MS);
    repost.unref();
    c.on('messageDelete', m => { if (m.guildId && (0, ttsSettings_1.panelConfig)(m.guildId)?.messageId === m.id)
        schedulePanel(m.guildId); });
}
async function configurePanel(guild, channel) {
    if (updating.has(guild.id))
        await updating.get(guild.id);
    const me = await guild.members.fetchMe();
    if (!channel.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.ReadMessageHistory]))
        throw new Error('봇에 채널 보기·메시지 보내기·임베드·메시지 기록 보기 권한이 필요합니다.');
    const old = (0, ttsSettings_1.panelConfig)(guild.id);
    (0, ttsSettings_1.setPanel)(guild.id, { channelId: channel.id, messageId: old?.channelId === channel.id ? old.messageId : undefined, automatic: true, showText: true, clearChat: old?.clearChat ?? false, clearDelay: old?.clearDelay });
    try {
        await refreshPanel(guild.id);
    }
    catch (e) {
        (0, ttsSettings_1.setPanel)(guild.id, old);
        throw e;
    }
    const s = tts_1.sessions.get(guild.id);
    if (s)
        s.textChannelId = channel.id;
    if (old?.messageId && old.channelId !== channel.id) {
        const previous = await guild.channels.fetch(old.channelId).catch(() => null);
        if (previous?.type === discord_js_1.ChannelType.GuildText) {
            const m = await previous.messages.fetch(old.messageId).catch(() => null);
            if (m && m.author.id === client.user?.id)
                await m.edit({ content: '이 TTS 패널은 다른 채널로 이동했습니다.', embeds: [], components: [] }).catch(() => { });
        }
    }
}
async function disablePanel(guildId) {
    const cfg = (0, ttsSettings_1.panelConfig)(guildId);
    (0, ttsSettings_1.setPanel)(guildId, undefined);
    const s = tts_1.sessions.get(guildId);
    if (s)
        s.textChannelId = undefined;
    if (cfg?.messageId) {
        const ch = await client.channels.fetch(cfg.channelId).catch(() => null);
        if (ch?.type === discord_js_1.ChannelType.GuildText) {
            const m = await ch.messages.fetch(cfg.messageId).catch(() => null);
            if (m && m.author.id === client.user?.id)
                await m.edit({ content: 'TTS 전용 채널 설정이 해제되었습니다.', embeds: [], components: [] });
        }
    }
}
function profileText(guildId, userId) { const p = (0, ttsSettings_1.personal)(guildId, userId), now = (0, ttsSettings_1.basicVoice)(p.preset).id, open = (0, voteUnlock_1.perkOpen)('voice', guildId, userId); return `🎙 **${p.preset}**${now !== p.preset && !open ? ` (추천하기 전에는 ${now} 목소리로 읽어요)` : ''}\n속도 **${p.speed}배** · 피치 **${p.pitch}Hz** · 음량 **${p.volume}%**\n내 읽기: **${p.enabled ? '켜짐' : '꺼짐'}** · 이름 읽기: **${p.announce ? '켜짐' : '꺼짐'}**\n${(0, ttsSettings_1.detailTexts)(p).length ? `세부 설정: ${(0, ttsSettings_1.detailTexts)(p).join(' · ')}\n` : ''}${!open && (0, ttsSettings_1.isPaidEffect)(p.effect) ? '소리 효과는 추천하면 들려요.\n' : ''}효과, 저음과 고음, 말끝은 \`/음성 개인설정\`에서 바꿀 수 있어요.\n설정은 서버별로 저장되며 다음 읽기 요청부터 적용됩니다.`; }
async function handleTtsPanel(i) {
    if (i.isAutocomplete?.() && i.commandName === '음성') {
        const query = String(i.options.getFocused()).toLowerCase(), open = !i.guildId || (0, voteUnlock_1.perkOpen)('voice', i.guildId, i.user.id);
        await i.respond(ttsSettings_1.presets.filter(p => (p.id + ' ' + p.label).toLowerCase().includes(query)).slice(0, 25).map(p => ({ name: p.label + (open || (0, ttsSettings_1.isBasicVoice)(p) ? '' : ' (추천하면 열려요)'), value: p.id })));
        return true;
    }
    if (!(i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) || !i.customId.startsWith('tts:'))
        return false;
    try {
        const action = i.customId.slice(4);
        if (!i.guild || (action !== 'sample' && (0, ttsSettings_1.panelConfig)(i.guild.id)?.channelId !== i.channelId))
            throw new Error('현재 TTS 전용 채널의 패널에서 사용해주세요.');
        const guild = i.guild, p = (0, ttsSettings_1.personal)(guild.id, i.user.id);
        if (action === 'settings' && i.isButton()) {
            const modal = new discord_js_1.ModalBuilder().setCustomId('tts:save').setTitle('내 TTS 설정');
            for (const [id, label, value] of [['speed', '속도 (0.5~2배)', p.speed], ['pitch', '피치 (-50~50Hz)', p.pitch], ['volume', '음량 (0~100%)', p.volume], ['shift', '변조 (굵게 -12 ~ 가늘게 12)', p.shift]])
                modal.addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId(String(id)).setLabel(String(label)).setStyle(discord_js_1.TextInputStyle.Short).setValue(String(value)).setRequired(true).setMaxLength(6)));
            await i.showModal(modal);
            return true;
        }
        await i.deferReply({ ephemeral: true });
        if (action === 'category' && i.isStringSelectMenu()) {
            await i.editReply({ content: '본인에게 적용할 목소리를 골라주세요.', components: [voiceMenu(i.values[0], (0, voteUnlock_1.perkOpen)('voice', guild.id, i.user.id))] });
            return true;
        }
        let result = '';
        if (action === 'save' && i.isModalSubmit()) {
            const values = ['speed', 'pitch', 'volume', 'shift'].map(k => i.fields.getTextInputValue(k).trim());
            if (values.some(x => !x || !/^[-+]?\d+(\.\d+)?$/.test(x)))
                throw new Error('각 항목에 올바른 숫자를 입력해주세요.');
            (0, ttsSettings_1.setPersonal)(guild.id, i.user.id, { speed: Number(values[0]), pitch: Number(values[1]), volume: Number(values[2]), shift: Number(values[3]) });
            result = profileText(guild.id, i.user.id);
        }
        else if (action === 'voice' && i.isStringSelectMenu()) {
            (0, ttsSettings_1.setPersonal)(guild.id, i.user.id, { preset: i.values[0] });
            await i.editReply({ content: profileText(guild.id, i.user.id), components: sampleRow(guild.id), allowedMentions: { parse: [] } });
            return true;
        }
        else if (action === 'profile')
            result = profileText(guild.id, i.user.id);
        else if (action === 'reset') {
            (0, ttsSettings_1.resetPersonal)(guild.id, i.user.id);
            result = '✅ 내 설정을 초기화했습니다.\n' + profileText(guild.id, i.user.id);
        }
        else if (action === 'enabled') {
            (0, ttsSettings_1.setPersonal)(guild.id, i.user.id, { enabled: !p.enabled });
            if (p.enabled) {
                const s = tts_1.sessions.get(guild.id);
                if (s) {
                    s.remove(x => x.userId === i.user.id);
                    schedulePanel(guild.id);
                }
            }
            result = profileText(guild.id, i.user.id);
        }
        else if (action === 'announce') {
            (0, ttsSettings_1.setPersonal)(guild.id, i.user.id, { announce: !p.announce });
            result = profileText(guild.id, i.user.id);
        }
        else if (action === 'refresh') {
            schedulePanel(guild.id);
            result = '✅ 패널을 갱신합니다.';
        }
        else if (action === 'automatic' || action === 'privacy' || action === 'clearChat') {
            const member = await guild.members.fetch(i.user.id);
            if (!(0, permInteraction_1.canManageHere)(member, 'tts', !!i.channel && 'permissionsFor' in i.channel && !!i.channel.permissionsFor(member)?.has(discord_js_1.PermissionFlagsBits.ManageChannels)))
                throw new Error('이 채널의 채널 관리 권한이 있거나 TTS 관리를 맡은 사람만 바꿀 수 있어요.');
            const cfg = (0, ttsSettings_1.panelConfig)(guild.id);
            const next = { ...cfg };
            if (action === 'automatic') {
                next.automatic = !cfg.automatic;
                const s = tts_1.sessions.get(guild.id);
                if (s)
                    s.textChannelId = next.automatic ? cfg.channelId : undefined;
            }
            else if (action === 'clearChat') {
                next.clearChat = !cfg.clearChat;
                const me = await guild.members.fetchMe();
                if (next.clearChat && (!i.channel || !('permissionsFor' in i.channel) || !i.channel.permissionsFor(me)?.has(discord_js_1.PermissionFlagsBits.ManageMessages)))
                    throw new Error('자동삭제를 켜려면 봇에 이 채널의 메시지 관리 권한이 필요합니다.');
            }
            else
                next.showText = !cfg.showText;
            (0, ttsSettings_1.setPanel)(guild.id, next);
            schedulePanel(guild.id);
            result = action === 'automatic' ? `자동 읽기: ${next.automatic ? '켜짐' : '꺼짐'}` : action === 'clearChat' ? `채팅 자동삭제: ${next.clearChat ? '켜짐 · 읽기 대기열에 들어간 새 채팅부터 삭제됩니다.' : '꺼짐'}` : `문장 표시: ${next.showText ? '켜짐' : '꺼짐'}`;
        }
        else {
            const member = await guild.members.fetch(i.user.id), channel = member.voice.channel;
            if (!channel || channel.type !== discord_js_1.ChannelType.GuildVoice)
                throw new Error('먼저 일반 음성 채널에 들어가주세요.');
            let s = tts_1.sessions.get(guild.id);
            if (s && s.voiceChannelId !== channel.id)
                throw new Error('봇과 같은 음성 채널에서 사용해주세요.');
            if (action === 'join') {
                const me = await guild.members.fetchMe();
                if (!channel.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.Connect, discord_js_1.PermissionFlagsBits.Speak]))
                    throw new Error('봇에 채널 보기·연결·말하기 권한이 필요합니다.');
                s = await (0, tts_1.joinTts)(guild, channel.id);
                result = '✅ 입장했습니다. 전용 채널에 글을 쓰거나 미리듣기를 눌러보세요.';
            }
            else {
                if (!s)
                    throw new Error('먼저 입장 버튼을 눌러주세요.');
                if (action === 'sample') {
                    s.enqueue(tts_1.TEST_VOICE_TEXT, i.channelId ?? '', i.user.id);
                    result = '✅ 미리듣기를 대기열에 추가했습니다.';
                }
                else if (action === 'pause') {
                    if (s.player.state.status === 'paused') {
                        s.player.unpause();
                        result = '▶️ 재생을 이어갑니다.';
                    }
                    else if (s.player.state.status === 'playing') {
                        s.player.pause();
                        result = '⏸️ 일시정지했습니다.';
                    }
                    else
                        throw new Error('현재 재생 중인 음성이 없습니다.');
                }
                else if (action === 'skip') {
                    s.stop(false);
                    result = '⏭️ 건너뛰었습니다.';
                }
                else if (action === 'stop') {
                    s.stop();
                    result = '⏹️ 재생과 대기열을 비웠습니다.';
                }
                else if (action === 'leave') {
                    s.destroy();
                    result = '✅ 퇴장했습니다.';
                }
                else
                    throw new Error('지원하지 않는 패널 동작입니다.');
            }
            schedulePanel(guild.id);
        }
        await i.editReply(action === 'sample' ? sampleReply(guild.id, result) : { content: result, allowedMentions: { parse: [] } });
    }
    catch (error) {
        const content = error instanceof Error ? error.message : '패널 처리에 실패했습니다.';
        if (i.customId === 'tts:sample' && i.guildId && i.deferred) {
            await i.editReply(sampleReply(i.guildId, content)).catch(() => { });
            return true;
        }
        if (i.isRepliable()) {
            if (i.deferred || i.replied)
                await i.editReply({ content }).catch(() => { });
            else
                await i.reply({ content, ephemeral: true }).catch(() => { });
        }
    }
    return true;
}
