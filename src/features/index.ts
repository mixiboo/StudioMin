import type { Client, Interaction } from 'discord.js';
import { guildIdOf, onFor, type BotRole } from '../bots';
import type { Level } from '../services/dashboardAccess';
import { categoriesForAction } from '../services/permCategories';
import { isFeatureBlocked, maintenanceReply, registerCommandParts } from '../services/maintenance';
import { FEATURE_MENU, SCREENS, tabIndex, type ScreenDef } from './meta';
import { actorOf, type Command, type FCtx, type Feature, type Run } from './kit';
import { isPress, press } from './joinpanel/core';
import { joinpanel, panelSection, startPanels } from './joinpanel/joinpanel';
import { adminguard } from './safety/adminguard';
import { hacked } from './safety/hacked';
import { impersonate } from './safety/impersonate';
import { night } from './safety/night';
import { phish } from './safety/phish';
import { privacymask } from './safety/privacymask';
import { seclog } from './safety/seclog';
import { appeal } from './sanction/appeal';
import { chlock } from './sanction/chlock';
import { pick } from './sanction/pick';
import { sanction } from './sanction/sanction';
import { tempban } from './sanction/tempban';
import { tickettype } from './support/tickettype';
import { rating } from './support/rating';
import { transcript } from './support/transcript';
import { faq } from './support/faq';
import { suggest } from './support/suggest';
import { readcheck } from './support/readcheck';
import { greetFeature } from './members/greet';
import { invites } from './members/invites';
import { rulequiz } from './members/rulequiz';
import { onboard } from './members/onboard';
import { inactive } from './members/inactive';
import { boost } from './members/boost';
import { weekly } from './ops/weekly';
import { calendar } from './ops/calendar';
import { emojiquiz } from './chatplay/emojiquiz';
import { story } from './chatplay/story';
import { topic } from './chatplay/topic';
import { typing } from './chatplay/typing';
import { capsule } from './memory/capsule';
import { dday } from './memory/dday';
import { hall } from './memory/hall';
import { diary } from './memory/diary';
import { petalbum } from './memory/petalbum';
import { findfriend } from './hangout/findfriend';
import { movies } from './hangout/movies';
import { voicefav } from './voice/voicefav';
import { entrance } from './voice/entrance';
import { checkup } from './health/checkup';
import { bump } from './promo/bump';
import { eventkit } from './promo/eventkit';
import { auction } from './together/auction';
import { bank } from './together/bank';
import { giftbox } from './together/giftbox';
import { goal } from './together/goal';
import { stamps } from './together/stamps';
import { soundboard } from './voice/soundboard';
import { duty } from './staff/duty';
import { todo } from './staff/todo';
import { quietch } from './tidy/quietch';
import { rolesweep } from './tidy/rolesweep';
import { copycfg } from './config/copycfg';
import { undo } from './config/undo';
import { inviteevent } from './members/inviteevent';
import { multicast } from './promo/multicast';
import { partner } from './promo/partner';
import { autothread } from './rules/autothread';
import { photoonly } from './rules/photoonly';
import { practice } from './sanction/practice';
import { nickrule } from './tidy/nickrule';
import { votemanager, votemember } from './vote';

// 새 기능들을 모아서 명령어, 대시보드 작업, 이벤트, 타이머로 이어 줘요. 다른 파일(index.ts, web/api.ts, deploy-commands.ts)은 여기 것만 써요.

/** 메시지 이벤트는 적힌 순서대로 처리해요. 앞 기능이 메시지를 지우면 뒤 기능은 건너뛰어요. */
export const FEATURES: Feature[] = [diary, petalbum, findfriend, movies, voicefav, hacked, phish, photoonly, privacymask, night, adminguard, impersonate, seclog, sanction, tempban, appeal, pick, chlock, tickettype, faq, suggest, readcheck, greetFeature, invites, onboard, inactive, boost, weekly, calendar, capsule, entrance, checkup, bump, goal, stamps, giftbox, bank, auction, emojiquiz, typing, story, topic, dday, hall, soundboard, eventkit, rating, transcript, rulequiz, duty, todo, quietch, rolesweep, copycfg, undo, nickrule, autothread, inviteevent, partner, multicast, practice, votemember, votemanager, joinpanel];
startPanels(FEATURES);

/** 앞 기능이 멈출 수 있는 이벤트 */
const IN_ORDER = new Set(['messageCreate', 'messageUpdate']);

export function makeRegistry(list: Feature[], screens: ScreenDef[]) {
    const tabs = tabIndex(screens), info = (f: Feature) => { const t = tabs[f.id]; if (!t) throw new Error(`meta.ts에 없는 기능이에요: ${f.id}`); return t; };
    const blocked = (f: Feature, userId?: string, guildId?: string | null) => isFeatureBlocked(info(f).bot, info(f).maint, { userId, guildId, part: f.id });
    const byId = new Map(list.map(f => [f.id, f]));
    const isOn = (f: Feature, guildId: string): boolean | null => f.isOn ? f.isOn(guildId) : f.store && 'enabled' in f.store.fields ? !!(f.store.settings(guildId) as any).enabled : null;

    const actions: Record<string, Run> = {}, level: Record<string, Level> = {};
    for (const f of list) {
        const base = info(f).level;
        // 대시보드는 적은 값을 v에 담아 보내요. 칸 이름이 action이어도 작업 이름과 섞이지 않아요.
        const put = (name: string, run: Run, lv: Level) => { actions[`${f.id}.${name}`] = c => run(c.b?.v && typeof c.b.v === 'object' ? { ...c, b: { ...c.b, ...c.b.v } } : c); level[`${f.id}.${name}`] = lv; };
        put('info', async c => {
            const list = await f.sections(c); if (!f.panel) return { sections: list };
            const at = list[0]?.kind === 'intro' ? 1 : 0; return { sections: [...list.slice(0, at), ...panelSection(c, f.id), ...list.slice(at)] }; // 소개 바로 아래에 채널 고르는 칸을 둬요
        }, base);
        if (f.store) put('save', async c => ({ notes: (await f.store!.save(c.guild, c.b, actorOf(c))).notes }), 'manager');
        for (const [n, r] of Object.entries(f.actions ?? {})) put(n, r, 'manager');
        for (const [n, r] of Object.entries(f.userActions ?? {})) put(n, r, 'user');
        for (const [n, r] of Object.entries(f.adminActions ?? {})) put(n, r, 'admin');
    }

    registerCommandParts(Object.fromEntries(list.flatMap(f => (f.commands ?? []).map(c => [c.data.name, f.id]))));
    const commands = Object.fromEntries(list.flatMap(f => f.commands ?? []).map(c => [c.data.name, c])) as Record<string, Command>;
    const menus = list.flatMap(f => (f.menus ?? []).map(m => ({ ...m, feature: f, bot: info(f).bot, command: FEATURE_MENU[m.data.name] })));

    /** 한 이벤트를 그 봇이 맡은 기능들에 넘겨요. 메시지는 차례로(지운 메시지는 뒤로 넘기지 않게), 나머지는 한꺼번에 넘겨요. 아무도 기다릴 일이 없으면 그 자리에서 끝나요. */
    function dispatch(bot: BotRole, event: string, args: unknown[], from = 0): unknown {
        const gid = guildIdOf(args);
        const fail = (f: Feature, e: unknown) => console.error(`[기능] ${info(f).name} ${event} 처리 실패:`, (e as Error)?.message ?? e);
        if (!IN_ORDER.has(event)) {
            const wait: Promise<unknown>[] = [];
            for (const f of list) {
                const fn = f.on?.[event]; if (!fn || info(f).bot !== bot || blocked(f, undefined, gid)) continue;
                try { const r = fn(...args); if (r instanceof Promise) wait.push(r.catch(e => fail(f, e))); } catch (e) { fail(f, e); }
            }
            return wait.length ? Promise.all(wait).then(() => undefined) : undefined;
        }
        for (let n = from; n < list.length; n++) {
            const f = list[n], fn = f.on?.[event];
            if (!fn || info(f).bot !== bot || blocked(f, undefined, gid)) continue;
            let r: unknown;
            try { r = fn(...args); } catch (e) { fail(f, e); continue; }
            if (r === true) return true;
            if (r instanceof Promise) return r.then(x => x === true ? true : dispatch(bot, event, args, n + 1), e => { fail(f, e); return dispatch(bot, event, args, n + 1); });
        }
        return undefined;
    }

    const busy = new Set<string>();
    return {
        actions, level, commands, menus, dispatch,
        eventNames: (bot: BotRole) => [...new Set(list.filter(f => info(f).bot === bot).flatMap(f => Object.keys(f.on ?? {})))],
        /** /api/guild에 넣을 화면 목록과 켜짐 표시 */
        state: (guildId: string, can: Record<string, boolean>) => screens.map(s => ({
            id: s.id, tabs: s.tabs.map(t => ({ t, mine: (t.cats ?? categoriesForAction(`${t.id}.save`) ?? []).some(c => can[c]) })).filter(x => x.mine || (x.t.level ?? s.level) === 'user').map(({ t, mine }) => ({ id: t.id, name: t.name, on: mine ? isOn(byId.get(t.id)!, guildId) : null })),
        })).filter(s => s.tabs.length),
        async interact(i: Interaction): Promise<boolean> {
            const x = i as any;
            if (i.isAutocomplete()) {
                const cmd = commands[x.commandName]; if (!cmd?.autocomplete) return false;
                try { await cmd.autocomplete(i); } catch (e) { console.error('[기능] 자동 완성 실패:', (e as Error)?.message); await i.respond([]).catch(() => {}); }
                return true;
            }
            if (typeof x.customId === 'string') {
                if (isPress(x.customId)) { await press(x); return true; }
                const [id, ...parts] = x.customId.split(':'), f = byId.get(id);
                if (!f?.interact) return false;
                await f.interact(i, parts); return true;
            }
            if (i.isContextMenuCommand()) {
                const m = menus.find(y => y.data.name === i.commandName); if (!m) return false;
                if (blocked(m.feature, i.user.id, i.guildId)) { await i.reply(maintenanceReply(m.bot, info(m.feature).maint, { guildId: i.guildId, part: m.feature.id })); return true; }
                await m.execute(i); return true;
            }
            return false;
        },
        /** 점검 중에도 돌아요. 잠근 채널이나 기간 차단이 제때 풀려야 하니까요(새로 시작하는 일은 각 기능이 점검을 확인해요). */
        async tick(client: Client, now = Date.now()) {
            await Promise.all(list.filter(f => f.tick && !busy.has(f.id)).map(async f => {
                busy.add(f.id);
                try { await f.tick!(client, now); } catch (e) { console.error(`[기능] ${info(f).name} 타이머 실패:`, (e as Error)?.message); } finally { busy.delete(f.id); }
            }));
        },
        flush() { for (const f of list) try { f.flush?.(); f.store?.flush(); } catch (e) { console.error(`[기능] ${info(f).name} 저장 실패:`, (e as Error)?.message); } },
    };
}
export const features = makeRegistry(FEATURES, SCREENS);

/** 봇 하나에 이벤트를 이어요. 이벤트마다 듣는 곳은 하나라서 기능이 늘어도 듣는 수가 늘지 않아요. */
export function registerFeatureEvents(client: Client) {
    for (const bot of ['manager', 'member'] as BotRole[]) for (const event of features.eventNames(bot)) onFor(client, bot, event, (...args) => { void features.dispatch(bot, event, args); });
}
export function startFeatures(client: Client) {
    const t = setInterval(() => { void features.tick(client); }, 15_000); t.unref();
    const f = setInterval(() => features.flush(), 60_000); f.unref();
}
export type { FCtx, Feature };
