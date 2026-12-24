"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tabOf = exports.FEATURE_MENU = exports.FEATURE_COMMAND = exports.FEATURE_TAB = exports.SCREENS = void 0;
exports.tabIndex = tabIndex;
exports.SCREENS = [
    {
        id: 'security', name: '보안 지킴이', bot: 'manager', level: 'manager', maint: 'safety', commands: ['보안'], tabs: [
            { id: 'phish', name: '피싱 차단' }, { id: 'hacked', name: '해킹 계정' }, { id: 'adminguard', name: '관리자 보호' },
            { id: 'impersonate', name: '사칭 찾기' }, { id: 'night', name: '야간 모드' }, { id: 'seclog', name: '알림과 기록' },
        ],
    },
    {
        id: 'sanctions', name: '제재 도구', bot: 'manager', level: 'manager', maint: 'moderation', commands: ['제재', '기간차단', '이의제기', '골라지우기', '채널잠금'], menus: { '기준표로 제재': '제재' }, tabs: [
            { id: 'sanction', name: '제재 기준표', cats: ['members', 'kickban'] }, { id: 'tempban', name: '기간 차단', cats: ['kickban'] }, { id: 'appeal', name: '이의 제기', cats: ['members', 'kickban'] },
            { id: 'pick', name: '골라 지우기' }, { id: 'chlock', name: '채널 잠금' },
        ],
    },
];
function tabIndex(screens) {
    return Object.fromEntries(screens.flatMap(s => s.tabs.map(t => [t.id, { screen: s.id, bot: s.bot, maint: s.maint, name: t.name, level: t.level ?? s.level, cats: t.cats }])));
}
exports.FEATURE_TAB = tabIndex(exports.SCREENS);
exports.FEATURE_COMMAND = Object.fromEntries(exports.SCREENS.flatMap(s => (s.commands ?? []).map(c => [c, { bot: s.bot, maint: s.maint }])));
exports.FEATURE_MENU = Object.assign({}, ...exports.SCREENS.map(s => s.menus ?? {}));
const tabOf = (key, sep) => { const id = key.split(sep)[0]; return Object.prototype.hasOwnProperty.call(exports.FEATURE_TAB, id) ? exports.FEATURE_TAB[id] : undefined; };
exports.tabOf = tabOf;
