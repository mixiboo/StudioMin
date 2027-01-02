import { settingChanged } from '../utils/settingWatch';
import { PERM_NAME, whyFailed } from '../utils/botPerms';
import path from 'node:path';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle,
    type ChatInputCommandInteraction, type Client, type Guild, type GuildMember, type SlashCommandSubcommandBuilder,
} from 'discord.js';
import { guildFor, type BotRole } from '../bots';
import { commandDecision, pressGranted, type Level } from '../services/dashboardAccess';
import { commandInfo } from '../services/commandCatalog';
import { categoryForCustomId, permCategory } from '../services/permCategories';
import { isFeatureBlocked } from '../services/maintenance';
import { checkRole, ensureStaffChannel, intIn, isStaff, type Actor } from '../services/opsShared';
import { guildStore } from '../utils/jsonStore';
import { withDashboard } from '../utils/dashboardLink';
import { josa } from '../utils/josa';
import { FEATURE_MENU, FEATURE_TAB, JOIN_PANELS } from './meta';

// 새 기능들이 함께 쓰는 뼈대예요.
// - 설정 칸(F): 기본값, 검사, 디스코드 명령어 옵션, 대시보드 입력 칸을 한 번만 적으면 모두 만들어져요.
// - featureStore: 서버별 설정과 기록을 data/f-<이름>.json에 저장해요.
// - 화면(Section): 대시보드에 보여 줄 카드예요. public/admin.html의 KX가 그려요.
// - 답장(answer, card, btn): 디스코드 답장 모양과 오류 안내를 한곳에서 정해요.

// ── 설정 칸 ──────────────────────────────────────────────
interface Common { label: string; /** 칸 아래 작은 설명 */ hint?: string; /** 디스코드 명령어 옵션 이름(비우면 명령어에는 안 나와요) */ slash?: string; /** 대시보드에서 묶어 보여 줄 제목 */ group?: string }
type Opt = Omit<Common, 'label'>;
interface AutoChannel { name: string; topic: string; when: (s: any) => boolean }
export type Field =
    | (Common & { t: 'toggle'; def: boolean })
    | (Common & { t: 'int'; def: number; lo: number; hi: number; unit?: string })
    | (Common & { t: 'text'; def: string; max: number; min?: number; ph?: string })
    | (Common & { t: 'area'; def: string; max: number; min?: number; ph?: string })
    | (Common & { t: 'select'; def: string; opts: Record<string, string> })
    | (Common & { t: 'channel'; def: string; kind: ChannelKind; auto?: AutoChannel; must?: boolean })
    | (Common & { t: 'channels'; def: string[]; kind: ChannelKind; max: number })
    | (Common & { t: 'role'; def: string; give?: boolean; must?: boolean })
    | (Common & { t: 'roles'; def: string[]; give?: boolean; max: number })
    | (Common & { t: 'time'; def: string })
    | (Common & { t: 'words'; def: string[]; max: number; len: number; ph?: string; norm?: (w: string) => string })
    | (Common & { t: 'rows'; def: any[]; cols: Fields; max: number; add?: string })
    | (Common & { t: 'datetime'; def: string })
    | (Common & { t: 'color'; def: string })
    | (Common & { t: 'member'; def: string; must?: boolean; byId?: boolean })
    | (Common & { t: 'members'; def: string[]; max: number; min?: number });
export type ChannelKind = 'text' | 'voice' | 'category' | 'any';
export type Fields = Record<string, Field>;
export type SettingsOf<S extends Fields> = { -readonly [K in keyof S]: S[K]['def'] };

type As<T extends Field['t'], D> = Extract<Field, { t: T }> & { def: D };
export const F = {
    toggle: (def: boolean, label: string, o: Opt = {}) => ({ t: 'toggle', def, label, ...o }) as As<'toggle', boolean>,
    int: (def: number, lo: number, hi: number, label: string, o: Opt & { unit?: string } = {}) => ({ t: 'int', def, lo, hi, label, ...o }) as As<'int', number>,
    text: (def: string, max: number, label: string, o: Opt & { min?: number; ph?: string } = {}) => ({ t: 'text', def, max, label, ...o }) as As<'text', string>,
    area: (def: string, max: number, label: string, o: Opt & { min?: number; ph?: string } = {}) => ({ t: 'area', def, max, label, ...o }) as As<'area', string>,
    select: <K extends string>(def: K, opts: Record<K, string>, label: string, o: Opt = {}) => ({ t: 'select', def, opts, label, ...o }) as unknown as As<'select', K>,
    channel: (label: string, o: Opt & { kind?: ChannelKind; auto?: AutoChannel; must?: boolean } = {}) => ({ t: 'channel', def: '', label, kind: 'text', ...o }) as As<'channel', string>,
    channels: (label: string, o: Opt & { kind?: ChannelKind; max?: number } = {}) => ({ t: 'channels', def: [], label, kind: 'text', max: 25, ...o }) as unknown as As<'channels', string[]>,
    role: (label: string, o: Opt & { give?: boolean; must?: boolean } = {}) => ({ t: 'role', def: '', label, ...o }) as As<'role', string>,
    roles: (label: string, o: Opt & { give?: boolean; max?: number } = {}) => ({ t: 'roles', def: [], label, max: 25, ...o }) as unknown as As<'roles', string[]>,
    time: (def: string, label: string, o: Opt = {}) => ({ t: 'time', def, label, ...o }) as As<'time', string>,
    words: (max: number, len: number, label: string, o: Opt & { ph?: string; norm?: (w: string) => string; def?: string[] } = {}) => ({ t: 'words', def: [], max, len, label, ...o }) as unknown as As<'words', string[]>,
    rows: <C extends Fields>(cols: C, max: number, label: string, o: Opt & { add?: string; def?: SettingsOf<C>[] } = {}) => ({ t: 'rows', def: [], cols, max, label, ...o }) as unknown as As<'rows', SettingsOf<C>[]>,
    datetime: (label: string, o: Opt = {}) => ({ t: 'datetime', def: '', label, ...o }) as As<'datetime', string>,
    color: (def: string, label: string, o: Opt = {}) => ({ t: 'color', def, label, ...o }) as As<'color', string>,
    member: (label: string, o: Opt & { must?: boolean; byId?: boolean } = {}) => ({ t: 'member', def: '', label, ...o }) as As<'member', string>,
    members: (max: number, label: string, o: Opt & { min?: number } = {}) => ({ t: 'members', def: [], max, label, ...o }) as unknown as As<'members', string[]>,
};
export const defaults = <S extends Fields>(fields: S): SettingsOf<S> => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, structuredClone(f.def)])) as SettingsOf<S>;

const TYPES: Record<ChannelKind, ChannelType[]> = {
    text: [ChannelType.GuildText, ChannelType.GuildAnnouncement], voice: [ChannelType.GuildVoice, ChannelType.GuildStageVoice], category: [ChannelType.GuildCategory],
    any: [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice, ChannelType.GuildForum],
};
const KIND_NAME: Record<ChannelKind, string> = { text: '채팅 채널', voice: '음성 채널', category: '카테고리', any: '채널' };
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 값 하나를 검사해서 저장할 모양으로 바꿔요. 디스코드에서 온 값도, 대시보드에서 온 값도 같은 규칙이에요. */
function readField(f: Field, v: unknown, guild: Guild, actor: Actor): unknown {
    const pick = () => new Error(`${josa(f.label, '을', '를')} 골라주세요.`);
    const channel = (x: unknown, kind: ChannelKind) => {
        const c = guild.channels.cache.get(String(x ?? ''));
        if (!c || !TYPES[kind].includes(c.type)) throw new Error(`${f.label}: ${josa(KIND_NAME[kind], '을', '를')} 다시 골라주세요.`);
        return c.id;
    };
    const role = (x: unknown, give?: boolean) => {
        if (give) return checkRole(guild, x, actor, true).id;
        const r = guild.roles.cache.get(String(x ?? '')); if (!r || r.id === guild.id) throw new Error(`${f.label}: 역할을 다시 골라주세요.`);
        return r.id;
    };
    const list = (x: unknown, max: number, min = 0) => {
        if (!Array.isArray(x)) throw pick();
        const out = [...new Set(x.map(String))]; if (out.length > max) throw new Error(`${josa(f.label, '은', '는')} ${max}개까지 고를 수 있어요.`);
        if (out.length < min) throw new Error(`${josa(f.label, '을', '를')} ${min}개 이상 골라주세요.`); return out;
    };
    const member = (x: unknown) => { const s = String(x ?? '').replace(/[<@!>\s]/g, ''); if (!/^\d{5,25}$/.test(s) && !guild.members.cache.has(s)) throw new Error(`${f.label}: 멤버를 골라주세요.`); return s; };
    switch (f.t) {
        case 'toggle': if (typeof v !== 'boolean') throw new Error(`${f.label} 값을 확인해주세요.`); return v;
        case 'int': return intIn(v, f.lo, f.hi, f.label);
        case 'text': case 'area': {
            const s = typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : null, min = f.min ?? 0;
            if (s === null || s.length > f.max || s.length < min) throw new Error(min ? `${josa(f.label, '은', '는')} ${min}~${f.max}자로 입력해주세요.` : `${josa(f.label, '은', '는')} ${f.max}자까지 쓸 수 있어요.`);
            return s;
        }
        case 'select': if (typeof v !== 'string' || !has(f.opts, v)) throw pick(); return v;
        case 'channel': if (!v) { if (f.must) throw pick(); return ''; } return channel(v, f.kind);
        case 'channels': return list(v, f.max).map(x => channel(x, f.kind));
        case 'role': if (!v) { if (f.must) throw pick(); return ''; } return role(v, f.give);
        case 'roles': return list(v, f.max).map(x => role(x, f.give));
        case 'time': { const s = String(v ?? '').trim().replace(/^(\d):/, '0$1:'); if (!HHMM.test(s)) throw new Error(`${josa(f.label, '은', '는')} 23:30처럼 시각으로 입력해주세요.`); return s; }
        case 'words': {
            const raw = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(/[\n,]/) : null; if (!raw) throw new Error(`${josa(f.label, '을', '를')} 확인해주세요.`);
            const out = [...new Set(raw.map(x => x.trim()).filter(Boolean).map(x => f.norm ? f.norm(x) : x))];
            if (out.length > f.max) throw new Error(`${josa(f.label, '은', '는')} ${f.max}개까지 넣을 수 있어요.`);
            const long = out.find(x => x.length > f.len); if (long) throw new Error(`${josa(f.label, '은', '는')} 하나에 ${f.len}자까지 쓸 수 있어요: ${long.slice(0, 30)}`);
            return out;
        }
        case 'rows': {
            if (!Array.isArray(v)) throw new Error(`${josa(f.label, '을', '를')} 확인해주세요.`);
            if (v.length > f.max) throw new Error(`${josa(f.label, '은', '는')} ${f.max}개까지 만들 수 있어요.`);
            return v.map(x => readFields(f.cols, x && typeof x === 'object' ? x : {}, guild, actor, true));
        }
        case 'datetime': { const s = String(v ?? ''), at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? Date.parse(s + ':00+09:00') : NaN; if (!Number.isFinite(at)) throw new Error(`${f.label}: 날짜와 시각을 골라주세요.`); return s; }
        case 'color': { const s = String(v ?? '').replace(/^#/, ''); if (!/^[0-9a-fA-F]{6}$/.test(s)) throw new Error(`${josa(f.label, '은', '는')} #5865F2 같은 6자리 값으로 입력해주세요.`); return '#' + s.toUpperCase(); }
        case 'member': if (!v) { if (f.must) throw pick(); return ''; } return member(v);
        case 'members': return list(v, f.max, f.min).map(member);
    }
}
/** 여러 칸을 한 번에 검사해요. all이면 보내지 않은 칸도 기본값으로 채워서 검사해요(새로 만들 때). */
export function readFields<S extends Fields>(fields: S, input: any, guild: Guild, actor: Actor, all: true): SettingsOf<S>;
export function readFields<S extends Fields>(fields: S, input: any, guild: Guild, actor: Actor, all?: boolean): Partial<SettingsOf<S>>;
export function readFields(fields: Fields, input: any, guild: Guild, actor: Actor, all = false): any {
    const out: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(fields)) {
        const given = input && has(input, k) && input[k] !== undefined;
        if (given || all) out[k] = readField(f, given ? input[k] : structuredClone(f.def), guild, actor);
    }
    return out;
}

// ── 저장소 ───────────────────────────────────────────────
interface StoreOptions<S> {
    /** 저장하기 전에 볼 규칙과 준비할 일. 어기면 한국어로 오류를 던져요. 글을 돌려주면 화면에 이어서 보여 줘요. */
    check?: (next: S, guild: Guild, before: S, actor: Actor) => unknown;
    /** 저장한 다음 할 일(끄면 되돌리기 등). 알려 줄 말이 있으면 돌려줘요. */
    after?: (guild: Guild, next: S, before: S, actor: Actor) => unknown;
}
export function featureStore<S extends Fields, D extends object>(name: string, fields: S, empty: () => D, o: StoreOptions<SettingsOf<S>> = {}) {
    type Saved = { s: Partial<SettingsOf<S>>; d: D };
    const store = guildStore<Saved>('', path.join(process.env.FEATURES_DIR || 'data', `f-${name}.json`), () => ({ s: {}, d: empty() }));
    const settings = (guildId: string): SettingsOf<S> => ({ ...defaults(fields), ...store.get(guildId).s });
    const made = {
        name, fields, settings, ids: store.ids, flush: store.flushIfDirty,
        /** 읽기 전용 기록. 바꿀 때는 update를 써요. */
        get: (guildId: string): D => ({ ...empty(), ...store.get(guildId).d }),
        update: <R>(guildId: string, fn: (d: D) => R): R => store.update(guildId, v => { v.d = { ...empty(), ...v.d }; return fn(v.d); }),
        /** 자주 바뀌는 숫자용: 메모리에서 바꾸고, 저장은 flush(타이머, 종료 때)가 해요. */
        touch: (guildId: string, fn: (d: D) => void) => store.touch(guildId, v => { v.d = { ...empty(), ...v.d }; fn(v.d); }),
        /** 검사 없이 설정 몇 칸만 바꿔요(봇이 스스로 바꿀 때). */
        patch: (guildId: string, p: Partial<SettingsOf<S>>) => { const before = settings(guildId); store.update(guildId, v => { v.s = { ...v.s, ...p }; }); settingChanged(name, guildId, before, settings(guildId)); },
        /** 받은 값을 검사하고 저장해요. 필요하면 알림 채널도 만들어요. notes는 화면에 이어서 보여 줄 말이에요. */
        async save(guild: Guild, input: any, actor: Actor): Promise<{ settings: SettingsOf<S>; notes: string[] }> {
            const before = settings(guild.id), next = { ...before, ...readFields(fields, input, guild, actor) } as SettingsOf<S>, notes: string[] = [];
            const say = (x: unknown) => { if (typeof x === 'string') notes.push(x); else if (Array.isArray(x)) notes.push(...x.map(String)); };
            say(await o.check?.(next, guild, before, actor));
            for (const [k, f] of Object.entries(fields)) {
                if (f.t !== 'channel' || !f.auto || !f.auto.when(next) || guild.channels.cache.has((next as any)[k])) continue;
                const r = await ensureStaffChannel(guild, f.auto.name, f.auto.topic); (next as any)[k] = r.id;
                notes.push(r.made ? `관리진만 보는 ${f.auto.name} 채널을 만들었어요.` : `알림은 ${f.auto.name} 채널에 올릴게요.`);
            }
            store.update(guild.id, v => { v.s = next; }); settingChanged(name, guild.id, before, next);
            say(await o.after?.(guild, next, before, actor));
            return { settings: next, notes };
        },
    };
    STORES.set(name, made as unknown as FeatureStore);
    return made;
}
/** 만들어진 저장소 모음(이름 → 저장소). 설정 복사처럼 여러 기능의 설정을 한꺼번에 다룰 때 써요. */
export const STORES = new Map<string, FeatureStore>();
export type FeatureStore = ReturnType<typeof featureStore<any, any>>;
/** 저장된 서버마다 그 일을 맡은 봇 쪽 서버를 찾아서 한 번씩 돌려요. 한 서버에서 실패해도 다음 서버로 넘어가요. */
export async function eachGuild(store: { ids: () => string[] }, bot: BotRole, client: Client, fn: (guild: Guild) => unknown) {
    for (const id of store.ids()) {
        const guild = guildFor(bot, id, client); if (!guild) continue;
        try { await fn(guild); } catch (e) { console.error('[기능] 서버 처리 실패:', (e as Error)?.message); }
    }
}

// ── 디스코드 명령어 옵션 ─────────────────────────────────
/** 설정 칸을 그대로 명령어 옵션으로 붙여요. 여러 개를 고르는 칸은 대시보드에서만 정해요. */
export function addOptions<T extends SlashCommandSubcommandBuilder>(sub: T, fields: Fields): T {
    for (const f of Object.values(fields)) {
        if (!f.slash) continue;
        const base = <B extends { setName(n: string): B; setDescription(d: string): B }>(b: B) => b.setName(f.slash!).setDescription((f.hint && `${f.label}: ${f.hint}`.length <= 100 ? `${f.label}: ${f.hint}` : f.label).slice(0, 100));
        if (f.t === 'toggle') sub.addBooleanOption(x => base(x));
        else if (f.t === 'int') sub.addIntegerOption(x => base(x).setMinValue(f.lo).setMaxValue(f.hi));
        else if (f.t === 'text' || f.t === 'area') sub.addStringOption(x => base(x).setMaxLength(f.max));
        else if (f.t === 'time') sub.addStringOption(x => base(x).setMaxLength(5));
        else if (f.t === 'select') sub.addStringOption(x => base(x).addChoices(...Object.entries(f.opts).slice(0, 25).map(([value, name]) => ({ name, value }))));
        else if (f.t === 'channel') sub.addChannelOption(x => base(x).addChannelTypes(...TYPES[f.kind] as any[]));
        else if (f.t === 'role') sub.addRoleOption(x => base(x));
    }
    return sub;
}
/** 명령어에서 적은 옵션만 골라서 설정 모양으로 읽어요. */
export function readOptions(i: ChatInputCommandInteraction, fields: Fields): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(fields)) {
        if (!f.slash) continue;
        const o = i.options, v = f.t === 'toggle' ? o.getBoolean(f.slash) : f.t === 'int' ? o.getInteger(f.slash) : f.t === 'channel' ? o.getChannel(f.slash)?.id : f.t === 'role' ? o.getRole(f.slash)?.id : o.getString(f.slash);
        if (v !== null && v !== undefined) out[k] = v;
    }
    return out;
}
/** 값 하나를 사람이 읽는 글로. web이면 디스코드 멘션 대신 이름을 써요. */
export function showValue(f: Field, v: any, web?: Guild): string {
    const ch = (id: string) => web ? '#' + (web.channels.cache.get(id)?.name ?? '없는 채널') : `<#${id}>`, ro = (id: string) => web ? '@' + (web.roles.cache.get(id)?.name ?? '없는 역할') : `<@&${id}>`;
    switch (f.t) {
        case 'toggle': return v ? '켜짐' : '꺼짐';
        case 'int': return `${Number(v).toLocaleString()}${f.unit ?? ''}`;
        case 'select': return f.opts[v] ?? '-';
        case 'channel': return v ? ch(v) : '정하지 않음';
        case 'role': return v ? ro(v) : '없음';
        case 'channels': return v.length ? v.map(ch).join(' ') : '없음';
        case 'roles': return v.length ? v.map(ro).join(' ') : '없음';
        case 'words': return v.length ? v.join(', ') : '없음';
        case 'rows': return `${v.length}개`;
        default: return String(v || '없음');
    }
}
/** 지금 설정을 여러 줄로 보여 줘요(디스코드 상태 화면). */
export function describe(fields: Fields, values: Record<string, any>, keys = Object.keys(fields)) {
    return keys.map(k => `• ${fields[k].label}: **${showValue(fields[k], values[k])}**`).join('\n').slice(0, 3500);
}

// ── 대시보드 화면 ────────────────────────────────────────
export interface FieldView { key: string; t: Field['t']; label: string; hint?: string; group?: string; value: unknown; lo?: number; hi?: number; unit?: string; min?: number; max?: number; len?: number; ph?: string; must?: boolean; byId?: boolean; give?: boolean; opts?: [string, string][]; cols?: FieldView[]; add?: string; /** 고른 채널·역할·멤버의 이름(대시보드 목록에 아직 없을 때 써요) */ names?: Record<string, string> }
export interface Btn { label: string; action?: string; data?: Record<string, unknown>; /** 누르면 한 번 더 물어봐요 */ confirm?: string; ok?: string; tone?: 'primary' | 'danger'; copy?: string; href?: string; go?: string; /** go로 연 화면에서 열 세부 항목 */ tab?: string; /** 누르면 창을 띄워 값을 받아요 */ ask?: FieldView[]; askTitle?: string }
export interface Item { title: string; sub?: string; text?: string; badge?: string; tone?: 'ok' | 'warn' | 'off'; avatar?: string | null; image?: string; buttons?: Btn[] }
export type Section =
    | { kind: 'intro'; text: string; on?: boolean | null; commands?: string[]; warn?: string[]; buttons?: Btn[] }
    | { kind: 'form'; title: string; note?: string; fields: FieldView[]; action: string; button?: string; data?: Record<string, unknown>; ok?: string; fresh?: boolean; /** 저장 옆에 둘 버튼 */ buttons?: Btn[] }
    | { kind: 'list'; title: string; note?: string; empty: string; items: Item[]; buttons?: Btn[]; grid?: boolean }
    | { kind: 'stats'; title?: string; items: { label: string; value: string; hint?: string }[] }
    | { kind: 'bars'; title: string; note?: string; empty?: string; items: { label: string; value: number; text?: string; mine?: boolean }[] }
    | { kind: 'line'; title: string; note?: string; points: { label: string; value: number }[]; unit?: string; max?: number }
    | { kind: 'table'; title: string; note?: string; head: string[]; rows: string[][]; empty: string }
    | { kind: 'note'; title?: string; text: string; tone?: 'ok' | 'warn'; buttons?: Btn[] }
    | { kind: 'image'; title?: string; src: string; alt: string; note?: string; buttons?: Btn[] };
/** 작업 결과. toast는 잠깐 뜨는 말, notes는 이어서 보여 줄 말, show는 창에 띄울 화면이에요. */
export interface ActionResult { toast?: string; notes?: string[]; show?: Section[]; title?: string }

export function fieldViews(fields: Fields, values: Record<string, any>, guild: Guild): FieldView[] {
    return Object.entries(fields).map(([key, f]) => {
        const v: FieldView = { key, t: f.t, label: f.label, value: values[key] ?? f.def };
        if (f.hint) v.hint = f.hint; if (f.group) v.group = f.group;
        for (const k of ['lo', 'hi', 'unit', 'min', 'max', 'len', 'ph', 'must', 'byId', 'add', 'give'] as const) if ((f as any)[k] !== undefined) (v as any)[k] = (f as any)[k];
        if (f.t === 'select') v.opts = Object.entries(f.opts);
        // 채팅 채널과 역할 목록은 대시보드가 이미 갖고 있어요. 음성 채널과 카테고리만 여기서 보내요.
        if ((f.t === 'channel' || f.t === 'channels') && f.kind !== 'text') v.opts = [...guild.channels.cache.values()].filter(c => TYPES[f.kind].includes(c.type)).sort((a: any, b: any) => (a.rawPosition ?? 0) - (b.rawPosition ?? 0)).map(c => [c.id, c.name]);
        const ids = f.t === 'channel' || f.t === 'role' || f.t === 'member' ? [v.value] : f.t === 'channels' || f.t === 'roles' || f.t === 'members' ? v.value as string[] : [];
        const named = ids.filter(Boolean).map(id => [id, f.t.startsWith('member') ? nameOf(guild, id as string) : f.t.startsWith('role') ? guild.roles.cache.get(id as string)?.name : guild.channels.cache.get(id as string)?.name]).filter(x => x[1]);
        if (named.length) v.names = Object.fromEntries(named);
        if (f.t === 'rows') v.cols = fieldViews(f.cols, defaults(f.cols), guild);
        return v;
    });
}
export function formSection(title: string, fields: Fields, values: Record<string, any>, guild: Guild, o: { action: string; note?: string; button?: string; data?: Record<string, unknown>; ok?: string; fresh?: boolean; keys?: string[] }): Extract<Section, { kind: 'form' }> {
    const { keys, ...rest } = o, use = keys ? Object.fromEntries(keys.map(k => [k, fields[k]])) : fields;
    return { kind: 'form', title, fields: fieldViews(use, values, guild), ...rest };
}

// ── 디스코드 답장 ────────────────────────────────────────
const TONES = { info: 0xB9A7F5, ok: 0x8FD19E, warn: 0xF3CF8A, alarm: 0xF29A9A, blue: 0x97C9F0, pink: 0xF7A8C8 };
export type Tone = keyof typeof TONES;
/** 새 기능이 올리는 임베드는 모두 이 함수로 만들어요. 모양을 바꾸려면 여기만 고치면 돼요. */
export function card(tone: Tone, title: string, text = '', fields: [name: string, value: string, inline?: boolean][] = []) {
    const e = new EmbedBuilder().setColor(TONES[tone]).setTitle(title.slice(0, 256));
    if (text) e.setDescription(text.slice(0, 4000));
    if (fields.length) e.addFields(fields.slice(0, 25).map(([name, value, inline]) => ({ name: name.slice(0, 256), value: (value || '-').slice(0, 1024), inline: !!inline })));
    return e;
}
const STYLES = { gray: ButtonStyle.Secondary, blue: ButtonStyle.Primary, green: ButtonStyle.Success, red: ButtonStyle.Danger };
export const btn = (customId: string, label: string, style: keyof typeof STYLES = 'gray', o: { emoji?: string; off?: boolean } = {}) => { const b = new ButtonBuilder().setCustomId(customId).setLabel(label.slice(0, 80)).setStyle(STYLES[style]).setDisabled(!!o.off); if (o.emoji) b.setEmoji(o.emoji); return b; };
export const row = (...list: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(list);
const lastShown = new Map<string, number>();
/** 채널에 올리는 버튼을 여럿이 마구 눌러 도배되지 않게, 채널마다 10초에 한 번만 해요. */
export function slowly(i: { channelId: string }, what: string, sec = 10, now = Date.now()) {
    const key = `${what}:${i.channelId}`, left = Math.ceil(((lastShown.get(key) ?? 0) + sec * 1000 - now) / 1000); if (left > 0) throw new Error(`방금 하나 올렸어요. ${left}초 뒤에 다시 눌러 주세요.`);
    lastShown.set(key, now); if (lastShown.size > 1000) for (const [k, t] of lastShown) if (now - t > 60_000) lastShown.delete(k);
}
/** 참여 패널 버튼 id와 버튼 */
export const panelId = (id: string, what: string) => `${JOIN_PANELS.find(p => p.id === id)!.prefix}:p:${id}:${what}`;
export const pbtn = (id: string, what: string, label: string, emoji: string, style: keyof typeof STYLES = 'gray') => btn(panelId(id, what), label, style, { emoji });
/** 주소를 여는 버튼 한 줄. 주소가 없으면 아무것도 붙이지 않아요. */
export const linkRow = (label: string, url?: string | null) => url ? [row(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url))] : [];
export function modal(customId: string, title: string, inputs: { id: string; label: string; value?: string; max?: number; min?: number; para?: boolean; ph?: string; optional?: boolean }[]) {
    return new ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45)).addComponents(...inputs.map(x => {
        const t = new TextInputBuilder().setCustomId(x.id).setLabel(x.label.slice(0, 45)).setStyle(x.para ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(!x.optional);
        if (x.max) t.setMaxLength(x.max); if (x.min) t.setMinLength(x.min); if (x.value) t.setValue(x.value.slice(0, x.max ?? 4000)); if (x.ph) t.setPlaceholder(x.ph.slice(0, 100));
        return new ActionRowBuilder<TextInputBuilder>().addComponents(t);
    }));
}
/** 사용자에게 보여 줄 오류. 우리가 쓴 한국어 안내만 보여 주고, 다른 오류 내용은 기록에만 남겨요. */
export const friendly = whyFailed;
type Reply = string | EmbedBuilder | Record<string, unknown>;
const payload = (r: Reply) => ({ allowedMentions: { parse: [] }, ...(typeof r === 'string' ? { content: r } : r instanceof EmbedBuilder ? { embeds: [r] } : r) }) as any;
/** 명령어와 버튼의 답장을 한 가지 방식으로 처리해요. 기본은 본인에게만 보이고, update면 누른 메시지를 바꿔요. */
export async function answer(i: any, fn: () => unknown, o: { public?: boolean; update?: boolean } = {}): Promise<void> {
    if (o.update) {
        await i.deferUpdate();
        try { const r = await fn(); if (r) await i.editReply(payload(r as Reply)); } catch (e) { await i.followUp({ content: friendly(e), ephemeral: true }); }
        return;
    }
    await i.deferReply(o.public ? {} : { ephemeral: true });
    try { await i.editReply(payload((await fn() as Reply | undefined) || '했어요.')); }
    catch (e) {
        const content = friendly(e);
        if (!o.public) { await i.editReply({ content, embeds: [], components: [] }); return; }
        // 모두에게 보이는 답장은 지우고, 오류는 누른 사람에게만 알려요.
        await i.deleteReply().catch(() => {}); await i.followUp({ content, ephemeral: true });
    }
}
interface Doer { userId?: string; user?: { id: string }; member?: unknown; commandName?: string; customId?: string }
/** 명령어 하나만 따로 맡은 사람도 그 명령어와 그 버튼에서는 맡은 묶음으로 봐요. */
function heldCats(c: Doer): string[] {
    const m = c.member as GuildMember | null | undefined; if (!m?.guild) return [];
    if (c.commandName) { const name = FEATURE_MENU[c.commandName] ?? c.commandName, cat = commandInfo(name)?.category; return cat && commandDecision(m, name).granted ? [cat] : []; }
    const cat = c.customId ? categoryForCustomId(c.customId) : null; return cat && pressGranted(m, cat) ? [cat] : [];
}
/** 누가 하는지. 명령어·버튼(i)과 대시보드(c) 둘 다 그대로 넘기면 돼요. */
export const actorOf = (c: Doer): Actor => ({ id: c.userId ?? c.user!.id, member: (c.member as GuildMember | null) ?? null, cats: heldCats(c) });
/** 이 묶음 중 하나를 관리할 수 있는 사람만 통과해요. */
export function needStaff(a: Actor, ...cats: string[]) {
    if (!cats.some(c => isStaff(a.member, c) || a.cats?.includes(c))) throw new Error(`'${permCategory(cats[0])?.label}' 기능을 맡은 사람이나 매니저 이상만 할 수 있어요.`);
}

/** 설정 명령어의 답장. 옵션을 적었으면 저장하고, 안 적었으면 지금 설정을 보여 줘요. id는 기능(탭) 이름이에요. */
export async function settingsReply(i: ChatInputCommandInteraction, id: string, store: FeatureStore, extra: string[] = []) {
    const guild = i.guild!, input = readOptions(i, store.fields), t = FEATURE_TAB[id], wrote = Object.keys(input).length > 0;
    const notes = [...extra, ...(wrote ? (await store.save(guild, input, actorOf(i as any))).notes : [])];
    const shown = Object.keys(store.fields).filter(k => store.fields[k].slash), text = describe(store.fields, store.settings(guild.id), shown);
    return { embeds: [card(wrote || extra.length ? 'ok' : 'info', wrote ? `${t.name} 설정을 저장했어요` : `${t.name} 설정`, [text, notes.join('\n'), Object.keys(store.fields).length > shown.length ? '-# 더 자세한 설정은 대시보드에 있어요.' : ''].filter(Boolean).join('\n\n'))], components: withDashboard([], t.screen, guild.id) };
}

// ── 자잘한 도구 ──────────────────────────────────────────
export const stamp = (ms: number, style: 'R' | 'f' | 'F' | 't' | 'D' = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
/** 분을 '1시간 30분', '3일'처럼 읽기 쉽게 */
export function minutesLabel(min: number) {
    const d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60;
    return [d && `${d}일`, h && `${h}시간`, (m || (!d && !h)) && `${m}분`].filter(Boolean).join(' ');
}
const KST = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
/** 대시보드에 보여 줄 한국 시각: 12. 24. 21:05 */
export const kstText = (ms: number) => KST.format(ms);
/** 화면에 보여 줄 이름. 서버를 나갔으면 알려 주고, 모르면 ID를 보여 줘요. */
export const nameOf = (guild: Guild, id: string) => guild.members.cache.get(id)?.displayName ?? guild.client.users.cache.get(id)?.username ?? `나간 멤버(${id})`;
export const avatarOf = (guild: Guild, id: string) => guild.members.cache.get(id)?.displayAvatarURL({ size: 64 }) ?? guild.client.users.cache.get(id)?.displayAvatarURL({ size: 64 }) ?? null;
/** 화면에 나올 사람들을 미리 불러와요(처음 여는 화면에서 이름이 비지 않게). */
export async function loadPeople(guild: Guild, ids: (string | undefined | null)[]) {
    const miss = [...new Set(ids.filter((x): x is string => !!x && /^\d{5,25}$/.test(x)))].filter(x => !guild.members.cache.has(x)).slice(0, 100);
    if (miss.length) await guild.members.fetch({ user: miss }).catch(() => null);
    for (const x of miss.filter(y => !guild.members.cache.has(y) && !guild.client.users.cache.has(y)).slice(0, 15)) await guild.client.users.fetch(x).catch(() => null);
}
const DAY = 86_400_000, NINE = 9 * 3_600_000, minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
/** 한국 시각으로 하루가 시작된 뒤 지난 분 */
export const kstMinutes = (now = Date.now()) => Math.floor((now + NINE) % DAY / 60_000);
/** 한국 날짜 YYYY-MM-DD */
export const kstDay = (now = Date.now()) => new Date(now + NINE).toISOString().slice(0, 10);
/** 지금이 그 시간대 안인가요? 01:00~08:00도, 23:00~07:00처럼 자정을 넘는 것도 돼요. */
export function inHours(start: string, end: string, now = Date.now()) { const a = minutesOf(start), b = minutesOf(end), m = kstMinutes(now); return a < b ? m >= a && m < b : m >= a || m < b; }
/** 다음번 그 시각(밀리초) */
export function nextKst(hhmm: string, now = Date.now()) { const t = Math.floor((now + NINE) / DAY) * DAY - NINE + minutesOf(hhmm) * 60_000; return t > now ? t : t + DAY; }
/** 이 기능이 점검 중인가요? 타이머가 새 일을 시작하기 전에 봐요. */
export const paused = (id: string) => { const t = FEATURE_TAB[id]; return !!t && isFeatureBlocked(t.bot, t.maint); };
const loadedAt = new Map<string, number>();
/** 멤버 목록을 모두 불러와요. 이미 다 있거나 10분 안에 불러왔으면 다시 부르지 않아요. */
export async function loadAll(guild: Guild) {
    if (guild.members.cache.size >= guild.memberCount || (loadedAt.get(guild.id) ?? 0) > Date.now() - 600_000) return;
    loadedAt.set(guild.id, Date.now()); await guild.members.fetch().catch(() => null);
}
/** 봇에게 없는 권한 이름(화면에 경고로 보여 줘요) */
export function missingPerms(guild: Guild, ...names: (keyof typeof PermissionFlagsBits)[]): string[] {
    const me = guild.members.me; if (!me) return [];
    const miss = names.filter(n => !me.permissions.has(PermissionFlagsBits[n])).map(n => PERM_NAME[n] ?? n);
    return miss.length ? [`봇에 ${miss.map(m => `'${m}'`).join(', ')} 권한이 필요해요. 디스코드 서버 설정 → 역할에서 켜 주세요.`] : [];
}

// ── 기능 모양 ────────────────────────────────────────────
export interface FCtx { client: Client; guild: Guild; member: GuildMember | null; userId: string; level: Level; b: any }
export type Run = (c: FCtx) => unknown;
export interface Command { data: { name: string; toJSON(): any; description?: string; default_member_permissions?: string | null }; execute: (i: any) => Promise<unknown>; autocomplete?: (i: any) => Promise<unknown> }
/** 참여 패널의 모양과 버튼. 이름과 화면은 meta.ts의 JOIN_PANELS에 있어요. */
export interface PanelBody {
    /** 채널에 올릴 카드와 버튼. 내용이 바뀌면 봇이 저절로 고쳐요. */
    view: (guild: Guild) => { embeds: EmbedBuilder[]; components: any[] };
    /** '<앞부분>:p:<id>:<할 일>' 버튼·메뉴·입력 창이 눌렸을 때 */
    press?: Record<string, (i: any, rest: string[]) => unknown>;
    /** 패널 말고 이 기능이 글을 올리는 채널(축하 글, 결과 글 등) */
    home?: { label: string; get: (guildId: string) => string | null | undefined; set: (guildId: string, channelId: string) => unknown };
    /** 패널을 올린 다음 할 일. 알려 줄 말이 있으면 돌려줘요. */
    placed?: (guild: Guild, channelId: string) => unknown;
    /** 내용을 몇 분마다 다시 볼지 (비우면 1분) */
    every?: number;
}
export interface Feature {
    id: string;
    commands?: Command[];
    /** 우클릭 메뉴 */
    menus?: Command[];
    /** 있으면 <id>.save 작업과 켜짐 표시를 자동으로 만들어요 */
    store?: FeatureStore;
    sections: (c: FCtx) => Section[] | Promise<Section[]>;
    actions?: Record<string, Run>; userActions?: Record<string, Run>; adminActions?: Record<string, Run>;
    isOn?: (guildId: string) => boolean | null;
    /** 버튼·선택 메뉴·입력 창. customId는 '<id>:...'이고 parts는 id 뒤의 조각이에요. */
    interact?: (i: any, parts: string[]) => Promise<unknown>;
    /** 디스코드 이벤트. true(또는 true가 되는 약속)를 돌려주면 뒤의 기능에는 넘기지 않아요. 할 일이 없으면 기다리지 말고 바로 끝내요. */
    on?: Record<string, (...args: any[]) => unknown>;
    tick?: (client: Client, now: number) => unknown;
    flush?: () => void;
    /** 채널에 올려 두는 참여 패널. meta.ts의 JOIN_PANELS에도 한 줄 적어요 */
    panel?: PanelBody;
}
