import { GamePhase } from '../enums/game-phase'
import { PlayDirection } from '../enums/play-direction'
import { TransitionTrigger } from '../enums/transition-trigger'

import type { Card } from './card'
import type { PassChainStep, PlayTableState } from './play'
import type { ScoreBoard } from './scoring'

/**
 * GDD-4 §2.3：回合流程状态
 * 回合状态机的运行时状态
 */
export interface TurnFlowState {
  /** 当前游戏阶段 */
  currentPhase: GamePhase
  /** 当前出牌方向 */
  direction: PlayDirection
  /** 当前持有出牌权的玩家座位号 */
  currentPlayerSeat: number
  /** 所有玩家座位列表（按座位号排列） */
  playerSeats: number[]
  /** 活跃玩家列表（未脱身） */
  activePlayerSeats: number[]
  /** 当前回合是否为首次出牌阶段 */
  isFirstPlayOfRound: boolean
  /** 当前回合已出牌的玩家序列 */
  playedThisRound: number[]
  /** 回合计数器（第几回合） */
  roundCount: number
}

/**
 * GDD-4 §2.3：状态转换函数的触发器与目标状态
 */
export interface PhaseTransition {
  /** 触发条件 */
  trigger: TransitionTrigger
  /** 触发前的阶段 */
  from: GamePhase
  /** 触发后的阶段 */
  to: GamePhase
  /** 时间戳 */
  timestamp: number
}

/**
 * GDD-4 §8.2：方向变更历史记录
 */
export interface DirectionChangeRecord {
  /** 触发翻转的玩家座位号 */
  changedBy: number
  /** 之前的方向 */
  previousDirection: PlayDirection
  /** 变更后的方向 */
  newDirection: PlayDirection
  /** 时间戳 */
  timestamp: number
}

/**
 * GDD-4 §3：方向状态（含变更历史）
 */
export interface DirectionState {
  /** 当前出牌方向 */
  currentDirection: PlayDirection
  /** 方向变更历史（用于审计与回放） */
  directionHistory: DirectionChangeRecord[]
}

/**
 * GDD-4 §6.3：终局回合执行结果
 */
export interface EndgameTurnResult {
  /** 游戏是否结束 */
  isGameOver: boolean
  /** 结束原因 */
  reason?: 'ENDGAME_PASS' | 'ENDGAME_ESCAPE'
  /** 受罚玩家座位号 */
  penalizedPlayer?: number
  /** 应用的惩罚分数 */
  penaltyApplied?: number
  /** 脱身玩家座位号 */
  escapedPlayer?: number
  /** 下一位玩家座位号 */
  nextPlayer?: number
}

/**
 * GDD-4 §7.2：弃牌流程执行上下文
 * executePassChain 所需的全部输入状态
 */
export interface PassChainExecutionState {
  /** 场上出牌状态（将被 CLEAR_TABLE / NEW_ROUND 步骤更新） */
  tableState: PlayTableState
  /** 计分板（将被 SCORING 步骤更新） */
  scoreBoard: ScoreBoard
  /** 底牌（DRAW_ALL 步骤消耗） */
  drawPile: Card[]
  /** 各玩家手牌（索引=座位号，DRAW_ALL 步骤追加） */
  hands: Card[][]
  /** 当前出牌方向（DIRECTION_CONTINUE 步骤保持不变） */
  direction: PlayDirection
}

/**
 * GDD-4 §7.2：弃牌流程执行结果
 * 五步全部执行后的新状态与步骤完成记录
 */
export interface PassChainResult {
  /** 清场并开启新回合后的出牌状态 */
  tableState: PlayTableState
  /** 弃牌惩罚已入账的计分板 */
  scoreBoard: ScoreBoard
  /** 全场摸牌后剩余的底牌 */
  drawPile: Card[]
  /** 全场摸牌后的各玩家手牌 */
  hands: Card[][]
  /** 出牌方向（保持不变） */
  direction: PlayDirection
  /** 新回合起始玩家座位号（= 弃牌者） */
  newRoundStarterSeat: number
  /** 五个步骤的执行记录（全部 DONE，data 携带各步 diff） */
  steps: PassChainStep[]
}
