"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.commands = void 0;
const autoDelete = __importStar(require("./auto-delete"));
const tts = __importStar(require("./tts"));
const ping = __importStar(require("./ping"));
const help = __importStar(require("./help"));
const vote_1 = require("../features/vote");
const logSettings = __importStar(require("./log-settings"));
const welcomeSetup = __importStar(require("./welcome/welcome-setup"));
const leaveSetup = __importStar(require("./welcome/leave-setup"));
const reactionRoleAdd = __importStar(require("./roles/reaction-role-add"));
const reactionRoleRemove = __importStar(require("./roles/reaction-role-remove"));
const reactionRoleList = __importStar(require("./roles/reaction-role-list"));
const reactionRolePanel = __importStar(require("./roles/reaction-role-panel"));
const purge = __importStar(require("./moderation/purge"));
const kick = __importStar(require("./moderation/kick"));
const ban = __importStar(require("./moderation/ban"));
const ticket = __importStar(require("./ticket"));
const ticketSetup = __importStar(require("./ticket-setup"));
const giveaway = __importStar(require("./giveaway"));
const message = __importStar(require("./message"));
const embed = __importStar(require("./embed"));
const profanityFilter = __importStar(require("./profanity-filter"));
const ttsDictionary = __importStar(require("./tts-dictionary"));
const ttsExclude = __importStar(require("./tts-exclude"));
const automod = __importStar(require("./moderation/automod"));
const warn = __importStar(require("./moderation/warn"));
const timeout = __importStar(require("./moderation/timeout"));
const level = __importStar(require("./levels/level"));
const leaderboard = __importStar(require("./levels/leaderboard"));
const liveRanking = __importStar(require("./live-ranking"));
const levelSettings = __importStar(require("./levels/level-settings"));
const poll = __importStar(require("./poll"));
const announcement = __importStar(require("./announcement"));
const permission = __importStar(require("./permission"));
const userInfo = __importStar(require("./info/user-info"));
const serverInfo = __importStar(require("./info/server-info"));
const gameRecruit = __importStar(require("./game-recruit"));
const gameTier = __importStar(require("./game-tier"));
const decor = __importStar(require("./decor"));
const updateNotice = __importStar(require("./update-notice"));
const manageTemplate = __importStar(require("./manage-template"));
const momoSetup = __importStar(require("./momo-setup"));
const tempVoice = __importStar(require("./temp-voice"));
const dashboard = __importStar(require("./dashboard"));
const guide = __importStar(require("./guide"));
const messageFormat = __importStar(require("./message-format"));
const funCheckin = __importStar(require("./fun/checkin"));
const funPoints = __importStar(require("./fun/points"));
const funShop = __importStar(require("./fun/shop"));
const funGame = __importStar(require("./fun/game"));
const funQuiz = __importStar(require("./fun/quiz"));
const funBirthday = __importStar(require("./fun/birthday"));
const playPet = __importStar(require("./play/pet"));
const playPetManage = __importStar(require("./play/pet-manage"));
const playBadges = __importStar(require("./play/badges"));
const playProfile = __importStar(require("./play/profile"));
const playBond = __importStar(require("./play/bond"));
const playMission = __importStar(require("./play/mission"));
const playConfess = __importStar(require("./play/confess"));
const playActivity = __importStar(require("./play/activity"));
const verification = __importStar(require("./verification"));
const sticky = __importStar(require("./sticky"));
const liveSync = __importStar(require("./live-sync"));
const serverBackup = __importStar(require("./server-backup"));
const opsReports = __importStar(require("./ops/reports"));
const opsRaid = __importStar(require("./ops/raid"));
const opsStats = __importStar(require("./ops/stats"));
const opsNotes = __importStar(require("./ops/notes"));
const opsAutoRoles = __importStar(require("./ops/auto-roles"));
const opsForms = __importStar(require("./ops/forms"));
const deleteMyData = __importStar(require("./delete-my-data"));
const terms = __importStar(require("./terms"));
const inquire = __importStar(require("./inquire"));
const status = __importStar(require("./status"));
const features_1 = require("../features");
exports.commands = {
    autoDelete,
    tts,
    ping,
    "로그-설정": logSettings,
    "welcome-setup": welcomeSetup,
    "leave-setup": leaveSetup,
    "reaction-role-add": reactionRoleAdd,
    "reaction-role-remove": reactionRoleRemove,
    "reaction-role-list": reactionRoleList,
    "reaction-role-panel": reactionRolePanel,
    purge,
    kick,
    ban,
    ticket,
    "ticket-setup": ticketSetup,
    giveaway,
    message,
    embed,
    profanityFilter,
    ttsDictionary,
    ttsExclude,
    automod,
    warn,
    timeout,
    level,
    leaderboard,
    liveRanking,
    levelSettings,
    poll,
    announcement,
    userInfo,
    serverInfo,
    gameRecruit,
    gameTier,
    decor,
    "업데이트공지": updateNotice,
    manageTemplate,
    "민쭌봇채널": momoSetup,
    "음성방": tempVoice,
    "대시보드": dashboard,
    "가이드": guide,
    "도움말": help,
    "약관": terms,
    "추천": vote_1.voteCommand,
    "문의": inquire,
    "상태": status,
    "메시지꾸미기": messageFormat,
    "출석": funCheckin,
    "포인트": funPoints,
    "상점": funShop,
    "게임": funGame,
    "퀴즈": funQuiz,
    "생일": funBirthday,
    "펫": playPet,
    "펫관리": playPetManage,
    "업적": playBadges,
    "프로필": playProfile,
    "단짝": playBond,
    "미션": playMission,
    "고민": playConfess,
    "활동": playActivity,
    "입장인증": verification,
    "고정메시지": sticky,
    "변경알림": liveSync,
    "서버백업": serverBackup,
    "신고함": opsReports,
    "레이드방어": opsRaid,
    "서버통계": opsStats,
    "메모": opsNotes,
    "자동역할": opsAutoRoles,
    "지원서": opsForms,
    "권한": permission,
    "내정보삭제": deleteMyData,
    ...features_1.features.commands,
};
