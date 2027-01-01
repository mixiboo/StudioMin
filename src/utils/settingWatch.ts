import { AsyncLocalStorage } from 'node:async_hooks';

// 누가 어떤 설정을 바꿨는지 알려 줘요(설정 되돌리기가 들어요).
// 대시보드 작업과 디스코드 명령어를 시작할 때 asDoer로 감싸면, 그 안에서 바뀐 설정에 누가 했는지가 저절로 붙어요.
// 봇이 스스로 바꾼 설정(타이머 등)은 누가 한 일이 아니라서 적지 않아요.

export interface SettingChange { part: string; guildId: string; before: unknown; after: unknown; by: string; web: boolean }
const doer = new AsyncLocalStorage<{ id: string; web: boolean }>();
let heard: ((c: SettingChange) => void) | null = null;
export const asDoer = <T>(id: string, web: boolean, fn: () => T): T => doer.run({ id, web }, fn);
export function onSettingChange(fn: (c: SettingChange) => void) { heard = fn; }
/** 설정을 저장한 바로 다음에 불러요. 여기서 나는 오류가 저장을 막지 않게 해요. */
export function settingChanged(part: string, guildId: string, before: unknown, after: unknown) {
    const who = doer.getStore(); if (!who || !heard) return;
    try { heard({ part, guildId, before: structuredClone(before), after: structuredClone(after), by: who.id, web: who.web }); } catch (e) { console.error('설정 바꾼 기록 실패:', (e as Error)?.message); }
}
