import * as autoDelete from './auto-delete';
import * as tts from './tts';
import * as ping from "./ping";
import * as help from "./help";
import { voteCommand } from "../features/vote";
import * as logSettings from "./log-settings";
import * as welcomeSetup from "./welcome/welcome-setup";
import * as leaveSetup from "./welcome/leave-setup";
import * as reactionRoleAdd from "./roles/reaction-role-add";
import * as reactionRoleRemove from "./roles/reaction-role-remove";
import * as reactionRoleList from "./roles/reaction-role-list";
import * as reactionRolePanel from "./roles/reaction-role-panel";
import * as purge from "./moderation/purge";
import * as kick from "./moderation/kick";
import * as ban from "./moderation/ban";
import * as ticket from "./ticket";
import * as ticketSetup from "./ticket-setup";
import * as giveaway from "./giveaway";
import * as message from "./message";
import * as embed from "./embed";
import * as profanityFilter from './profanity-filter';
import * as ttsDictionary from './tts-dictionary';
import * as ttsExclude from './tts-exclude';
import * as automod from './moderation/automod';
import * as warn from './moderation/warn';
import * as timeout from './moderation/timeout';
import * as level from './levels/level';
import * as leaderboard from './levels/leaderboard';
import * as liveRanking from './live-ranking';
import * as levelSettings from './levels/level-settings';
import * as poll from './poll';
import * as announcement from './announcement';
import * as permission from './permission';
import * as userInfo from './info/user-info';
import * as serverInfo from './info/server-info';
import * as gameRecruit from './game-recruit';
import * as gameTier from './game-tier';
import * as decor from './decor';
import * as updateNotice from './update-notice';
import * as manageTemplate from './manage-template';
import * as momoSetup from './momo-setup';
import * as tempVoice from './temp-voice';
import * as dashboard from './dashboard';
import * as guide from './guide';
import * as messageFormat from './message-format';
import * as funCheckin from './fun/checkin';
import * as funPoints from './fun/points';
import * as funShop from './fun/shop';
import * as funGame from './fun/game';
import * as funQuiz from './fun/quiz';
import * as funBirthday from './fun/birthday';
import * as playPet from './play/pet';
import * as playPetManage from './play/pet-manage';
import * as playBadges from './play/badges';
import * as playProfile from './play/profile';
import * as playBond from './play/bond';
import * as playMission from './play/mission';
import * as playConfess from './play/confess';
import * as playActivity from './play/activity';
import * as verification from './verification';
import * as sticky from './sticky';
import * as liveSync from './live-sync';
import * as serverBackup from './server-backup';
import * as opsReports from './ops/reports';
import * as opsRaid from './ops/raid';
import * as opsStats from './ops/stats';
import * as opsNotes from './ops/notes';
import * as opsAutoRoles from './ops/auto-roles';
import * as opsForms from './ops/forms';
import * as deleteMyData from './delete-my-data';
import * as terms from './terms';
import * as inquire from './inquire';
import * as status from './status';
import { features } from "../features";

export const commands = {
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
    "추천": voteCommand,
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
    // 12-24부터 넣은 기능은 src/features에 있어요
    ...features.commands,
};
