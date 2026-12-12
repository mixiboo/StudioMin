import type { Client, Guild, GuildMember } from 'discord.js';
import { applyTemplate, catalog, lastSummary, preview, undoTemplate } from '../services/manageTemplates';

// 웹 대시보드 '관리 템플릿' 화면. 디스코드 /관리템플릿 명령어와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

export function manageTplState(guild: Guild) {
    return { catalog: catalog(), last: lastSummary(guild.id) };
}

const sample = (c: Ctx) => {
    const u = c.member?.user ?? c.client.users.cache.get(c.userId);
    return { mention: c.member ? `@${c.member.displayName}` : '@새 멤버', username: u?.username ?? '새 멤버', avatar: u?.displayAvatarURL?.() ?? null };
};

export const manageTplActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'mtpl.preview': c => preview(c.guild, c.b, sample(c)),
    'mtpl.apply': c => applyTemplate(c.guild, c.b, c.userId),
    'mtpl.undo': c => undoTemplate(c.guild),
};
