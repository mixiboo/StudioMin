"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sourceLine = exports.OPEN_SOURCE = exports.REPO_URL = exports.SUPPORT_URL = exports.DEVELOPER = void 0;
exports.developerTag = developerTag;
exports.DEVELOPER = '_unxlo';
exports.SUPPORT_URL = 'https://discord.gg/re3qbrtVuk';
exports.REPO_URL = 'https://github.com/mixiboo/StudioMin';
exports.OPEN_SOURCE = { name: 'template-djs-boilerplate', author: 'dishostkr', license: 'MIT', url: 'https://github.com/dishostkr/template-djs-boilerplate' };
const sourceLine = () => `이 봇은 ${exports.OPEN_SOURCE.author}의 [${exports.OPEN_SOURCE.name}](${exports.OPEN_SOURCE.url}) (${exports.OPEN_SOURCE.license} 라이선스)를 바탕으로 만들었어요.`;
exports.sourceLine = sourceLine;
const owners = new WeakMap();
async function developerTag(client) {
    const saved = owners.get(client);
    if (saved)
        return saved;
    try {
        const owner = (await client.application.fetch()).owner;
        const user = owner && 'members' in owner ? (owner.ownerId ? owner.members.get(owner.ownerId)?.user : null) : owner;
        if (user?.username) {
            const tag = `${user.username} (${user.id})`;
            owners.set(client, tag);
            return tag;
        }
    }
    catch { }
    return exports.DEVELOPER;
}
