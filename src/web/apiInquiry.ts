import { BOT_NAMES, type BotRole } from '../bots';
import { answerInquiry, blockPerson, closeInquiry, findPeople, inquiryBoard, removeInquiry, writeFirst } from '../services/inquiry';

// 개발자 화면 'DM 문의함': 두 봇에게 온 문의를 보고 답하고, 한 사람에게 먼저 DM을 보내요. 모두 개발자 계정만 쓸 수 있어요.
type Ctx = { b: any };
const id = (c: Ctx) => String(c.b.id ?? '');
const bot = (c: Ctx): BotRole => { if (!Object.prototype.hasOwnProperty.call(BOT_NAMES, String(c.b.bot))) throw new Error('보낼 봇을 골라 주세요.'); return c.b.bot; };

export const inquiryActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'dev.inquiry.info': c => inquiryBoard(c.b.id ? id(c) : undefined),
    'dev.inquiry.find': async c => ({ people: await findPeople(bot(c), c.b.q) }),
    'dev.inquiry.reply': c => answerInquiry(id(c), c.b.text),
    'dev.inquiry.first': async c => ({ id: await writeFirst(bot(c), c.b.userId, c.b.text) }),
    'dev.inquiry.close': c => closeInquiry(id(c), 'dev'),
    'dev.inquiry.block': c => blockPerson(id(c), c.b.on === true),
    'dev.inquiry.remove': c => removeInquiry(id(c)),
};
export const inquiryDevActions = Object.keys(inquiryActions);
