import { setNewDesign, type Stage } from '../services/newDesign';

// 개발자 설정 '새 디자인': 새 화면을 볼 사람과 디스코드 메시지 모양을 바꿔요.
type Ctx = { b: any };

export const designActions: Record<string, (c: Ctx) => unknown> = {
    'dev.design.set': c => setNewDesign({
        ...(c.b.stage !== undefined ? { stage: String(c.b.stage) as Stage } : {}),
        ...(c.b.messages !== undefined ? { messages: c.b.messages === true } : {}),
    }),
};
export const designDevActions = Object.keys(designActions);
