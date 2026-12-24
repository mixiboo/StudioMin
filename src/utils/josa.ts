/** 받침에 맞는 조사를 붙여요: josa('초코','은','는') → 초코는 */
export function josa(word: string, withBatchim: string, without: string) {
    const c = word.charCodeAt(word.length - 1);
    return word + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withBatchim : without);
}
