"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.josa = josa;
function josa(word, withBatchim, without) {
    const c = word.charCodeAt(word.length - 1);
    return word + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withBatchim : without);
}
