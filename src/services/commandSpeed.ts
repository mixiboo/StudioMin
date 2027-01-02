import { MessageFlags, MessageFlagsBitField, type ChatInputCommandInteraction, type ContextMenuCommandInteraction } from 'discord.js';

// 명령어는 3초 안에 첫 대답을 해야 해요. 늦으면 디스코드가 '애플리케이션이 응답하지 않았어요'를 띄우고, 나중에 한 대답은 버려져요.
// 그래서 늦어지는 명령어에는 먼저 '생각하는 중' 표시를 보내고, 진짜 대답이 오면 그 자리에 넣어요.
// 명령어마다 걸린 시간도 세어서 개발자 설정 '봇 상태'의 점검에 보여 줘요. 이름과 시간만 메모리에 두고, 누가 썼는지는 남기지 않아요.

/** 이만큼 지나도 대답이 없으면 '생각하는 중'을 보내요. 디스코드까지 오가는 시간을 빼 둔 값이에요. */
export const SLOW_MS = 1_500;
interface Row { n: number; total: number; max: number; rescued: number }
const rows = new Map<string, Row>();
function note(name: string, ms: number, rescued: boolean) {
    const r = rows.get(name) ?? { n: 0, total: 0, max: 0, rescued: 0 };
    r.n++; r.total += ms; r.max = Math.max(r.max, ms); if (rescued) r.rescued++;
    rows.set(name, r);
}
export function resetSpeed() { rows.clear(); }
/** 봇을 켠 뒤로 명령어가 첫 대답을 하기까지 걸린 시간. 늦은 명령어가 먼저 나와요. */
export function speedReport() {
    const list = [...rows].map(([name, r]) => ({ name, n: r.n, avg: r.total / r.n, max: r.max, rescued: r.rescued }));
    const n = list.reduce((a, r) => a + r.n, 0);
    return { n, avg: n ? list.reduce((a, r) => a + r.avg * r.n, 0) / n : 0, slow: list.filter(r => r.rescued).sort((a, b) => b.rescued - a.rescued || b.max - a.max) };
}

/** reply에 쓰던 값을 editReply에 쓸 수 있게 바꿔요. 나만 보기는 처음 대답할 때 정해져서 빼요. */
function asEdit(o: any) {
    if (typeof o === 'string' || !o) return o;
    const { ephemeral: _e, fetchReply: _f, withResponse: _w, flags, ...rest } = o;
    const left = flags === undefined ? 0 : new MessageFlagsBitField(flags).remove(MessageFlags.Ephemeral).bitfield;
    return left ? { ...rest, flags: left } : rest;
}

type Slow = ChatInputCommandInteraction | ContextMenuCommandInteraction;
/** 명령어를 실행하기 전에 불러요. 돌려준 함수는 명령어가 끝나면 불러 주세요. */
export function guardSlow(i: Slow, ms = SLOW_MS): () => void {
    const x = i as any, at = Date.now(), name = i.commandName;
    const reply = x.reply.bind(x), defer = x.deferReply.bind(x), modal = x.showModal?.bind(x);
    let begun = false, rescue: Promise<boolean> | undefined;
    const timer = setTimeout(() => {
        if (begun || x.replied || x.deferred) return;
        // 오류 안내처럼 나만 봐야 할 대답일 수도 있어서 나만 보이게 해요.
        rescue = defer({ flags: MessageFlags.Ephemeral }).then(() => { note(name, Date.now() - at, true); return true; }, () => false);
    }, ms);
    timer.unref();
    /** 명령어가 스스로 첫 대답을 할 때 */
    const first = async (run: () => Promise<unknown>) => {
        const mine = !begun; begun = true; clearTimeout(timer);
        const r = await run(); if (mine) note(name, Date.now() - at, false);
        return r;
    };
    x.reply = async (o: any) => rescue && await rescue ? x.editReply(asEdit(o)) : first(() => reply(o));
    x.deferReply = async (o: any) => rescue && await rescue ? undefined : first(() => defer(o));
    // 입력 창은 첫 대답으로만 띄울 수 있어요.
    if (modal) x.showModal = async (...a: any[]) => { if (rescue && await rescue) throw new Error('입력 창을 여는 데 시간이 걸렸어요. 명령어를 다시 한 번 써 주세요.'); return first(() => modal(...a)); };
    return () => clearTimeout(timer);
}
