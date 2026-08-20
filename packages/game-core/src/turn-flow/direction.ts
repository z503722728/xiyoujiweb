import { PlayDirection } from '@xiyou/shared'

/**
 * GDD-4 §3.2：计算下一位持有出牌权的活跃玩家
 *
 * 按出牌方向步进座位号（环形），跳过所有已脱身玩家。
 * 若其余玩家全部脱身（仅剩自己活跃），返回自身座位号，不出死循环。
 *
 * 纯函数：无副作用。
 *
 * @param currentSeat 当前玩家座位号
 * @param direction 出牌方向
 * @param playerCount 玩家总数
 * @param escapedSeats 已脱身的玩家座位号列表
 * @returns 下一位活跃玩家座位号
 */
export function getNextPlayer(
  currentSeat: number,
  direction: PlayDirection,
  playerCount: number,
  escapedSeats: number[],
): number {
  const escaped = new Set(escapedSeats)
  const step = direction === PlayDirection.CLOCKWISE ? 1 : -1

  let seat = (currentSeat + step + playerCount) % playerCount
  let guard = 0
  // 最多绕一整圈：全部他人脱身时 seat 会回到 currentSeat（自身活跃，退出）
  while (escaped.has(seat) && guard < playerCount) {
    seat = (seat + step + playerCount) % playerCount
    guard += 1
  }
  return seat
}

/**
 * GDD-4 §3.3：切换出牌方向（技能牌 2 触发）
 *
 * CLOCKWISE ↔ COUNTERCLOCKWISE
 *
 * 纯函数：无副作用。
 *
 * @param direction 当前方向
 * @returns 翻转后的方向
 */
export function reverseDirection(direction: PlayDirection): PlayDirection {
  return direction === PlayDirection.CLOCKWISE
    ? PlayDirection.COUNTERCLOCKWISE
    : PlayDirection.CLOCKWISE
}
