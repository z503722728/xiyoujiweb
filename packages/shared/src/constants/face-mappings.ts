import { CardFace } from '../enums/card-face'
import { CardType } from '../enums/card-type'

/**
 * GDD-1 §2.5：面值→类型映射表
 * 每个面值对应的牌类型
 */
export const FACE_TO_TYPE: Record<CardFace, CardType> = {
  // 神仙牌
  [CardFace.THREE]: CardType.DIVINE,
  [CardFace.FIVE]: CardType.DIVINE,
  [CardFace.EIGHT]: CardType.DIVINE,

  // 妖怪牌
  [CardFace.FOUR]: CardType.MONSTER,
  [CardFace.SIX]: CardType.MONSTER,
  [CardFace.SEVEN]: CardType.MONSTER,
  [CardFace.NINE]: CardType.MONSTER,
  [CardFace.JACK]: CardType.MONSTER,
  [CardFace.QUEEN]: CardType.MONSTER,
  [CardFace.KING]: CardType.MONSTER,

  // 师傅牌
  [CardFace.TEN]: CardType.MASTER,

  // 技能牌
  [CardFace.ACE]: CardType.SKILL,
  [CardFace.TWO]: CardType.SKILL,

  // 特殊牌
  [CardFace.BIG_JOKER]: CardType.SPECIAL,
  [CardFace.SMALL_JOKER]: CardType.SPECIAL,

  // 万能牌
  [CardFace.WILD]: CardType.WILD,
}

/**
 * GDD-1 §2.6：面值→排序权重映射表
 * 同类型内 sortRank 数值越大，牌越大
 */
export const FACE_TO_SORT_RANK: Record<CardFace, number> = {
  // 神仙牌：5 > 8 > 3
  [CardFace.FIVE]: 3,
  [CardFace.EIGHT]: 2,
  [CardFace.THREE]: 1,

  // 妖怪牌：K > Q > J > 9 > 7 > 6 > 4
  [CardFace.KING]: 7,
  [CardFace.QUEEN]: 6,
  [CardFace.JACK]: 5,
  [CardFace.NINE]: 4,
  [CardFace.SEVEN]: 3,
  [CardFace.SIX]: 2,
  [CardFace.FOUR]: 1,

  // 师傅牌：单一牌
  [CardFace.TEN]: 1,

  // 特殊牌：大王 > 小王
  [CardFace.BIG_JOKER]: 2,
  [CardFace.SMALL_JOKER]: 1,

  // 技能牌：不参与大小比较，权重无意义
  [CardFace.ACE]: 0,
  [CardFace.TWO]: 0,

  // 万能牌：不直接参与比较
  [CardFace.WILD]: 0,
}

/**
 * GDD-1 §2.7：面值→显示名映射表
 * UI 展示用的牌面名称
 */
export const FACE_TO_DISPLAY: Record<CardFace, string> = {
  [CardFace.ACE]: 'A',
  [CardFace.TWO]: '2',
  [CardFace.THREE]: '3',
  [CardFace.FOUR]: '4',
  [CardFace.FIVE]: '5',
  [CardFace.SIX]: '6',
  [CardFace.SEVEN]: '7',
  [CardFace.EIGHT]: '8',
  [CardFace.NINE]: '9',
  [CardFace.TEN]: '10',
  [CardFace.JACK]: 'J',
  [CardFace.QUEEN]: 'Q',
  [CardFace.KING]: 'K',
  [CardFace.BIG_JOKER]: '大王',
  [CardFace.SMALL_JOKER]: '小王',
  [CardFace.WILD]: '听用',
}

/**
 * GDD-1 §2.8：面值→叙事角色名映射表
 * 供美术与文案使用的角色名
 * 妖怪牌角色名（美术圣经 §6.3 确认的 7 角色，共用立绘，4 花色共用角色名）
 */
export const FACE_TO_CHARACTER: Partial<Record<CardFace, string>> = {
  // 神仙牌（取经三徒弟）
  [CardFace.FIVE]: '孙悟空（齐天大圣）',
  [CardFace.EIGHT]: '猪八戒（天蓬元帅）',
  [CardFace.THREE]: '沙僧（卷帘大将）',
  // 师傅牌
  [CardFace.TEN]: '唐僧（唐三藏）',
  // 妖怪牌（7 角色共用立绘）
  [CardFace.KING]: '牛魔王',
  [CardFace.QUEEN]: '白骨精',
  [CardFace.JACK]: '蜘蛛精',
  [CardFace.NINE]: '红孩儿',
  [CardFace.SEVEN]: '黄风怪',
  [CardFace.SIX]: '黑熊精',
  [CardFace.FOUR]: '小钻风',
  // 技能牌
  [CardFace.ACE]: '筋斗云',
  [CardFace.TWO]: '乾坤袋',
  // 特殊牌
  [CardFace.BIG_JOKER]: '如来佛祖',
  [CardFace.SMALL_JOKER]: '观音菩萨',
  // 万能牌
  [CardFace.WILD]: '道法自然',
}
