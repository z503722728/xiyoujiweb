import { CardType } from '@xiyou/shared'
import { PlayRejectReason } from '@xiyou/shared'


import {
  applyWildTransform,
  validateWildTransform,
} from '../card-deck/wild-transform'

import { canBeat } from './restraint-engine'

import type {
  Card,
  PlayAction,
  PlayTableState,
  PlayValidationResult,
} from '@xiyou/shared'

/**
 * GDD-3 §5.1：回合首牌校验
 *
 * 单张出牌任何类型均可；多张出牌必须全为妖怪牌（MONSTER）且点数相同。
 */
function validateFirstPlay(playAction: PlayAction): PlayValidationResult {
  const cards = playAction.cards

  // 空出牌非法
  if (cards.length === 0) {
    return { valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY }
  }

  // 单张出牌——任何类型均可（万能牌仍需化身声明）
  if (cards.length === 1) {
    const card = cards[0]
    if (card.isWild) {
      return validateWildPlay(playAction, null)
    }
    return { valid: true, reason: PlayRejectReason.FIRST_PLAY }
  }

  // 多张出牌——必须全部为妖怪牌且点数相同
  const allMonsters = cards.every((c) => c.type === CardType.MONSTER)
  if (!allMonsters) {
    return { valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY }
  }

  const sameFace = cards.every((c) => c.face === cards[0].face)
  if (!sameFace) {
    return { valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY }
  }

  return { valid: true, reason: PlayRejectReason.FIRST_PLAY_MULTI_MONSTER }
}

/**
 * GDD-3 §7.1：万能牌出牌校验
 *
 * 必须附化身声明（wildTransforms[0]）且化身合法（GDD-1 §6.5）；
 * 化身为技能牌 → 任何时候可出；化身为常规牌 → 需压制 topCard。
 * 万能牌每次只出一张（GDD-3 §7.4），多张由 validateFirstPlay 拒绝。
 */
function validateWildPlay(
  playAction: PlayAction,
  topCard: Card | null,
): PlayValidationResult {
  const wildCard = playAction.cards[0]
  const transform = playAction.wildTransforms?.[0]

  if (!transform) {
    return { valid: false, reason: PlayRejectReason.INVALID_WILD_TRANSFORM }
  }

  if (!validateWildTransform(wildCard, transform)) {
    return { valid: false, reason: PlayRejectReason.INVALID_WILD_TRANSFORM }
  }

  const transformedCard = applyWildTransform(wildCard, transform)

  // 化身为技能牌 → 任何时候可出（7.3 + 7.2）
  if (transformedCard.type === CardType.SKILL) {
    return { valid: true, reason: PlayRejectReason.WILD_AS_SKILL_ANYTIME }
  }

  // 化身为常规牌 → 需压制 topCard（或无 topCard 时随意）
  if (topCard === null) {
    return { valid: true, reason: PlayRejectReason.NO_TOP_CARD }
  }

  if (canBeat(transformedCard, topCard)) {
    return { valid: true, reason: PlayRejectReason.WILD_TRANSFORM_BEATS_TOP }
  }

  return { valid: false, reason: PlayRejectReason.CANNOT_BEAT_TOP_CARD }
}

/**
 * GDD-3 §2.2：出牌合法性校验（4条规则链式判定）
 *
 *   规则 1：回合首牌（isFirstPlayOfRound && topCard===null）无限制
 *           （多张出牌需全为同点数妖怪牌）
 *   规则 2：技能牌（A/2）任何时候可出（7.3 已确认）
 *   规则 3：万能牌需附化身声明，化身合法后按化身类型判定
 *   规则 4：常规牌必须能压制 topCard（无 topCard 时随意）
 *
 * 多张出牌仅回合首牌合法（GDD-3 §5.4：后续玩家单张限制）。
 *
 * 纯函数：不修改输入状态。
 *
 * @param playAction 出牌动作
 * @param tableState 场上出牌状态
 * @returns 校验结果（valid + reason）
 */
export function validatePlay(
  playAction: PlayAction,
  tableState: PlayTableState,
): PlayValidationResult {
  const { topCard, isFirstPlayOfRound } = tableState
  const cards = playAction.cards

  // —— 规则 1：回合首次出牌无限制 ——
  if (isFirstPlayOfRound && topCard === null) {
    return validateFirstPlay(playAction)
  }

  // 空出牌非法
  if (cards.length === 0) {
    return { valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY }
  }

  // —— GDD-3 §5.4：首牌之后只能单张出牌 ——
  if (cards.length !== 1) {
    return { valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY }
  }

  const card = cards[0]

  // —— 规则 2：技能牌任何时候可出（7.3 已确认）——
  if (card.type === CardType.SKILL) {
    return { valid: true, reason: PlayRejectReason.SKILL_ANYTIME }
  }

  // —— 规则 3：万能牌可化身（需声明化身目标）——
  if (card.isWild) {
    return validateWildPlay(playAction, topCard)
  }

  // —— 规则 4：常规牌必须能压制 topCard ——
  if (topCard === null) {
    // 无 topCard（如回合首牌是技能牌后），任何常规牌可出
    return { valid: true, reason: PlayRejectReason.NO_TOP_CARD }
  }

  if (canBeat(card, topCard)) {
    return { valid: true, reason: PlayRejectReason.BEATS_TOP_CARD }
  }

  return { valid: false, reason: PlayRejectReason.CANNOT_BEAT_TOP_CARD }
}
