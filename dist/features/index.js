"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.features = exports.FEATURES = void 0;
exports.makeRegistry = makeRegistry;
exports.registerFeatureEvents = registerFeatureEvents;
exports.startFeatures = startFeatures;
const bots_1 = require("../bots");
const permCategories_1 = require("../services/permCategories");
const maintenance_1 = require("../services/maintenance");
const meta_1 = require("./meta");
const kit_1 = require("./kit");
const core_1 = require("./joinpanel/core");
const joinpanel_1 = require("./joinpanel/joinpanel");
const adminguard_1 = require("./safety/adminguard");
const hacked_1 = require("./safety/hacked");
const impersonate_1 = require("./safety/impersonate");
const night_1 = require("./safety/night");
const phish_1 = require("./safety/phish");
const privacymask_1 = require("./safety/privacymask");
const seclog_1 = require("./safety/seclog");
const appeal_1 = require("./sanction/appeal");
const chlock_1 = require("./sanction/chlock");
const pick_1 = require("./sanction/pick");
const sanction_1 = require("./sanction/sanction");
const tempban_1 = require("./sanction/tempban");
const tickettype_1 = require("./support/tickettype");
const rating_1 = require("./support/rating");
const transcript_1 = require("./support/transcript");
const faq_1 = require("./support/faq");
const suggest_1 = require("./support/suggest");
const readcheck_1 = require("./support/readcheck");
const greet_1 = require("./members/greet");
const invites_1 = require("./members/invites");
const rulequiz_1 = require("./members/rulequiz");
const onboard_1 = require("./members/onboard");
const inactive_1 = require("./members/inactive");
const boost_1 = require("./members/boost");
const weekly_1 = require("./ops/weekly");
const calendar_1 = require("./ops/calendar");
const emojiquiz_1 = require("./chatplay/emojiquiz");
const story_1 = require("./chatplay/story");
const topic_1 = require("./chatplay/topic");
const typing_1 = require("./chatplay/typing");
const capsule_1 = require("./memory/capsule");
const dday_1 = require("./memory/dday");
const hall_1 = require("./memory/hall");
const diary_1 = require("./memory/diary");
const petalbum_1 = require("./memory/petalbum");
const findfriend_1 = require("./hangout/findfriend");
const movies_1 = require("./hangout/movies");
const voicefav_1 = require("./voice/voicefav");
const entrance_1 = require("./voice/entrance");
const checkup_1 = require("./health/checkup");
const bump_1 = require("./promo/bump");
const eventkit_1 = require("./promo/eventkit");
const auction_1 = require("./together/auction");
const bank_1 = require("./together/bank");
const giftbox_1 = require("./together/giftbox");
const goal_1 = require("./together/goal");
const stamps_1 = require("./together/stamps");
const soundboard_1 = require("./voice/soundboard");
const duty_1 = require("./staff/duty");
const todo_1 = require("./staff/todo");
const quietch_1 = require("./tidy/quietch");
const rolesweep_1 = require("./tidy/rolesweep");
const copycfg_1 = require("./config/copycfg");
const undo_1 = require("./config/undo");
const inviteevent_1 = require("./members/inviteevent");
const multicast_1 = require("./promo/multicast");
const partner_1 = require("./promo/partner");
const autothread_1 = require("./rules/autothread");
const photoonly_1 = require("./rules/photoonly");
const practice_1 = require("./sanction/practice");
const nickrule_1 = require("./tidy/nickrule");
const vote_1 = require("./vote");
exports.FEATURES = [diary_1.diary, petalbum_1.petalbum, findfriend_1.findfriend, movies_1.movies, voicefav_1.voicefav, hacked_1.hacked, phish_1.phish, photoonly_1.photoonly, privacymask_1.privacymask, night_1.night, adminguard_1.adminguard, impersonate_1.impersonate, seclog_1.seclog, sanction_1.sanction, tempban_1.tempban, appeal_1.appeal, pick_1.pick, chlock_1.chlock, tickettype_1.tickettype, faq_1.faq, suggest_1.suggest, readcheck_1.readcheck, greet_1.greetFeature, invites_1.invites, onboard_1.onboard, inactive_1.inactive, boost_1.boost, weekly_1.weekly, calendar_1.calendar, capsule_1.capsule, entrance_1.entrance, checkup_1.checkup, bump_1.bump, goal_1.goal, stamps_1.stamps, giftbox_1.giftbox, bank_1.bank, auction_1.auction, emojiquiz_1.emojiquiz, typing_1.typing, story_1.story, topic_1.topic, dday_1.dday, hall_1.hall, soundboard_1.soundboard, eventkit_1.eventkit, rating_1.rating, transcript_1.transcript, rulequiz_1.rulequiz, duty_1.duty, todo_1.todo, quietch_1.quietch, rolesweep_1.rolesweep, copycfg_1.copycfg, undo_1.undo, nickrule_1.nickrule, autothread_1.autothread, inviteevent_1.inviteevent, partner_1.partner, multicast_1.multicast, practice_1.practice, vote_1.votemember, vote_1.votemanager, joinpanel_1.joinpanel];
(0, joinpanel_1.startPanels)(exports.FEATURES);
const IN_ORDER = new Set(['messageCreate', 'messageUpdate']);
function makeRegistry(list, screens) {
    const tabs = (0, meta_1.tabIndex)(screens), info = (f) => { const t = tabs[f.id]; if (!t)
        throw new Error(`meta.ts에 없는 기능이에요: ${f.id}`); return t; };
    const blocked = (f, userId, guildId) => (0, maintenance_1.isFeatureBlocked)(info(f).bot, info(f).maint, { userId, guildId, part: f.id });
    const byId = new Map(list.map(f => [f.id, f]));
    const isOn = (f, guildId) => f.isOn ? f.isOn(guildId) : f.store && 'enabled' in f.store.fields ? !!f.store.settings(guildId).enabled : null;
    const actions = {}, level = {};
    for (const f of list) {
        const base = info(f).level;
        const put = (name, run, lv) => { actions[`${f.id}.${name}`] = c => run(c.b?.v && typeof c.b.v === 'object' ? { ...c, b: { ...c.b, ...c.b.v } } : c); level[`${f.id}.${name}`] = lv; };
        put('info', async (c) => {
            const list = await f.sections(c);
            if (!f.panel)
                return { sections: list };
            const at = list[0]?.kind === 'intro' ? 1 : 0;
            return { sections: [...list.slice(0, at), ...(0, joinpanel_1.panelSection)(c, f.id), ...list.slice(at)] };
        }, base);
        if (f.store)
            put('save', async (c) => ({ notes: (await f.store.save(c.guild, c.b, (0, kit_1.actorOf)(c))).notes }), 'manager');
        for (const [n, r] of Object.entries(f.actions ?? {}))
            put(n, r, 'manager');
        for (const [n, r] of Object.entries(f.userActions ?? {}))
            put(n, r, 'user');
        for (const [n, r] of Object.entries(f.adminActions ?? {}))
            put(n, r, 'admin');
    }
    (0, maintenance_1.registerCommandParts)(Object.fromEntries(list.flatMap(f => (f.commands ?? []).map(c => [c.data.name, f.id]))));
    const commands = Object.fromEntries(list.flatMap(f => f.commands ?? []).map(c => [c.data.name, c]));
    const menus = list.flatMap(f => (f.menus ?? []).map(m => ({ ...m, feature: f, bot: info(f).bot, command: meta_1.FEATURE_MENU[m.data.name] })));
    function dispatch(bot, event, args, from = 0) {
        const gid = (0, bots_1.guildIdOf)(args);
        const fail = (f, e) => console.error(`[기능] ${info(f).name} ${event} 처리 실패:`, e?.message ?? e);
        if (!IN_ORDER.has(event)) {
            const wait = [];
            for (const f of list) {
                const fn = f.on?.[event];
                if (!fn || info(f).bot !== bot || blocked(f, undefined, gid))
                    continue;
                try {
                    const r = fn(...args);
                    if (r instanceof Promise)
                        wait.push(r.catch(e => fail(f, e)));
                }
                catch (e) {
                    fail(f, e);
                }
            }
            return wait.length ? Promise.all(wait).then(() => undefined) : undefined;
        }
        for (let n = from; n < list.length; n++) {
            const f = list[n], fn = f.on?.[event];
            if (!fn || info(f).bot !== bot || blocked(f, undefined, gid))
                continue;
            let r;
            try {
                r = fn(...args);
            }
            catch (e) {
                fail(f, e);
                continue;
            }
            if (r === true)
                return true;
            if (r instanceof Promise)
                return r.then(x => x === true ? true : dispatch(bot, event, args, n + 1), e => { fail(f, e); return dispatch(bot, event, args, n + 1); });
        }
        return undefined;
    }
    const busy = new Set();
    return {
        actions, level, commands, menus, dispatch,
        eventNames: (bot) => [...new Set(list.filter(f => info(f).bot === bot).flatMap(f => Object.keys(f.on ?? {})))],
        state: (guildId, can) => screens.map(s => ({
            id: s.id, tabs: s.tabs.map(t => ({ t, mine: (t.cats ?? (0, permCategories_1.categoriesForAction)(`${t.id}.save`) ?? []).some(c => can[c]) })).filter(x => x.mine || (x.t.level ?? s.level) === 'user').map(({ t, mine }) => ({ id: t.id, name: t.name, on: mine ? isOn(byId.get(t.id), guildId) : null })),
        })).filter(s => s.tabs.length),
        async interact(i) {
            const x = i;
            if (i.isAutocomplete()) {
                const cmd = commands[x.commandName];
                if (!cmd?.autocomplete)
                    return false;
                try {
                    await cmd.autocomplete(i);
                }
                catch (e) {
                    console.error('[기능] 자동 완성 실패:', e?.message);
                    await i.respond([]).catch(() => { });
                }
                return true;
            }
            if (typeof x.customId === 'string') {
                if ((0, core_1.isPress)(x.customId)) {
                    await (0, core_1.press)(x);
                    return true;
                }
                const [id, ...parts] = x.customId.split(':'), f = byId.get(id);
                if (!f?.interact)
                    return false;
                await f.interact(i, parts);
                return true;
            }
            if (i.isContextMenuCommand()) {
                const m = menus.find(y => y.data.name === i.commandName);
                if (!m)
                    return false;
                if (blocked(m.feature, i.user.id, i.guildId)) {
                    await i.reply((0, maintenance_1.maintenanceReply)(m.bot, info(m.feature).maint, { guildId: i.guildId, part: m.feature.id }));
                    return true;
                }
                await m.execute(i);
                return true;
            }
            return false;
        },
        async tick(client, now = Date.now()) {
            await Promise.all(list.filter(f => f.tick && !busy.has(f.id)).map(async (f) => {
                busy.add(f.id);
                try {
                    await f.tick(client, now);
                }
                catch (e) {
                    console.error(`[기능] ${info(f).name} 타이머 실패:`, e?.message);
                }
                finally {
                    busy.delete(f.id);
                }
            }));
        },
        flush() { for (const f of list)
            try {
                f.flush?.();
                f.store?.flush();
            }
            catch (e) {
                console.error(`[기능] ${info(f).name} 저장 실패:`, e?.message);
            } },
    };
}
exports.features = makeRegistry(exports.FEATURES, meta_1.SCREENS);
function registerFeatureEvents(client) {
    for (const bot of ['manager', 'member'])
        for (const event of exports.features.eventNames(bot))
            (0, bots_1.onFor)(client, bot, event, (...args) => { void exports.features.dispatch(bot, event, args); });
}
function startFeatures(client) {
    const t = setInterval(() => { void exports.features.tick(client); }, 15000);
    t.unref();
    const f = setInterval(() => exports.features.flush(), 60000);
    f.unref();
}
