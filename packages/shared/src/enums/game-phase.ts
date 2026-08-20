/**
 * GDD-4 §2.1：游戏阶段枚举
 * 回合状态机的所有状态
 */
export enum GamePhase {
  /** 等待玩家准备（房间阶段） */
  WAITING = 'WAITING',
  /** 发牌中 */
  DEALING = 'DEALING',
  /** 回合开始（起始玩家准备出牌） */
  ROUND_START = 'ROUND_START',
  /** 出牌循环中 */
  PLAYING = 'PLAYING',
  /** 弃牌处理中（计分+清场+摸牌） */
  PASS_RESOLVING = 'PASS_RESOLVING',
  /** 终局阶段（仅剩 2 人） */
  ENDGAME = 'ENDGAME',
  /** 游戏结束 */
  GAME_OVER = 'GAME_OVER',
}
