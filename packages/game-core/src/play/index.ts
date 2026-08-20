/**
 * game-core — 出牌系统（GDD-3）纯函数入口
 *
 *   - restraint-engine   克制关系判定引擎（三角循环 + 覆盖型）
 *   - validator          出牌合法性校验（4条规则链式判定）
 *   - skill-effects      技能牌 A/2 效果执行（含万能牌化身）
 *   - play-result        出牌落桌状态应用与结果事件构建
 *   - pass-orchestrator  弃牌 5 步编排事件链
 *   - playable-cards     可出牌列表（客户端高亮）
 */
export { canBeat } from './restraint-engine'
export { validatePlay } from './validator'
export { executeSkillEffect, isSkillCard } from './skill-effects'
export type { SkillEffectContext } from './skill-effects'
export { applyPlay, buildPlayResultEvent } from './play-result'
export { orchestratePass } from './pass-orchestrator'
export type {
  ClearTableStepData,
  DirectionContinueStepData,
  DrawAllStepData,
  DrawAssignment,
  NewRoundStepData,
  ScoringStepData,
} from './pass-orchestrator'
export { getPlayableCards } from './playable-cards'
