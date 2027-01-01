"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkup = exports.gradeOf = exports.store = void 0;
exports.diagnose = diagnose;
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const raidGuard_1 = require("../../services/raidGuard");
const serverBackup_1 = require("../../services/serverBackup");
const serverLog_1 = require("../../services/serverLog");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const adminguard_1 = require("../safety/adminguard");
const hacked_1 = require("../safety/hacked");
const phish_1 = require("../safety/phish");
const shared_1 = require("../safety/shared");
const DAY = 86400000;
exports.store = (0, kit_1.featureStore)('checkup', {
    daily: kit_1.F.toggle(false, '날마다 살펴보고 점수가 떨어지면 알리기', { slash: '매일' }),
    channelId: kit_1.F.channel('알림을 올릴 채널', { slash: '채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '서버-진단', topic: '서버 건강 진단 점수가 떨어지면 알려 줘요', when: s => s.daily } }),
}, () => ({ last: '', log: [] }));
const DANGER = [[discord_js_1.PermissionFlagsBits.Administrator, '관리자'], [discord_js_1.PermissionFlagsBits.ManageGuild, '서버 관리'], [discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리'], [discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리'], [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'], [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방'], [discord_js_1.PermissionFlagsBits.ManageWebhooks, '웹훅 관리'], [discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리'], [discord_js_1.PermissionFlagsBits.MentionEveryone, '@everyone 부르기']];
const some = (list, n = 5) => list.slice(0, n).join(', ') + (list.length > n ? ` 외 ${list.length - n}개` : '');
function diagnose(guild, now = Date.now()) {
    const out = [], add = (id, title, ok, lose, level, good, bad, go) => { out.push({ id, title, ok, lose, level, text: ok ? good : bad, go: ok ? undefined : go }); };
    const all = guild.roles.everyone.permissions, open = DANGER.filter(([p]) => all.has(p, false)).map(x => x[1]), people = [...guild.members.cache.values()], ours = (0, shared_1.ownBots)(guild);
    add('everyone', '모두에게 준 권한', !open.length, all.has(discord_js_1.PermissionFlagsBits.Administrator, false) ? 40 : 20, 'bad', '@everyone에 위험한 권한이 없어요.', `서버에 들어온 누구나 ${some(open)} 권한을 쓸 수 있어요. 디스코드 서버 설정 → 역할 → @everyone에서 꺼 주세요.`);
    const channels = [...guild.channels.cache.values()].filter((c) => { const a = c.permissionOverwrites?.cache?.get(guild.id)?.allow; return a && [discord_js_1.PermissionFlagsBits.MentionEveryone, discord_js_1.PermissionFlagsBits.ManageMessages, discord_js_1.PermissionFlagsBits.ManageWebhooks, discord_js_1.PermissionFlagsBits.ManageChannels, discord_js_1.PermissionFlagsBits.ManageRoles].some(p => a.has(p, false)); }).map(c => '#' + c.name);
    add('channels', '채널마다 따로 준 권한', !channels.length, 10, 'bad', '채널에서 모두에게 위험한 권한을 준 곳이 없어요.', `${some(channels)} 채널에서 모두에게 관리 권한이나 @everyone 부르기를 허용했어요. 채널 편집 → 권한에서 꺼 주세요.`);
    const admins = people.filter(m => !m.user.bot && m.id !== guild.ownerId && m.permissions.has(discord_js_1.PermissionFlagsBits.Administrator)), limit = Math.max(3, Math.ceil(guild.memberCount * 0.05));
    add('admins', '관리자 수', admins.length <= limit, 10, 'warn', `관리자 권한이 있는 멤버는 서버 주인을 빼고 ${admins.length}명이에요.`, `관리자 권한이 있는 멤버가 ${admins.length}명이에요. 계정 하나만 해킹돼도 서버가 통째로 위험해져요. 꼭 필요한 사람만 남겨 주세요.`, 'permissions');
    const bots = people.filter(m => m.user.bot && !ours.has(m.id) && m.permissions.has(discord_js_1.PermissionFlagsBits.Administrator)).map(m => m.displayName);
    add('bots', '다른 봇의 권한', !bots.length, 10, 'warn', '관리자 권한을 가진 다른 봇이 없어요.', `${some(bots)} 봇이 관리자 권한을 갖고 있어요. 그 봇이 해킹되면 서버도 위험하니 필요한 권한만 남겨 주세요.`);
    add('mfa', '관리진 2단계 인증', guild.mfaLevel === discord_js_1.GuildMFALevel.Elevated, 10, 'warn', '관리 작업을 하려면 2단계 인증이 있어야 해요.', '디스코드 서버 설정 → 안전 설정에서 관리 작업에 2단계 인증이 필요하도록 켜 주세요. 서버 주인만 바꿀 수 있어요.');
    add('verify', '가입 보안 수준', guild.verificationLevel >= discord_js_1.GuildVerificationLevel.Medium, 10, 'warn', '갓 만든 계정은 바로 글을 쓸 수 없어요.', '보안 수준이 낮아서 방금 만든 계정도 바로 글을 쓸 수 있어요. 디스코드 서버 설정 → 안전 설정에서 중간 이상으로 올려 주세요.');
    add('media', '부적절한 사진 거르기', guild.explicitContentFilter === discord_js_1.GuildExplicitContentFilter.AllMembers, 5, 'warn', '모든 멤버의 사진과 영상을 디스코드가 살펴봐요.', '디스코드 서버 설정 → 안전 설정에서 모든 멤버의 사진과 영상을 살펴보도록 바꿔 주세요.');
    const on = (s) => !!s.enabled;
    add('phish', '피싱 차단', on(phish_1.store.settings(guild.id)), 10, 'bad', '가짜 디스코드와 스팀 주소를 막고 있어요.', '꺼져 있어요. 가짜 주소로 계정을 빼앗는 일이 가장 흔해요.', 'security');
    add('hacked', '해킹 계정 멈추기', on(hacked_1.store.settings(guild.id)), 5, 'warn', '여러 채널에 같은 글을 뿌리는 계정을 멈춰요.', '꺼져 있어요. 해킹된 계정이 여러 채널에 광고를 뿌려도 막지 못해요.', 'security');
    add('guard', '관리자 보호', on(adminguard_1.store.settings(guild.id)), 5, 'warn', '관리자 계정이 갑자기 채널을 줄줄이 지우면 멈춰요.', '꺼져 있어요. 관리자 계정이 해킹되면 채널이 한꺼번에 지워질 수 있어요.', 'security');
    add('raid', '레이드 방어', on((0, raidGuard_1.raidSettings)(guild.id)), 5, 'warn', '가입이 몰리면 서버를 잠가요.', '꺼져 있어요. 나쁜 계정이 한꺼번에 들어와도 막지 못해요.', 'raid');
    add('automod', '자동 관리', on((0, moderation_1.autoModSettings)(guild.id)), 5, 'warn', '도배와 욕설을 자동으로 살펴봐요.', '꺼져 있어요. 도배를 관리진이 직접 지워야 해요.', 'moderation');
    const log = (0, serverLog_1.logSettings)(guild.id), target = log.channelId ?? Object.values(log.channels)[0];
    add('log', '서버 로그', !!target && guild.channels.cache.has(target), 5, 'warn', '누가 무엇을 바꿨는지 기록하고 있어요.', '로그 채널이 없어서 사고가 나도 누가 했는지 알기 어려워요.', 'logs');
    const newest = (0, serverBackup_1.listBackups)(guild.id)[0]?.createdAt ?? 0;
    add('backup', '서버 백업', now - newest < 30 * DAY, 10, 'warn', `마지막 백업은 ${(0, kit_1.kstText)(newest)}이에요.`, newest ? '마지막 백업이 한 달을 넘었어요. 새로 만들어 두세요.' : '백업이 없어요. 채널이 지워지면 되돌릴 수 없어요.', 'backup');
    const me = guild.members.me, above = me ? [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed && r.position > me.roles.highest.position).length : 0;
    add('position', '봇 역할 위치', !me || above <= 3, 5, 'warn', '봇 역할이 위쪽에 있어서 제재와 역할 주기가 잘 돼요.', `봇보다 높은 역할이 ${above}개예요. 그 역할을 가진 멤버는 봇이 막을 수 없으니, 서버 설정 → 역할에서 봇 역할을 위로 올려 주세요.`);
    const full = out.reduce((n, f) => n + Math.min(20, f.lose), 0), lost = out.reduce((n, f) => n + (f.ok ? 0 : f.lose), 0);
    return { score: Math.max(0, Math.round(100 - lost / full * 100)), findings: out.sort((a, b) => Number(a.ok) - Number(b.ok) || Number(b.level === 'bad') - Number(a.level === 'bad') || b.lose - a.lose) };
}
const gradeOf = (score) => score >= 90 ? '아주 튼튼해요' : score >= 70 ? '괜찮아요' : score >= 50 ? '손볼 곳이 있어요' : '위험해요';
exports.gradeOf = gradeOf;
const toneOf = (score) => score >= 70 ? 'ok' : score >= 50 ? 'warn' : 'alarm';
const PAGE_NAME = { security: ['보안 지킴이', '🛡️'], backup: ['서버 백업', '💾'], raid: ['레이드 방어', '🚨'], moderation: ['자동 관리', '🤖'], logs: ['서버 로그', '📜'], permissions: ['권한 관리', '🔑'] };
function report(guild, title = '🩺 서버 건강 진단', lead = '') {
    const r = diagnose(guild), bad = r.findings.filter(f => !f.ok), pages = [...new Set(bad.map(f => f.go).filter((x) => !!x))].slice(0, 3);
    return { embeds: [(0, kit_1.card)(toneOf(r.score), title, `${lead}**${r.score}점** · ${(0, exports.gradeOf)(r.score)}\n${'🟩'.repeat(Math.round(r.score / 10))}${'⬜'.repeat(10 - Math.round(r.score / 10))}\n${bad.length ? `고치면 좋은 곳이 ${bad.length}가지예요.` : '모두 잘 되어 있어요.'}`, bad.slice(0, 8).map(f => [`${f.level === 'bad' ? '🔴' : '🟡'} ${f.title}`, f.text]))], components: (0, dashboardLink_1.dashboardRows)([['checkup', '모두 보기', '🌐'], ...pages.map((p) => [p, PAGE_NAME[p][0], PAGE_NAME[p][1]])], guild.id) };
}
async function daily(guild, now) {
    const s = exports.store.settings(guild.id), today = (0, kit_1.kstDay)(now), d = exports.store.get(guild.id);
    if (!s.daily || d.last === today || (0, kit_1.kstMinutes)(now) < 600)
        return;
    exports.store.update(guild.id, x => { x.last = today; });
    await (0, kit_1.loadAll)(guild);
    const r = diagnose(guild, now), before = d.log[0], bad = r.findings.filter(f => !f.ok).map(f => f.id);
    exports.store.update(guild.id, x => { x.log = [{ at: now, score: r.score, bad }, ...x.log].slice(0, 60); });
    if (!before || r.score >= before.score)
        return;
    const fresh = r.findings.filter(f => !f.ok && !before.bad.includes(f.id)).map(f => f.title);
    await (0, opsShared_1.textChannelOf)(guild, s.channelId)?.send({ ...report(guild, '🩺 서버 건강 점수가 떨어졌어요', `어제까지 ${before.score}점이었어요.${fresh.length ? ` 새로 걸린 곳은 ${fresh.join(', ')}이에요.` : ''}\n`), allowedMentions: { parse: [] } }).catch(e => console.error('[진단] 알림을 올리지 못함:', e?.message));
}
const data = new discord_js_1.SlashCommandBuilder().setName('서버진단').setDescription('위험한 권한과 꺼진 보안 기능을 점수로 알려 줘요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('보기').setDescription('지금 서버를 살펴봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('날마다 살펴보고 점수가 떨어지면 알려요'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => { if (i.options.getSubcommand() === '설정')
        return (0, kit_1.settingsReply)(i, 'checkup', exports.store); const guild = (0, opsShared_1.managerGuild)(i.guild); await (0, kit_1.loadAll)(guild); return report(guild); }),
};
exports.checkup = {
    id: 'checkup', store: exports.store, commands: [command], isOn: () => null,
    tick: (client, now) => (0, kit_1.paused)('checkup') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => daily(g, now)),
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild);
        await (0, kit_1.loadAll)(guild);
        const r = diagnose(guild), s = exports.store.settings(guild.id), log = [...exports.store.get(guild.id).log].reverse(), bad = r.findings.filter(f => !f.ok);
        const item = (f) => ({ title: f.title, text: f.text, badge: f.ok ? '좋아요' : f.level === 'bad' ? '바로 고쳐요' : '고치면 좋아요', tone: f.ok ? 'ok' : 'warn', buttons: f.go ? [{ label: '고치러 가기', go: f.go }] : undefined });
        return [
            { kind: 'intro', text: '위험한 권한과 꺼진 보안 기능을 찾아 점수로 알려 드려요. 살펴보기만 하고 스스로 바꾸지는 않아요.', commands: ['/서버진단 보기'] },
            { kind: 'stats', items: [{ label: '건강 점수', value: `${r.score}점`, hint: (0, exports.gradeOf)(r.score) }, { label: '바로 고칠 곳', value: `${bad.filter(f => f.level === 'bad').length}가지` }, { label: '고치면 좋은 곳', value: `${bad.filter(f => f.level === 'warn').length}가지` }] },
            { kind: 'list', title: '고칠 곳', empty: '모두 잘 되어 있어요.', items: bad.map(item) },
            { kind: 'list', title: '잘 되어 있는 곳', empty: '아직 없어요.', items: r.findings.filter(f => f.ok).map(item) },
            (0, kit_1.formSection)('날마다 살펴보기', exports.store.fields, s, guild, { action: 'checkup.save', note: '아침 10시에 살펴보고, 어제보다 점수가 떨어졌을 때만 알려요.' }),
            ...(log.length > 1 ? [{ kind: 'line', title: '점수 변화', points: log.map(x => ({ label: (0, kit_1.kstText)(x.at).replace(/ \d.*:.*$/, ''), value: x.score })), unit: '점', max: 100 }] : []),
        ];
    },
};
