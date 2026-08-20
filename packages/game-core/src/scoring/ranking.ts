import type { PlayerScoreState, ScoreBoard } from '@xiyou/shared'

/**
 * GDD-2 §5.1：最终排名计算
 *
 * 排序规则（7.1 已修正）：
 *   1. penaltyScore 升序（分数低的排前）
 *   2. 分数相同 → 并列排名（赋予相同 finalRank）
 *   3. **不看脱身顺序**——escapeOrder 仅用于统计/展示
 *
 * 并列排名采用标准竞赛排名（"1224" 规则）：
 *   [3,5,5,8] → [1,2,2,4]
 *   [5,5,5]   → [1,1,1]
 *
 * 纯函数：不修改原计分板，返回新的玩家对象数组（每个对象均为拷贝）。
 *
 * @param scoreBoard 计分板
 * @returns 按排名排序的玩家数组（已赋值 finalRank）
 */
export function calculateFinalRanking(
  scoreBoard: ScoreBoard,
): PlayerScoreState[] {
  const sorted = [...scoreBoard.players].sort(
    (a, b) => a.penaltyScore - b.penaltyScore,
  )

  let currentRank = 0
  let prevScore: number | null = null

  return sorted.map((player, index) => {
    if (prevScore === null || player.penaltyScore !== prevScore) {
      currentRank = index + 1
      prevScore = player.penaltyScore
    }
    return { ...player, finalRank: currentRank }
  })
}

/**
 * GDD-2 §5.3：获取胜利者
 *
 * 胜利者 = 排名第 1 的玩家。若多人分数相同则并列冠军（任取其一）。
 *
 * @param ranked calculateFinalRanking 的返回值
 * @returns 排名第 1 的玩家
 */
export function getWinner(ranked: PlayerScoreState[]): PlayerScoreState {
  if (ranked.length === 0) {
    throw new Error('ranked 不能为空')
  }
  return ranked[0]
}
