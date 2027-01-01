"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seclog = void 0;
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const adminguard_1 = require("./adminguard");
const hacked_1 = require("./hacked");
const impersonate_1 = require("./impersonate");
const night_1 = require("./night");
const phish_1 = require("./phish");
const privacymask_1 = require("./privacymask");
const shared_1 = require("./shared");
const SUBS = [
    ['피싱', '디스코드나 스팀을 흉내 낸 주소를 지워요', 'phish', phish_1.store], ['해킹', '여러 채널에 같은 글을 뿌리는 계정을 멈춰요', 'hacked', hacked_1.store],
    ['관리자보호', '관리자 계정이 갑자기 채널을 줄줄이 지우면 멈춰요', 'adminguard', adminguard_1.store], ['사칭', '관리진 이름을 따라 한 계정을 찾아요', 'impersonate', impersonate_1.store],
    ['개인정보', '전화번호나 봇 토큰을 지우고 가려서 다시 올려요', 'privacymask', privacymask_1.store], ['야간', '관리진이 자는 시간에만 더 센 규칙을 켜요', 'night', night_1.store], ['알림', '보안 알림을 올릴 채널을 정해요', 'seclog', shared_1.secStore],
];
const NAMES = { phish: '피싱 차단', hacked: '해킹 계정', adminguard: '관리자 보호', impersonate: '사칭 찾기', privacymask: '개인정보 가리기', night: '야간 모드' };
const data = new discord_js_1.SlashCommandBuilder().setName('보안').setDescription('피싱, 해킹 계정, 사칭 같은 사고를 막아요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('상태').setDescription('보안 기능이 켜져 있는지 한눈에 봐요'));
for (const [name, about, tab, store] of SUBS)
    data.addSubcommand(s => {
        (0, kit_1.addOptions)(s.setName(name).setDescription(about), store.fields);
        if (tab === 'night')
            s.addStringOption(o => o.setName('지금').setDescription('시간과 상관없이 지금 바로 켜거나 꺼요').addChoices({ name: '켜기', value: 'on' }, { name: '끄기', value: 'off' }));
        return s;
    });
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = i.guild, sub = i.options.getSubcommand(), found = SUBS.find(x => x[0] === sub);
        if (found) {
            const now = found[2] === 'night' ? i.options.getString('지금') : null;
            return (0, kit_1.settingsReply)(i, found[2], found[3], now ? [await (0, night_1.force)(guild, now === 'on')] : []);
        }
        const ch = (0, shared_1.alertChannel)(guild), last = (0, shared_1.recordsOf)(guild.id).slice(0, 5);
        const text = SUBS.filter(x => NAMES[x[2]]).map(([s, , tab, store]) => `${store.settings(guild.id).enabled ? '🟢' : '⚪'} ${NAMES[tab]}: **${store.settings(guild.id).enabled ? '켜짐' : '꺼짐'}** · \`/보안 ${s}\``).join('\n');
        return { embeds: [(0, kit_1.card)('info', '🛡️ 보안 지킴이', text, [['알림 채널', ch ? `<#${ch.id}>` : '아직 없어요. 기능을 켜면 만들어요'], ['최근 기록', last.map(r => `<t:${Math.floor(r.at / 1000)}:R> ${shared_1.SEC_NAMES[r.kind]}: ${r.name ? `${r.name} · ` : ''}${r.text}`).join('\n') || '아직 없어요']])], components: (0, dashboardLink_1.withDashboard)([], 'security', guild.id) };
    }),
};
exports.seclog = {
    id: 'seclog', store: shared_1.secStore, commands: [command],
    actions: {
        test: async (c) => {
            if (!(0, shared_1.alertChannel)(c.guild))
                throw new Error('알림 채널을 먼저 골라 주세요.');
            if (!await (0, shared_1.sendAlert)(c.guild, (0, kit_1.card)('info', '🛡️ 시험 알림이에요', '보안 알림은 이 채널에 올라와요.')))
                throw new Error('알림을 보내지 못했어요. 봇이 그 채널에 글을 쓸 수 있는지 확인해 주세요.');
        },
    },
    sections: c => {
        const s = shared_1.secStore.settings(c.guild.id), ch = (0, shared_1.alertChannel)(c.guild);
        return [
            { kind: 'intro', text: '보안 기능이 찾은 일을 한곳에 모아 보여 줘요. 디스코드에서는 아래 채널에 바로 알려요.', commands: ['/보안 상태', '/보안 알림'] },
            { ...(0, kit_1.formSection)('알림', shared_1.secStore.fields, s, c.guild, { action: 'seclog.save' }), note: ch ? `지금은 #${ch.name} 채널에 알려요.` : '기능을 처음 켤 때 관리진만 보는 채널을 만들어요.' },
            { kind: 'note', title: '알림이 잘 오는지 보기', text: '알림 채널에 시험 글을 하나 올려요.', buttons: [{ label: '시험 알림 보내기', action: 'seclog.test', ok: '시험 알림을 보냈어요' }] },
            { kind: 'list', title: '최근 기록', empty: '아직 기록이 없어요.', items: (0, shared_1.recordsOf)(c.guild.id).map(r => ({ title: r.name ?? shared_1.SEC_NAMES[r.kind], badge: shared_1.SEC_NAMES[r.kind], sub: (0, kit_1.kstText)(r.at), text: r.text.replace(/<@(\d+)>/g, (_, x) => c.guild.members.cache.get(x)?.displayName ?? '관리진'), avatar: r.userId ? (0, kit_1.avatarOf)(c.guild, r.userId) : undefined })) },
        ];
    },
};
