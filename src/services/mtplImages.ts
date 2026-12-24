import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// 관리 템플릿에 직접 올린 그림. 대시보드가 크기를 줄여서 보내고, 여기서는 PNG·JPG인지와 크기만 확인해 서버별 폴더에 둬요.

export const IMAGE_MAX_BYTES = 900_000, IMAGE_MAX_COUNT = 20, IMAGE_MAX_SIDE = 2000;
const root = () => path.resolve(process.env.MTPL_IMAGE_DIR || 'data/mtpl-images');
const dirOf = (guildId: string) => { if (!/^\d{1,25}$/.test(guildId)) throw new Error('서버를 확인해 주세요.'); return path.join(root(), guildId); };
const NAME = /^[0-9a-f]{24}\.(png|jpg)$/;

/** 파일 머리글로 종류와 크기를 읽어요. PNG·JPG가 아니면 null */
export function imageInfo(b: Buffer): { ext: 'png' | 'jpg'; width: number; height: number } | null {
    if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a && b.toString('latin1', 12, 16) === 'IHDR') return { ext: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        let p = 2;
        while (p + 9 < b.length) {
            if (b[p] !== 0xff) return null;
            const m = b[p + 1];
            if (m === 0xff) { p++; continue; }
            if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ext: 'jpg', height: b.readUInt16BE(p + 5), width: b.readUInt16BE(p + 7) };
            p += 2 + b.readUInt16BE(p + 2);
        }
    }
    return null;
}

export function listImages(guildId: string) {
    try { return fs.readdirSync(dirOf(guildId)).filter(f => NAME.test(f)).map(f => ({ id: f, at: fs.statSync(path.join(dirOf(guildId), f)).mtimeMs })).sort((a, b) => b.at - a.at); } catch { return []; }
}
export function readImage(guildId: string, id: string): Buffer | null {
    if (!NAME.test(id)) return null;
    try { return fs.readFileSync(path.join(dirOf(guildId), id)); } catch { return null; }
}
export function saveImage(guildId: string, dataUrl: unknown) {
    const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
    if (!m) throw new Error('PNG나 JPG 그림만 올릴 수 있어요.');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > IMAGE_MAX_BYTES) throw new Error('그림이 너무 커요. 더 작은 그림을 골라 주세요.');
    const info = imageInfo(buf);
    if (!info) throw new Error('그림 파일을 읽지 못했어요. PNG나 JPG로 다시 올려 주세요.');
    if (!info.width || !info.height || info.width > IMAGE_MAX_SIDE || info.height > IMAGE_MAX_SIDE) throw new Error(`그림 크기는 가로세로 ${IMAGE_MAX_SIDE}픽셀까지예요.`);
    const id = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24)}.${info.ext}`, file = path.join(dirOf(guildId), id);
    if (!fs.existsSync(file)) {
        if (listImages(guildId).length >= IMAGE_MAX_COUNT) throw new Error(`그림은 서버마다 ${IMAGE_MAX_COUNT}개까지 올릴 수 있어요. 안 쓰는 그림을 지워 주세요.`);
        fs.mkdirSync(dirOf(guildId), { recursive: true });
        fs.writeFileSync(file, buf);
    }
    return { id };
}
export function deleteImage(guildId: string, id: string) {
    if (!NAME.test(String(id))) throw new Error('그림을 찾지 못했어요.');
    try { fs.unlinkSync(path.join(dirOf(guildId), id)); } catch { /* 이미 없으면 넘어가요 */ }
}
export const imageDataUrl = (guildId: string, id: string) => { const b = readImage(guildId, id); return b ? `data:image/${id.endsWith('.png') ? 'png' : 'jpeg'};base64,${b.toString('base64')}` : null; };
