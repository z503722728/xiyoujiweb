/**
 * EP-02 测试证据：wild-transform 纯函数单元测试
 *
 * 验证 GDD-1 §6 万能牌化身规则（7.2 宽松规则）：
 *   - validateWildTransform：类型面值匹配、花色合法、不可化身回万能牌
 *   - applyWildTransform：化身继承目标属性，保留 isWild，标记 isSkillTransformed
 *   - applyMultiWildTransforms：逐张独立化身
 *   - 化身妖怪牌参与花色判定
 */
import {
  applyMultiWildTransforms,
  applyWildTransform,
  validateWildTransform,
} from '@xiyou/game-core'
import { CardFace, CardType, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card, WildTransform } from '@xiyou/shared'

/** 构造一张万能牌 */
function makeWild(deckIndex = 0): Card {
  return {
    cardId: `d${deckIndex}_99_NONE`,
    deckIndex,
    type: CardType.WILD,
    face: CardFace.WILD,
    suit: Suit.NONE,
    sortRank: 0,
    displayName: '听用',
    characterName: '道法自然',
    isWild: true,
  }
}

/** 构造化身声明 */
function makeTransform(
  wildCard: Card,
  face: CardFace,
  suit: Suit = Suit.NONE,
): WildTransform {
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
  }
  return {
    wildCard,
    transformToType: typeMap[face]!,
    transformToFace: face,
    transformToSuit: suit,
  }
}

describe('[EP-02] validateWildTransform — GDD-1 §6.5 化身合法性校验', () => {
  it('合法：化身孙悟空（5/黑桃）', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.FIVE, Suit.SPADE)
    expect(validateWildTransform(wild, t)).toBe(true)
  })

  it('合法：化身妖怪牌 K/红桃', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.KING, Suit.HEART)
    expect(validateWildTransform(wild, t)).toBe(true)
  })

  it('合法：化身技能牌 A（花色为 NONE）', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.ACE, Suit.NONE)
    expect(validateWildTransform(wild, t)).toBe(true)
  })

  it('合法：化身特殊牌大王', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.BIG_JOKER, Suit.NONE)
    expect(validateWildTransform(wild, t)).toBe(true)
  })

  it('合法：化身师傅牌 10', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.TEN, Suit.NONE)
    expect(validateWildTransform(wild, t)).toBe(true)
  })

  it('非法：类型与面值不匹配', () => {
    const wild = makeWild()
    const t: WildTransform = {
      wildCard: wild,
      transformToType: CardType.MONSTER, // 声明妖怪
      transformToFace: CardFace.FIVE, // 但面值 5 是神仙牌
      transformToSuit: Suit.SPADE,
    }
    expect(validateWildTransform(wild, t)).toBe(false)
  })

  it('非法：化身回万能牌自身', () => {
    const wild = makeWild()
    const t: WildTransform = {
      wildCard: wild,
      transformToType: CardType.WILD,
      transformToFace: CardFace.WILD,
      transformToSuit: Suit.NONE,
    }
    expect(validateWildTransform(wild, t)).toBe(false)
  })

  it('非法：花色为非法值（NONE 之外的非法值需校验枚举）', () => {
    const wild = makeWild()
    const t: WildTransform = {
      wildCard: wild,
      transformToType: CardType.MONSTER,
      transformToFace: CardFace.KING,
      transformToSuit: 'INVALID' as Suit,
    }
    expect(validateWildTransform(wild, t)).toBe(false)
  })

  it('非法：源牌不是万能牌', () => {
    const notWild: Card = {
      cardId: 'd0_13_SPADE',
      deckIndex: 0,
      type: CardType.MONSTER,
      face: CardFace.KING,
      suit: Suit.SPADE,
      sortRank: 7,
      displayName: 'K',
      isWild: false,
    }
    const t = makeTransform(notWild, CardFace.FIVE, Suit.SPADE)
    expect(validateWildTransform(notWild, t)).toBe(false)
  })

  it('纯函数：不修改输入', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const wildSnapshot = { ...wild }
    const tSnapshot = { ...t }
    validateWildTransform(wild, t)
    expect(wild).toEqual(wildSnapshot)
    expect(t).toEqual(tSnapshot)
  })
})

describe('[EP-02] applyWildTransform — GDD-1 §6.4 执行化身', () => {
  it('化身妖怪牌 K/黑桃：继承 type/face/suit/sortRank/displayName', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const transformed = applyWildTransform(wild, t)
    expect(transformed.type).toBe(CardType.MONSTER)
    expect(transformed.face).toBe(CardFace.KING)
    expect(transformed.suit).toBe(Suit.SPADE)
    expect(transformed.sortRank).toBe(7)
    expect(transformed.displayName).toBe('K')
  })

  it('保留 isWild=true（UI 可显示化身特效）', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const transformed = applyWildTransform(wild, t)
    expect(transformed.isWild).toBe(true)
  })

  it('保留 originalCard 与 transform 引用', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.FIVE, Suit.SPADE)
    const transformed = applyWildTransform(wild, t)
    expect(transformed.originalCard).toBe(wild)
    expect(transformed.transform).toBe(t)
  })

  it('化身为技能牌 → isSkillTransformed=true', () => {
    const wild = makeWild()
    const tAce = makeTransform(wild, CardFace.ACE, Suit.NONE)
    const tTwo = makeTransform(wild, CardFace.TWO, Suit.NONE)
    expect(applyWildTransform(wild, tAce).isSkillTransformed).toBe(true)
    expect(applyWildTransform(wild, tTwo).isSkillTransformed).toBe(true)
  })

  it('化身为非技能牌 → isSkillTransformed=false', () => {
    const wild = makeWild()
    const tMonster = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const tDivine = makeTransform(wild, CardFace.FIVE, Suit.SPADE)
    const tSpecial = makeTransform(wild, CardFace.BIG_JOKER, Suit.NONE)
    expect(applyWildTransform(wild, tMonster).isSkillTransformed).toBe(false)
    expect(applyWildTransform(wild, tDivine).isSkillTransformed).toBe(false)
    expect(applyWildTransform(wild, tSpecial).isSkillTransformed).toBe(false)
  })

  it('化身妖怪牌参与花色判定（7.2 宽松规则）', () => {
    const wild = makeWild()
    // 化身黑桃 K
    const tSpadeK = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const spadeK = applyWildTransform(wild, tSpadeK)
    // 化身方块 K
    const tDiamondK = makeTransform(wild, CardFace.KING, Suit.DIAMOND)
    const diamondK = applyWildTransform(wild, tDiamondK)
    // 黑桃 K 应大于方块 K（花色生效）
    expect(spadeK.suit).toBe(Suit.SPADE)
    expect(diamondK.suit).toBe(Suit.DIAMOND)
    expect(spadeK.sortRank).toBe(diamondK.sortRank)
    // 花色权重差异：SPADE=4 > DIAMOND=1
    expect(spadeK.suit).not.toBe(diamondK.suit)
  })

  it('保留 deckIndex 与 cardId（溯源）', () => {
    const wild = makeWild(2)
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const transformed = applyWildTransform(wild, t)
    expect(transformed.cardId).toBe(wild.cardId)
    expect(transformed.deckIndex).toBe(2)
  })

  it('纯函数：不修改原万能牌', () => {
    const wild = makeWild()
    const snapshot = { ...wild }
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    applyWildTransform(wild, t)
    expect(wild).toEqual(snapshot)
  })
})

describe('[EP-02] applyMultiWildTransforms — 逐张独立化身（7.2）', () => {
  it('多张万能牌逐张化身，可各不相同', () => {
    const w1 = makeWild(0)
    const w2 = makeWild(1)
    const w3 = makeWild(2)
    const transforms = [
      makeTransform(w1, CardFace.KING, Suit.SPADE), // 妖怪
      makeTransform(w2, CardFace.FIVE, Suit.HEART), // 神仙
      makeTransform(w3, CardFace.ACE, Suit.NONE), // 技能
    ]
    const result = applyMultiWildTransforms([w1, w2, w3], transforms)
    expect(result).toHaveLength(3)
    expect(result[0].face).toBe(CardFace.KING)
    expect(result[0].isSkillTransformed).toBe(false)
    expect(result[1].face).toBe(CardFace.FIVE)
    expect(result[1].isSkillTransformed).toBe(false)
    expect(result[2].face).toBe(CardFace.ACE)
    expect(result[2].isSkillTransformed).toBe(true)
  })

  it('每张化身的 originalCard 指向各自源牌', () => {
    const w1 = makeWild(0)
    const w2 = makeWild(1)
    const transforms = [
      makeTransform(w1, CardFace.KING, Suit.SPADE),
      makeTransform(w2, CardFace.ACE, Suit.NONE),
    ]
    const result = applyMultiWildTransforms([w1, w2], transforms)
    expect(result[0].originalCard).toBe(w1)
    expect(result[1].originalCard).toBe(w2)
  })

  it('空数组返回空数组', () => {
    expect(applyMultiWildTransforms([], [])).toEqual([])
  })

  it('数量不匹配抛出错误', () => {
    const w1 = makeWild(0)
    expect(() =>
      applyMultiWildTransforms([w1], []),
    ).toThrow()
  })

  it('单张万能牌化身等价于 applyWildTransform', () => {
    const wild = makeWild()
    const t = makeTransform(wild, CardFace.KING, Suit.SPADE)
    const single = applyWildTransform(wild, t)
    const multi = applyMultiWildTransforms([wild], [t])
    expect(multi).toHaveLength(1)
    expect(multi[0]).toEqual(single)
  })

  it('纯函数：不修改输入数组与源牌', () => {
    const w1 = makeWild(0)
    const w2 = makeWild(1)
    const wilds = [w1, w2]
    const transforms = [
      makeTransform(w1, CardFace.KING, Suit.SPADE),
      makeTransform(w2, CardFace.ACE, Suit.NONE),
    ]
    const wildsSnapshot = wilds.map((c) => ({ ...c }))
    applyMultiWildTransforms(wilds, transforms)
    expect(wilds.map((c) => ({ ...c }))).toEqual(wildsSnapshot)
  })
})
