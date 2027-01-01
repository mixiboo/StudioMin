import { isFeatureBlocked } from './services/maintenance';
import { cleanOnLeave } from './utils/jsonStore';
import { Client, EmbedBuilder, type Message, type TextBasedChannel } from 'discord.js';
import * as fs from 'fs';
import * as path from 'path';

const GIVEAWAYS_FILE = process.env.GIVEAWAYS_FILE ? path.resolve(process.env.GIVEAWAYS_FILE) : path.join(process.cwd(), 'giveaways.json');
export interface GiveawayData { messageId:string; channelId:string; guildId:string; prize:string; winnerCount:number; endTime:number; hostId:string; isActive:boolean; winners?:string[]; endedAt?:number; }
/** 끝난 추첨은 이 기간 동안 대시보드에 남았다가 자동으로 지워져요. */
export const KEEP_ENDED_MS = 7 * 86_400_000;
const activeTimers = new Map<string, NodeJS.Timeout>();
const ending = new Set<string>();

export function loadGiveaways(): GiveawayData[] { try { if (!fs.existsSync(GIVEAWAYS_FILE)) { fs.writeFileSync(GIVEAWAYS_FILE,'[]','utf-8'); return []; } return JSON.parse(fs.readFileSync(GIVEAWAYS_FILE,'utf-8')); } catch { return []; } }
export function saveGiveaways(giveaways: GiveawayData[]) { fs.writeFileSync(GIVEAWAYS_FILE + '.tmp', JSON.stringify(giveaways,null,2),'utf-8'); fs.renameSync(GIVEAWAYS_FILE + '.tmp', GIVEAWAYS_FILE); }
/** 끝난 시각(예전 기록은 마감 시각으로 대신해요) */
export const endedAtOf = (g: GiveawayData) => g.endedAt ?? g.endTime;

/** 🎉 반응을 누른 사람을 100명씩 끝까지 불러와요. */
async function participantsOf(message: Message): Promise<string[]> {
    const reaction = message.reactions.cache.get('🎉');
    if (!reaction) return [];
    const ids: string[] = [];
    let after: string | undefined;
    for (let n = 0; n < 50; n++) {
        const page = await reaction.users.fetch({ limit: 100, after });
        for (const u of page.values()) if (!u.bot) ids.push(u.id);
        if (page.size < 100) break;
        after = page.lastKey();
    }
    return [...new Set(ids)];
}
function pick(ids: string[], count: number) {
    const a = [...ids];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, Math.min(count, a.length));
}

export type EndResult = { ended: boolean; winners: string[]; notice?: string };

/**
 * 추첨을 끝내고 당첨자를 뽑아요.
 * 채널이나 메시지가 없어졌거나 메시지를 고치지 못해도 추첨은 끝난 것으로 저장해서, 계속 '진행 중'으로 남지 않게 해요.
 */
export async function endGiveaway(client: Client, messageId: string): Promise<EndResult> {
    if (ending.has(messageId)) return { ended: false, winners: [], notice: '이미 끝내는 중이에요.' };
    ending.add(messageId);
    try {
        cancelGiveaway(messageId);
        const g0 = loadGiveaways().find(g => g.messageId === messageId);
        if (!g0) return { ended: false, winners: [], notice: '추첨을 찾지 못했어요.' };
        if (!g0.isActive) return { ended: false, winners: g0.winners || [], notice: '이미 끝난 추첨이에요.' };

        let winners: string[] = [], participants = 0, notice: string | undefined;
        const channel = await client.channels.fetch(g0.channelId).catch(() => null) as TextBasedChannel | null;
        if (!channel?.isTextBased() || !('send' in channel)) notice = '추첨 채널을 찾지 못해서 당첨자 없이 끝냈어요.';
        else {
            const message = await channel.messages.fetch({ message: messageId, force: true }).catch(() => null);
            if (!message) notice = '추첨 메시지가 지워져 있어서 당첨자 없이 끝냈어요.';
            else {
                let ids: string[] = [];
                try { ids = await participantsOf(message); } catch (e) { console.error('추첨 참가자 불러오기 실패:', (e as Error)?.message || e); notice = '참가자를 불러오지 못해서 당첨자 없이 끝냈어요.'; }
                participants = ids.length;
                winners = pick(ids, g0.winnerCount);
                await channel.send({ content: winners.length ? `🎉 축하합니다! ${winners.map(id => `<@${id}>`).join(', ')} 님!\n**${g0.prize}**에 당첨되셨습니다!` : '🎉 추첨이 종료되었습니다!\n\n참가자가 없어 당첨자가 없습니다.', reply: { messageReference: message.id, failIfNotExists: false } })
                    .catch(e => { console.error('추첨 결과 글 실패:', e?.message || e); notice ??= '결과 글을 올리지 못했어요. 봇 권한을 확인해주세요.'; });
                const embed = new EmbedBuilder().setTitle('🎉 추첨 종료 🎉').setDescription(`**경품:** ${g0.prize}`).addFields({ name: '당첨자 수', value: `${g0.winnerCount}명`, inline: true }, { name: '참가자 수', value: `${participants}명`, inline: true }, { name: '당첨자', value: winners.length ? winners.map(id => `<@${id}>`).join('\n').slice(0, 1024) : '당첨자 없음' }).setColor(0xFF0000).setTimestamp();
                await message.edit({ embeds: [embed] }).catch(e => { console.error('추첨 메시지 수정 실패:', e?.message || e); notice ??= '디스코드 추첨 메시지를 고치지 못했어요. 봇 권한을 확인해주세요.'; });
            }
        }
        // 위에서 기다리는 사이 다른 곳에서 바뀌었을 수 있으니 다시 읽어서 저장해요.
        const all = loadGiveaways(), i = all.findIndex(g => g.messageId === messageId);
        if (i !== -1) { all[i].isActive = false; all[i].winners = winners; all[i].endedAt = Date.now(); saveGiveaways(all); }
        return { ended: true, winners, notice };
    } catch (error) {
        console.error('추첨 종료 오류:', error);
        throw error;
    } finally { ending.delete(messageId); }
}

/** 끝난 추첨 기록을 지워요(디스코드 메시지는 그대로 둬요). */
export function deleteGiveaway(messageId: string, guildId?: string) {
    const all = loadGiveaways(), g = all.find(x => x.messageId === messageId && (!guildId || x.guildId === guildId));
    if (!g) return false;
    if (g.isActive) throw new Error('진행 중인 추첨은 먼저 끝낸 뒤에 지울 수 있어요.');
    saveGiveaways(all.filter(x => x !== g));
    return true;
}
/** 끝난 지 7일이 지난 추첨을 지워요. 지운 개수를 돌려줘요. */
export function cleanupGiveaways(now = Date.now()) {
    const all = loadGiveaways(), keep = all.filter(g => g.isActive || now - endedAtOf(g) < KEEP_ENDED_MS);
    if (keep.length !== all.length) saveGiveaways(keep);
    return all.length - keep.length;
}

const endQuietly = (client: Client, messageId: string) => { endGiveaway(client, messageId).catch(() => {}); };
export function scheduleGiveaway(client: Client,messageId:string,endTime:number){ cancelGiveaway(messageId); const left=endTime-Date.now(), paused=isFeatureBlocked('member','events'); if(left<=0&&!paused) endQuietly(client,messageId); else { /* 점검하는 동안에는 끝내지 않고, 점검이 끝나면 바로 뽑아요. */ const t=setTimeout(()=>scheduleGiveaway(client,messageId,endTime),Math.min(Math.max(left,paused?15_000:0),2_147_000_000)); activeTimers.set(messageId,t); } }
export function cancelGiveaway(messageId:string){ const t=activeTimers.get(messageId); if(t){clearTimeout(t);activeTimers.delete(messageId);} }
let cleanTimer: NodeJS.Timeout | undefined;
export function restoreGiveaways(client:Client){
    for(const g of loadGiveaways().filter(g=>g.isActive)) scheduleGiveaway(client,g.messageId,g.endTime);
    const clean = () => { try { const n = cleanupGiveaways(); if (n) console.log(`끝난 지 7일 지난 추첨 ${n}개를 지웠어요.`); } catch { console.error('추첨 정리 실패'); } };
    clean(); if (!cleanTimer) { cleanTimer = setInterval(clean, 3_600_000); cleanTimer.unref(); }
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const all = loadGiveaways(), mine = all.filter(g => g.guildId === id);
    for (const g of mine) cancelGiveaway(g.messageId);
    if (mine.length) saveGiveaways(all.filter(g => g.guildId !== id));
    return mine.length > 0;
});
