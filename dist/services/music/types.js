"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MusicError = void 0;
class MusicError extends Error {
    constructor(message, detail) {
        super(message);
        this.detail = detail;
    }
}
exports.MusicError = MusicError;
