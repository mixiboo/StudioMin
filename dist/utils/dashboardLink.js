"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dashboardUrl = dashboardUrl;
exports.publicUrl = publicUrl;
exports.dashboardButton = dashboardButton;
exports.withDashboard = withDashboard;
exports.dashboardRows = dashboardRows;
const discord_js_1 = require("discord.js");
function dashboardUrl(page, guildId) {
    const out = publicUrl('/admin');
    if (!out)
        return null;
    if (guildId && /^\d{5,25}$/.test(guildId))
        out.searchParams.set('guild', guildId);
    if (page)
        out.hash = page;
    return out.toString();
}
function publicUrl(pathname) {
    const raw = process.env.PUBLIC_DASHBOARD_URL?.trim();
    if (!raw)
        return null;
    try {
        const u = new URL(raw);
        return u.protocol === 'https:' || u.protocol === 'http:' ? new URL(pathname, u.origin) : null;
    }
    catch {
        return null;
    }
}
function dashboardButton(page, guildId, label = '대시보드', emoji = '🌐') {
    const url = dashboardUrl(page, guildId);
    return url ? new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(url).setLabel(label).setEmoji(emoji) : null;
}
function withDashboard(rows, page, guildId, label, emoji) {
    const btn = dashboardButton(page, guildId, label, emoji);
    if (!btn)
        return rows;
    const last = rows[rows.length - 1];
    const lastIsButtons = last && last.components.length < 5 && last.components.every((c) => c instanceof discord_js_1.ButtonBuilder);
    if (lastIsButtons) {
        last.addComponents(btn);
        return rows;
    }
    if (rows.length >= 5)
        return rows;
    return [...rows, new discord_js_1.ActionRowBuilder().addComponents(btn)];
}
function dashboardRows(links, guildId) {
    const btns = links.map(([p, l, e]) => dashboardButton(p, guildId, l, e)).filter((b) => !!b);
    const rows = [];
    for (let n = 0; n < btns.length && rows.length < 5; n += 5)
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(btns.slice(n, n + 5)));
    return rows;
}
