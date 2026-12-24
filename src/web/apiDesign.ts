import { setNewDesign } from '../services/newDesign';

// 개발자 설정 '디스코드 메시지 모양'
type Ctx = { b: any };

export const designActions: Record<string, (c: Ctx) => unknown> = {
    'dev.design.set': c => setNewDesign({ messages: c.b.messages === true }),
};
export const designDevActions = Object.keys(designActions);
