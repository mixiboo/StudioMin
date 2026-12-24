"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pick = exports.store = void 0;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const phish_1 = require("../safety/phish");
const shared_1 = require("../safety/shared");
const KINDS = { any: '무엇이든', link: '링크가 있는 글', file: '사진·파일', invite: '디스코드 초대 주소', mention: '멘션이 있는 글', bot: '봇이 쓴 글' };
const files = (m) => m.attachments.size > 0 || !!m.messageSnapshots?.some?.((x) => x.attachments?.size > 0);
const TEST = {
    any: () => true, link: m => /https?:\/\/\S/i.test((0, phish_1.contentOf)(m)), file: files, invite: m => /(discord\.gg|discord(app)?\.com\/invite)\/\S/i.test((0, phish_1.contentOf)(m)),
    mention: m => /<@[!&]?\d+>|@everyone|@here/.test((0, phish_1.contentOf)(m)), bot: m => m.author.bot || !!m.webhookId,
};
const FILTER = {
    channelId: kit_1.F.channel('채널', { must: true }), userId: kit_1.F.member('누가 쓴 글', { byId: true, hint: '비우면 모두 살펴봐요' }), kind: kit_1.F.select('any', KINDS, '종류'),
    word: kit_1.F.text('', 50, '들어간 단어', { ph: '이 단어가 있는 글만' }), scan: kit_1.F.int(200, 10, 1000, '최근 몇 개를 살펴볼까요?', { unit: '개' }),
};
exports.store = (0, kit_1.featureStore)('pick', {}, () => ({ log: [] }));
const found = new Map(), KEEP = 600000, OLD = 14 * 86400000 - 60000;
async function find(g, f, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), c = guild.channels.cache.get(f.channelId);
    if (!c?.isTextBased?.())
        throw new Error('채팅을 쓸 수 있는 채널을 골라주세요.');
    (0, opsShared_1.needPermIn)(actor, c, discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리', ['automod']);
    if (!f.userId && f.kind === 'any' && !f.word)
        throw new Error('사람, 종류, 단어 가운데 하나는 골라 주세요. 가리지 않고 지우려면 /메시지삭제를 써 주세요.');
    const word = f.word.toLowerCase(), limit = Date.now() - OLD, ids = [], sample = [];
    let before, seen = 0, old = false, pinned = 0;
    while (seen < f.scan && !old) {
        const want = Math.min(100, f.scan - seen), page = await c.messages.fetch({ limit: want, ...(before ? { before } : {}) });
        for (const m of page.values()) {
            if (m.createdTimestamp < limit) {
                old = true;
                break;
            }
            seen++;
            before = m.id;
            if ((f.userId && m.author.id !== f.userId) || !TEST[f.kind](m) || (word && !(0, phish_1.contentOf)(m).toLowerCase().includes(word)))
                continue;
            if (m.pinned) {
                pinned++;
                continue;
            }
            ids.push(m.id);
            if (sample.length < 5)
                sample.push(`• ${m.member?.displayName ?? m.author.username}: ${(0, shared_1.unlink)((0, phish_1.contentOf)(m)).replace(/\s+/g, ' ').slice(0, 60) || (files(m) ? '(사진·파일)' : '(내용 없음)')}`);
        }
        if (page.size < want)
            break;
    }
    const what = [f.userId && `${(0, kit_1.nameOf)(guild, f.userId)} 님`, f.kind !== 'any' && KINDS[f.kind], f.word && `'${f.word}'`].filter(Boolean).join(' · '), key = Math.random().toString(36).slice(2, 12), now = Date.now();
    for (const [k, v] of found)
        if (v.at < now - KEEP)
            found.delete(k);
    if (ids.length)
        found.set(key, { guildId: guild.id, userId: actor.id, channelId: c.id, ids, what, at: now });
    const text = [`#${c.name}에서 최근 ${seen}개를 살펴봤어요. (${what})`, sample.length ? sample.join('\n') + (ids.length > sample.length ? `\n… 그리고 ${ids.length - sample.length}개 더` : '') : '맞는 메시지가 없어요.', [old && '14일이 지난 메시지는 디스코드 규칙 때문에 한꺼번에 지울 수 없어서 뺐어요.', pinned && `고정한 메시지 ${pinned}개는 남겨 둬요.`].filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
    return { key, count: ids.length, text };
}
async function remove(g, key, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), f = found.get(String(key ?? ''));
    if (!f || f.guildId !== guild.id || f.userId !== actor.id || f.at < Date.now() - KEEP)
        throw new Error('찾은 결과가 없어졌어요. 다시 찾아 주세요.');
    const c = guild.channels.cache.get(f.channelId);
    if (!c)
        throw new Error('채널이 지워졌어요.');
    (0, opsShared_1.needPermIn)(actor, c, discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리', ['automod']);
    found.delete(String(key));
    let count = 0, stop;
    try {
        for (let k = 0; k < f.ids.length; k += 100)
            count += (await c.bulkDelete(f.ids.slice(k, k + 100), true)).size;
    }
    catch (e) {
        if (!count)
            throw e;
        stop = e;
    }
    exports.store.update(guild.id, d => { d.log = [{ at: Date.now(), by: actor.id, channelId: c.id, count, what: f.what }, ...d.log].slice(0, 30); });
    void (0, opsShared_1.logOps)(guild, 'opsSanction', '🧹 골라 지우기', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }, { name: '내용', value: `${f.what} · ${count}개` }]);
    return `메시지 ${count}개를 지웠어요.${stop ? ` 나머지 ${f.ids.length - count}개는 지우지 못했어요. ${(0, kit_1.friendly)(stop)}` : ''}`;
}
const TALK = [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement, discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice, discord_js_1.ChannelType.PublicThread, discord_js_1.ChannelType.PrivateThread, discord_js_1.ChannelType.AnnouncementThread];
const command = {
    data: new discord_js_1.SlashCommandBuilder().setName('골라지우기').setDescription('사람, 링크, 사진, 단어를 골라서 맞는 메시지만 지워요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageMessages)
        .addUserOption(o => o.setName('유저').setDescription('이 사람이 쓴 글만(나간 사람은 ID)'))
        .addStringOption(o => o.setName('종류').setDescription('이런 글만').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value }))))
        .addStringOption(o => o.setName('단어').setDescription('이 단어가 들어간 글만').setMaxLength(50))
        .addIntegerOption(o => o.setName('개수').setDescription('최근 몇 개를 살펴볼까요? 비우면 200개').setMinValue(10).setMaxValue(1000))
        .addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...TALK)),
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const f = { channelId: i.options.getChannel('채널')?.id ?? i.channelId, userId: i.options.getUser('유저')?.id ?? '', kind: (i.options.getString('종류') ?? 'any'), word: (i.options.getString('단어') ?? '').trim(), scan: i.options.getInteger('개수') ?? 200 };
        const r = await find(i.guild, f, (0, kit_1.actorOf)(i));
        return { embeds: [(0, kit_1.card)(r.count ? 'warn' : 'info', r.count ? `🧹 ${r.count}개를 찾았어요` : '🧹 찾은 메시지가 없어요', r.text)], components: (0, dashboardLink_1.withDashboard)(r.count ? [(0, kit_1.row)((0, kit_1.btn)(`pick:go:${r.key}`, `${r.count}개 지우기`, 'red'), (0, kit_1.btn)(`pick:no:${r.key}`, '그만두기'))] : [], 'sanctions', i.guildId) };
    }),
};
exports.pick = {
    id: 'pick', store: exports.store, commands: [command],
    interact: (i, [what, key]) => (0, kit_1.answer)(i, async () => {
        if (what !== 'go') {
            found.delete(key);
            return { content: '그대로 두었어요.', embeds: [], components: [] };
        }
        return { content: `🧹 ${await remove(i.guild, key, (0, kit_1.actorOf)(i))}`, embeds: [], components: [] };
    }, { update: true }),
    actions: {
        find: async (c) => {
            const a = (0, kit_1.actorOf)(c), r = await find(c.guild, (0, kit_1.readFields)(FILTER, c.b, c.guild, a, true), a);
            return { title: r.count ? `${r.count}개를 찾았어요` : '찾은 메시지가 없어요', show: [{ kind: 'note', tone: r.count ? 'warn' : undefined, text: r.text, buttons: r.count ? [{ label: `${r.count}개 지우기`, action: 'pick.run', data: { key: r.key }, tone: 'danger', ok: '지웠어요' }] : [] }] };
        },
        run: async (c) => ({ notes: [await remove(c.guild, c.b.key, (0, kit_1.actorOf)(c))] }),
    },
    sections: async (c) => {
        const { log } = exports.store.get(c.guild.id);
        await (0, kit_1.loadPeople)(c.guild, log.map(x => x.by));
        return [
            { kind: 'intro', text: '사람, 종류, 단어에 모두 맞는 메시지만 골라서 지워요. 먼저 몇 개인지 보여 주고, 확인하면 지워요. 고정한 메시지는 지우지 않아요.', commands: ['/골라지우기'], warn: (0, kit_1.missingPerms)(c.guild, 'ManageMessages') },
            { kind: 'form', title: '지울 메시지 찾기', fields: (0, kit_1.fieldViews)(FILTER, (0, kit_1.defaults)(FILTER), c.guild), action: 'pick.find', button: '찾아보기', note: '찾기만 하고 바로 지우지는 않아요. 14일이 지난 메시지는 디스코드 규칙 때문에 한꺼번에 지울 수 없어요.' },
            { kind: 'table', title: '최근에 지운 기록', head: ['언제', '채널', '고른 것', '개수', '처리한 사람'], rows: log.map(x => [(0, kit_1.kstText)(x.at), '#' + (c.guild.channels.cache.get(x.channelId)?.name ?? '지워진 채널'), x.what, `${x.count}개`, (0, kit_1.nameOf)(c.guild, x.by)]), empty: '아직 없어요.' },
        ];
    },
};
