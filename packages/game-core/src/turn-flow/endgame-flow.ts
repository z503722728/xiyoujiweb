
import { applyPlay } from '../play/play-result'
import { applyEscape } from '../scoring/escape'
import { applyPass } from '../scoring/penalty'

import type {
  EndgameTurnResult,
  PlayAction,
  PlayTableState,
  ScoreBoard,
} from '@xiyou/shared'

/**
 * GDD-4 §6.3：终局回合处理输入
 */
export interface EndgameTurnInput {
  /** 玩家动作（出牌或弃牌） */
  action: PlayAction
  /** 场上出牌状态 */
  tableState: PlayTableState
  /** 计分板（终局双方 + 已脱身玩家） */
  scoreBoard: ScoreBoard
  /** 各玩家出牌前的手牌数量（索引 = 座位号），用于脱身判定 */
  handCardCounts: number[]
}

/**
 * GDD-4 §6.3：终局回合处理输出
 */
export interface EndgameTurnOutcome {
  /** 终局回合结果信号 */
  result: EndgameTurnResult
  /** 更新后的计分板（惩罚入账 / 脱身标记） */
  scoreBoard: ScoreBoard
  /** 更新后的场上状态（仅 PLAY 动作变化） */
  tableState: PlayTableState
}

/**
 * GDD-4 §6 / §8.1 / §8.2：终局 2 人回合处理
 *
 * 终局特殊规则：
 *   - 终局弃牌 → 直接受罚（场上牌数）并 GAME_OVER，
 *     不触发全场摸牌与新回合
 *   - 打出最后一张手牌 → 脱身 → 活跃降至 1 → 直接 GAME_OVER
 *   - 终局技能牌 A（跳过）→ 出牌权传给对方（GDD-4 §8.1 确认规则）
 *   - 终局技能牌 2（翻转）→ 2 人时等同 A：出牌权传给对方（§8.2），
 *     方向状态翻转由调用方按 SkillEffectResult 落实
 *   - 未脱身 → 另一位活跃玩家继续出牌
 *
 * 纯函数：返回新对象，不修改输入。
 *
 * @param input 终局回合输入
 * @returns 终局回合结果 + 新计分板 + 新场上状态
 */
export function resolveEndgameTurn(input: EndgameTurnInput): EndgameTurnOutcome {
  const { action, tableState, scoreBoard, handCardCounts } = input
  const seat = action.playerSeat

  // —— 终局弃牌：受罚并直接结束游戏 ——
  if (action.type === 'PASS') {
    const penalty = tableState.tableCards.length
    const players = scoreBoard.players.map((p, i) =>
      i === seat ? applyPass(p, penalty) : p,
    )
    return {
      result: {
        isGameOver: true,
        reason: 'ENDGAME_PASS',
        penalizedPlayer: seat,
        penaltyApplied: penalty,
      },
      scoreBoard: { ...scoreBoard, players, isGameOver: true },
      tableState, // 游戏结束，场上牌保留用于结算展示
    }
  }

  // —— 出牌：先落桌（技能牌不改 topCard，常规牌成为 topCard）——
  const newTableState = applyPlay(tableState, action)

  // —— 打出最后一张手牌 → 脱身 → 活跃降至 1 → 直接 GAME_OVER ——
  const handAfter = handCardCounts[seat] - action.cards.length
  if (handAfter <= 0) {
    const escapeOrder = scoreBoard.escapeCounter + 1
    const players = scoreBoard.players.map((p, i) =>
      i === seat ? applyEscape(p, escapeOrder) : p,
    )
    return {
      result: {
        isGameOver: true,
        reason: 'ENDGAME_ESCAPE',
        escapedPlayer: seat,
      },
      scoreBoard: {
        ...scoreBoard,
        players,
        activePlayerCount: scoreBoard.activePlayerCount - 1,
        escapeCounter: escapeOrder,
        isGameOver: true,
      },
      tableState: newTableState,
    }
  }

  // —— 未脱身（含终局技能牌 A/2）：出牌权传给另一位活跃玩家 ——
  const otherPlayer = scoreBoard.players.find(
    (p) => p.isActive && p.seatIndex !== seat,
  )
  return {
    result: {
      isGameOver: false,
      nextPlayer: otherPlayer ? otherPlayer.seatIndex : seat,
    },
    scoreBoard,
    tableState: newTableState,
  }
}
