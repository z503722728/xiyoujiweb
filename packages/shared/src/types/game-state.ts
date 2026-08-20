import { GamePhase } from '../enums/game-phase'
import { PlayDirection } from '../enums/play-direction'

import type { Card } from './card'

/**
 * GDD-5 §3.2：公共玩家信息（广播给所有人）
 * 不包含手牌内容
 */
export interface PublicPlayerInfo {
  /** 座位号 */
  seatIndex: number
  /** 显示名 */
  displayName: string
  /** 手牌数量（数量可见，内容不可见） */
  handCardCount: number
  /** 惩罚分数 */
  penaltyScore: number
  /** 是否已脱身 */
  isEscaped: boolean
  /** 脱身顺序 */
  escapeOrder: number | null
  /** 是否在线 */
  isOnline: boolean
}

/**
 * GDD-5 §3.2：公共游戏状态（广播给房间内所有人，含脱身玩家）
 */
export interface PublicGameState {
  /** 当前游戏阶段 */
  phase: GamePhase
  /** 当前出牌玩家座位号 */
  currentPlayerSeat: number
  /** 出牌方向 */
  direction: PlayDirection
  /** 是否回合首牌 */
  isFirstPlayOfRound: boolean
  /** 场上已打出的牌（公共可见） */
  tableCards: Card[]
  /** 当前 topCard（公共可见） */
  topCard: Card | null
  /** 各玩家公开信息 */
  players: PublicPlayerInfo[]
  /** 回合计数 */
  roundCount: number
}

/**
 * GDD-5 §3.2：私有游戏状态（仅同步给对应玩家）
 */
export interface PrivateGameState {
  /** 该玩家自己的手牌 */
  myHand: Card[]
  /** 该玩家的座位号 */
  mySeat: number
}

/**
 * GDD-5 §3.2：游戏状态快照（重连时全量同步）
 */
export interface GameStateSnapshot {
  /** 公共状态（广播给所有人，含脱身玩家） */
  public: PublicGameState
  /** 私有状态（仅同步给对应玩家） */
  private: PrivateGameState
}
