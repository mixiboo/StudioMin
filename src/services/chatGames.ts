// 채널 하나에서는 게임도 하나만 해요. 미니게임(funGames.ts)과 채팅 놀이(features/chatplay)가 서로 겹치지 않게 여기에 적어 둬요.
export interface ChatGame { guildId: string; name: string; hostId: string; stop: () => unknown }
const live = new Map<string, ChatGame>();
export const chatGame = (channelId: string) => live.get(channelId) ?? null;
export const startChatGame = (channelId: string, g: ChatGame) => { live.set(channelId, g); };
export const endChatGame = (channelId: string) => live.delete(channelId);
