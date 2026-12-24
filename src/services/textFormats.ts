// 디스코드에서 글을 꾸미는 방법(서식) 모음이에요. 대시보드 '메시지 꾸미기' 화면과 디스코드 /메시지꾸미기가 같은 내용을 써요.
// 서식을 더하려면 FORMATS에 한 줄을 추가해 주세요. code는 디스코드에 그대로 붙여 넣으면 되는 글이에요.
// 새 문법이면 public/js/message-format.js의 미리보기도 알아듣는지 확인해 주세요.

export interface FormatGroup { id: string; label: string; emoji: string; desc: string }
export interface TextFormat {
    id: string; group: string; name: string;
    desc: string;   // 무엇에 쓰는지
    code: string;   // 그대로 붙여 넣는 글
    note?: string;  // 헷갈리기 쉬운 점
    words?: string; // 찾기에 쓰는 다른 이름
}

export const FORMAT_GROUPS: FormatGroup[] = [
    { id: 'text', label: '글자 모양', emoji: '✏️', desc: '굵게, 기울임, 밑줄, 스포일러처럼 글자에 바로 쓰는 서식이에요.' },
    { id: 'layout', label: '제목과 목록', emoji: '📑', desc: '줄 맨 앞에 기호를 붙여 제목, 목록, 인용을 만들어요.' },
    { id: 'code', label: '코드 상자', emoji: '🧱', desc: '```로 감싸면 상자가 생겨요. 첫 줄에 diff, cs 같은 이름을 적으면 색이 들어가요.' },
    { id: 'color', label: '색 글자', emoji: '🎨', desc: 'ansi 상자 안에서만 원하는 색을 쓸 수 있어요. 휴대폰에서는 색이 안 보일 수 있어요.' },
    { id: 'time', label: '시간 표시', emoji: '⏰', desc: '보는 사람의 시간대에 맞춰 바뀌는 시간이에요. 숫자는 유닉스 시간(초)이에요.' },
    { id: 'link', label: '멘션과 링크', emoji: '🔗', desc: '사람, 역할, 채널을 부르거나 링크를 깔끔하게 넣어요.' },
    { id: 'sample', label: '완성 예시', emoji: '📋', desc: '그대로 복사해서 내용만 바꿔 쓰는 글이에요.' },
];

const F = '```', E = '\u001b';
const T = 1798729200; // 2027년 1월 1일 0시 (한국 시간)
const f = (group: string, id: string, name: string, desc: string, code: string, more: { note?: string; words?: string } = {}): TextFormat => ({ id, group, name, desc, code, ...more });

export const FORMATS: TextFormat[] = [
    f('text', 'bold', '굵게', '중요한 말을 눈에 띄게 해요.', '**굵은 글자**', { words: '볼드 bold 별' }),
    f('text', 'italic', '기울임', '살짝 기울여서 써요.', '*기울인 글자*', { note: '_밑줄 하나_로 감싸도 똑같이 기울어져요.', words: '이탤릭 italic' }),
    f('text', 'bolditalic', '굵은 기울임', '굵게와 기울임을 같이 써요.', '***굵게 기울인 글자***', { words: 'bold italic' }),
    f('text', 'underline', '밑줄', '글자 아래에 줄을 그어요.', '__밑줄 친 글자__', { note: '밑줄 기호(_)를 두 개씩 써요.', words: '언더라인 underline' }),
    f('text', 'strike', '취소선', '지난 일정이나 바뀐 내용을 지운 것처럼 보여 줘요.', '~~취소된 내용~~', { words: '가운데줄 strikethrough' }),
    f('text', 'spoiler', '스포일러', '눌러야 보이게 가려요.', '범인은 ||민쭌봇||이에요', { note: '코드 상자 안에서는 가려지지 않아요.', words: '가리기 숨기기 spoiler' }),
    f('text', 'inlinecode', '한 줄 코드', '명령어나 아이디를 회색 칸에 넣어요.', '`/출석`을 입력해 주세요', { note: '키보드 1 왼쪽에 있는 ` 기호예요.', words: '백틱 code' }),
    f('text', 'mix', '섞어 쓰기', '서식은 겹쳐서 쓸 수 있어요.', '__**굵은 밑줄**__ 그리고 ~~*기울인 취소선*~~', { words: '조합 겹치기' }),
    f('text', 'escape', '서식 끄기', '별표 같은 기호를 글자 그대로 보여 줘요.', '\\*별표가 그대로 보여요\\*', { note: '기호 앞에 \\(역슬래시)를 붙여요.', words: '역슬래시 이스케이프 escape' }),

    f('layout', 'h1', '큰 제목', '가장 큰 글자예요.', '# 큰 제목', { note: '# 뒤에 꼭 한 칸을 띄우고, 줄 맨 앞에 써요.', words: '헤더 header h1 샵' }),
    f('layout', 'h2', '중간 제목', '두 번째로 큰 글자예요.', '## 중간 제목', { words: '헤더 header h2 샵' }),
    f('layout', 'h3', '작은 제목', '본문보다 조금 큰 글자예요.', '### 작은 제목', { note: '#은 세 개까지만 돼요.', words: '헤더 header h3 샵' }),
    f('layout', 'subtext', '작은 글씨', '덧붙이는 말을 작고 흐리게 써요.', '-# 작은 글씨예요', { words: 'subtext 서브텍스트' }),
    f('layout', 'list', '점 목록', '항목을 점으로 나열해요.', '- 첫 번째\n- 두 번째\n  - 안쪽 항목', { note: '앞에 두 칸을 띄우면 안쪽 항목이 돼요.', words: '리스트 list 불릿' }),
    f('layout', 'number', '번호 목록', '순서가 있는 내용을 번호로 적어요.', '1. 채널에 들어가기\n2. 버튼 누르기\n3. 역할 받기', { words: '숫자 순서 list' }),
    f('layout', 'quote', '인용', '왼쪽에 세로줄이 생겨요.', '> 한 줄 인용이에요', { note: '> 뒤에 한 칸을 띄워요.', words: 'quote 세로줄' }),
    f('layout', 'quoteall', '여러 줄 인용', '여기부터 글 끝까지 모두 인용이 돼요.', '>>> 첫 번째 줄\n두 번째 줄\n세 번째 줄', { note: '중간에 끝낼 수 없으니 글 마지막에 써요.', words: 'quote 세로줄' }),

    f('code', 'plain', '기본 상자', '글을 상자 안에 모양 그대로 보여 줘요.', `${F}\n띄어쓰기   도 그대로\n**서식**도 글자 그대로\n${F}`, { words: '코드블록 codeblock' }),
    f('code', 'diff', 'diff · 초록과 빨강', '+로 시작하면 초록, -로 시작하면 빨강이에요.', `${F}diff\n+ 새로 생긴 기능\n- 없어진 기능\n바뀌지 않은 내용\n${F}`, { note: '+와 -는 줄 맨 앞에 써야 색이 들어가요.', words: '패치노트 색' }),
    f('code', 'cs', 'cs · 따옴표와 숫자', '"따옴표", 숫자, // 뒤의 글이 서로 다른 색이 돼요.', `${F}cs\n"오늘의 이벤트"\n시작 시간 21 시\n// 늦어도 괜찮아요\n${F}`, { words: 'csharp 색' }),
    f('code', 'yaml', 'yaml · 이름: 내용', '쌍점(:) 앞뒤의 색이 달라져요. 정보를 정리할 때 좋아요.', `${F}yaml\n게임: 발로란트\n인원: 5\n시간: 저녁 9시\n${F}`, { words: 'yml 색' }),
    f('code', 'ini', 'ini · [대괄호]', '[대괄호]로 묶은 줄이 제목처럼 색이 들어가요.', `${F}ini\n[ 서버 안내 ]\n이름 = 우리 서버\n인원 = 100\n${F}`, { words: '색' }),
    f('code', 'css', 'css · .이름과 #이름', '점이나 샵으로 시작하는 말에 색이 들어가요.', `${F}css\n.notice { color: pink; }\n/* 설명은 흐리게 */\n${F}`, { words: '색' }),
    f('code', 'js', 'js · 자바스크립트', '코드를 보여 줄 때 써요.', `${F}js\nconst name = "민쭌봇";\nconsole.log(name); // 인사\n${F}`, { words: 'javascript 코드' }),
    f('code', 'py', 'py · 파이썬', '코드를 보여 줄 때 써요.', `${F}py\ndef hello(name):\n    print("안녕", name)  # 인사\n${F}`, { words: 'python 코드' }),
    f('code', 'json', 'json · 설정 값', '설정 파일을 보여 줄 때 써요.', `${F}json\n{ "이름": "민쭌봇", "레벨": 10, "켜짐": true }\n${F}`, { words: '코드' }),

    f('color', 'ansired', '빨간 글자', '색 글자의 기본 모양이에요.', `${F}ansi\n${E}[31m빨간 글자${E}[0m 보통 글자\n${F}`, { note: '눈에 안 보이는 특수 글자가 들어 있어서 직접 치지 말고 복사해 주세요.', words: 'ansi 빨강' }),
    f('color', 'ansiall', '글자색 8가지', '30부터 37까지 숫자로 색을 골라요.', `${F}ansi\n${E}[30m회색 ${E}[31m빨강 ${E}[32m초록 ${E}[33m노랑\n${E}[34m파랑 ${E}[35m분홍 ${E}[36m청록 ${E}[37m흰색${E}[0m\n${F}`, { words: 'ansi 무지개 색깔' }),
    f('color', 'ansibg', '배경색', '40부터 47까지는 글자 뒤 배경색이에요.', `${F}ansi\n${E}[37;41m 주황 배경 ${E}[0m ${E}[37;45m 보라 배경 ${E}[0m ${E}[30;47m 흰 배경 ${E}[0m\n${F}`, { words: 'ansi 형광펜' }),
    f('color', 'ansibold', '굵은 색 글자', '1은 굵게, 4는 밑줄이에요. 색 숫자와 같이 써요.', `${F}ansi\n${E}[1;34m굵은 파랑${E}[0m ${E}[4;35m밑줄 분홍${E}[0m\n${F}`, { words: 'ansi 볼드 밑줄' }),

    f('time', 'time-R', '남은 시간', '며칠 뒤, 몇 시간 전처럼 저절로 바뀌어요.', `<t:${T}:R>`, { words: '카운트다운 디데이 타임스탬프 timestamp' }),
    f('time', 'time-F', '날짜, 요일, 시각', '요일까지 모두 보여 줘요.', `<t:${T}:F>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-f', '날짜와 시각', '아무것도 안 적었을 때의 기본 모양이에요.', `<t:${T}:f>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-D', '긴 날짜', '몇 년 몇 월 며칠로 보여 줘요.', `<t:${T}:D>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-d', '짧은 날짜', '숫자로만 짧게 보여 줘요.', `<t:${T}:d>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-t', '시각', '몇 시 몇 분까지만 보여 줘요.', `<t:${T}:t>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-T', '초까지 시각', '초까지 보여 줘요.', `<t:${T}:T>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-s', '짧은 날짜와 시각', '숫자 날짜 뒤에 시각이 붙어요.', `<t:${T}:s>`, { words: '타임스탬프 timestamp' }),
    f('time', 'time-S', '짧은 날짜와 초', '숫자 날짜 뒤에 초까지 붙어요.', `<t:${T}:S>`, { words: '타임스탬프 timestamp' }),

    f('link', 'masked', '글자에 링크 걸기', '긴 주소 대신 원하는 말을 보여 줘요.', '[여기를 눌러 주세요](https://discord.com)', { words: '하이퍼링크 url' }),
    f('link', 'noembed', '미리보기 없는 링크', '링크 아래에 큰 미리보기 카드가 안 떠요.', '<https://discord.com>', { words: '임베드 끄기 url' }),
    f('link', 'user', '사람 부르기', '채팅에서는 @를 치고 이름을 고르면 돼요.', '<@사용자ID>', { note: 'ID는 개발자 모드를 켜고 이름을 우클릭하면 복사할 수 있어요.', words: '멘션 mention 태그' }),
    f('link', 'role', '역할 부르기', '그 역할을 가진 사람을 모두 불러요.', '<@&역할ID>', { words: '멘션 mention 태그' }),
    f('link', 'channel', '채널 링크', '누르면 그 채널로 가요. 채팅에서는 #을 치고 고르면 돼요.', '<#채널ID>', { words: '멘션 mention' }),
    f('link', 'everyone', '모두 부르기', '@everyone은 모두, @here는 접속 중인 사람만 불러요.', '@everyone 또는 @here', { note: '권한이 있어야 알림이 가요.', words: '멘션 에브리원 히어 전체' }),
    f('link', 'silent', '알림 없이 보내기', '글 맨 앞에 붙이면 상대에게 알림이 울리지 않아요.', '@silent 늦은 밤에 남기는 글이에요', { note: '직접 채팅으로 보낼 때만 돼요. 보내면 @silent는 사라져요.', words: '조용히 무음 사일런트' }),
    f('link', 'nav', '서버 메뉴 링크', '채널 및 역할, 채널 둘러보기, 서버 가이드로 바로 가요.', '<id:customize>\n<id:browse>\n<id:guide>', { note: '커뮤니티 서버에서 쓸 수 있어요.', words: '온보딩 역할 받기' }),
    f('link', 'command', '명령어 링크', '누르면 채팅 칸에 명령어가 채워져요.', '</출석:명령어ID>', { words: '슬래시 slash' }),
    f('link', 'emoji', '서버 이모지', '채팅에서는 :이름:으로 쓰면 돼요.', '<:이름:이모지ID>', { note: '움직이는 이모지는 <a:이름:이모지ID>예요.', words: '이모티콘 emoji' }),

    f('sample', 's-notice', '공지', '제목, 내용, 날짜를 한 번에 정리해요.', `# 📢 서버 공지\n안녕하세요! 이번 주 **서버 점검** 안내예요.\n\n### 언제\n<t:${T}:F> (<t:${T}:R>)\n\n### 무엇이 바뀌나요\n- 음성채널 음질이 좋아져요\n- 새 이모지가 생겨요\n\n-# 궁금한 점은 문의 채널에 남겨 주세요`, { words: '안내' }),
    f('sample', 's-patch', '패치 노트', '추가와 삭제를 색으로 나눠요.', `## 🛠️ 업데이트 안내\n${F}diff\n+ 출석 보상이 두 배가 됐어요\n+ 새 미니게임이 생겼어요\n- 예전 상점은 없어졌어요\n${F}\n-# 문제가 있으면 바로 알려 주세요`, { words: '업데이트 diff' }),
    f('sample', 's-rules', '규칙', '번호와 굵은 글자로 읽기 쉽게 적어요.', '# 📜 서버 규칙\n1. **서로 존중하기** 욕설과 비난은 안 돼요\n2. **도배하지 않기** 같은 말을 반복하지 않아요\n3. **채널에 맞게 쓰기** 주제에 맞는 채널을 써요\n\n> 규칙을 어기면 경고를 받을 수 있어요', { words: '룰' }),
    f('sample', 's-party', '파티 모집', '게임, 인원, 시간을 상자에 정리해요.', `## 🎮 같이 할 사람 구해요\n${F}yaml\n게임: 발로란트\n인원: 3 / 5\n티어: 상관없음\n${F}\n시작: <t:${T}:R>\n__편하게 참여해 주세요!__`, { words: '게임 구인' }),
    f('sample', 's-event', '이벤트', '정답은 스포일러로 숨겨요.', `# 🎉 퀴즈 이벤트\n### 문제\n> 우리 서버를 지키는 봇의 이름은?\n\n정답 확인: ||민쭌봇||\n${F}cs\n"상품" 포인트 1000 점\n// 정답을 먼저 보면 안 돼요\n${F}`, { words: '퀴즈' }),
    f('sample', 's-hello', '자기소개', '새로 온 사람이 채워서 쓰기 좋아요.', '## 👋 자기소개\n**이름** 민준\n**좋아하는 게임** 마인크래프트\n**주로 오는 시간** 저녁 8시 이후\n\n*잘 부탁드려요!*', { words: '인사 소개' }),
];

export const formatOf = (id: string) => FORMATS.find(x => x.id === id);
const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();
/** 이름에 있으면 먼저, 다른 이름이나 설명에 있으면 그다음으로 찾아요. 기호(**, ||)로도 찾을 수 있어요. */
export function searchFormats(q: string): TextFormat[] {
    const k = squash(q); if (!k) return FORMATS;
    const score = (x: TextFormat) => (squash(x.name).includes(k) ? 3 : squash(x.words ?? '').includes(k) ? 2 : squash(x.desc + (x.note ?? '') + x.code).includes(k) ? 1 : 0);
    return FORMATS.map(x => [x, score(x)] as const).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
