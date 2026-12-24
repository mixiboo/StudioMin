"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onSanction = void 0;
exports.noticeSanction = noticeSanction;
exports.withNotice = withNotice;
let maker = null;
const onSanction = (m) => { maker = m; };
exports.onSanction = onSanction;
async function noticeSanction(guild, info, dm = true) {
    try {
        return await maker?.(guild, info, dm) ?? null;
    }
    catch (e) {
        console.error('제재 안내 실패:', e?.message);
        return null;
    }
}
async function withNotice(guild, info, run) {
    const n = await noticeSanction(guild, info);
    try {
        return await run();
    }
    catch (e) {
        n?.drop();
        throw e;
    }
}
