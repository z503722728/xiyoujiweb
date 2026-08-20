import {
  FACE_TO_DISPLAY,
  FACE_TO_SORT_RANK,
  FACE_TO_TYPE,
} from '@xiyou/shared'
import { CardType } from '@xiyou/shared'
import { Suit } from '@xiyou/shared'

import type { Card, TransformedCard, WildTransform } from '@xiyou/shared'

const VALID_SUITS: readonly Suit[] = [
  Suit.SPADE,
  Suit.HEART,
  Suit.CLUB,
  Suit.DIAMOND,
] as const

/**
 * GDD-1 §6.5：化身合法性校验
 *
 * 校验规则：
 *   1. 源牌必须是万能牌（isWild === true）
 *   2. 类型与面值必须匹配（FACE_TO_TYPE[transformToFace] === transformToType）
 *   3. 花色为 NONE 或合法花色（SPADE/HEART/CLUB/DIAMOND）
 *   4. 不能化身回万能牌自身（transformToType !== WILD）
 *
 * @param wildCard 待化身的万能牌
 * @param transform 化身声明
 * @returns 合法返回 true，否则 false
 */
export function validateWildTransform(
  wildCard: Card,
  transform: WildTransform,
): boolean {
  // 源牌必须是万能牌
  if (!wildCard.isWild) {
    return false
  }

  const targetFace = transform.transformToFace
  const targetType = transform.transformToType

  // 类型与面值必须匹配
  if (FACE_TO_TYPE[targetFace] !== targetType) {
    return false
  }

  // 不能化身回万能牌自身
  if (targetType === CardType.WILD) {
    return false
  }

  // 花色校验：NONE 合法；其他必须属于合法花色集合
  if (transform.transformToSuit !== Suit.NONE) {
    if (!VALID_SUITS.includes(transform.transformToSuit)) {
      return false
    }
  }

  return true
}

/**
 * GDD-1 §6.4：执行万能牌化身
 *
 * 返回化身后的虚拟牌 TransformedCard：
 *   - 继承目标牌的 type/face/suit/sortRank/displayName
 *   - 保留 isWild=true（UI 可显示"化身"特效）
 *   - 保留原始 cardId / deckIndex 以便溯源
 *   - 化身为技能牌时 isSkillTransformed=true
 *   - 化身妖怪牌时花色生效（参与花色判定，7.2 宽松规则）
 *
 * 纯函数：不修改输入 wildCard。
 *
 * @param wildCard 万能牌实体
 * @param transform 化身声明
 * @returns 化身后的虚拟牌
 */
export function applyWildTransform(
  wildCard: Card,
  transform: WildTransform,
): TransformedCard {
  const targetFace = transform.transformToFace
  return {
    ...wildCard,
    type: transform.transformToType,
    face: targetFace,
    suit: transform.transformToSuit,
    sortRank: FACE_TO_SORT_RANK[targetFace],
    displayName: FACE_TO_DISPLAY[targetFace],
    isWild: true,
    originalCard: wildCard,
    transform,
    isSkillTransformed: transform.transformToType === CardType.SKILL,
  }
}

/**
 * GDD-1 §6.3 / 7.2：多张万能牌逐张独立化身
 *
 * 每张万能牌独立声明化身目标，可各不相同（7.2 已确认）。
 *
 * @param wildCards 万能牌数组
 * @param transforms 对应的化身声明数组（长度必须与 wildCards 一致）
 * @returns 化身后的虚拟牌数组
 */
export function applyMultiWildTransforms(
  wildCards: Card[],
  transforms: WildTransform[],
): TransformedCard[] {
  if (wildCards.length !== transforms.length) {
    throw new Error(
      `wildCards 与 transforms 长度不匹配：${wildCards.length} vs ${transforms.length}`,
    )
  }
  return wildCards.map((wild, index) =>
    applyWildTransform(wild, transforms[index]),
  )
}
