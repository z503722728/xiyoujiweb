/**
 * game-core — 回合流程系统（GDD-4）纯函数入口
 *
 *   - state-machine       回合状态机（7状态转换）
 *   - direction           出牌方向管理（下一位计算 / 翻转）
 *   - starter-selection   起始玩家选择（首回合随机 / 后续=弃牌者）
 *   - escape-skip         脱身玩家跳过
 *   - endgame-flow        终局 2 人回合处理
 *   - pass-flow-executor  弃牌流程 5 步执行器
 */
export { transitionPhase } from './state-machine'
export type { PhaseTransitionResult } from './state-machine'
export { getNextPlayer, reverseDirection } from './direction'
export { selectFirstStarter, selectRoundStarter } from './starter-selection'
export { skipEscapedPlayers } from './escape-skip'
export { resolveEndgameTurn } from './endgame-flow'
export type { EndgameTurnInput, EndgameTurnOutcome } from './endgame-flow'
export { executePassChain } from './pass-flow-executor'
