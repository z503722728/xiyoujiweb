import { PlayDirection } from '@xiyou/shared'

import { getNextPlayer } from './direction'

/**
 * GDD-4 §5：脱身玩家跳过
 *
 * 出牌权传递时跳过所有已脱身玩家：
 *   - 常规阶段：从 seat 沿 direction 步进至第一个活跃玩家
 *   - 终局 2 人：对方未脱身（活跃），直接返回对方——"不跳过"
 *     （对方是唯一目标，无需也无可跳过）
 *   - 其余玩家全部脱身：返回自身
 *
 * 纯函数：无副作用。
 *
 * @param seat 当前玩家座位号
 * @param direction 出牌方向
 * @param playerCount 玩家总数
 * @param escapedSeats 已脱身的玩家座位号列表
 * @returns 下一个未脱身玩家座位号
 */
export function skipEscapedPlayers(
  seat: number,
  direction: PlayDirection,
  playerCount: number,
  escapedSeats: number[],
): number {
  return getNextPlayer(seat, direction, playerCount, escapedSeats)
}
