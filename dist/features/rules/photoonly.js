"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.photoonly = exports.store = void 0;
exports.allowed = allowed;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const serverLog_1 = require("../../services/serverLog");
const shared_1 = require("../safety/shared");
const kit_1 = require("../kit");
const KINDS = { image: '사진만', media: '사진과 영상', file: '아무 파일이나' };
exports.store = (0, kit_1.featureStore)('photoonly', {
    enabled: kit_1.F.toggle(false, '사진 전용 채널 사용', { slash: '사용', hint: '켜면 정한 채널의 사진 없는 글을 바로 지워요' }),
    channels: kit_1.F.channels('사진만 올릴 채널'), kind: kit_1.F.select('media', KINDS, '올릴 수 있는 것', { slash: '종류' }),
    links: kit_1.F.toggle(false, '사진·영상 링크도 괜찮아요', { slash: '링크허용', hint: '유튜브나 GIF 주소처럼 링크가 있으면 지우지 않아요' }),
    staff: kit_1.F.toggle(false, '관리진 글도 지우기', { hint: '끄면 관리진은 글만 올려도 돼요' }), except: kit_1.F.roles('지우지 않을 역할'),
    notice: kit_1.F.toggle(true, '지운 이유를 잠깐 알려 주기', { slash: '안내', hint: '8초 뒤에 사라져요' }), text: kit_1.F.text('이 채널에는 사진이 있는 글만 올릴 수 있어요. 이야기는 댓글 스레드에서 해 주세요.', 200, '알려 줄 말', { min: 1 }),
}, () => ({ gone: 0 }), { check: n => { if (n.enabled && !n.channels.length)
        throw new Error('사진만 올릴 채널을 하나 이상 골라 주세요.'); } });
const EXT = { image: /\.(png|jpe?g|gif|webp|avif|heic|heif|bmp)$/i, media: /\.(png|jpe?g|gif|webp|avif|heic|heif|bmp|mp4|mov|webm|mkv|m4v)$/i };
function allowed(m, kind, links) {
    const files = [...m.attachments.values(), ...(m.messageSnapshots?.map?.((s) => [...(s.attachments?.values?.() ?? [])]) ?? []).flat()];
    if (kind === 'file' ? files.length : files.some(f => f.contentType ? f.contentType.startsWith('image/') || (kind === 'media' && f.contentType.startsWith('video/')) : EXT[kind].test(f.name ?? '')))
        return true;
    return links && /https?:\/\/\S+/i.test(m.content);
}
const last = new Map();
function check(m) {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system)
        return undefined;
    const s = exports.store.settings(m.guild.id);
    if (!s.enabled || !s.channels.includes(m.channelId) || allowed(m, s.kind, s.links) || (!s.staff && (0, shared_1.isTrusted)(m.member)) || m.member?.roles.cache.some(r => s.except.includes(r.id)))
        return undefined;
    (0, serverLog_1.quietDelete)(m.id);
    const guildId = m.guild.id;
    return m.delete().then(() => {
        exports.store.touch(guildId, d => { d.gone++; });
        const k = `${m.channelId}:${m.author.id}`, now = Date.now();
        if (s.notice && (last.get(k) ?? 0) < now - 8000) {
            last.set(k, now);
            if (last.size > 500)
                for (const [x, at] of last)
                    if (at < now - 60000)
                        last.delete(x);
            void (0, shared_1.flash)(m.channel, `🖼️ <@${m.author.id}> 님, ${s.text}`, m.author.id);
        }
        return true;
    }, e => e?.code === 10008);
}
const data = new discord_js_1.SlashCommandBuilder().setName('사진채널').setDescription('사진만 올릴 수 있는 채널을 정해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('추가').setDescription('이 채널에는 사진이 있는 글만 남겨요').addChannelOption(o => o.setName('채널').setDescription('사진만 올릴 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('빼기').setDescription('다시 글만 올려도 되게 해요').addChannelOption(o => o.setName('채널').setDescription('뺄 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('올릴 수 있는 것과 안내를 정해요'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i);
        (0, kit_1.needStaff)(a, 'automod');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'photoonly', exports.store);
        const ch = i.options.getChannel('채널', true), s = exports.store.settings(guild.id), rest = s.channels.filter(x => x !== ch.id && guild.channels.cache.has(x));
        if (sub === '빼기') {
            if (!s.channels.includes(ch.id))
                throw new Error('사진 전용 채널이 아니에요.');
            await exports.store.save(guild, { channels: rest, enabled: s.enabled && rest.length > 0 }, a);
            return `<#${ch.id}>에는 이제 글만 올려도 돼요.`;
        }
        await exports.store.save(guild, { channels: [...rest, ch.id], enabled: true }, a);
        return `<#${ch.id}>에는 이제 ${KINDS[s.kind]} 올릴 수 있어요. 사진 없는 글은 바로 지워요.`;
    }),
};
exports.photoonly = {
    id: 'photoonly', store: exports.store, commands: [command], on: { messageCreate: check },
    sections: c => {
        const s = exports.store.settings(c.guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: '정한 채널에서 사진이 없는 글을 바로 지워요. 자랑 채널이나 그림 채널이 이야기로 묻히지 않아요.', commands: ['/사진채널 추가', '/사진채널 설정'], warn: (0, kit_1.missingPerms)(c.guild, 'ManageMessages') },
            { kind: 'stats', items: [{ label: '정한 채널', value: `${s.channels.length}개` }, { label: '지금까지 지운 글', value: `${exports.store.get(c.guild.id).gone.toLocaleString('ko-KR')}개` }] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'photoonly.save' }),
            { kind: 'note', title: '댓글은 어떻게 하나요?', text: '자동 스레드를 같은 채널에 켜면 사진마다 댓글 자리가 생겨요. 스레드 안의 글은 지우지 않아요.' },
        ];
    },
};
