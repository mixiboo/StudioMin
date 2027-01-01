import { settingChanged } from '../utils/settingWatch';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';

// 서버마다 정하는 TTS 읽기 방식 (웹 대시보드 'TTS 읽기 설정'에서 바꿈)

export interface TtsOptions {
    /** 봇과 같은 음성 채널에 없는 사람의 글도 읽기 */
    outsideVoice: boolean;
    /** 사진·파일을 보내면 '사진을 보냈어요'처럼 알리기 */
    attachments: boolean;
    /** 전달한 메시지 앞에 'OO님이 메시지를 전달했어요' */
    forwards: boolean;
    /** 답장 앞에 'OO님이 △△님에게 답장을 보냈어요' */
    replies: boolean;
    /** 가린 글(||…||)도 읽기. 끄면 가린 부분은 빼고 읽음 */
    spoilers: boolean;
    /** 링크를 보내면 페이지 제목을 읽기 */
    linkTitles: boolean;
    /** 쓰는 사람이 바뀌면 이름을 먼저 읽기 */
    speakerName: boolean;
    /** 서버 별명 대신 디스코드 이름으로 부르기 */
    useDiscordName: boolean;
    /** 다른 봇의 메시지도 읽기 */
    readBots: boolean;
    /** 웹훅이 올린 글도 읽기 */
    readWebhooks: boolean;
    /** 봇·웹훅 메시지 앞에 보낸 쪽 이름 붙이기 */
    botName: boolean;
    /** 욕설 필터에 걸린 글은 읽지 않고 '욕설은 읽을 수 없어요'라고 말하기 (끄면 조용히 건너뛰고 글로만 알림) */
    profanityNotice: boolean;
    /** ㅋㅋ, ㅇㅇ 같은 초성과 기호만 쓴 글(!)을 말로 풀어 읽기 */
    slang: boolean;
    /** 음성 채널 알림 */
    notifyJoin: boolean;
    notifyLeave: boolean;
    notifyScreen: boolean;
    notifyCamera: boolean;
    notifyBotJoin: boolean;
    notifyBotLeave: boolean;
}

export const DEFAULT_OPTIONS: TtsOptions = {
    outsideVoice: false, attachments: true, forwards: true, replies: true, spoilers: true, linkTitles: false,
    speakerName: false, useDiscordName: false,
    readBots: false, readWebhooks: false, botName: true, profanityNotice: true, slang: true,
    notifyJoin: false, notifyLeave: false, notifyScreen: false, notifyCamera: false, notifyBotJoin: false, notifyBotLeave: false,
};
export const OPTION_KEYS = Object.keys(DEFAULT_OPTIONS) as (keyof TtsOptions)[];

type Data = { guilds: Record<string, Partial<TtsOptions>> };
const file = () => path.resolve(process.env.TTS_OPTIONS_FILE || 'data/tts-options.json');
let data: Data | undefined;
function load(): Data {
    if (data) return data;
    const f = file();
    if (fs.existsSync(f)) {
        const loaded = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object') throw new Error('TTS 읽기 설정 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
        data = loaded as Data;
    } else data = { guilds: {} };
    return data;
}

export function ttsOptions(guildId: string): TtsOptions { return { ...DEFAULT_OPTIONS, ...load().guilds[guildId] }; }

export function setTtsOptions(guildId: string, patch: Partial<TtsOptions>): TtsOptions {
    const clean: Partial<TtsOptions> = {};
    for (const k of OPTION_KEYS) if (k in patch) {
        if (typeof patch[k] !== 'boolean') throw new Error('설정 값을 확인해주세요.');
        clean[k] = patch[k];
    }
    const d = load(), old = d.guilds[guildId], before = ttsOptions(guildId);
    d.guilds[guildId] = { ...old, ...clean };
    try {
        const f = file();
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2)); fs.renameSync(f + '.tmp', f);
    } catch (e) { if (old) d.guilds[guildId] = old; else delete d.guilds[guildId]; throw e; }
    settingChanged('tts', guildId, before, ttsOptions(guildId)); return ttsOptions(guildId);
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const d = load(), f = file();
    if (!dropKey(d.guilds, id)) return false;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2)); fs.renameSync(f + '.tmp', f);
    return true;
});
