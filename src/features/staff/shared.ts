import { PERM_CATEGORIES } from '../../services/permCategories';
import { isStaff, type Actor } from '../../services/opsShared';

/** 어떤 기능이든 하나라도 맡은 사람이면 운영진으로 봐요. 근무표와 할 일은 운영진끼리 보는 화면이에요. */
export const anyStaff = (a: Actor) => isStaff(a.member) || PERM_CATEGORIES.some(c => isStaff(a.member, c.id)) || !!a.cats?.length;
export function needAnyStaff(a: Actor) { if (!anyStaff(a)) throw new Error('운영진만 볼 수 있어요.'); }
