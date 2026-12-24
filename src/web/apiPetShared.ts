import type { Client, Guild, GuildMember } from 'discord.js';
import { progress, takeNews } from '../services/playRun';
import { touchPanel } from '../services/petRun';

// 펫 화면의 웹 작업(apiPet.ts, apiPetHouse.ts)이 함께 쓰는 것

export type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const ID = /^\d{5,25}$/;
/** 디스코드 글 꾸밈 표시를 떼요. */
export const bare = (s: string) => s.replace(/\*\*|\\(?=[^\w\s])/g, '');
export const uid = (v: unknown) => { const s = String(v || ''); if (!ID.test(s)) throw new Error('멤버를 골라 주세요.'); return s; };
/** 뱃지를 확인하고, 그사이 생긴 소식을 문구 뒤에 붙여요. */
export const done = (c: Ctx, lines: string[], extra: object = {}) => { progress(c.guild.id, c.userId); touchPanel(c.guild.id); return { message: bare([...lines, ...takeNews(c.guild.id, c.userId)].filter(Boolean).join('\n')), ...extra }; };
