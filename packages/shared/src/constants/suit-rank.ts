import { Suit } from '../enums/suit'

/**
 * GDD-1 §5.2：花色排序权重
 * 仅妖怪牌使用花色进行大小比较
 * 黑桃(SPADE, rank=4) > 红桃(HEART, rank=3) > 梅花(CLUB, rank=2) > 方块(DIAMOND, rank=1)
 */
export const SUIT_RANK: Record<Suit, number> = {
  [Suit.SPADE]: 4,
  [Suit.HEART]: 3,
  [Suit.CLUB]: 2,
  [Suit.DIAMOND]: 1,
  [Suit.NONE]: 0,
}
