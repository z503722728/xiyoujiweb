/**
 * game-core — 牌堆系统纯函数入口
 *
 * GDD-1：牌堆系统
 */
export {
  calculateDeckCount,
  createDeck,
  createSingleDeck,
  shuffleDeck,
} from './deck-builder'
export { dealCards, drawFromPile } from './dealer'
export { compareSameType, sortHandForDisplay } from './card-compare'
export {
  applyMultiWildTransforms,
  applyWildTransform,
  validateWildTransform,
} from './wild-transform'
