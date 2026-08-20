/**
 * GDD-4 §2.3：状态转换触发器
 * 回合状态机的状态流转触发条件
 */
export enum TransitionTrigger {
  /** 全员准备就绪（WAITING → DEALING） */
  ALL_READY = 'ALL_READY',
  /** 发牌完成（DEALING → ROUND_START） */
  DEAL_COMPLETE = 'DEAL_COMPLETE',
  /** 第一张牌已出（ROUND_START → PLAYING） */
  FIRST_PLAY_MADE = 'FIRST_PLAY_MADE',
  /** 玩家弃牌（PLAYING → PASS_RESOLVING） */
  PASS = 'PASS',
  /** 弃牌流程已解决（PASS_RESOLVING → ROUND_START 或 ENDGAME） */
  PASS_RESOLVED = 'PASS_RESOLVED',
  /** 脱身触发（检查终局） */
  ESCAPE_TRIGGERED = 'ESCAPE_TRIGGERED',
  /** 终局弃牌（ENDGAME → GAME_OVER） */
  ENDGAME_PASS = 'ENDGAME_PASS',
  /** 终局中脱身（ENDGAME → GAME_OVER） */
  ENDGAME_ESCAPE = 'ENDGAME_ESCAPE',
}

/**
 * GDD-3 §6.1：技能牌效果类型
 * A: 跳过（筋斗云）
 * 2: 翻转（乾坤袋）
 */
export enum SkillEffect {
  /** 跳过——A 牌效果，跳过当前玩家回合 */
  SKIP = 'SKIP',
  /** 翻转——2 牌效果，调换出牌方向 */
  REVERSE = 'REVERSE',
}

/**
 * GDD-5 §4：掉线处理策略
 */
export enum DisconnectStrategy {
  /** 等待重连，超时后自动弃牌 */
  WAIT_RECONNECT = 'WAIT_RECONNECT',
  /** 全量快照恢复 */
  RESTORE_STATE = 'RESTORE_STATE',
}

/**
 * GDD-5 §4：超时处理动作
 */
export enum TimeoutAction {
  /** 超时后自动弃牌 */
  FORCE_PASS = 'FORCE_PASS',
}
