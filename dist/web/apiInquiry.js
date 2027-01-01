"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inquiryDevActions = exports.inquiryActions = void 0;
const bots_1 = require("../bots");
const inquiry_1 = require("../services/inquiry");
const id = (c) => String(c.b.id ?? '');
const bot = (c) => { if (!Object.prototype.hasOwnProperty.call(bots_1.BOT_NAMES, String(c.b.bot)))
    throw new Error('보낼 봇을 골라 주세요.'); return c.b.bot; };
exports.inquiryActions = {
    'dev.inquiry.info': c => (0, inquiry_1.inquiryBoard)(c.b.id ? id(c) : undefined),
    'dev.inquiry.find': async (c) => ({ people: await (0, inquiry_1.findPeople)(bot(c), c.b.q) }),
    'dev.inquiry.reply': c => (0, inquiry_1.answerInquiry)(id(c), c.b.text),
    'dev.inquiry.first': async (c) => ({ id: await (0, inquiry_1.writeFirst)(bot(c), c.b.userId, c.b.text) }),
    'dev.inquiry.close': c => (0, inquiry_1.closeInquiry)(id(c), 'dev'),
    'dev.inquiry.block': c => (0, inquiry_1.blockPerson)(id(c), c.b.on === true),
    'dev.inquiry.remove': c => (0, inquiry_1.removeInquiry)(id(c)),
};
exports.inquiryDevActions = Object.keys(exports.inquiryActions);
