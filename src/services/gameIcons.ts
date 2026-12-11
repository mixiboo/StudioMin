// 게임 목록과 아이콘. 아이콘은 디스코드가 공개하는 게임 목록(detectable)에서 찾아 씁니다.
// 목록에 있는 게임은 확인한 아이콘 주소를 그대로 쓰고, 기타 게임은 목록(약 13MB)을 처음 필요할 때 받아 이름표만 남깁니다.
// 24시간마다 새로 받고, 못 받으면 썸네일 없이 보냅니다.

export interface GamePreset { label: string; value: string; names: string[]; icon?: string }
const cdn = (id: string, hash: string) => `https://cdn.discordapp.com/app-icons/${id}/${hash}.png?size=128`;

export const OTHER_GAME = 'other';

export const GAME_PRESETS: GamePreset[] = [
    { label: '발로란트', value: 'valorant', names: ['VALORANT'], icon: cdn('700136079562375258', '11f81959f4fdd76ca6c39c59eac256c1') },
    { label: '리그 오브 레전드', value: 'lol', names: ['League of Legends'], icon: cdn('1402418696126992445', '7c99428541032ac02ec6981d88b78fb7') },
    { label: '마인크래프트', value: 'minecraft', names: ['Minecraft'], icon: cdn('1402418491272986635', '166fbad351ecdd02d11a3b464748f66b') },
    { label: '배틀그라운드', value: 'pubg', names: ['PUBG: BATTLEGROUNDS', 'PLAYERUNKNOWN\'S BATTLEGROUNDS'], icon: cdn('1402418717781921935', '9d616d0c960ff87c3bc6beb9475362f5') },
    { label: '오버워치 2', value: 'overwatch', names: ['Overwatch 2', 'Overwatch'] },
    { label: '로스트아크', value: 'lostark', names: ['Lost Ark'], icon: cdn('940810636273795162', '2f35f5396609d5cee274b05cb95c06f9') },
    { label: '메이플스토리', value: 'maplestory', names: ['MapleStory'], icon: cdn('359510095811444736', '13daa5cccd491f6929784832d1133e3e') },
    { label: '이터널 리턴', value: 'eternalreturn', names: ['Eternal Return'], icon: cdn('1402417155441430658', 'b56ccfbdd0ac8c5c78cadee7418d86c8') },
    { label: '카운터 스트라이크 2', value: 'cs2', names: ['Counter-Strike 2'], icon: cdn('1158877933042143272', '558f5a26ecb3b17c3dea3d15c1df537a') },
    { label: '에이펙스 레전드', value: 'apex', names: ['Apex Legends'], icon: cdn('542075586886107149', '91fac0600c5b6527c1aea95a93c6a8e0') },
    { label: '전략적 팀 전투(롤토체스)', value: 'tft', names: ['Teamfight Tactics'], icon: cdn('1544195652903247973', 'd3565d3ac6d570e99928b1a3f1c02d04') },
    { label: '스타크래프트', value: 'starcraft', names: ['StarCraft', 'StarCraft: Remastered', 'StarCraft II'], icon: cdn('363409793119158272', 'efc4c8eb5688c64647be477d7468d13d') },
    { label: 'FC 온라인', value: 'fconline', names: ['EA SPORTS FC Online', 'FC Online'] },
    { label: '서든어택', value: 'suddenattack', names: ['Sudden Attack'] },
    { label: '로블록스', value: 'roblox', names: ['Roblox'], icon: cdn('363445589247131668', 'f2b60e350a2097289b3b0b877495e55f') },
    { label: '포트나이트', value: 'fortnite', names: ['Fortnite'], icon: cdn('1402418703554842694', 'c1864b38910c209afd5bf6423b672022') },
    { label: '레인보우 식스 시즈', value: 'r6', names: ['Tom Clancy\'s Rainbow Six Siege', 'Rainbow Six Siege'], icon: cdn('356876590342340608', '01125e693db476e6f83f7d9769080fd0') },
    { label: '데드 바이 데이라이트', value: 'dbd', names: ['Dead by Daylight'], icon: cdn('357607133254254632', '10e00dd3d2a7677eed99edb506d21c15') },
    { label: '팰월드', value: 'palworld', names: ['Palworld'], icon: cdn('1197827812623650866', 'f2039761488809de552d44ebc6739ffe') },
    { label: '리썰 컴퍼니', value: 'lethal', names: ['Lethal Company'], icon: cdn('1167674267748540516', '4f1ee29121b9a0f4dfcc4ce6bb9bd5af') },
    { label: '테라리아', value: 'terraria', names: ['Terraria'], icon: cdn('1402418344912752671', '4c3c185abc0dfb4cb1ec5612de4d7366') },
    { label: '어몽 어스', value: 'amongus', names: ['Among Us'], icon: cdn('1402418440685486130', 'e6cf30ebdaf6e657f636f391b29f06f8') },
    { label: 'GTA 5', value: 'gta5', names: ['Grand Theft Auto V'] },
    { label: '마블 라이벌즈', value: 'marvelrivals', names: ['Marvel Rivals'], icon: cdn('1314395942253756416', '2dd7882b887306ab5afad03452869ad8') },
];

export const presetByValue = (v: string) => GAME_PRESETS.find(p => p.value === v);

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
let icons = new Map<string, string>();
let loadedAt = 0;
let loading: Promise<void> | undefined;
let triedAt = 0;

/** detectable 목록에서 이름 → 아이콘 주소 표를 만듭니다. (테스트용으로 따로 내보냄) */
export function buildIconMap(list: unknown): Map<string, string> {
    const map = new Map<string, string>();
    if (!Array.isArray(list)) return map;
    for (const a of list as any[]) {
        const hash = a?.icon_hash ?? a?.icon;
        if (!a || typeof a.id !== 'string' || typeof hash !== 'string' || typeof a.name !== 'string') continue;
        const url = cdn(a.id, hash);
        const keys = [a.name, ...(Array.isArray(a.aliases) ? a.aliases.map((x: any) => typeof x === 'string' ? x : x?.name) : [])];
        for (const k of keys) if (typeof k === 'string' && norm(k) && !map.has(norm(k))) map.set(norm(k), url);
    }
    return map;
}
export const setIconMap = (m: Map<string, string>) => { icons = m; loadedAt = Date.now(); };

export async function loadGameIcons(force = false) {
    if (!force && icons.size && Date.now() - loadedAt < 24 * 3_600_000) return;
    if (loading) return loading;
    if (!force && Date.now() - triedAt < 10 * 60_000) return; // 실패했으면 10분 동안 다시 받지 않음
    triedAt = Date.now();
    loading = (async () => {
        try {
            const res = await fetch('https://discord.com/api/v10/applications/detectable', { signal: AbortSignal.timeout(20_000) });
            if (!res.ok) throw new Error(String(res.status));
            const map = buildIconMap(await res.json());
            if (map.size) setIconMap(map);
        } catch (e) {
            console.error('[게임모집] 게임 아이콘 목록을 받지 못했어요:', e instanceof Error ? e.message : e);
        } finally { loading = undefined; }
    })();
    return loading;
}

/** 게임 이름(한국어 표시 이름이나 직접 적은 이름)으로 아이콘 주소를 찾습니다. */
export function findGameIcon(game: string): string | undefined {
    const preset = GAME_PRESETS.find(p => norm(p.label) === norm(game));
    if (preset?.icon) return preset.icon;
    const keys = preset ? preset.names : [game];
    for (const k of keys) { const u = icons.get(norm(k)); if (u) return u; }
    return undefined;
}
