import type { ScoreBoard } from '@xiyou/shared'

/**
 * GDD-2 §4.1：终局触发判定
 *
 * 当活跃玩家数降至 2 人时，游戏进入终局阶段。
 *
 * @param activePlayerCount 当前活跃玩家数
 * @returns 活跃玩家数为 2 返回 true，否则 false
 */
export function checkEndgameTrigger(activePlayerCount: number): boolean {
  return activePlayerCount === 2
}

/**
 * GDD-2 §4.3：终局结算
 *
 * 标记游戏结束：isGameOver=true、isEndgame=false（终局已结算）。
 *
 * 注意：终局弃牌惩罚由调用方通过 applyPass 应用到对应玩家后，再调用本函数
 * 完成状态切换。最终排名由 ranking 模块的 calculateFinalRanking 计算。
 *
 * 纯函数：不修改输入计分板。
 *
 * @param scoreBoard 当前计分板
 * @returns 标记游戏结束后的新计分板
 */
export function resolveEndgame(scoreBoard: ScoreBoard): ScoreBoard {
  return {
    ...scoreBoard,
    isGameOver: true,
    isEndgame: false,
  }
}
