/**
 * EP-04 测试证据：playable-cards 可出牌列表
 *
 * 验证 GDD-3：
 *   - 首手（无 topCard）：全部可出
 *   - 非首手：能压 topCard 的 + 技能牌 A/2 + 万能牌
 *   - 返回 cardId 列表供客户端高亮
 */
import { getPlayableCards } from '@xiyou/game-core'
import { CardFace, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeTableState, makeWildCard } from './test-helpers'

describe('[EP-04] getPlayableCards — 首手', () => {
  it('回合首牌：全部手牌可出', () => {
    const hand = [
      makeCard(CardFace.THREE, Suit.DIAMOND),
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.ACE),
      makeCard(CardFace.TWO),
      makeWildCard(),
    ]
    const table = makeTableState({ isFirstPlayOfRound: true, topCard: null })
    const ids = getPlayableCards(hand, table)
    expect(ids).toEqual(hand.map((c) => c.cardId))
  })

  it('无 topCard（首牌是技能牌后）：全部可出', () => {
    const hand = [
      makeCard(CardFace.FOUR, Suit.CLUB),
      makeCard(CardFace.TEN),
    ]
    const table = makeTableState({ isFirstPlayOfRound: false, topCard: null })
    const ids = getPlayableCards(hand, table)
    expect(ids).toEqual(hand.map((c) => c.cardId))
  })
})

describe('[EP-04] getPlayableCards — 非首手', () => {
  it('topCard 为妖怪K黑桃：可出 = 克制妖怪的 + 更大妖怪 + 技能牌 + 万能牌', () => {
    const divine3 = makeCard(CardFace.THREE, Suit.DIAMOND) // DIVINE 克 MONSTER → 可
    const monsterQ = makeCard(CardFace.QUEEN, Suit.SPADE) // 妖怪Q < K → 不可
    const monsterKSpade = makeCard(CardFace.KING, Suit.SPADE) // 同点同花 → 不可（相等）
    const master10 = makeCard(CardFace.TEN) // MASTER 被 MONSTER 克 → 不可
    const smallJoker = makeCard(CardFace.SMALL_JOKER) // SPECIAL 克 MONSTER → 可
    const ace = makeCard(CardFace.ACE) // 技能牌 → 可
    const two = makeCard(CardFace.TWO) // 技能牌 → 可
    const wild = makeWildCard() // 万能牌 → 可（可化身任意压制）

    const hand = [divine3, monsterQ, monsterKSpade, master10, smallJoker, ace, two, wild]
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const ids = getPlayableCards(hand, table)
    expect(ids).toEqual(
      [divine3, smallJoker, ace, two, wild].map((c) => c.cardId),
    )
  })

  it('topCard 为大王：仅技能牌与万能牌可出', () => {
    const hand = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.ACE),
      makeWildCard(),
    ]
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.BIG_JOKER),
    })
    const ids = getPlayableCards(hand, table)
    expect(ids).toEqual([hand[1].cardId, hand[2].cardId])
  })

  it('空手牌返回空数组', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    expect(getPlayableCards([], table)).toEqual([])
  })

  it('纯函数：不修改手牌', () => {
    const hand = [makeCard(CardFace.ACE), makeCard(CardFace.QUEEN, Suit.HEART)]
    const table = makeTableState({
      isFirstPlayOfRound: false,
      topCard: makeCard(CardFace.KING, Suit.SPADE),
    })
    const snap = JSON.stringify(hand)
    getPlayableCards(hand, table)
    expect(JSON.stringify(hand)).toBe(snap)
  })
})
