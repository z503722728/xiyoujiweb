/**
 * EP-02 测试证据：dealer 纯函数单元测试
 *
 * 验证：
 *   - GDD-1 §4.1 dealCards：每人 5 张 + 起始玩家额外 1 张，剩余为底牌
 *   - GDD-1 §4.4 drawFromPile：从底牌摸 count 张，不足返回剩余全部
 */
import {
  createDeck,
  dealCards,
  drawFromPile,
  shuffleDeck,
} from '@xiyou/game-core'
import { CardFace, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card } from '@xiyou/shared'

/** 构造一张测试用牌 */
function makeCard(id: string): Card {
  return {
    cardId: id,
    deckIndex: 0,
    type: 'MONSTER' as const,
    face: CardFace.KING,
    suit: Suit.SPADE,
    sortRank: 7,
    displayName: 'K',
    isWild: false,
  }
}

describe('[EP-02] dealCards — GDD-1 §4.1 发牌', () => {
  it('4 人：每人 5 张 + 起始玩家额外 1 张 = 21 张已发', () => {
    const deck = shuffleDeck(createDeck(4))
    const result = dealCards(deck, 4, 0)
    expect(result.hands).toHaveLength(4)
    expect(result.hands.every((h) => h.length === 5)).toBe(false) // 起始玩家 6 张
    expect(result.hands[0]).toHaveLength(6) // 起始玩家
    expect(result.hands[1]).toHaveLength(5)
    expect(result.hands[2]).toHaveLength(5)
    expect(result.hands[3]).toHaveLength(5)
    const dealt = result.hands.reduce((sum, h) => sum + h.length, 0)
    expect(dealt).toBe(21)
  })

  it('起始玩家索引可为任意座位', () => {
    const deck = shuffleDeck(createDeck(4))
    const result = dealCards(deck, 4, 2)
    expect(result.hands[2]).toHaveLength(6)
    expect(result.hands[0]).toHaveLength(5)
    expect(result.startingPlayerIndex).toBe(2)
  })

  it('8 人：发牌 41 张（5×8+1），底牌 69 张', () => {
    const deck = shuffleDeck(createDeck(8))
    const result = dealCards(deck, 8, 0)
    const dealt = result.hands.reduce((sum, h) => sum + h.length, 0)
    expect(dealt).toBe(41)
    expect(result.drawPile).toHaveLength(69)
  })

  it('12 人：发牌 61 张（5×12+1），底牌 104 张', () => {
    const deck = shuffleDeck(createDeck(12))
    const result = dealCards(deck, 12, 5)
    const dealt = result.hands.reduce((sum, h) => sum + h.length, 0)
    expect(dealt).toBe(61)
    expect(result.drawPile).toHaveLength(104)
    expect(result.hands[5]).toHaveLength(6)
  })

  it('已发牌与底牌总数 = 牌堆总数（无丢失）', () => {
    const deck = shuffleDeck(createDeck(8))
    const total = deck.length
    const result = dealCards(deck, 8, 3)
    const dealt = result.hands.reduce((sum, h) => sum + h.length, 0)
    expect(dealt + result.drawPile.length).toBe(total)
  })

  it('纯函数：不修改原牌堆', () => {
    const deck = shuffleDeck(createDeck(4))
    const snapshot = deck.map((c) => c.cardId)
    dealCards(deck, 4, 0)
    expect(deck.map((c) => c.cardId)).toEqual(snapshot)
  })

  it('每张牌仅归属一处（手牌/底牌不重叠）', () => {
    const deck = shuffleDeck(createDeck(4))
    const result = dealCards(deck, 4, 1)
    const allIds = new Set<string>()
    const checkDup = (cards: Card[]) => {
      for (const c of cards) {
        expect(allIds.has(c.cardId)).toBe(false)
        allIds.add(c.cardId)
      }
    }
    for (const hand of result.hands) checkDup(hand)
    checkDup(result.drawPile)
  })
})

describe('[EP-02] drawFromPile — GDD-1 §4.4 摸牌', () => {
  it('从底牌摸 1 张', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b'), makeCard('c')]
    const { drawn, remaining } = drawFromPile(pile, 1)
    expect(drawn).toHaveLength(1)
    expect(drawn[0].cardId).toBe('a')
    expect(remaining).toHaveLength(2)
    expect(remaining.map((c) => c.cardId)).toEqual(['b', 'c'])
  })

  it('从底牌摸多张', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b'), makeCard('c'), makeCard('d')]
    const { drawn, remaining } = drawFromPile(pile, 3)
    expect(drawn).toHaveLength(3)
    expect(drawn.map((c) => c.cardId)).toEqual(['a', 'b', 'c'])
    expect(remaining).toHaveLength(1)
    expect(remaining[0].cardId).toBe('d')
  })

  it('底牌不足时返回剩余全部', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b')]
    const { drawn, remaining } = drawFromPile(pile, 5)
    expect(drawn).toHaveLength(2)
    expect(drawn.map((c) => c.cardId)).toEqual(['a', 'b'])
    expect(remaining).toHaveLength(0)
  })

  it('空底牌返回空数组', () => {
    const { drawn, remaining } = drawFromPile([], 3)
    expect(drawn).toEqual([])
    expect(remaining).toEqual([])
  })

  it('摸 0 张返回空数组，底牌不变', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b')]
    const { drawn, remaining } = drawFromPile(pile, 0)
    expect(drawn).toEqual([])
    expect(remaining.map((c) => c.cardId)).toEqual(['a', 'b'])
  })

  it('恰好摸完底牌', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b'), makeCard('c')]
    const { drawn, remaining } = drawFromPile(pile, 3)
    expect(drawn).toHaveLength(3)
    expect(remaining).toHaveLength(0)
  })

  it('纯函数：不修改原底牌数组', () => {
    const pile: Card[] = [makeCard('a'), makeCard('b'), makeCard('c')]
    const snapshot = pile.map((c) => c.cardId)
    drawFromPile(pile, 2)
    expect(pile.map((c) => c.cardId)).toEqual(snapshot)
  })
})
