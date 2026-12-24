"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.imageDataUrl = exports.IMAGE_MAX_SIDE = exports.IMAGE_MAX_COUNT = exports.IMAGE_MAX_BYTES = void 0;
exports.imageInfo = imageInfo;
exports.listImages = listImages;
exports.readImage = readImage;
exports.saveImage = saveImage;
exports.deleteImage = deleteImage;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.IMAGE_MAX_BYTES = 900000, exports.IMAGE_MAX_COUNT = 20, exports.IMAGE_MAX_SIDE = 2000;
const root = () => node_path_1.default.resolve(process.env.MTPL_IMAGE_DIR || 'data/mtpl-images');
const dirOf = (guildId) => { if (!/^\d{1,25}$/.test(guildId))
    throw new Error('서버를 확인해 주세요.'); return node_path_1.default.join(root(), guildId); };
const NAME = /^[0-9a-f]{24}\.(png|jpg)$/;
function imageInfo(b) {
    if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a && b.toString('latin1', 12, 16) === 'IHDR')
        return { ext: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        let p = 2;
        while (p + 9 < b.length) {
            if (b[p] !== 0xff)
                return null;
            const m = b[p + 1];
            if (m === 0xff) {
                p++;
                continue;
            }
            if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
                return { ext: 'jpg', height: b.readUInt16BE(p + 5), width: b.readUInt16BE(p + 7) };
            p += 2 + b.readUInt16BE(p + 2);
        }
    }
    return null;
}
function listImages(guildId) {
    try {
        return node_fs_1.default.readdirSync(dirOf(guildId)).filter(f => NAME.test(f)).map(f => ({ id: f, at: node_fs_1.default.statSync(node_path_1.default.join(dirOf(guildId), f)).mtimeMs })).sort((a, b) => b.at - a.at);
    }
    catch {
        return [];
    }
}
function readImage(guildId, id) {
    if (!NAME.test(id))
        return null;
    try {
        return node_fs_1.default.readFileSync(node_path_1.default.join(dirOf(guildId), id));
    }
    catch {
        return null;
    }
}
function saveImage(guildId, dataUrl) {
    const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
    if (!m)
        throw new Error('PNG나 JPG 그림만 올릴 수 있어요.');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > exports.IMAGE_MAX_BYTES)
        throw new Error('그림이 너무 커요. 더 작은 그림을 골라 주세요.');
    const info = imageInfo(buf);
    if (!info)
        throw new Error('그림 파일을 읽지 못했어요. PNG나 JPG로 다시 올려 주세요.');
    if (!info.width || !info.height || info.width > exports.IMAGE_MAX_SIDE || info.height > exports.IMAGE_MAX_SIDE)
        throw new Error(`그림 크기는 가로세로 ${exports.IMAGE_MAX_SIDE}픽셀까지예요.`);
    const id = `${node_crypto_1.default.createHash('sha256').update(buf).digest('hex').slice(0, 24)}.${info.ext}`, file = node_path_1.default.join(dirOf(guildId), id);
    if (!node_fs_1.default.existsSync(file)) {
        if (listImages(guildId).length >= exports.IMAGE_MAX_COUNT)
            throw new Error(`그림은 서버마다 ${exports.IMAGE_MAX_COUNT}개까지 올릴 수 있어요. 안 쓰는 그림을 지워 주세요.`);
        node_fs_1.default.mkdirSync(dirOf(guildId), { recursive: true });
        node_fs_1.default.writeFileSync(file, buf);
    }
    return { id };
}
function deleteImage(guildId, id) {
    if (!NAME.test(String(id)))
        throw new Error('그림을 찾지 못했어요.');
    try {
        node_fs_1.default.unlinkSync(node_path_1.default.join(dirOf(guildId), id));
    }
    catch { }
}
const imageDataUrl = (guildId, id) => { const b = readImage(guildId, id); return b ? `data:image/${id.endsWith('.png') ? 'png' : 'jpeg'};base64,${b.toString('base64')}` : null; };
exports.imageDataUrl = imageDataUrl;
