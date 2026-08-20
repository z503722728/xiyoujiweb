import { CardFace } from '../enums/card-face'
import { CardType } from '../enums/card-type'
import { Suit } from '../enums/suit'

/**
 * GDD-1 §2.4：卡牌实体接口
 * 一张牌的完整数据结构
 */
export interface Card {
  /** 全局唯一标识，多副牌场景下区分同名牌（格式：d{deckIndex}_{face}_{suit}） */
  cardId: string

  /** 所属副序号（0=第一副，1=第二副，2=第三副） */
  deckIndex: number

  /** 卡牌类型 */
  type: CardType

  /** 面值 */
  face: CardFace

  /** 花色 */
  suit: Suit

  /** 类型内排序权重，数值越大越大 */
  sortRank: number

  /** UI 显示名称 */
  displayName: string

  /** 叙事角色名（供美术与文案使用） */
  characterName?: string

  /** 是否万能牌 */
  isWild: boolean
}

/**
 * GDD-1 §4.1：发牌结果
 */
export interface DealResult {
  /** 各玩家初始手牌，索引 = 玩家座位号 */
  hands: Card[][]
  /** 底牌（摸牌堆），已洗好 */
  drawPile: Card[]
  /** 第一回合起始玩家的座位号 */
  startingPlayerIndex: number
}

/**
 * GDD-1 §4.4：摸牌结果
 */
export interface DrawResult {
  /** 摸到的牌，若底牌已空则为 null */
  card: Card | null
  /** 剩余底牌 */
  remainingPile: Card[]
}
