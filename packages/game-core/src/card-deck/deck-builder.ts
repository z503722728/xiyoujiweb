import {
  FACE_TO_CHARACTER,
  FACE_TO_DISPLAY,
  FACE_TO_SORT_RANK,
  FACE_TO_TYPE,
} from '@xiyou/shared'
import { CardFace } from '@xiyou/shared'
import { CardType } from '@xiyou/shared'
import { Suit } from '@xiyou/shared'

import type { Card } from '@xiyou/shared'

/**
 * GDD-1 §3.1：牌堆副数计算
 *
 * 根据玩家数计算所需牌堆副数。
 * 公式：副数 = ⌈playerCount / 4⌉
 *
 * | 玩家数 | 计算式       | 牌堆副数 |
 * |--------|--------------|----------|
 * | 4 人   | ⌈4/4⌉ = 1   | 1 副     |
 * | 5-8 人 | ⌈5~8/4⌉ = 2 | 2 副     |
 * | 9-12 人| ⌈9~12/4⌉= 3 | 3 副     |
 *
 * @param playerCount 玩家数量（4-12）
 * @returns 牌堆副数
 */
export function calculateDeckCount(playerCount: number): number {
  if (!Number.isInteger(playerCount) || playerCount <= 0) {
    throw new Error(
      `playerCount 必须为正整数，收到: ${playerCount}`,
    )
  }
  return Math.ceil(playerCount / 4)
}

/**
 * GDD-1 §2.4 / §3.2 内部辅助：根据面值与花色构造单张牌
 *
 * cardId 格式：`d{deckIndex}_{face}_{suit}`，多副场景全局唯一
 * type / sortRank / displayName / characterName 全部从 shared 常量派生
 */
function createCard(deckIndex: number, face: CardFace, suit: Suit): Card {
  const card: Card = {
    cardId: `d${deckIndex}_${face}_${suit}`,
    deckIndex,
    type: FACE_TO_TYPE[face],
    face,
    suit,
    sortRank: FACE_TO_SORT_RANK[face],
    displayName: FACE_TO_DISPLAY[face],
    isWild: FACE_TO_TYPE[face] === CardType.WILD,
  }
  const characterName = FACE_TO_CHARACTER[face]
  if (characterName !== undefined) {
    card.characterName = characterName
  }
  return card
}

/**
 * GDD-1 §3.2：单副牌生成
 *
 * 生成一副 55 张牌：
 *   - 52 张正牌（4 花色 × 13 面值）
 *   - 1 张大王、1 张小王、1 张听用（花色均为 NONE）
 *
 * cardId 格式：`d{deckIndex}_{face}_{suit}`
 *
 * @param deckIndex 所属副序号（0=第一副，1=第二副，2=第三副）
 * @returns 55 张牌的数组
 */
export function createSingleDeck(deckIndex: number): Card[] {
  if (!Number.isInteger(deckIndex) || deckIndex < 0) {
    throw new Error(
      `deckIndex 必须为非负整数，收到: ${deckIndex}`,
    )
  }

  const cards: Card[] = []
  const suits: Suit[] = [Suit.SPADE, Suit.HEART, Suit.CLUB, Suit.DIAMOND]
  const suitedFaces: CardFace[] = [
    CardFace.ACE,
    CardFace.TWO,
    CardFace.THREE,
    CardFace.FOUR,
    CardFace.FIVE,
    CardFace.SIX,
    CardFace.SEVEN,
    CardFace.EIGHT,
    CardFace.NINE,
    CardFace.TEN,
    CardFace.JACK,
    CardFace.QUEEN,
    CardFace.KING,
  ]

  // 52 张正牌：4 花色 × 13 面值
  for (const suit of suits) {
    for (const face of suitedFaces) {
      cards.push(createCard(deckIndex, face, suit))
    }
  }
  // 2 张特殊牌：大王、小王
  cards.push(createCard(deckIndex, CardFace.BIG_JOKER, Suit.NONE))
  cards.push(createCard(deckIndex, CardFace.SMALL_JOKER, Suit.NONE))
  // 1 张万能牌：听用
  cards.push(createCard(deckIndex, CardFace.WILD, Suit.NONE))

  return cards
}

/**
 * GDD-1 §3.3：完整牌堆构建
 *
 * 根据玩家数计算副数，拼合多副牌。
 *
 * 设计说明：本函数为纯函数，**不内置随机洗牌**（Math.random 会破坏纯函数特性
 * 与可复现性）。调用方按需调用 `shuffleDeck(deck, rng?)` 完成洗牌：
 *
 * ```ts
 * const deck = shuffleDeck(createDeck(playerCount))
 * ```
 *
 * @param playerCount 玩家数量
 * @returns 未洗牌的完整牌堆（calculateDeckCount × 55 张）
 */
export function createDeck(playerCount: number): Card[] {
  const deckCount = calculateDeckCount(playerCount)
  const allCards: Card[] = []
  for (let i = 0; i < deckCount; i++) {
    allCards.push(...createSingleDeck(i))
  }
  return allCards
}

/**
 * GDD-1 §3.4：Fisher-Yates 洗牌
 *
 * 返回新数组，不修改原数组。接受可选 rng 参数以支持可复现的洗牌（测试/回放）。
 *
 * @param deck 待洗牌堆
 * @param rng 可选随机数生成器，默认 Math.random，返回 [0, 1)
 * @returns 洗好后的新牌堆
 */
export function shuffleDeck(
  deck: Card[],
  rng: () => number = Math.random,
): Card[] {
  const shuffled = [...deck]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = tmp
  }
  return shuffled
}
