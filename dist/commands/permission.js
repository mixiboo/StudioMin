"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handlePermissionInteraction = handlePermissionInteraction;
const discord_js_1 = require("discord.js");
const dashboardAccess_1 = require("../services/dashboardAccess");
const commandCatalog_1 = require("../services/commandCatalog");
const joinRoles_1 = require("../services/joinRoles");
const permAdmin_1 = require("../services/permAdmin");
const permCategories_1 = require("../services/permCategories");
const dashboardLink_1 = require("../utils/dashboardLink");
const CAT_CHOICES = permCategories_1.PERM_CATEGORIES.map(c => ({ name: `${c.emoji} ${c.label}`, value: c.id }));
const TIERS = [{ name: '기본', value: 'default' }, { name: '매니저부터', value: 'manager' }, { name: '어드민만', value: 'admin' }];
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('권한')
    .setDescription('기능 묶음마다 어떤 역할이나 멤버에게 맡길지 정해요. (어드민)')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('현황').setDescription('지금 누구에게 무엇을 맡겼는지 한눈에 봐요.'))
    .addSubcommand(s => s.setName('역할').setDescription('역할 하나에 맡길 기능을 골라요.')
    .addRoleOption(o => o.setName('역할').setDescription('기능을 맡길 역할').setRequired(true))
    .addStringOption(o => o.setName('담당').setDescription('자주 쓰는 담당을 한 번에 맡겨요 (선택)').addChoices(...permCategories_1.PERM_PRESETS.map(p => ({ name: `${p.emoji} ${p.label}: ${p.desc}`, value: p.id })))))
    .addSubcommand(s => s.setName('기능').setDescription('기능 하나를 누가 관리할지 정해요.')
    .addStringOption(o => o.setName('기능').setDescription('기능 묶음').setRequired(true).addChoices(...CAT_CHOICES))
    .addStringOption(o => o.setName('등급').setDescription('이 등급부터는 맡기지 않아도 관리할 수 있어요').addChoices(...TIERS.slice(1))))
    .addSubcommand(s => s.setName('명령어').setDescription('명령어 하나만 따로 정해요.')
    .addStringOption(o => o.setName('명령어').setDescription('명령어 이름').setRequired(true).setAutocomplete(true))
    .addStringOption(o => o.setName('등급').setDescription('누가 쓸 수 있는지').addChoices(...TIERS)))
    .addSubcommand(s => s.setName('멤버확인').setDescription('이 멤버가 무엇을 할 수 있는지, 왜 그런지 봐요.')
    .addUserOption(o => o.setName('유저').setDescription('확인할 멤버').setRequired(true)))
    .addSubcommand(s => s.setName('입장').setDescription('서버에 들어올 때 줄 역할과 권한을 정해요.')
    .addIntegerOption(o => o.setName('몇분뒤').setDescription('들어오고 몇 분 뒤에 줄지 (선택)').setMinValue(1).setMaxValue(joinRoles_1.DELAY_MAX)))
    .addSubcommand(s => s.setName('되돌리기').setDescription('가장 최근에 바꾼 권한을 되돌려요.'));
const COLOR = 0x8FB7EA;
const DENY = '권한 관리는 어드민(서버 주인·관리자 권한)만 할 수 있어요.';
const row = (...c) => new discord_js_1.ActionRowBuilder().addComponents(...c);
const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const live = (guild, ids) => ids.filter(r => guild.roles.cache.has(r));
const mentions = (roles, users = []) => [...roles.map(r => `<@&${r}>`), ...users.map(u => `<@${u}>`)].join(' ');
const note = (guild) => (0, dashboardAccess_1.guildAccess)(guild.id).showOpened ? '맡긴 명령어는 디스코드 목록에 1분 안에 보여요. 맡지 않은 사람은 눌러도 쓸 수 없어요.' : '맡긴 명령어를 디스코드 목록에 보이지 않게 해 뒀어요. 대시보드에서 바꿀 수 있어요.';
function overview(guild) {
    const a = (0, dashboardAccess_1.guildAccess)(guild.id), lines = permCategories_1.PERM_CATEGORIES.map(c => {
        const r = a.categories[c.id], who = mentions(live(guild, r?.roles ?? []), r?.users);
        return { bot: c.bot, set: !!who || !!r?.min, text: `${c.emoji} **${c.label}** · ${(0, dashboardAccess_1.minLevel)(guild.id, c.id) === 'admin' ? '어드민만' : '매니저부터'}${who ? ` + ${who}` : ''}` };
    });
    const set = lines.filter(l => l.set), cmds = [...new Set([...Object.keys(a.commands), ...Object.keys(a.commandRoles)])];
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🔐 권한 현황')
        .setDescription(set.length ? cut(set.map(l => l.text).join('\n'), 4000) : '아직 따로 맡긴 기능이 없어요. 지금은 매니저부터 모든 기능을 관리하고, 서버 백업만 어드민이 관리해요.\n`/권한 역할`로 역할에 기능을 맡겨 보세요.')
        .addFields({ name: '매니저 역할', value: mentions(live(guild, a.managerRoleIds)) || "없어요 (디스코드 '서버 관리' 권한이 있으면 매니저예요)" });
    if (cmds.length)
        e.addFields({ name: '따로 정한 명령어', value: cut(cmds.map(n => `\`/${n}\` ${a.commands[n] ? TIERS.find(t => t.value === a.commands[n]).name : ''} ${mentions(live(guild, a.commandRoles[n] ?? []))}`.trim()).join('\n'), 1000) });
    const last = (0, dashboardAccess_1.accessHistory)(guild.id).find(h => !h.undone);
    if (last)
        e.addFields({ name: '최근 변경', value: cut(`<t:${Math.floor(last.at / 1000)}:R> <@${last.by}>\n${last.lines.slice(0, 4).join('\n')}`, 1000) });
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)(last ? [row(new discord_js_1.ButtonBuilder().setCustomId('perm:undo').setLabel('최근 변경 되돌리기').setStyle(discord_js_1.ButtonStyle.Secondary).setEmoji('↩️'))] : [], 'permissions', guild.id, '권한 관리 화면') };
}
function rolePanel(guild, roleId, done = '') {
    const r = guild.roles.cache.get(roleId);
    if (!r)
        throw new Error('역할을 찾지 못했어요.');
    const cats = (0, permAdmin_1.roleCategories)(guild.id, roleId), manager = (0, dashboardAccess_1.guildAccess)(guild.id).managerRoleIds.includes(roleId);
    const own = r.permissions.has(discord_js_1.PermissionFlagsBits.Administrator) ? "\nℹ️ 디스코드 '관리자' 권한이 있는 역할이라 이미 모든 기능을 쓸 수 있어요." : r.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild) ? "\nℹ️ 디스코드 '서버 관리' 권한이 있어서 이미 매니저예요." : '';
    const risky = cats.map(c => (0, permCategories_1.permCategory)(c)).filter(c => c.caution);
    const e = new discord_js_1.EmbedBuilder().setColor(r.color || COLOR).setTitle(`🔐 ${cut(r.name, 80)} 역할에 맡긴 기능`)
        .setDescription(cut([
        ...(done ? [`✅ ${done}`, ''] : []),
        cats.length ? cats.map(c => { const x = (0, permCategories_1.permCategory)(c); return `${x.emoji} ${x.label}`; }).join('\n') : '아직 맡긴 기능이 없어요. 아래에서 골라 주세요.',
        ...(own ? [own] : []), ...(risky.length ? ['', ...risky.map(c => `⚠️ ${c.label}: ${c.caution}`)] : []),
    ].join('\n'), 4000))
        .setFooter({ text: note(guild) });
    return {
        embeds: [e],
        components: (0, dashboardLink_1.withDashboard)([
            row(new discord_js_1.StringSelectMenuBuilder().setCustomId(`perm:role:${roleId}`).setPlaceholder('맡길 기능을 모두 골라 주세요').setMinValues(0).setMaxValues(permCategories_1.PERM_CATEGORIES.length)
                .addOptions(permCategories_1.PERM_CATEGORIES.map(c => ({ label: c.label, value: c.id, description: cut(c.desc, 100), emoji: { name: c.emoji }, default: cats.includes(c.id) })))),
            row(new discord_js_1.StringSelectMenuBuilder().setCustomId(`perm:preset:${roleId}`).setPlaceholder('담당으로 한 번에 맡기기')
                .addOptions(permCategories_1.PERM_PRESETS.map(p => ({ label: p.label, value: p.id, description: cut(p.desc, 100), emoji: { name: p.emoji } })))),
            row(new discord_js_1.ButtonBuilder().setCustomId(`perm:mgr:${roleId}`).setLabel(manager ? '매니저에서 빼기' : '매니저로 지정').setStyle(manager ? discord_js_1.ButtonStyle.Secondary : discord_js_1.ButtonStyle.Primary), new discord_js_1.ButtonBuilder().setCustomId(`perm:off:${roleId}`).setLabel('모두 끄기').setStyle(discord_js_1.ButtonStyle.Danger).setDisabled(!cats.length)),
        ], 'permissions', guild.id, '권한 관리 화면'),
    };
}
function catPanel(guild, id, done = '') {
    const c = (0, permCategories_1.permCategory)(id);
    if (!c)
        throw new Error('그런 기능 묶음이 없어요.');
    const r = (0, dashboardAccess_1.guildAccess)(guild.id).categories[id], roles = live(guild, r?.roles ?? []), users = r?.users ?? [], min = (0, dashboardAccess_1.minLevel)(guild.id, id);
    const names = (0, commandCatalog_1.commandCatalog)().filter(x => x.category === id && x.defaultPerm).map(x => `\`/${x.name}\``);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${c.emoji} ${c.label}`).setDescription([
        ...(done ? [`✅ ${done}`, ''] : []), c.desc, '',
        `**등급** ${min === 'admin' ? '어드민만' : '매니저부터'}`, `**맡은 역할과 멤버** ${mentions(roles, users) || '없어요'}`,
        ...(names.length ? [`**함께 열리는 관리 명령어** ${names.join(' ')}`] : []), ...(c.caution ? ['', `⚠️ ${c.caution}`] : []),
    ].join('\n')).setFooter({ text: note(guild) });
    return {
        embeds: [e],
        components: (0, dashboardLink_1.withDashboard)([
            row(new discord_js_1.RoleSelectMenuBuilder().setCustomId(`perm:cat:${id}:roles`).setPlaceholder('맡길 역할').setMinValues(0).setMaxValues(25).setDefaultRoles(roles)),
            row(new discord_js_1.UserSelectMenuBuilder().setCustomId(`perm:cat:${id}:users`).setPlaceholder('직접 맡길 멤버').setMinValues(0).setMaxValues(25).setDefaultUsers(users)),
            row(new discord_js_1.ButtonBuilder().setCustomId(`perm:cat:${id}:manager`).setLabel('매니저부터').setStyle(min === 'manager' ? discord_js_1.ButtonStyle.Primary : discord_js_1.ButtonStyle.Secondary).setDisabled(min === 'manager'), new discord_js_1.ButtonBuilder().setCustomId(`perm:cat:${id}:admin`).setLabel('어드민만').setStyle(min === 'admin' ? discord_js_1.ButtonStyle.Primary : discord_js_1.ButtonStyle.Secondary).setDisabled(min === 'admin')),
        ], 'permissions', guild.id, '권한 관리 화면'),
    };
}
function cmdPanel(guild, name, done = '') {
    const c = (0, commandCatalog_1.commandInfo)(name);
    if (!c || name === '권한')
        throw new Error('명령어를 목록에서 골라 주세요.');
    const a = (0, dashboardAccess_1.guildAccess)(guild.id), tier = a.commands[name] ?? 'default', roles = live(guild, a.commandRoles[name] ?? []), cat = c.category ? (0, permCategories_1.permCategory)(c.category) : undefined;
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`/${name}`).setDescription([
        ...(done ? [`✅ ${done}`, ''] : []), c.description, '',
        `**원래** ${c.defaultPerm ? `디스코드 '${(0, permAdmin_1.permText)(c.defaultPerm)}' 권한이 있는 사람` : '누구나'}`,
        ...(cat ? [`**기능 묶음** ${cat.emoji} ${cat.label}`] : []),
        `**등급** ${TIERS.find(t => t.value === tier).name}`, `**따로 정한 역할** ${mentions(roles) || '없어요'}`, '',
        c.defaultPerm ? '역할을 고르면 그 역할도 이 명령어를 쓸 수 있어요.' : '역할을 고르면 그 역할과 매니저만 이 명령어를 쓸 수 있어요.',
    ].join('\n')).setFooter({ text: note(guild) });
    return {
        embeds: [e],
        components: (0, dashboardLink_1.withDashboard)([
            row(new discord_js_1.RoleSelectMenuBuilder().setCustomId(`perm:cmd:${name}:roles`).setPlaceholder('이 명령어를 쓸 역할').setMinValues(0).setMaxValues(25).setDefaultRoles(roles)),
            row(...TIERS.map(t => new discord_js_1.ButtonBuilder().setCustomId(`perm:cmd:${name}:${t.value}`).setLabel(t.name).setStyle(tier === t.value ? discord_js_1.ButtonStyle.Primary : discord_js_1.ButtonStyle.Secondary).setDisabled(tier === t.value))),
        ], 'permissions', guild.id, '권한 관리 화면'),
    };
}
const JOIN_NOTE = { rules: '디스코드 커뮤니티 설정의 규칙 확인이 꺼져 있어서 지금은 들어오면 바로 줘요.', verify: '입장 인증이 꺼져 있어서 지금은 들어오면 바로 줘요.' };
async function joinPanel(guild, done = '') {
    const s = await (0, joinRoles_1.joinState)(guild), roles = live(guild, s.roles), first = roles[0], perms = first ? s.rolePerms[first] ?? [] : [];
    const off = s.when === 'rules' && !s.rulesOn || s.when === 'verify' && !s.verifyOn, bad = [...new Set([...roles, ...live(guild, s.botRoles)])].map(r => s.blocked[r]).filter(Boolean);
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('🚪 들어올 때 줄 권한').setDescription(cut([
        ...(done ? [`✅ ${done}`, ''] : []),
        `**새 멤버에게 줄 역할** ${mentions(roles) || '없어요'}`, `**주는 때** ${s.when === 'delay' ? `들어오고 ${s.delayMinutes}분 뒤` : joinRoles_1.JOIN_WHEN[s.when]}`, `**봇에게 줄 역할** ${mentions(live(guild, s.botRoles)) || '없어요'}`,
        ...(first ? ['', `**<@&${first}> 역할로 할 수 있는 일**`, joinRoles_1.JOIN_PERMS.filter(p => perms.includes(p.id) || s.everyone.includes(p.id)).map(p => p.label).join(', ') || '아직 없어요'] : []),
        ...(off ? ['', `ℹ️ ${JOIN_NOTE[s.when]}`] : []), ...bad.map(b => `⚠️ ${b}`),
    ].join('\n'), 4000)).setFooter({ text: '모두(@everyone)에게 열려 있는 권한은 역할에서 꺼도 그대로 쓸 수 있어요.' });
    return {
        embeds: [e], content: '',
        components: (0, dashboardLink_1.withDashboard)([
            row(new discord_js_1.RoleSelectMenuBuilder().setCustomId('perm:join:roles').setPlaceholder('새 멤버에게 줄 역할').setMinValues(0).setMaxValues(joinRoles_1.JOIN_MAX).setDefaultRoles(roles.slice(0, joinRoles_1.JOIN_MAX))),
            row(new discord_js_1.StringSelectMenuBuilder().setCustomId('perm:join:when').setPlaceholder('언제 줄까요?').addOptions(Object.entries(joinRoles_1.JOIN_WHEN).map(([value, label]) => ({ label: value === 'delay' ? `들어오고 ${s.delayMinutes}분 뒤` : label, value, default: value === s.when })))),
            ...(first ? [row(new discord_js_1.StringSelectMenuBuilder().setCustomId(`perm:join:perms:${first}`).setPlaceholder('첫 번째 역할로 할 수 있는 일').setMinValues(0).setMaxValues(joinRoles_1.JOIN_PERMS.length)
                    .addOptions(joinRoles_1.JOIN_PERMS.map(p => ({ label: p.label, value: p.id, description: p.desc, default: perms.includes(p.id) }))))] : []),
            row(new discord_js_1.RoleSelectMenuBuilder().setCustomId('perm:join:bots').setPlaceholder('봇에게 줄 역할').setMinValues(0).setMaxValues(joinRoles_1.JOIN_MAX).setDefaultRoles(live(guild, s.botRoles).slice(0, joinRoles_1.JOIN_MAX))),
        ], 'permissions', guild.id, '권한 관리 화면'),
    };
}
const LEVEL_TEXT = { admin: '👑 어드민', manager: '🧰 매니저', user: '👤 유저' };
function memberPanel(m) {
    const x = (0, permAdmin_1.explainMember)(m), can = x.cats.filter(c => c.can), extra = x.cats.flatMap(c => c.can ? [] : c.commands.filter(y => y.ok).map(y => `\`/${y.name}\``));
    const e = new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`${cut(x.name, 80)} 님이 할 수 있는 일`).setThumbnail(x.avatar)
        .setDescription(cut([`**${LEVEL_TEXT[x.level]}** · ${x.levelWhy}`, '',
        x.level === 'admin' ? '모든 기능을 관리할 수 있어요.' : can.length ? can.map(c => { const d = (0, permCategories_1.permCategory)(c.id); return `${d.emoji} ${d.label} · ${c.why}`; }).join('\n') : '관리할 수 있는 기능이 없어요. 내 TTS 설정처럼 누구나 쓰는 기능만 써요.',
        ...(extra.length ? ['', `**디스코드 권한으로 쓸 수 있는 명령어** ${extra.join(' ')}`] : [])].join('\n'), 4000));
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)([], 'permissions', m.guild.id, '권한 관리 화면') };
}
const doneText = (lines) => lines.length ? cut(lines.slice(0, 3).join('\n') + (lines.length > 3 ? `\n외 ${lines.length - 3}개` : ''), 600) : '바뀐 내용이 없어요.';
async function execute(i) {
    if (!i.inCachedGuild())
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    if ((0, dashboardAccess_1.memberLevel)(i.member) !== 'admin')
        return i.reply({ content: DENY, ephemeral: true });
    await i.deferReply({ ephemeral: true });
    const g = i.guild, set = (p) => doneText((0, permAdmin_1.changeAccess)(g, p, i.user.id, 'discord'));
    try {
        const sub = i.options.getSubcommand();
        if (sub === '현황')
            return await i.editReply(overview(g));
        if (sub === '입장') {
            const n = i.options.getInteger('몇분뒤');
            if (n)
                await (0, joinRoles_1.saveJoin)(g, { when: 'delay', delayMinutes: n }, { id: i.user.id, member: i.member });
            return await i.editReply(await joinPanel(g, n ? `들어오고 ${n}분 뒤에 줄게요.` : ''));
        }
        if (sub === '멤버확인') {
            const m = i.options.getMember('유저');
            if (!m)
                throw new Error('서버에서 그 멤버를 찾지 못했어요.');
            return await i.editReply(memberPanel(m));
        }
        if (sub === '되돌리기') {
            const lines = (0, permAdmin_1.undoLast)(g);
            return await i.editReply({ content: `↩️ 이 변경을 되돌렸어요.\n${cut(lines.map(l => `- ${l}`).join('\n'), 1800)}`, components: (0, dashboardLink_1.withDashboard)([], 'permissions', g.id, '권한 관리 화면') });
        }
        if (sub === '역할') {
            const r = i.options.getRole('역할', true), preset = permCategories_1.PERM_PRESETS.find(p => p.id === i.options.getString('담당'));
            if (r.id === g.id)
                throw new Error('@everyone에게는 권한을 맡길 수 없어요.');
            if (r.managed)
                throw new Error('봇이나 부스트가 관리하는 역할에는 맡길 수 없어요.');
            return await i.editReply(rolePanel(g, r.id, preset ? set((0, permAdmin_1.rolePatch)(g, r.id, [...(0, permAdmin_1.roleCategories)(g.id, r.id), ...preset.cats])) : ''));
        }
        const tier = i.options.getString('등급');
        if (sub === '기능') {
            const id = i.options.getString('기능', true);
            return await i.editReply(catPanel(g, id, tier ? set({ categories: { [id]: { min: tier } } }) : ''));
        }
        const name = i.options.getString('명령어', true).trim().replace(/^\//, '');
        return await i.editReply(cmdPanel(g, name, tier ? set({ commands: { [name]: { tier } } }) : ''));
    }
    catch (e) {
        return i.editReply(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '권한을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.');
    }
}
async function handlePermissionInteraction(i) {
    if (i.isAutocomplete() && i.commandName === '권한') {
        const q = String(i.options.getFocused()).trim().replace(/^\//, '');
        const admin = i.inCachedGuild() && (0, dashboardAccess_1.memberLevel)(i.member) === 'admin';
        await i.respond(!admin ? [] : (0, commandCatalog_1.commandCatalog)().filter(c => c.name !== '권한' && c.name.includes(q)).slice(0, 25).map(c => ({ name: cut(`/${c.name} · ${c.description}`, 100), value: c.name }))).catch(() => { });
        return true;
    }
    if (!(i.isButton() || i.isAnySelectMenu()) || !i.customId.startsWith('perm:'))
        return false;
    if (!i.inCachedGuild())
        return true;
    if ((0, dashboardAccess_1.memberLevel)(i.member) !== 'admin') {
        await i.reply({ content: DENY, ephemeral: true });
        return true;
    }
    await i.deferUpdate();
    const g = i.guild, [, kind, id, what] = i.customId.split(':'), actor = { id: i.user.id, member: i.member }, values = i.isAnySelectMenu() ? i.values : [];
    const set = (p) => doneText((0, permAdmin_1.changeAccess)(g, p, i.user.id, 'discord'));
    try {
        if (kind === 'join') {
            if (id === 'perms')
                await (0, joinRoles_1.setJoinPerms)(g, what, values, actor);
            else
                await (0, joinRoles_1.saveJoin)(g, (id === 'roles' ? { roles: values } : id === 'bots' ? { botRoles: values } : { when: values[0] }), actor);
            await i.editReply(await joinPanel(g, '저장했어요.'));
        }
        else if (kind === 'undo') {
            (0, permAdmin_1.undoLast)(g);
            await i.editReply(overview(g));
        }
        else if (kind === 'role')
            await i.editReply(rolePanel(g, id, set((0, permAdmin_1.rolePatch)(g, id, values))));
        else if (kind === 'preset')
            await i.editReply(rolePanel(g, id, set((0, permAdmin_1.rolePatch)(g, id, [...(0, permAdmin_1.roleCategories)(g.id, id), ...(permCategories_1.PERM_PRESETS.find(p => p.id === values[0])?.cats ?? [])]))));
        else if (kind === 'off')
            await i.editReply(rolePanel(g, id, set((0, permAdmin_1.rolePatch)(g, id, []))));
        else if (kind === 'mgr')
            await i.editReply(rolePanel(g, id, set((0, permAdmin_1.rolePatch)(g, id, (0, permAdmin_1.roleCategories)(g.id, id), !(0, dashboardAccess_1.guildAccess)(g.id).managerRoleIds.includes(id)))));
        else if (kind === 'cat')
            await i.editReply(catPanel(g, id, set({ categories: { [id]: what === 'roles' ? { roles: values } : what === 'users' ? { users: values } : { min: what } } })));
        else if (kind === 'cmd')
            await i.editReply(cmdPanel(g, id, set({ commands: { [id]: what === 'roles' ? { roles: values } : { tier: what } } })));
    }
    catch (e) {
        await i.followUp({ content: e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '권한을 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.', ephemeral: true });
    }
    return true;
}
