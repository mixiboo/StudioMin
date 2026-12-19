"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHOSUNG_TOPICS = exports.CHOSUNG_WORDS = void 0;
exports.toChosung = toChosung;
exports.startOptions = startOptions;
exports.normalizeAnswer = normalizeAnswer;
exports.pick = pick;
exports.CHOSUNG_WORDS = {
    음식: ['떡볶이', '김치찌개', '된장찌개', '비빔밥', '불고기', '삼겹살', '짜장면', '짬뽕', '탕수육', '김밥', '라면', '치킨', '피자', '햄버거', '냉면', '칼국수', '순대', '어묵', '갈비탕', '부대찌개', '떡국', '잡채', '호떡', '붕어빵', '아이스크림', '샌드위치', '스파게티', '돈가스', '마라탕', '초밥'],
    동물: ['고양이', '강아지', '호랑이', '코끼리', '기린', '사자', '토끼', '거북이', '다람쥐', '펭귄', '돌고래', '고슴도치', '햄스터', '앵무새', '부엉이', '여우', '판다', '캥거루', '하마', '악어', '원숭이', '너구리', '오리', '병아리', '고래', '문어', '해파리', '공룡', '카멜레온', '수달'],
    과일: ['사과', '바나나', '딸기', '수박', '포도', '복숭아', '귤', '참외', '키위', '망고', '파인애플', '체리', '자두', '블루베리', '레몬', '석류', '감', '배', '멜론', '코코넛'],
    나라: ['대한민국', '일본', '중국', '미국', '영국', '프랑스', '독일', '이탈리아', '스페인', '캐나다', '브라질', '호주', '러시아', '인도', '베트남', '태국', '멕시코', '이집트', '스위스', '네덜란드'],
    물건: ['컴퓨터', '키보드', '마우스', '헤드셋', '모니터', '스마트폰', '냉장고', '세탁기', '선풍기', '에어컨', '우산', '연필', '지우개', '가방', '안경', '시계', '침대', '의자', '책상', '텀블러'],
    직업: ['선생님', '의사', '간호사', '경찰관', '소방관', '요리사', '가수', '배우', '프로게이머', '유튜버', '디자이너', '개발자', '변호사', '약사', '조종사', '농부', '기자', '작가', '화가', '미용사'],
};
exports.CHOSUNG_TOPICS = Object.keys(exports.CHOSUNG_WORDS);
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function toChosung(word) {
    return [...word].map(ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join('');
}
function startOptions(lastChar) {
    const c = lastChar.charCodeAt(0) - 0xac00;
    if (c < 0 || c >= 11172)
        return [lastChar];
    const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28;
    const make = (ci) => String.fromCharCode(0xac00 + ci * 588 + jung * 28 + jong);
    const yVowel = [2, 6, 7, 12, 17, 20].includes(jung);
    const out = [lastChar];
    if (cho === 5)
        out.push(make(yVowel ? 11 : 2));
    if (cho === 2 && yVowel)
        out.push(make(11));
    return out;
}
function normalizeAnswer(s) { return s.normalize('NFC').toLowerCase().replace(/[\s.,!?~'"`·・\-_]/g, ''); }
function pick(list, rand = Math.random) { return list[Math.floor(rand() * list.length)]; }
