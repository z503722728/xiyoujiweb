import { CardType } from '../enums/card-type'

/**
 * GDD-3 §3.1：跨类型克制关系表
 *
 * KEY 的类型克制 VALUE 数组中的所有类型。
 * 同类型克制不在此表，由 compareSameType 处理。
 *
 * —— 第一层：三角循环克制 ——
 *   DIVINE（神仙牌）克制 MONSTER（妖怪牌）：徒弟降妖除魔
 *   MONSTER（妖怪牌）克制 MASTER（师傅牌）：妖怪劫掠师傅
 *   MASTER（师傅牌）克制 DIVINE（神仙牌）：师傅管教徒弟
 *
 * —— 第二层：覆盖型克制 ——
 *   SKILL（技能牌）克制 SPECIAL（特殊牌）
 *   SPECIAL（特殊牌）克制三类核心牌（DIVINE/MONSTER/MASTER）
 *
 * 万能牌不直接克制，通过化身参与
 */
export const RESTRAINT_TABLE: Record<CardType, CardType[]> = {
  // —— 第一层：三角循环克制 ——
  [CardType.DIVINE]: [CardType.MONSTER],
  [CardType.MONSTER]: [CardType.MASTER],
  [CardType.MASTER]: [CardType.DIVINE],

  // —— 第二层：覆盖型克制 ——
  [CardType.SKILL]: [CardType.SPECIAL],
  [CardType.SPECIAL]: [CardType.DIVINE, CardType.MONSTER, CardType.MASTER],

  // 万能牌不直接克制，通过化身参与
  [CardType.WILD]: [],
}
