/**
 * EP-02 测试证据：card-compare 纯函数单元测试
 *
 * 验证：
 *   - GDD-1 §5.3 compareSameType：同类型按 sortRank，妖怪同点比花色
 *   - GDD-1 §5.4 sortHandForDisplay：类型分组 → 大小（sortRank）→ 花色，万能牌置末尾
 */
import { compareSameType, sortHandForDisplay } from '@xiyou/game-core'
import { CardFace, CardType, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card } from '@xiyou/shared'

/** 构造一张测试用牌 */
function makeCard(
  face: CardFace,
  suit: Suit,
  overrides: Partial<Card> = {},
): Card {
  const sortRankMap: Partial<Record<CardFace, number>> = {
    [CardFace.FIVE]: 3,
    [CardFace.EIGHT]: 2,
    [CardFace.THREE]: 1,
    [CardFace.KING]: 7,
    [CardFace.QUEEN]: 6,
    [CardFace.JACK]: 5,
    [CardFace.NINE]: 4,
    [CardFace.SEVEN]: 3,
    [CardFace.SIX]: 2,
    [CardFace.FOUR]: 1,
    [CardFace.TEN]: 1,
    [CardFace.ACE]: 0,
    [CardFace.TWO]: 0,
    [CardFace.BIG_JOKER]: 2,
    [CardFace.SMALL_JOKER]: 1,
    [CardFace.WILD]: 0,
  }
  const typeMap: Partial<Record<CardFace, CardType>> = {
    [CardFace.THREE]: CardType.DIVINE,
    [CardFace.FIVE]: CardType.DIVINE,
    [CardFace.EIGHT]: CardType.DIVINE,
    [CardFace.FOUR]: CardType.MONSTER,
    [CardFace.SIX]: CardType.MONSTER,
    [CardFace.SEVEN]: CardType.MONSTER,
    [CardFace.NINE]: CardType.MONSTER,
    [CardFace.JACK]: CardType.MONSTER,
    [CardFace.QUEEN]: CardType.MONSTER,
    [CardFace.KING]: CardType.MONSTER,
    [CardFace.TEN]: CardType.MASTER,
    [CardFace.ACE]: CardType.SKILL,
    [CardFace.TWO]: CardType.SKILL,
    [CardFace.BIG_JOKER]: CardType.SPECIAL,
    [CardFace.SMALL_JOKER]: CardType.SPECIAL,
    [CardFace.WILD]: CardType.WILD,
  }
  return {
    cardId: `d0_${face}_${suit}`,
    deckIndex: 0,
    type: typeMap[face]!,
    face,
    suit,
    sortRank: sortRankMap[face]!,
    displayName: String(face),
    isWild: face === CardFace.WILD,
    ...overrides,
  }
}

describe('[EP-02] compareSameType — GDD-1 §5.3 同类牌比较', () => {
  describe('神仙牌（5 > 8 > 3）', () => {
    it('5 > 8', () => {
      const five = makeCard(CardFace.FIVE, Suit.SPADE)
      const eight = makeCard(CardFace.EIGHT, Suit.SPADE)
      expect(compareSameType(five, eight)).toBeGreaterThan(0)
      expect(compareSameType(eight, five)).toBeLessThan(0)
    })

    it('8 > 3', () => {
      const eight = makeCard(CardFace.EIGHT, Suit.SPADE)
      const three = makeCard(CardFace.THREE, Suit.SPADE)
      expect(compareSameType(eight, three)).toBeGreaterThan(0)
    })

    it('5 > 3', () => {
      const five = makeCard(CardFace.FIVE, Suit.SPADE)
      const three = makeCard(CardFace.THREE, Suit.SPADE)
      expect(compareSameType(five, three)).toBeGreaterThan(0)
    })

    it('神仙牌花色不影响比较（同面值视为相等）', () => {
      const fiveSpade = makeCard(CardFace.FIVE, Suit.SPADE)
      const fiveHeart = makeCard(CardFace.FIVE, Suit.HEART)
      expect(compareSameType(fiveSpade, fiveHeart)).toBe(0)
    })
  })

  describe('妖怪牌（K > Q > J > 9 > 7 > 6 > 4）', () => {
    it('K > Q > J > 9 > 7 > 6 > 4 完整链', () => {
      const order = [
        CardFace.KING,
        CardFace.QUEEN,
        CardFace.JACK,
        CardFace.NINE,
        CardFace.SEVEN,
        CardFace.SIX,
        CardFace.FOUR,
      ]
      for (let i = 0; i < order.length - 1; i++) {
        const bigger = makeCard(order[i], Suit.SPADE)
        const smaller = makeCard(order[i + 1], Suit.SPADE)
        expect(compareSameType(bigger, smaller)).toBeGreaterThan(0)
      }
    })
  })

  describe('妖怪牌同点数花色（黑桃>红桃>梅花>方块）', () => {
    it('黑桃 K > 红桃 K', () => {
      const spade = makeCard(CardFace.KING, Suit.SPADE)
      const heart = makeCard(CardFace.KING, Suit.HEART)
      expect(compareSameType(spade, heart)).toBeGreaterThan(0)
    })

    it('红桃 K > 梅花 K', () => {
      const heart = makeCard(CardFace.KING, Suit.HEART)
      const club = makeCard(CardFace.KING, Suit.CLUB)
      expect(compareSameType(heart, club)).toBeGreaterThan(0)
    })

    it('梅花 K > 方块 K', () => {
      const club = makeCard(CardFace.KING, Suit.CLUB)
      const diamond = makeCard(CardFace.KING, Suit.DIAMOND)
      expect(compareSameType(club, diamond)).toBeGreaterThan(0)
    })

    it('黑桃 > 红桃 > 梅花 > 方块 完整链', () => {
      const suits = [Suit.SPADE, Suit.HEART, Suit.CLUB, Suit.DIAMOND]
      for (let i = 0; i < suits.length - 1; i++) {
        const bigger = makeCard(CardFace.QUEEN, suits[i])
        const smaller = makeCard(CardFace.QUEEN, suits[i + 1])
        expect(compareSameType(bigger, smaller)).toBeGreaterThan(0)
      }
    })
  })

  describe('特殊牌（大王 > 小王）', () => {
    it('大王 > 小王', () => {
      const big = makeCard(CardFace.BIG_JOKER, Suit.NONE)
      const small = makeCard(CardFace.SMALL_JOKER, Suit.NONE)
      expect(compareSameType(big, small)).toBeGreaterThan(0)
      expect(compareSameType(small, big)).toBeLessThan(0)
    })
  })

  describe('技能牌（sortRank=0，视为相等）', () => {
    it('A 与 2 sortRank 均为 0，比较返回 0', () => {
      const ace = makeCard(CardFace.ACE, Suit.SPADE)
      const two = makeCard(CardFace.TWO, Suit.SPADE)
      expect(ace.sortRank).toBe(0)
      expect(two.sortRank).toBe(0)
      expect(compareSameType(ace, two)).toBe(0)
    })

    it('两张 A 视为相等（花色不影响）', () => {
      const aceSpade = makeCard(CardFace.ACE, Suit.SPADE)
      const aceHeart = makeCard(CardFace.ACE, Suit.HEART)
      expect(compareSameType(aceSpade, aceHeart)).toBe(0)
    })
  })

  describe('师傅牌（单一牌，相等）', () => {
    it('两张 10 视为相等', () => {
      const a = makeCard(CardFace.TEN, Suit.SPADE)
      const b = makeCard(CardFace.TEN, Suit.HEART)
      expect(compareSameType(a, b)).toBe(0)
    })
  })

  it('返回值对称性：a>b 则 b<a', () => {
    const king = makeCard(CardFace.KING, Suit.SPADE)
    const four = makeCard(CardFace.FOUR, Suit.SPADE)
    expect(compareSameType(king, four)).toBeGreaterThan(0)
    expect(compareSameType(four, king)).toBeLessThan(0)
  })
})

describe('[EP-02] sortHandForDisplay — GDD-1 §5.4 手牌排序', () => {
  it('按类型分组：神仙→妖怪→师傅→技能→特殊→万能', () => {
    const hand: Card[] = [
      makeCard(CardFace.WILD, Suit.NONE),
      makeCard(CardFace.ACE, Suit.SPADE),
      makeCard(CardFace.BIG_JOKER, Suit.NONE),
      makeCard(CardFace.TEN, Suit.SPADE),
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.FIVE, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted.map((c) => c.type)).toEqual([
      CardType.DIVINE,
      CardType.MONSTER,
      CardType.MASTER,
      CardType.SKILL,
      CardType.SPECIAL,
      CardType.WILD,
    ])
  })

  it('万能牌始终置末尾', () => {
    const hand: Card[] = [
      makeCard(CardFace.WILD, Suit.NONE),
      makeCard(CardFace.FIVE, Suit.SPADE),
      makeCard(CardFace.KING, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted[sorted.length - 1].type).toBe(CardType.WILD)
  })

  it('同点数（sortRank 相同）按花色降序（黑桃>红桃>梅花>方块）', () => {
    const hand: Card[] = [
      makeCard(CardFace.KING, Suit.DIAMOND),
      makeCard(CardFace.KING, Suit.CLUB),
      makeCard(CardFace.KING, Suit.HEART),
      makeCard(CardFace.KING, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted.map((c) => c.suit)).toEqual([
      Suit.SPADE,
      Suit.HEART,
      Suit.CLUB,
      Suit.DIAMOND,
    ])
  })

  it('不同点数时大小（面值）优先于花色：K♥ 排在 Q♠ 前', () => {
    const hand: Card[] = [
      makeCard(CardFace.QUEEN, Suit.SPADE), // Q♠（黑桃最大花色）
      makeCard(CardFace.KING, Suit.HEART), // K♥（红桃次花色）
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted.map((c) => c.face)).toEqual([
      CardFace.KING,
      CardFace.QUEEN,
    ])
  })

  it('妖怪牌全排序：K♠ K♥ Q♠ Q♦ 4♣（先大小后花色）', () => {
    const hand: Card[] = [
      makeCard(CardFace.FOUR, Suit.CLUB),
      makeCard(CardFace.QUEEN, Suit.DIAMOND),
      makeCard(CardFace.KING, Suit.HEART),
      makeCard(CardFace.QUEEN, Suit.SPADE),
      makeCard(CardFace.KING, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(
      sorted.map((c) => `${c.face}:${c.suit}`),
    ).toEqual([
      '13:SPADE', // K♠
      '13:HEART', // K♥
      '12:SPADE', // Q♠
      '12:DIAMOND', // Q♦
      '4:CLUB', // 4♣
    ])
  })

  it('同类型同花色内按面值（sortRank）降序', () => {
    const hand: Card[] = [
      makeCard(CardFace.FOUR, Suit.SPADE),
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.SIX, Suit.SPADE),
      makeCard(CardFace.QUEEN, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted.map((c) => c.face)).toEqual([
      CardFace.KING,
      CardFace.QUEEN,
      CardFace.SIX,
      CardFace.FOUR,
    ])
  })

  it('神仙牌同花色按 5>8>3 排序', () => {
    const hand: Card[] = [
      makeCard(CardFace.THREE, Suit.SPADE),
      makeCard(CardFace.FIVE, Suit.SPADE),
      makeCard(CardFace.EIGHT, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    expect(sorted.map((c) => c.face)).toEqual([
      CardFace.FIVE,
      CardFace.EIGHT,
      CardFace.THREE,
    ])
  })

  it('纯函数：不修改原手牌数组', () => {
    const hand: Card[] = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.FIVE, Suit.HEART),
    ]
    const snapshot = hand.map((c) => c.cardId)
    sortHandForDisplay(hand)
    expect(hand.map((c) => c.cardId)).toEqual(snapshot)
  })

  it('空手牌返回空数组', () => {
    expect(sortHandForDisplay([])).toEqual([])
  })

  it('完整混合手牌排序验证', () => {
    const hand: Card[] = [
      makeCard(CardFace.WILD, Suit.NONE),
      makeCard(CardFace.SMALL_JOKER, Suit.NONE),
      makeCard(CardFace.ACE, Suit.HEART),
      makeCard(CardFace.TEN, Suit.CLUB),
      makeCard(CardFace.FOUR, Suit.DIAMOND),
      makeCard(CardFace.KING, Suit.HEART),
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.FIVE, Suit.SPADE),
      makeCard(CardFace.BIG_JOKER, Suit.NONE),
      makeCard(CardFace.TWO, Suit.SPADE),
    ]
    const sorted = sortHandForDisplay(hand)
    // 神仙：5黑桃
    expect(sorted[0].face).toBe(CardFace.FIVE)
    // 妖怪：K黑桃, K红桃, 4方块
    expect(sorted[1].face).toBe(CardFace.KING)
    expect(sorted[1].suit).toBe(Suit.SPADE)
    expect(sorted[2].face).toBe(CardFace.KING)
    expect(sorted[2].suit).toBe(Suit.HEART)
    expect(sorted[3].face).toBe(CardFace.FOUR)
    // 师傅：10梅花
    expect(sorted[4].face).toBe(CardFace.TEN)
    // 技能：2黑桃, A红桃（同花色内 sortRank 都是 0，花色降序：黑桃>红桃）
    expect(sorted[5].face).toBe(CardFace.TWO)
    expect(sorted[6].face).toBe(CardFace.ACE)
    // 特殊：大王, 小王
    expect(sorted[7].face).toBe(CardFace.BIG_JOKER)
    expect(sorted[8].face).toBe(CardFace.SMALL_JOKER)
    // 万能
    expect(sorted[9].face).toBe(CardFace.WILD)
  })
})
