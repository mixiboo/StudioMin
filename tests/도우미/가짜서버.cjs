// 디스코드에 연결하지 않고 기능을 돌려 보는 가짜 서버예요. 검사 파일에서 require해서 써요.
// 역할 권한과 채널 권한은 진짜 discord.js 규칙(PermissionsBitField)으로 계산해요.
const { PermissionsBitField, PermissionFlagsBits: P, ChannelType, Collection } = require('discord.js');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const root = path.resolve(__dirname, '..', '..');

/** 검사마다 따로 쓰는 임시 데이터 폴더. 기능 파일을 부르기 전에 먼저 불러야 해요. config.json과 data/도 이 폴더에 생겨요. */
exports.tempData = name => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
    process.chdir(dir);
    process.env.FEATURES_DIR = dir;
    process.env.PUBLIC_DASHBOARD_URL = 'https://bot.example.com';
    for (const k of ['AUTOMOD', 'PROFANITY', 'RAID', 'REPORTS', 'DASHBOARD_ACCESS', 'MAINTENANCE', 'MOD_ACTIVITY', 'SERVER_STATS', 'FEATURE_USAGE', 'MEMBER_NOTES', 'AUTO_ROLES', 'FORMS', 'LEVELS', 'FUN', 'PLAY', 'PETS', 'TIERS', 'POLLS', 'RECRUITS', 'GIVEAWAYS', 'ANNOUNCEMENTS', 'TEMP_VOICE', 'VERIFY', 'STICKY', 'TTS_SETTINGS', 'TTS_OPTIONS', 'TTS_DICTIONARY', 'WEB_SESSIONS', 'DECOR', 'MTPL', 'UPDATE_NOTICE', 'STATUS', 'LIVE_RANKING', 'AUTO_DELETE', 'MOMO_SETUP', 'TTS_ENGINE']) process.env[`${k}_FILE`] = path.join(dir, k.toLowerCase() + '.json');
    process.on('exit', () => { process.chdir(root); fs.rmSync(dir, { recursive: true, force: true }); });
    return dir;
};
exports.root = root;
exports.load = f => require(path.join(root, 'dist', f));
const DAY = 86400000;
let seq = 1000;

exports.fakeGuild = (id = '900000000000000001', opt = {}) => {
    const log = []; // 디스코드에 시킨 일이 순서대로 쌓여요
    const guild = { id, name: '테스트 서버', ownerId: opt.ownerId ?? '1', features: [], memberCount: 0 };
    const add = (...x) => { log.push(x); };

    // 역할
    const roles = new Collection();
    const role = (rid, name, position, perms = 0n, o = {}) => {
        const r = {
            id: rid, name, position, managed: !!o.managed, guild, hexColor: '#000000', color: 0, permissions: new PermissionsBitField(perms), tags: o.tags,
            get members() { return guild.members.cache.filter(m => m.roles.cache.has(rid)); },
            setPermissions: async p => { if (o.fail) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); r.permissions = new PermissionsBitField(p); add('rolePerms', rid, r.permissions.bitfield); return r; },
            toString: () => `<@&${rid}>`,
        };
        roles.set(rid, r); return r;
    };
    guild.role = role;
    guild.roles = { cache: roles, fetch: async rid => (rid ? roles.get(rid) ?? null : roles), everyone: role(id, '@everyone', 0, P.ViewChannel | P.SendMessages | P.ReadMessageHistory | P.CreatePublicThreads | P.SendMessagesInThreads | P.Connect | P.Speak | P.UseApplicationCommands) };
    role('r-bot', '봇', 50, P.Administrator);

    // 채널 권한: 서버 권한 → @everyone 덮어쓰기 → 역할 덮어쓰기(막기, 허용) → 멤버 덮어쓰기
    const resolve = (ch, who) => {
        const isRole = !!who && roles.get(who.id) === who;
        let bits = isRole ? (roles.get(id).permissions.bitfield | who.permissions.bitfield) : who.permissions.bitfield;
        if (bits & P.Administrator || (!isRole && who.id === guild.ownerId)) return new PermissionsBitField(PermissionsBitField.All);
        const ow = ch.permissionOverwrites?.cache ?? new Collection();
        const use = o => { if (o) bits = (bits & ~o.deny.bitfield) | o.allow.bitfield; };
        use(ow.get(id));
        const mine = isRole ? [who.id] : [...who.roles.cache.keys()].filter(r => r !== id);
        let allow = 0n, deny = 0n; for (const r of mine) { const o = ow.get(r); if (o) { allow |= o.allow.bitfield; deny |= o.deny.bitfield; } }
        bits = (bits & ~deny) | allow;
        if (!isRole) use(ow.get(who.id));
        return new PermissionsBitField(bits);
    };

    // 채널
    const channels = new Collection();
    const channel = (cid, name, o = {}) => {
        const type = o.type ?? ChannelType.GuildText, sent = [], messages = new Collection();
        const c = {
            id: cid, name, type, guild, guildId: id, client: guild.client, parentId: o.parentId ?? null, parent: null, rawPosition: channels.size, position: channels.size, rateLimitPerUser: o.slow ?? 0, sent, topic: null,
            isTextBased: () => [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice].includes(type), isThread: () => false, isVoiceBased: () => type === ChannelType.GuildVoice, isDMBased: () => false,
            toString: () => `<#${cid}>`, permissionsFor: who => who ? resolve(c, typeof who === 'string' ? (roles.get(who) ?? guild.members.cache.get(who)) : who) : null,
            setRateLimitPerUser: async (n, why) => { if (o.fail) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); c.rateLimitPerUser = n; add('slow', cid, n, why); return c; },
            send: async m => {
                if (o.failSend) throw Object.assign(new Error('Missing Access'), { code: 50001 });
                const p = typeof m === 'string' ? { content: m } : m; sent.push(p); add('send', cid, p);
                return c.message({ id: String(++seq), author: guild.members.me.user, member: guild.members.me, content: p.content ?? '', payload: p });
            },
            delete: async why => { channels.delete(cid); add('channelDelete', cid, why); return c; },
            setName: async n => { c.name = n; add('rename', cid, n); return c; },
            bulkDelete: async (list, old) => {
                const ids = (typeof list === 'number' ? [...messages.keys()].slice(-list) : (Array.isArray(list) ? list : [...list.keys()]).map(x => x.id ?? x)).filter(x => messages.has(x) && (!old || Date.now() - messages.get(x).createdTimestamp < 14 * DAY));
                for (const x of ids) messages.delete(x); add('bulkDelete', cid, ids); return new Collection(ids.map(x => [x, {}]));
            },
            messages: {
                cache: messages,
                fetch: async q => {
                    if (typeof q === 'string' || q?.message) { const m = messages.get(q.message ?? q); if (!m) throw Object.assign(new Error('Unknown Message'), { code: 10008 }); return m; }
                    let list = [...messages.values()].sort((a, b) => Number(BigInt(b.id) - BigInt(a.id)));
                    if (q?.before) list = list.filter(m => BigInt(m.id) < BigInt(q.before));
                    if (q?.after) list = list.filter(m => BigInt(m.id) > BigInt(q.after));
                    return new Collection(list.slice(0, q?.limit ?? 50).map(m => [m.id, m]));
                },
                delete: async mid => { mid = mid.id ?? mid; if (!messages.delete(mid)) throw Object.assign(new Error('Unknown Message'), { code: 10008 }); add('delete', cid, mid); },
                edit: async (mid, m) => { add('edit', cid, mid.id ?? mid, m); },
            },
            /** 이 채널에 메시지를 하나 만들어요(봇이 받은 메시지처럼 쓸 수 있어요). */
            message: (m = {}) => {
                const author = m.author ?? m.member?.user, mid = m.id ?? String(++seq);
                const msg = {
                    id: mid, content: '', embeds: [], attachments: new Collection(), stickers: new Collection(), createdTimestamp: Date.now(), editedTimestamp: null, pinned: false, system: false, webhookId: null, type: 0, partial: false, reference: null, reactions: { cache: new Collection() },
                    guild, guildId: id, channel: c, channelId: cid, client: guild.client, components: [], inGuild: () => true, url: `https://discord.com/channels/${id}/${cid}/${mid}`,
                    ...m, author, member: m.member ?? guild.members.cache.get(author?.id) ?? null,
                    mentions: { users: new Collection(), members: new Collection(), roles: new Collection(), everyone: false, repliedUser: null, ...(m.mentions ?? {}) },
                };
                msg.fetch = async () => msg;
                msg.delete = async () => { if (!messages.delete(mid)) throw Object.assign(new Error('Unknown Message'), { code: 10008 }); add('delete', cid, mid); return msg; };
                msg.edit = async p => { add('edit', cid, mid, p); msg.payload = { ...msg.payload, ...(typeof p === 'string' ? { content: p } : p) }; return msg; };
                msg.reply = async p => c.send(typeof p === 'string' ? { content: p, reply: mid } : { ...p, reply: mid });
                msg.react = async e => { add('react', mid, e); };
                messages.set(mid, msg); return msg;
            },
            createInvite: async p => { add('invite', cid, p); return { code: 'inv' + (++seq), url: 'https://discord.gg/inv' + seq }; },
        };
        const ow = new Collection();
        c.permissionOverwrites = {
            cache: ow,
            edit: async (who, p, meta) => {
                if (o.fail) throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
                const k = who.id ?? who, cur = ow.get(k) ?? { id: k, type: roles.has(k) ? 0 : 1, allow: new PermissionsBitField(), deny: new PermissionsBitField() };
                let a = cur.allow.bitfield, d = cur.deny.bitfield;
                for (const [n, v] of Object.entries(p)) { const bit = P[n]; if (bit === undefined) throw new Error('모르는 권한 ' + n); a &= ~bit; d &= ~bit; if (v === true) a |= bit; else if (v === false) d |= bit; }
                const next = { ...cur, allow: new PermissionsBitField(a), deny: new PermissionsBitField(d) };
                next.delete = async () => { ow.delete(k); add('overwriteDelete', cid, k); };
                ow.set(k, next); add('overwrite', cid, k, p, meta?.reason); return c;
            },
            delete: async who => { ow.delete(who.id ?? who); add('overwriteDelete', cid, who.id ?? who); return c; },
            set: async (list, why) => { if (o.fail) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); ow.clear(); for (const x of list) ow.set(x.id, { id: x.id, type: x.type ?? (roles.has(x.id) ? 0 : 1), allow: new PermissionsBitField(x.allow ?? 0n), deny: new PermissionsBitField(x.deny ?? 0n) }); add('overwriteSet', cid, [...ow.keys()], why); return c; },
        };
        for (const [k, a, d] of o.overwrites ?? []) ow.set(k, { id: k, type: roles.has(k) ? 0 : 1, allow: new PermissionsBitField(a), deny: new PermissionsBitField(d) });
        Object.defineProperty(c, 'members', { get: () => guild.members.cache.filter(m => m.voice.channelId === cid) });
        channels.set(cid, c); return c;
    };
    guild.channel = channel;
    guild.channels = {
        cache: channels, fetch: async cid => cid ? channels.get(cid) ?? null : channels,
        create: async o => {
            if (opt.noCreate) throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
            const c = channel(String(++seq).padStart(18, '9'), o.name, { type: o.type, parentId: o.parent?.id ?? o.parent ?? null, overwrites: (o.permissionOverwrites ?? []).map(x => [x.id?.id ?? x.id, x.allow ?? 0n, x.deny ?? 0n]) });
            add('channelCreate', c.id, o.name); return c;
        },
        delete: async c => channels.get(c.id ?? c)?.delete(),
    };

    // 멤버
    const members = new Collection(), users = new Collection(), bans = new Collection();
    const user = (uid, o = {}) => {
        if (users.has(uid)) return users.get(uid);
        const u = { id: uid, bot: !!o.bot, username: o.username ?? 'user' + uid, globalName: o.globalName ?? null, tag: o.username ?? 'user' + uid, createdTimestamp: Date.now() - (o.age ?? 999) * DAY, dms: [], displayAvatarURL: () => 'https://cdn.discordapp.com/a.png', toString: () => `<@${uid}>`, get client() { return guild.client; }, get displayName() { return u.globalName ?? u.username; } };
        u.send = async m => { if (o.noDm) throw Object.assign(new Error('Cannot send messages to this user'), { code: 50007 }); u.dms.push(typeof m === 'string' ? { content: m } : m); return { id: String(++seq) }; };
        users.set(uid, u); return u;
    };
    const member = (uid, o = {}) => {
        const u = user(uid, o), mine = new Collection([[id, roles.get(id)], ...(o.roles ?? []).map(r => [r, roles.get(r)])]);
        const m = {
            id: uid, guild, user: u, nickname: o.nick ?? null, joinedTimestamp: Date.now() - (o.days ?? 100) * DAY, communicationDisabledUntilTimestamp: null, premiumSince: o.boost ?? null, premiumSinceTimestamp: o.boost ? +o.boost : null, pending: false, partial: false,
            get displayName() { return m.nickname ?? u.globalName ?? u.username; },
            get permissions() { if (uid === guild.ownerId) return new PermissionsBitField(PermissionsBitField.All); let b = 0n; for (const r of mine.values()) b |= r.permissions.bitfield; return new PermissionsBitField(b & P.Administrator ? PermissionsBitField.All : b); },
            displayAvatarURL: () => 'https://cdn.discordapp.com/a.png', toString: () => `<@${uid}>`,
            isCommunicationDisabled: () => !!m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now(),
            send: x => u.send(x), voice: { channelId: null, channel: null, setChannel: async c => { m.voice.channelId = c?.id ?? c; m.voice.channel = channels.get(c?.id ?? c) ?? null; add('move', uid, m.voice.channelId); } },
        };
        const manageable = () => uid !== guild.ownerId && uid !== guild.members.me?.id && m.roles.highest.position < (guild.members.me?.roles.highest.position ?? 0) && !o.locked;
        for (const k of ['manageable', 'kickable', 'bannable']) Object.defineProperty(m, k, { get: manageable });
        Object.defineProperty(m, 'moderatable', { get: () => manageable() && !m.permissions.has(P.Administrator) });
        const guard = () => { if (!manageable()) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); };
        m.roles = {
            cache: mine, get highest() { return [...mine.values()].sort((a, b) => b.position - a.position)[0]; },
            add: async (r, why) => { if (o.failRole) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); for (const x of [r].flat()) { const k = x.id ?? x; mine.set(k, roles.get(k)); add('roleAdd', uid, k, why); } return m; },
            remove: async (r, why) => { if (o.failRole) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); for (const x of [r].flat()) { const k = x.id ?? x; mine.delete(k); add('roleRemove', uid, k, why); } return m; },
        };
        m.timeout = async (ms, why) => { guard(); m.communicationDisabledUntilTimestamp = ms ? Date.now() + ms : null; add('timeout', uid, ms, why); return m; };
        m.kick = async why => { guard(); members.delete(uid); guild.memberCount = members.size; add('kick', uid, why); return m; };
        m.ban = async x => { guard(); members.delete(uid); bans.set(uid, { user: u, reason: x?.reason, guild }); guild.memberCount = members.size; add('ban', uid, x); return m; };
        m.setNickname = async (n, why) => { guard(); m.nickname = n; add('nick', uid, n, why); return m; };
        members.set(uid, m); guild.memberCount = members.size; return m;
    };
    guild.member = member; guild.user = user;
    guild.members = {
        cache: members, me: null, fetchMe: async () => guild.members.me,
        fetch: async q => {
            if (q === undefined || (typeof q === 'object' && !q.user)) return members;
            if (typeof q === 'object' && Array.isArray(q.user)) return members.filter(m => q.user.includes(m.id));
            const m = members.get(typeof q === 'object' ? q.user : q); if (!m) throw Object.assign(new Error('Unknown Member'), { code: 10007 }); return m;
        },
        search: async ({ query }) => members.filter(m => m.displayName.includes(query) || m.user.username.includes(query)),
        ban: async (u, x) => { const uid = u.id ?? u; bans.set(uid, { user: user(uid), reason: x?.reason, guild }); members.delete(uid); add('ban', uid, x); return uid; },
        unban: async (u, why) => { const uid = u.id ?? u; if (!bans.delete(uid)) throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); add('unban', uid, why); return user(uid); },
    };
    guild.bans = {
        cache: bans,
        fetch: async q => { const k = q?.user ?? q; if (!k || typeof k === 'object') return bans; const b = bans.get(k); if (!b) throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); return b; },
        create: (u, x) => guild.members.ban(u, x), remove: (u, why) => guild.members.unban(u, why),
    };
    guild.client = { user: null, users: { cache: users, fetch: async uid => { if (!/^\d+$/.test(uid) && !users.has(uid)) throw Object.assign(new Error('Unknown User'), { code: 10013 }); return user(uid); } }, guilds: { cache: new Map([[id, guild]]) }, channels: { cache: channels, fetch: async cid => channels.get(cid) ?? null }, isReady: () => true };
    guild.iconURL = () => null; guild.fetchOwner = async () => members.get(guild.ownerId) ?? null;
    guild.fetchAuditLogs = async () => ({ entries: new Collection() });
    guild.members.me = member('2', { bot: true, username: '만준봇', roles: ['r-bot'] });
    guild.client.user = guild.members.me.user;
    member(guild.ownerId, { username: 'owner', globalName: '서버주인' });
    channel('c-chat', '일반'); channel('c-game', '게임');
    return Object.assign({ guild, log, client: guild.client, of: k => log.filter(x => x[0] === k), clear: () => { log.length = 0; } }, {});
};

/** 가짜 버튼·명령어 상호작용. out에 답장이 순서대로 쌓여요. */
exports.fakeInteraction = (guild, member, o = {}) => {
    const out = [];
    const put = k => async p => { out.push([k, typeof p === 'string' ? { content: p } : p]); return { id: String(++seq) }; };
    const i = {
        guild, guildId: guild.id, member, user: member.user, client: guild.client, memberPermissions: member.permissions, channel: guild.channels.cache.first(), channelId: guild.channels.cache.first()?.id, deferred: false, replied: false, out,
        inCachedGuild: () => true, inGuild: () => true, isRepliable: () => true, isAutocomplete: () => false, isButton: () => false, isModalSubmit: () => false, isContextMenuCommand: () => false, isChatInputCommand: () => false, isAnySelectMenu: () => false, isStringSelectMenu: () => false, isMessageContextMenuCommand: () => false, isUserContextMenuCommand: () => false,
        deferReply: async p => { i.deferred = true; out.push(['defer', p ?? {}]); }, deferUpdate: async () => { i.deferred = true; out.push(['deferUpdate', {}]); },
        reply: async p => { i.replied = true; return put('reply')(p); }, update: async p => { i.replied = true; return put('update')(p); },
        editReply: put('edit'), followUp: put('followUp'), deleteReply: async () => { out.push(['deleteReply', {}]); }, showModal: async m => { i.replied = true; out.push(['modal', m.toJSON?.() ?? m]); }, respond: async l => { out.push(['respond', l]); }, fetchReply: async () => ({ id: String(++seq) }),
        ...o,
    };
    if (o.options) {
        const v = o.options;
        i.options = {
            getSubcommand: () => v._sub ?? null, getSubcommandGroup: () => v._group ?? null, getFocused: full => full ? { name: v._focus, value: v[v._focus] ?? '' } : v[v._focus] ?? '',
            ...Object.fromEntries(['String', 'Integer', 'Number', 'Boolean', 'User', 'Member', 'Role', 'Channel', 'Attachment'].map(t => ['get' + t, (n, must) => { if (must && v[n] === undefined) throw new Error('빠진 옵션 ' + n); return v[n] ?? null; }])),
            get: n => v[n] === undefined ? null : { name: n, value: v[n] },
        };
    }
    i.last = () => out.at(-1)?.[1];
    return i;
};
/** 답장 하나에 들어 있는 글(내용, 임베드, 버튼 이름)을 한 줄로 이어 붙여요. */
exports.textOf = p => {
    if (!p) return '';
    const e = (p.embeds ?? []).map(x => x.toJSON?.() ?? x), rows = (p.components ?? []).map(x => x.toJSON?.() ?? x);
    return [p.content, ...e.flatMap(x => [x.title, x.description, ...(x.fields ?? []).flatMap(f => [f.name, f.value]), x.footer?.text]), ...rows.flatMap(r => (r.components ?? []).map(c => c.label ?? c.placeholder))].filter(Boolean).join('\n');
};
exports.P = P; exports.DAY = DAY; exports.ChannelType = ChannelType; exports.Collection = Collection;
