import fs from 'node:fs';
import path from 'node:path';

// 디스코드 메시지를 질문과 대답 모양(src/utils/talk.ts)으로 올릴지 정해요. 개발자 설정 '디스코드 메시지 모양'에서 바꿔요.
// 대시보드는 12-25부터 모두 새 화면을 써요.

export interface NewDesign { /** 디스코드 메시지도 새 모양으로 */ messages: boolean }

const file = path.resolve(process.env.NEW_DESIGN_FILE || 'data/new-design.json');
const state: NewDesign = { messages: false };
try {
    if (fs.existsSync(file)) state.messages = JSON.parse(fs.readFileSync(file, 'utf8')).messages === true;
} catch (error) { console.error('메시지 모양 설정을 읽지 못했어요. 원래 모양으로 시작해요:', error); }

export const newDesign = (): NewDesign => ({ ...state });
export const newMessages = (): boolean => state.messages;

export function setNewDesign(next: NewDesign): NewDesign {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 2));
    fs.renameSync(`${file}.tmp`, file);
    Object.assign(state, next);
    return newDesign();
}
