/**
 * EP-01-04 测试证据：calculateDeckCount 纯函数单元测试
 *
 * 验证 GDD-1 §3.1 牌堆副数计算公式：⌈playerCount / 4⌉
 *
 * | 玩家数 | 计算式       | 期望副数 |
 * |--------|--------------|----------|
 * | 4      | ⌈4/4⌉ = 1   | 1        |
 * | 5      | ⌈5/4⌉ = 2   | 2        |
 * | 8      | ⌈8/4⌉ = 2   | 2        |
 * | 12     | ⌈12/4⌉ = 3  | 3        |
 * | 1      | ⌈1/4⌉ = 1   | 1        |
 */
import {
  calculateDeckCount,
  createDeck,
  createSingleDeck,
  shuffleDeck,
} from '@xiyou/game-core'
import { CardFace, CardType, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card } from '@xiyou/shared'

/** 线性同余生成器——可复现的伪随机数源，用于洗牌可复现性测试 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

describe('[EP-01-04] calculateDeckCount — GDD-1 §3.1 牌堆副数计算', () => {
  it('4 人 → 1 副', () => {
    expect(calculateDeckCount(4)).toBe(1)
  })

  it('8 人 → 2 副', () => {
    expect(calculateDeckCount(8)).toBe(2)
  })

  it('12 人 → 3 副', () => {
    expect(calculateDeckCount(12)).toBe(3)
  })

  it('5 人 → 2 副（⌈5/4⌉ = 2）', () => {
    expect(calculateDeckCount(5)).toBe(2)
  })

  it('1 人 → 1 副（边界值）', () => {
    expect(calculateDeckCount(1)).toBe(1)
  })

  it('完整区间验证（4-12 人）', () => {
    // 4 人：1 副
    expect(calculateDeckCount(4)).toBe(1)
    // 5-8 人：2 副
    for (let n = 5; n <= 8; n++) {
      expect(calculateDeckCount(n)).toBe(2)
    }
    // 9-12 人：3 副
    for (let n = 9; n <= 12; n++) {
      expect(calculateDeckCount(n)).toBe(3)
    }
  })

  it('非法输入应抛出错误', () => {
    expect(() => calculateDeckCount(0)).toThrow()
    expect(() => calculateDeckCount(-1)).toThrow()
    expect(() => calculateDeckCount(3.7)).toThrow()
  })

  it('纯函数特性：相同输入产生相同输出', () => {
    const r1 = calculateDeckCount(7)
    const r2 = calculateDeckCount(7)
    expect(r1).toBe(r2)
  })
})

describe('[EP-02] createSingleDeck — GDD-1 §3.2 单副牌生成', () => {
  it('单副牌共 55 张（52 正牌 + 大王 + 小王 + 听用）', () => {
    const deck = createSingleDeck(0)
    expect(deck).toHaveLength(55)
  })

  it('包含 52 张正牌（4 花色 × 13 面值）', () => {
    const deck = createSingleDeck(0)
    const suited = deck.filter((c) => c.suit !== Suit.NONE)
    expect(suited).toHaveLength(52)
  })

  it('包含 1 张大王、1 张小王、1 张听用', () => {
    const deck = createSingleDeck(0)
    const bigJoker = deck.filter((c) => c.face === CardFace.BIG_JOKER)
    const smallJoker = deck.filter((c) => c.face === CardFace.SMALL_JOKER)
    const wild = deck.filter((c) => c.face === CardFace.WILD)
    expect(bigJoker).toHaveLength(1)
    expect(smallJoker).toHaveLength(1)
    expect(wild).toHaveLength(1)
  })

  it('cardId 格式为 d{deckIndex}_{face}_{suit}', () => {
    const deck = createSingleDeck(2)
    const spadeK = deck.find(
      (c) => c.face === CardFace.KING && c.suit === Suit.SPADE,
    )
    expect(spadeK?.cardId).toBe('d2_13_SPADE')
    const bigJoker = deck.find((c) => c.face === CardFace.BIG_JOKER)
    expect(bigJoker?.cardId).toBe('d2_14_NONE')
    const wild = deck.find((c) => c.face === CardFace.WILD)
    expect(wild?.cardId).toBe('d2_99_NONE')
  })

  it('deckIndex 正确写入每张牌', () => {
    const deck = createSingleDeck(1)
    expect(deck.every((c) => c.deckIndex === 1)).toBe(true)
  })

  it('type/sortRank/displayName 从 shared 常量派生', () => {
    const deck = createSingleDeck(0)
    const five = deck.find(
      (c) => c.face === CardFace.FIVE && c.suit === Suit.SPADE,
    )!
    expect(five.type).toBe(CardType.DIVINE)
    expect(five.sortRank).toBe(3) // 5 悟空 = 3
    expect(five.displayName).toBe('5')
    expect(five.isWild).toBe(false)

    const wild = deck.find((c) => c.face === CardFace.WILD)!
    expect(wild.type).toBe(CardType.WILD)
    expect(wild.sortRank).toBe(0)
    expect(wild.displayName).toBe('听用')
    expect(wild.isWild).toBe(true)
  })

  it('角色名（characterName）正确写入（所有面值）', () => {
    const deck = createSingleDeck(0)
    const five = deck.find((c) => c.face === CardFace.FIVE)!
    expect(five.characterName).toBe('孙悟空（齐天大圣）')
    const ace = deck.find((c) => c.face === CardFace.ACE)!
    expect(ace.characterName).toBe('筋斗云')
    // 妖怪牌共用 7 角色名（4 花色共用）
    const king = deck.find(
      (c) => c.face === CardFace.KING && c.suit === Suit.SPADE,
    )!
    expect(king.characterName).toBe('牛魔王')
    const kingHeart = deck.find(
      (c) => c.face === CardFace.KING && c.suit === Suit.HEART,
    )!
    expect(kingHeart.characterName).toBe('牛魔王') // 共用立绘
  })
})

describe('[EP-02] createDeck — GDD-1 §3.3 完整牌堆构建', () => {
  it('4 人 → 55 张（1 副）', () => {
    expect(createDeck(4)).toHaveLength(55)
  })

  it('8 人 → 110 张（2 副）', () => {
    expect(createDeck(8)).toHaveLength(110)
  })

  it('12 人 → 165 张（3 副）', () => {
    expect(createDeck(12)).toHaveLength(165)
  })

  it('5 人 → 110 张（2 副）', () => {
    expect(createDeck(5)).toHaveLength(110)
  })

  it('9 人 → 165 张（3 副）', () => {
    expect(createDeck(9)).toHaveLength(165)
  })

  it('多副场景 cardId 全局唯一', () => {
    const deck = createDeck(12) // 3 副
    const ids = deck.map((c) => c.cardId)
    const unique = new Set(ids)
    expect(unique.size).toBe(ids.length)
  })

  it('多副场景同面值同花色牌为不同实体（deckIndex 区分）', () => {
    const deck = createDeck(8) // 2 副
    const spadeKs = deck.filter(
      (c) => c.face === CardFace.KING && c.suit === Suit.SPADE,
    )
    expect(spadeKs).toHaveLength(2)
    expect(spadeKs[0].cardId).not.toBe(spadeKs[1].cardId)
    expect(spadeKs[0].deckIndex).not.toBe(spadeKs[1].deckIndex)
  })

  it('createDeck 为纯函数——不内置随机洗牌，相同输入同输出', () => {
    const r1 = createDeck(8)
    const r2 = createDeck(8)
    expect(r1.map((c) => c.cardId)).toEqual(r2.map((c) => c.cardId))
  })
})

describe('[EP-02] shuffleDeck — GDD-1 §3.4 Fisher-Yates 洗牌', () => {
  it('返回新数组，原数组不被修改', () => {
    const original = createSingleDeck(0)
    const originalSnapshot = original.map((c) => c.cardId)
    const shuffled = shuffleDeck(original)
    expect(shuffled).not.toBe(original)
    expect(original.map((c) => c.cardId)).toEqual(originalSnapshot)
  })

  it('洗牌后牌数不变', () => {
    const deck = createSingleDeck(0)
    const shuffled = shuffleDeck(deck)
    expect(shuffled).toHaveLength(deck.length)
  })

  it('洗牌后元素集合不变（同一批牌）', () => {
    const deck = createSingleDeck(0)
    const shuffled = shuffleDeck(deck)
    const a = new Set(deck.map((c) => c.cardId))
    const b = new Set(shuffled.map((c) => c.cardId))
    expect(b).toEqual(a)
  })

  it('固定 rng 种子可复现洗牌结果', () => {
    const deck = createSingleDeck(0)
    const rng1 = createSeededRng(42)
    const rng2 = createSeededRng(42)
    const r1 = shuffleDeck(deck, rng1)
    const r2 = shuffleDeck(deck, rng2)
    expect(r1.map((c) => c.cardId)).toEqual(r2.map((c) => c.cardId))
  })

  it('不同 rng 种子产生不同洗牌结果（概率性）', () => {
    const deck = createSingleDeck(0)
    const r1 = shuffleDeck(deck, createSeededRng(42))
    const r2 = shuffleDeck(deck, createSeededRng(7))
    expect(r1.map((c) => c.cardId)).not.toEqual(r2.map((c) => c.cardId))
  })

  it('空数组洗牌返回空数组', () => {
    const shuffled = shuffleDeck([])
    expect(shuffled).toEqual([])
  })

  it('单元素数组洗牌不变', () => {
    const single: Card[] = createSingleDeck(0).slice(0, 1)
    const shuffled = shuffleDeck(single)
    expect(shuffled).toHaveLength(1)
    expect(shuffled[0]).toBe(single[0])
  })
})
