"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.anyStaff = void 0;
exports.needAnyStaff = needAnyStaff;
const permCategories_1 = require("../../services/permCategories");
const opsShared_1 = require("../../services/opsShared");
const anyStaff = (a) => (0, opsShared_1.isStaff)(a.member) || permCategories_1.PERM_CATEGORIES.some(c => (0, opsShared_1.isStaff)(a.member, c.id)) || !!a.cats?.length;
exports.anyStaff = anyStaff;
function needAnyStaff(a) { if (!(0, exports.anyStaff)(a))
    throw new Error('운영진만 볼 수 있어요.'); }
