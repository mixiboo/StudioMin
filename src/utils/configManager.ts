import { settingChanged } from './settingWatch';
import * as fs from 'fs';
import * as path from 'path';

const CONFIG_PATH = path.join(process.cwd(), 'config.json');

export interface GuildConfig {
    /** 기본 로그 채널. 종류별 채널을 따로 정하지 않으면 여기로 보내요. */
    logChannel?: string;
    /** 로그 항목별 켜기/끄기. 키 목록은 src/services/serverLog.ts LOG_CARDS를 보세요. */
    toggles: Record<string, boolean>;
    /** 로그 종류(카드)별 채널. 비어 있으면 logChannel을 써요. */
    channels?: Record<string, string>;
    /** 입장·퇴장·강퇴·차단·음성 메시지 템플릿 */
    templates?: Record<string, string>;
    /** 로그를 남기지 않을 채널(카테고리를 고르면 그 안의 채널 모두) */
    ignoreChannels?: string[];
    /** 이 역할을 가진 멤버의 활동은 로그를 남기지 않아요 */
    ignoreRoles?: string[];
}

export interface Config {
    [guildId: string]: GuildConfig;
}

// 채팅·입장·음성 이벤트마다 이 설정을 보기 때문에, 파일이 바뀌었을 때만 다시 읽어요.
let cached: { stamp: string; data: Config } | undefined;
const stampOf = () => { const s = fs.statSync(CONFIG_PATH); return `${s.mtimeMs}:${s.size}:${s.ino}`; };
function current(): Config {
    try {
        if (!fs.existsSync(CONFIG_PATH)) fs.writeFileSync(CONFIG_PATH, '{}', 'utf-8');
        const stamp = stampOf();
        if (cached?.stamp !== stamp) cached = { stamp, data: JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) };
        return cached.data;
    } catch (error) {
        cached = undefined;
        console.error('설정 읽기 오류:', error);
        return {};
    }
}

/**
 * config.json 전체 읽기. 고쳐서 writeConfig로 저장할 수 있게 복사본을 줘요.
 */
export function readConfig(): Config {
    return structuredClone(current());
}

/**
 * config.json 파일 저장
 */
export function writeConfig(config: Config): void {
    const before = current();
    try {
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
        cached = { stamp: stampOf(), data: structuredClone(config) };
        for (const id of Object.keys(config)) if (JSON.stringify(before[id]) !== JSON.stringify(config[id])) settingChanged('logs', id, before[id] ?? {}, config[id]);
    } catch (error) {
        console.error('설정 저장 오류:', error);
    }
}

/**
 * 길드 설정 가져오기. 복사하지 않아서 빨라요. 읽기만 하고, 바꿀 때는 readConfig를 써 주세요.
 */
export function getGuildConfig(guildId: string): GuildConfig | undefined {
    return current()[guildId];
}

/**
 * 기본 토글 객체 생성 (모두 false)
 */
export function getDefaultToggles(): Record<string, boolean> {
    return {
        messageDelete: false,
        messageUpdate: false,
        messageDeleteBulk: false,
        memberJoin: false,
        memberLeave: false,
        memberUpdate: false,
        memberBan: false,
        memberUnban: false,
        channelCreate: false,
        channelDelete: false,
        channelUpdate: false,
        roleCreate: false,
        roleDelete: false,
        roleUpdate: false,
        voiceStateUpdate: false,
        inviteCreate: false,
        inviteDelete: false,
        emojiCreate: false,
        emojiDelete: false,
        emojiUpdate: false,
        stickerCreate: false,
        stickerDelete: false,
        stickerUpdate: false,
    };
}

/**
 * 로그 채널 설정
 */
export function setLogChannel(guildId: string, channelId: string): void {
    const config = readConfig();
    
    if (!config[guildId]) {
        config[guildId] = {
            logChannel: channelId,
            toggles: getDefaultToggles()
        };
    } else {
        config[guildId].logChannel = channelId;
    }
    
    writeConfig(config);
}

/**
 * 이벤트 토글 설정
 */
export function setEventToggle(guildId: string, eventName: string, value: boolean): void {
    const config = readConfig();
    
    if (!config[guildId]) {
        config[guildId] = {
            toggles: getDefaultToggles()
        };
    }
    
    (config[guildId].toggles ??= getDefaultToggles())[eventName] = value;
    writeConfig(config);
}

/**
 * 이벤트가 활성화되어 있는지 확인
 */
export function isEventEnabled(guildId: string, eventName: string): boolean {
    const guildConfig = getGuildConfig(guildId);
    if (!guildConfig || !guildConfig.logChannel) return false;
    return guildConfig.toggles[eventName] === true;
}

/** 서버가 봇을 추방했을 때 서버 로그 설정을 지워요. */
export function deleteGuildConfig(guildId: string): boolean {
    const config = readConfig();
    if (!(guildId in config)) return false;
    delete config[guildId];
    writeConfig(config);
    return true;
}
