import ms from 'ms';

/** "10분", "1시간 30분", "2일", "30m" 같은 글을 밀리초로 바꿉니다. 숫자만 쓰면 분으로 봅니다. */
export function parseDuration(text: string): number {
    const t = text.replace(/\s+/g, '');
    const units: Record<string, number> = { '초': 1000, '분': 60_000, '시간': 3_600_000, '일': 86_400_000, '주': 604_800_000 };
    const parts = [...t.matchAll(/(\d+(?:\.\d+)?)(초|분|시간|일|주)/g)];
    if (parts.length && parts.map(p => p[0]).join('') === t) return parts.reduce((sum, p) => sum + Number(p[1]) * units[p[2]], 0);
    if (/^\d+$/.test(t)) return Number(t) * 60_000;
    const v = ms(t as ms.StringValue);
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
}
