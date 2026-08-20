/**
 * EP-04 测试证据：validator 出牌合法性校验
 *
 * 验证 GDD-3 §2.2 四条规则链式判定：
 *   1. 回合首牌无限制（多张需全为同点数妖怪牌）
 *   2. 技能牌 A/2 任何时候可出（7.3）
 *   3. 万能牌需化身声明且化身合法（7.2）
 *   4. 常规牌必须压制 topCard
 */
import { validatePlay } from '@xiyou/game-core'
import { CardFace, CardType, PlayRejectReason, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeTableState, makeWildCard } from './test-helpers'

import type { Card, PlayAction } from '@xiyou/shared'

function play(playerSeat: number, cards: Card[], wildTransforms?: PlayAction['wildTransforms']): PlayAction {
  return { type: 'PLAY', playerSeat, cards, wildTransforms }
}

describe('[EP-04] validatePlay — 规则1：回合首牌无限制', () => {
  it('首牌单张任意类型可出（神仙）', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const result = validatePlay(play(0, [makeCard(CardFace.FIVE, Suit.SPADE)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.FIRST_PLAY })
  })

  it('首牌单张技能牌可出', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const result = validatePlay(play(0, [makeCard(CardFace.ACE)]), table)
    expect(result.valid).toBe(true)
  })

  it('首牌多张同点数妖怪牌可出', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const cards = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.KING, Suit.HEART),
      makeCard(CardFace.KING, Suit.CLUB),
    ]
    const result = validatePlay(play(0, cards), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.FIRST_PLAY_MULTI_MONSTER })
  })

  it('首牌多张含非妖怪牌 → 拒绝', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const cards = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.FIVE, Suit.SPADE), // 神仙牌
    ]
    const result = validatePlay(play(0, cards), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY })
  })

  it('首牌多张妖怪牌点数不同 → 拒绝', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const cards = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.QUEEN, Suit.HEART),
    ]
    const result = validatePlay(play(0, cards), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY })
  })

  it('首牌万能牌多张 → 拒绝（万能牌不适用多张规则）', () => {
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const result = validatePlay(play(0, [makeWildCard(), makeWildCard()]), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY })
  })
})

describe('[EP-04] validatePlay — 规则2：技能牌任何时候可出（7.3）', () => {
  it('A 可压制任意 topCard（妖怪K）', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.ACE)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.SKILL_ANYTIME })
  })

  it('2 可压制任意 topCard（大王）', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.BIG_JOKER),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.TWO)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.SKILL_ANYTIME })
  })
})

describe('[EP-04] validatePlay — 规则3：万能牌化身校验', () => {
  it('无化身声明 → 拒绝', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(play(1, [makeWildCard()]), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_WILD_TRANSFORM })
  })

  it('化身声明非法（类型与面值不匹配）→ 拒绝', () => {
    const wild = makeWildCard()
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(
      play(1, [wild], [
        {
          wildCard: wild,
          transformToType: CardType.MONSTER, // 声明妖怪
          transformToFace: CardFace.FIVE, // 但面值5是神仙牌
          transformToSuit: Suit.SPADE,
        },
      ]),
      table,
    )
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_WILD_TRANSFORM })
  })

  it('化身神仙5压制妖怪K → 通过', () => {
    const wild = makeWildCard()
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(
      play(1, [wild], [
        { wildCard: wild, transformToType: CardType.DIVINE, transformToFace: CardFace.FIVE, transformToSuit: Suit.SPADE },
      ]),
      table,
    )
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.WILD_TRANSFORM_BEATS_TOP })
  })

  it('化身为技能牌A → 任何时候可出', () => {
    const wild = makeWildCard()
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.BIG_JOKER),
    })
    const result = validatePlay(
      play(1, [wild], [
        { wildCard: wild, transformToType: CardType.SKILL, transformToFace: CardFace.ACE, transformToSuit: Suit.NONE },
      ]),
      table,
    )
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.WILD_AS_SKILL_ANYTIME })
  })

  it('化身后无法压制 topCard → 拒绝', () => {
    const wild = makeWildCard()
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE), // 妖怪K黑桃
    })
    // 化身妖怪K红桃：同点数花色低于黑桃 → 不能压制
    const result = validatePlay(
      play(1, [wild], [
        { wildCard: wild, transformToType: CardType.MONSTER, transformToFace: CardFace.KING, transformToSuit: Suit.HEART },
      ]),
      table,
    )
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.CANNOT_BEAT_TOP_CARD })
  })

  it('无 topCard 时化身为任意常规牌 → 通过', () => {
    const wild = makeWildCard()
    const table = makeTableState({ isFirstPlayOfRound: false, topCard: null })
    const result = validatePlay(
      play(1, [wild], [
        { wildCard: wild, transformToType: CardType.MONSTER, transformToFace: CardFace.SIX, transformToSuit: Suit.CLUB },
      ]),
      table,
    )
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.NO_TOP_CARD })
  })
})

describe('[EP-04] validatePlay — 规则4：常规牌必须压制 topCard', () => {
  it('神仙3压制妖怪K → BEATS_TOP_CARD', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.THREE, Suit.DIAMOND)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.BEATS_TOP_CARD })
  })

  it('妖怪Q不能压妖怪K → 拒绝', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.DIAMOND),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.QUEEN, Suit.SPADE)]), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.CANNOT_BEAT_TOP_CARD })
  })

  it('妖怪K方块不能压妖怪K黑桃（花色低）→ 拒绝', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.KING, Suit.DIAMOND)]), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.CANNOT_BEAT_TOP_CARD })
  })

  it('妖怪K黑桃压妖怪K方块（花色高）→ 通过', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.DIAMOND),
    })
    const result = validatePlay(play(1, [makeCard(CardFace.KING, Suit.SPADE)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.BEATS_TOP_CARD })
  })

  it('无 topCard 时任意常规牌可出 → NO_TOP_CARD', () => {
    const table = makeTableState({ isFirstPlayOfRound: false, topCard: null })
    const result = validatePlay(play(1, [makeCard(CardFace.FOUR, Suit.DIAMOND)]), table)
    expect(result).toEqual({ valid: true, reason: PlayRejectReason.NO_TOP_CARD })
  })
})

describe('[EP-04] validatePlay — GDD-3 §5.4 后续玩家单张限制', () => {
  it('非首牌多张出牌 → 拒绝', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const cards = [
      makeCard(CardFace.ACE),
      makeCard(CardFace.ACE),
    ]
    const result = validatePlay(play(1, cards), table)
    expect(result).toEqual({ valid: false, reason: PlayRejectReason.INVALID_MULTI_PLAY })
  })

  it('空牌出牌 → 拒绝', () => {
    const table = makeTableState({ isFirstPlayOfRound: false, topCard: null })
    const result = validatePlay(play(1, []), table)
    expect(result.valid).toBe(false)
  })
})
