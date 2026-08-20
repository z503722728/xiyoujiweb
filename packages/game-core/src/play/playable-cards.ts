import { CardType } from '@xiyou/shared'

import { canBeat } from './restraint-engine'

import type { Card, PlayTableState } from '@xiyou/shared'


/**
 * GDD-3：可出牌列表计算（供客户端高亮）
 *
 *   - 回合首牌 / 无 topCard：全部手牌可出
 *   - 非首手：能压制 topCard 的牌 + 技能牌（A/2 任何时候可出，7.3）
 *             + 万能牌（可化身任意压制目标，7.2）
 *
 * 纯函数：不修改手牌。
 *
 * @param hand 玩家手牌
 * @param tableState 场上出牌状态
 * @returns 可出的 cardId 列表
 */
export function getPlayableCards(
  hand: Card[],
  tableState: PlayTableState,
): string[] {
  const { topCard } = tableState

  // 首手或无顶牌（如回合首牌是技能牌）：全部可出
  if (topCard === null) {
    return hand.map((c) => c.cardId)
  }

  return hand
    .filter(
      (card) =>
        card.type === CardType.SKILL ||
        card.isWild ||
        canBeat(card, topCard),
    )
    .map((c) => c.cardId)
}
