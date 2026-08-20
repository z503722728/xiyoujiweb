/**
 * game-core — 计分系统纯函数入口
 *
 * GDD-2：计分系统
 */
export { applyPass, calculatePassPenalty } from './penalty'
export { applyEscape, checkEscape } from './escape'
export { checkEndgameTrigger, resolveEndgame } from './endgame'
export { calculateFinalRanking, getWinner } from './ranking'
