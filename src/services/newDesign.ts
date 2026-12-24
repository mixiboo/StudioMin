import fs from 'node:fs';
import path from 'node:path';

// 새 디자인(새 화면과 질문·대답 메시지)을 누구에게 보여 줄지 정해요. 개발자 설정 '새 디자인'에서 바꿔요.
// 예전 모양은 없애지 않아요. 언제든 되돌릴 수 있게 두 모양을 함께 가지고 있어요.

export const STAGES = ['dev', 'choose', 'all'] as const;
/** dev: 개발자만 / choose: 누구나 버튼으로 바꿔 볼 수 있음(처음은 예전 화면) / all: 모두 새 화면(예전 화면으로 돌아갈 수 있음) */
export type Stage = typeof STAGES[number];
export interface NewDesign { stage: Stage; /** 디스코드 메시지도 새 모양으로 */ messages: boolean }

const file = path.resolve(process.env.NEW_DESIGN_FILE || 'data/new-design.json');
const state: NewDesign = { stage: 'dev', messages: false };
try {
    if (fs.existsSync(file)) {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (STAGES.includes(saved.stage)) state.stage = saved.stage;
        state.messages = saved.messages === true;
    }
} catch (error) { console.error('새 디자인 설정을 읽지 못했어요. 예전 모양으로 시작해요:', error); }

export const newDesign = (): NewDesign => ({ ...state });
export const newMessages = (): boolean => state.messages;

export function setNewDesign(next: Partial<NewDesign>): NewDesign {
    const merged: NewDesign = { ...state, ...next };
    if (!STAGES.includes(merged.stage)) throw new Error('누구에게 보여 줄지 다시 골라 주세요.');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(merged, null, 2));
    fs.renameSync(`${file}.tmp`, file);
    Object.assign(state, merged);
    return newDesign();
}

/** 대시보드에 알려 줄 것. can: 바꿔 볼 수 있는지, first: 아직 고르지 않은 사람에게 새 화면을 먼저 보여 줄지 */
export function designFor(developer: boolean) {
    const can = developer || state.stage !== 'dev';
    return { can, first: developer || state.stage === 'all', ...(developer ? newDesign() : {}) };
}
