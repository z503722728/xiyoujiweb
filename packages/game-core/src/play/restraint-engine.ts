import { RESTRAINT_TABLE } from '@xiyou/shared'

import { compareSameType } from '../card-deck/card-compare'

import type { Card } from '@xiyou/shared'


/**
 * GDD-3 §3.3：克制关系判定引擎
 *
 * 判断 attacker 牌是否能压制 defender 牌：
 *   1. 同类型 → compareSameType 比较（妖怪牌同点数时比花色：黑桃>红桃>梅花>方块）
 *   2. 跨类型 → 查 RESTRAINT_TABLE（三角循环 + 覆盖型双层克制）
 *
 * 规则要点：
 *   - 反向不被克制：若 defender 的类型克制 attacker 的类型 → false
 *   - 互不克制的类型对 → false（需克制或同类更大才能压制）
 *   - SKILL 牌不直接参与大小比较（任何时候可出，由 validator 规则2处理），
 *     但克制表中存在 SKILL→SPECIAL 关系
 *   - WILD 牌不直接参与克制（RESTRAINT_TABLE[WILD] 为空），
 *     化身后按化身类型判定（TransformedCard 的 type 即化身类型，可直接传入）
 *   - 相等不构成"更大"：同类同权重（非妖怪）→ false
 *
 * 纯函数：无副作用。
 *
 * @param attacker 出牌尝试（压制方）
 * @param defender 需被压制的牌（如 topCard）
 * @returns true = attacker 能压制 defender
 */
export function canBeat(attacker: Card, defender: Card): boolean {
  // 情况 1：同类型比较——按 sortRank（妖怪牌含花色）
  if (attacker.type === defender.type) {
    return compareSameType(attacker, defender) > 0
  }

  // 情况 2：跨类型克制——查克制表
  const restrainedTypes = RESTRAINT_TABLE[attacker.type] ?? []
  return restrainedTypes.includes(defender.type)
}
