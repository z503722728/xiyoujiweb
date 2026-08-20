/**
 * GDD-2 §2.1：玩家计分状态
 * 维护每位玩家的计分区数据
 */
export interface PlayerScoreState {
  /** 玩家座位号（0 ~ playerCount-1） */
  seatIndex: number

  /** 玩家显示名 */
  displayName: string

  /** 累积惩罚分数（越低越好） */
  penaltyScore: number

  /** 弃牌次数（统计用） */
  passCount: number

  /** 是否已脱身 */
  isEscaped: boolean

  /** 脱身顺序（第几个脱身的，未脱身为 null） */
  escapeOrder: number | null

  /** 脱身时的时间戳（用于平局判定与日志） */
  escapedAt: number | null

  /** 当前手牌数量（用于 UI 显示与终局判定） */
  handCardCount: number

  /** 是否仍在游戏中（未脱身且未淘汰） */
  isActive: boolean

  /** 最终排名（游戏结束后赋值，1 = 冠军） */
  finalRank: number | null
}

/**
 * GDD-2 §2.2：计分板
 * 全局计分状态
 */
export interface ScoreBoard {
  /** 所有玩家的计分状态 */
  players: PlayerScoreState[]

  /** 当前活跃玩家数（未脱身） */
  activePlayerCount: number

  /** 当前场上已打出的牌的总数（用于弃牌惩罚计算） */
  cardsOnTable: number

  /** 是否处于终局阶段（仅剩 2 人） */
  isEndgame: boolean

  /** 游戏是否已结束 */
  isGameOver: boolean

  /** 全局脱身计数器（用于 escapeOrder） */
  escapeCounter: number
}

/**
 * GDD-2 §3.4：弃牌事件信号
 */
export interface PassEvent {
  /** 弃牌事件类型 */
  type: 'PASS'
  /** 弃牌玩家座位号 */
  playerSeat: number
  /** 应用的惩罚分数 */
  penaltyApplied: number
  /** 清除的场上牌数 */
  cardsCleared: number
  /** 触发后续：全场摸牌 + 新回合 */
  triggers: ['DRAW_ALL', 'NEW_ROUND']
}

/**
 * GDD-2 §4.4：终局事件信号
 */
export interface EndgameEvent {
  /** 终局事件类型 */
  type: 'ENDGAME_PASS' | 'ENDGAME_RESOLVED'
  /** 最后受罚的玩家座位号 */
  penalizedPlayer: number
  /** 应用的惩罚分数 */
  penaltyApplied: number
  /** 游戏是否结束 */
  isGameOver: boolean
}

/**
 * GDD-2 §6.4：脱身事件信号
 */
export interface EscapeEvent {
  /** 脱身事件类型 */
  type: 'ESCAPE'
  /** 脱身玩家座位号 */
  playerSeat: number
  /** 脱身顺序 */
  escapeOrder: number
  /** 是否触发终局 */
  triggersEndgame: boolean
}
