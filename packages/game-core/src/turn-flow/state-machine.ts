import { GamePhase } from '@xiyou/shared'
import { TransitionTrigger } from '@xiyou/shared'

/**
 * GDD-4 §2.3：回合状态机转换结果
 *
 * 合法转换 → 目标 GamePhase；
 * 非法转换 → { error: true, phase: 原阶段 }。
 */
export type PhaseTransitionResult = GamePhase | { error: true; phase: GamePhase }

/**
 * GDD-4 §2：回合状态机
 *
 * 7 状态：WAITING / DEALING / ROUND_START / PLAYING / PASS_RESOLVING / ENDGAME / GAME_OVER
 *
 * 合法转换表：
 *   WAITING        + ALL_READY        → DEALING
 *   DEALING        + DEAL_COMPLETE    → ROUND_START
 *   ROUND_START    + FIRST_PLAY_MADE  → PLAYING
 *   PLAYING        + PASS             → PASS_RESOLVING
 *   PLAYING        + ESCAPE_TRIGGERED → ENDGAME（活跃≤2人）/ 保持 PLAYING（未触终局）
 *   PASS_RESOLVING + PASS_RESOLVED    → ROUND_START（活跃>2人）/ ENDGAME（活跃≤2人）
 *   ENDGAME        + ENDGAME_PASS     → GAME_OVER
 *   ENDGAME        + ENDGAME_ESCAPE   → GAME_OVER
 *   GAME_OVER      + ALL_READY        → WAITING（再来一局）
 *
 * 纯函数：无副作用。
 *
 * @param current 当前阶段
 * @param trigger 转换触发器
 * @param activePlayerCount 当前活跃玩家数（PASS_RESOLVED / ESCAPE_TRIGGERED 终局分支需要）
 * @returns 目标阶段；非法转换返回错误标记并保留原阶段
 */
export function transitionPhase(
  current: GamePhase,
  trigger: TransitionTrigger,
  activePlayerCount?: number,
): PhaseTransitionResult {
  const triggersEndgame = activePlayerCount !== undefined && activePlayerCount <= 2

  switch (trigger) {
    case TransitionTrigger.ALL_READY:
      if (current === GamePhase.WAITING) return GamePhase.DEALING
      if (current === GamePhase.GAME_OVER) return GamePhase.WAITING
      break

    case TransitionTrigger.DEAL_COMPLETE:
      if (current === GamePhase.DEALING) return GamePhase.ROUND_START
      break

    case TransitionTrigger.FIRST_PLAY_MADE:
      if (current === GamePhase.ROUND_START) return GamePhase.PLAYING
      break

    case TransitionTrigger.PASS:
      if (current === GamePhase.PLAYING) return GamePhase.PASS_RESOLVING
      break

    case TransitionTrigger.PASS_RESOLVED:
      if (current === GamePhase.PASS_RESOLVING) {
        return triggersEndgame ? GamePhase.ENDGAME : GamePhase.ROUND_START
      }
      break

    case TransitionTrigger.ESCAPE_TRIGGERED:
      if (current === GamePhase.PLAYING) {
        // 脱身未触终局（活跃>2人）→ 保持 PLAYING，出牌权传下一位（合法无相变）
        return triggersEndgame ? GamePhase.ENDGAME : current
      }
      break

    case TransitionTrigger.ENDGAME_PASS:
      if (current === GamePhase.ENDGAME) return GamePhase.GAME_OVER
      break

    case TransitionTrigger.ENDGAME_ESCAPE:
      if (current === GamePhase.ENDGAME) return GamePhase.GAME_OVER
      break
  }

  return { error: true, phase: current }
}
