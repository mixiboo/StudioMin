import type { Client } from 'discord.js';

// 봇을 만든 사람과, 처음 바탕이 된 오픈소스의 출처예요. /도움말, /핑, 대시보드 가이드 화면이 같이 써요.
// MIT 라이선스 고지와 봇 목록 사이트 규칙 때문에 필요한 표시라 지우지 말아 주세요. 봇 목록 심사에서는 도움말에 만든 사람의 디스코드 이름이 있는지 봐요.

export const DEVELOPER = '_unxlo';
export const SUPPORT_URL = 'https://discord.gg/re3qbrtVuk';
export const REPO_URL = 'https://github.com/mixiboo/StudioMin';
export const OPEN_SOURCE = { name: 'template-djs-boilerplate', author: 'dishostkr', license: 'MIT', url: 'https://github.com/dishostkr/template-djs-boilerplate' } as const;
export const sourceLine = () => `이 봇은 ${OPEN_SOURCE.author}의 [${OPEN_SOURCE.name}](${OPEN_SOURCE.url}) (${OPEN_SOURCE.license} 라이선스)를 바탕으로 만들었어요.`;

const owners = new WeakMap<Client, string>();
/** 만든 사람 표시: 이름(아이디). 디스코드에서 봇 주인을 읽고, 읽지 못하면 적어 둔 이름을 써요. */
export async function developerTag(client: Client): Promise<string> {
    const saved = owners.get(client); if (saved) return saved;
    try {
        const owner = (await client.application!.fetch()).owner;
        const user = owner && 'members' in owner ? (owner.ownerId ? owner.members.get(owner.ownerId)?.user : null) : owner;
        if (user?.username) { const tag = `${user.username} (${user.id})`; owners.set(client, tag); return tag; }
    } catch { /* 잠깐 못 읽은 것이라 다음에 다시 읽어요 */ }
    return DEVELOPER;
}
