import { CardType } from '@xiyou/shared'
import { SUIT_RANK } from '@xiyou/shared'

import type { Card } from '@xiyou/shared'

/**
 * GDD-1 §5.3：同类牌比较
 *
 * 比较规则（仅适用于同类型牌，跨类型克制由出牌系统 GDD-3 处理）：
 *   1. 先比 sortRank（数值越大越大）
 *   2. sortRank 相同且为妖怪牌时，按花色比较：黑桃 > 红桃 > 梅花 > 方块
 *   3. 非妖怪牌 sortRank 相同视为相等
 *
 * @param a 牌 A
 * @param b 牌 B
 * @returns 正数 = A 更大，负数 = B 更大，0 = 相等
 */
export function compareSameType(a: Card, b: Card): number {
  if (a.sortRank !== b.sortRank) {
    return a.sortRank - b.sortRank
  }
  // 权重相同：仅妖怪牌比花色
  if (a.type === CardType.MONSTER) {
    return SUIT_RANK[a.suit] - SUIT_RANK[b.suit]
  }
  // 非妖怪牌权重相同视为相等
  return 0
}

/**
 * GDD-1 §5.4：手牌排序（UI 展示用）
 *
 * 排序规则：按类型分组 → 类型内按大小（sortRank）降序 → 同大小按花色降序，
 * 万能牌置末尾。
 *
 * 类型展示顺序：神仙 → 妖怪 → 师傅 → 技能 → 特殊 → 万能
 *
 * 纯函数：返回新数组，不修改原手牌。
 *
 * @param hand 玩家手牌
 * @returns 排序后的新数组
 */
export function sortHandForDisplay(hand: Card[]): Card[] {
  const typeOrder: CardType[] = [
    CardType.DIVINE,
    CardType.MONSTER,
    CardType.MASTER,
    CardType.SKILL,
    CardType.SPECIAL,
    CardType.WILD,
  ]

  return [...hand].sort((a, b) => {
    // 1. 按类型分组
    const typeDiff = typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type)
    if (typeDiff !== 0) return typeDiff

    // 2. 同类型内按大小（sortRank）降序：神仙 5>8>3、妖怪 K>Q>...>4、特殊 大王>小王
    const rankDiff = b.sortRank - a.sortRank
    if (rankDiff !== 0) return rankDiff

    // 3. 同大小按花色降序（黑桃 > 红桃 > 梅花 > 方块 > 无花色，仅妖怪牌有意义）
    const suitDiff = SUIT_RANK[b.suit] - SUIT_RANK[a.suit]
    if (suitDiff !== 0) return suitDiff

    // 4. 兜底：按面值保证稳定（技能牌 A/2 无大小，按面值排序）
    return a.face - b.face
  })
}
