/**
 * GDD-4 §4.1：第一回合起始玩家选择（随机）
 *
 * @param playerCount 玩家总数
 * @param rng 随机数生成器（返回 [0,1)），默认 Math.random；注入以支持可复现测试
 * @returns 起始玩家座位号 ∈ [0, playerCount)
 */
export function selectFirstStarter(
  playerCount: number,
  rng: () => number = Math.random,
): number {
  return Math.floor(rng() * playerCount)
}

/**
 * GDD-4 §4.2：后续回合起始玩家选择
 *
 * 弃牌者成为新回合的起始玩家（起始玩家不再额外摸牌，
 * 仅第一回合起始玩家有此待遇，已在弃牌时通过全场摸牌补偿）。
 *
 * @param passingSeat 弃牌玩家座位号
 * @returns 新回合起始玩家座位号
 */
export function selectRoundStarter(passingSeat: number): number {
  return passingSeat
}
