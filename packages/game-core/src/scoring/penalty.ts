import type { Card, PlayerScoreState } from '@xiyou/shared'

/**
 * GDD-2 §3.2：弃牌惩罚计算
 *
 * 弃牌惩罚 = 场上已打出牌的总数。
 *
 * 纯函数：不修改输入数组。
 *
 * @param tableCards 当前场上已打出的牌
 * @returns 惩罚分数
 */
export function calculatePassPenalty(tableCards: Card[]): number {
  return tableCards.length
}

/**
 * GDD-2 §3.3：弃牌处理（单玩家状态）
 *
 * 累加惩罚分数、递增弃牌次数，返回新的 PlayerScoreState。
 *
 * 纯函数：不修改输入状态。
 *
 * @param scoreState 玩家计分状态
 * @param penalty 本次弃牌惩罚分数
 * @returns 更新后的新计分状态
 */
export function applyPass(
  scoreState: PlayerScoreState,
  penalty: number,
): PlayerScoreState {
  return {
    ...scoreState,
    penaltyScore: scoreState.penaltyScore + penalty,
    passCount: scoreState.passCount + 1,
  }
}
