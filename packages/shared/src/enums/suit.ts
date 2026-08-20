/**
 * GDD-1 §2.3：花色枚举
 * 妖怪牌中花色影响大小：黑桃 > 红桃 > 梅花 > 方块
 * 其他牌类花色仅作物理标识，不影响比较
 */
export enum Suit {
  /** 黑桃（妖怪牌中最大） */
  SPADE = 'SPADE',
  /** 红桃 */
  HEART = 'HEART',
  /** 梅花 */
  CLUB = 'CLUB',
  /** 方块（妖怪牌中最小） */
  DIAMOND = 'DIAMOND',
  /** 无花色（大王、小王、听用） */
  NONE = 'NONE',
}
