import type { PlayerScoreState } from '@xiyou/shared'
import type { Card } from '@xiyou/shared'

/**
 * GDD-2 §6.1：脱身判定
 *
 * 玩家在某回合将手牌全部打出 → 手牌数为 0 → 脱身。
 *
 * 纯函数：不修改输入数组。
 *
 * @param hand 玩家当前手牌
 * @returns 手牌为空返回 true，否则 false
 */
export function checkEscape(hand: Card[]): boolean {
  return hand.length === 0
}

/**
 * GDD-2 §6.2：脱身处理（单玩家状态）
 *
 * 标记玩家脱身：isEscaped=true、isActive=false、escapeOrder 写入、
 * escapedAt 写入时间戳、handCardCount 归零。
 *
 * 纯函数：不修改输入状态。
 *
 * @param scoreState 玩家计分状态
 * @param escapeOrder 脱身顺序（第几个脱身）
 * @param now 可选时间戳，默认 Date.now()（传入以支持可复现测试）
 * @returns 更新后的新计分状态
 */
export function applyEscape(
  scoreState: PlayerScoreState,
  escapeOrder: number,
  now: number = Date.now(),
): PlayerScoreState {
  return {
    ...scoreState,
    isEscaped: true,
    isActive: false,
    escapeOrder,
    escapedAt: now,
    handCardCount: 0,
  }
}
