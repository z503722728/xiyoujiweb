/**
 * @xiyou/game-core — 西游斗牌游戏核心纯函数
 *
 * 零 IO 依赖的纯函数集合，封装 GDD-1~4 的核心游戏逻辑：
 *   - 牌堆系统（GDD-1）：副数计算、发牌、洗牌、摸牌、比较、万能牌化身
 *   - 计分系统（GDD-2）：弃牌惩罚、脱身追踪、终局判定、胜负排名
 *   - 出牌系统（GDD-3）：合法性校验、克制关系、技能效果（Sprint 3+）
 *   - 回合流程系统（GDD-4）：状态机、方向管理、终局流程（Sprint 3+）
 *
 * 设计约束：
 *   - 无网络请求 / 无文件 IO / 无数据库访问
 *   - 所有函数为纯函数（相同输入产生相同输出，无副作用）
 *   - 可在客户端与服务端共享调用
 */

// 牌堆系统（GDD-1）
export {
  calculateDeckCount,
  createDeck,
  createSingleDeck,
  shuffleDeck,
} from './card-deck/deck-builder'
export { dealCards, drawFromPile } from './card-deck/dealer'
export { compareSameType, sortHandForDisplay } from './card-deck/card-compare'
export {
  applyMultiWildTransforms,
  applyWildTransform,
  validateWildTransform,
} from './card-deck/wild-transform'

// 计分系统（GDD-2）
export { applyPass, calculatePassPenalty } from './scoring/penalty'
export { applyEscape, checkEscape } from './scoring/escape'
export { checkEndgameTrigger, resolveEndgame } from './scoring/endgame'
export { calculateFinalRanking, getWinner } from './scoring/ranking'

// 出牌系统（GDD-3）
export {
  applyPlay,
  buildPlayResultEvent,
  canBeat,
  executeSkillEffect,
  getPlayableCards,
  isSkillCard,
  orchestratePass,
  validatePlay,
} from './play/index'
export type { SkillEffectContext } from './play/index'
export type {
  ClearTableStepData,
  DirectionContinueStepData,
  DrawAllStepData,
  DrawAssignment,
  NewRoundStepData,
  ScoringStepData,
} from './play/index'

// 回合流程系统（GDD-4）
export {
  executePassChain,
  getNextPlayer,
  resolveEndgameTurn,
  reverseDirection,
  selectFirstStarter,
  selectRoundStarter,
  skipEscapedPlayers,
  transitionPhase,
} from './turn-flow/index'
export type {
  EndgameTurnInput,
  EndgameTurnOutcome,
  PhaseTransitionResult,
} from './turn-flow/index'
