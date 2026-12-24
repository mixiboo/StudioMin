import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

// 디스코드 메시지에 붙이는 '대시보드 바로 가기' 링크 버튼.
// PUBLIC_DASHBOARD_URL이 없으면(웹 패널을 안 쓰면) 아무것도 붙이지 않아요.
// 주소 모양: <주소>/admin?guild=<서버 ID>#<화면 id>  → 로그인하면 그 서버의 그 화면이 바로 열려요.

export function dashboardUrl(page?: string, guildId?: string): string | null {
    const out = publicUrl('/admin'); if (!out) return null;
    if (guildId && /^\d{5,25}$/.test(guildId)) out.searchParams.set('guild', guildId);
    if (page) out.hash = page;
    return out.toString();
}
/** 봇 웹 주소 아래의 페이지 주소. PUBLIC_DASHBOARD_URL이 없거나 틀리면 null이에요. */
export function publicUrl(pathname: string): URL | null {
    const raw = process.env.PUBLIC_DASHBOARD_URL?.trim();
    if (!raw) return null;
    try { const u = new URL(raw); return u.protocol === 'https:' || u.protocol === 'http:' ? new URL(pathname, u.origin) : null; } catch { return null; }
}

export function dashboardButton(page: string | undefined, guildId: string | undefined, label = '대시보드', emoji = '🌐'): ButtonBuilder | null {
    const url = dashboardUrl(page, guildId);
    return url ? new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel(label).setEmoji(emoji) : null;
}

/** 버튼 줄 목록 끝에 바로 가기 버튼을 붙여요. 마지막 줄에 자리가 없으면 새 줄을 만들어요(최대 5줄). */
export function withDashboard<T extends ActionRowBuilder<any>>(rows: T[], page: string | undefined, guildId: string | undefined, label?: string, emoji?: string): T[] {
    const btn = dashboardButton(page, guildId, label, emoji);
    if (!btn) return rows;
    const last = rows[rows.length - 1];
    const lastIsButtons = last && last.components.length < 5 && last.components.every((c: any) => c instanceof ButtonBuilder);
    if (lastIsButtons) { last.addComponents(btn); return rows; }
    if (rows.length >= 5) return rows;
    return [...rows, new ActionRowBuilder<ButtonBuilder>().addComponents(btn) as unknown as T];
}

/** 바로 가기 버튼 여러 개를 한 줄씩(5개) 만들어요. */
export function dashboardRows(links: [page: string, label: string, emoji: string][], guildId?: string): ActionRowBuilder<ButtonBuilder>[] {
    const btns = links.map(([p, l, e]) => dashboardButton(p, guildId, l, e)).filter((b): b is ButtonBuilder => !!b);
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let n = 0; n < btns.length && rows.length < 5; n += 5) rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(btns.slice(n, n + 5)));
    return rows;
}
