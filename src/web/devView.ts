// 개발자가 대시보드를 일반 유저(관리자 권한 없음) 시점으로 볼지 기억해요.
// 봇을 다시 켜면 원래 시점으로 돌아가요.
const viewers = new Set<string>();

export function viewingAsUser(userId: string): boolean { return viewers.has(userId); }
export function setViewAsUser(userId: string, on: boolean): boolean {
    if (on) viewers.add(userId); else viewers.delete(userId);
    return on;
}
