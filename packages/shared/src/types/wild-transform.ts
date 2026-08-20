import { CardFace } from '../enums/card-face'
import { CardType } from '../enums/card-type'
import { Suit } from '../enums/suit'

import type { Card } from './card'

/**
 * GDD-1 §6.2：万能牌化身声明
 * 万能牌在出牌时需声明化身目标
 */
export interface WildTransform {
  /** 万能牌实体 */
  wildCard: Card
  /** 化身后的类型 */
  transformToType: CardType
  /** 化身后的面值 */
  transformToFace: CardFace
  /** 化身后的花色（仅化身妖怪牌时有意义） */
  transformToSuit: Suit
}

/**
 * GDD-1 §6.2：化身后的虚拟牌
 * 用于比较与判定
 */
export interface TransformedCard extends Card {
  /** 原始牌（万能牌） */
  originalCard: Card
  /** 化身声明 */
  transform: WildTransform
  /** 是否化身为技能牌（A 跳过 / 2 翻转），用于触发技能效果 */
  isSkillTransformed: boolean
}
