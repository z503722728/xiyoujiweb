/**
 * EP-04 测试证据：play-result 出牌结果应用与事件构建
 *
 * 验证 GDD-3 §2.1 topCard 规则与状态更新：
 *   - 常规牌 → 新 topCard；技能牌 → topCard 不变
 *   - 万能牌化身常规 → 化身牌为 topCard；化身技能 → 不变
 *   - 多张妖怪牌 → 花色最高者为 topCard
 *   - tableCards 追加、playedThisRound 追加、isFirstPlayOfRound 置 false
 *   - 纯函数：返回新对象不改原状态
 */
import { applyPlay, buildPlayResultEvent } from '@xiyou/game-core'
import {
  CardFace,
  CardType,
  SkillEffect,
  Suit,
} from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeTableState, makeWildCard } from './test-helpers'

import type { Card, PlayAction } from '@xiyou/shared'

function play(playerSeat: number, cards: Card[], wildTransforms?: PlayAction['wildTransforms']): PlayAction {
  return { type: 'PLAY', playerSeat, cards, wildTransforms }
}

describe('[EP-04] applyPlay — 常规牌', () => {
  it('常规牌成为新 topCard，tableCards 追加，首牌标记清除', () => {
    const table = makeTableState({ isFirstPlayOfRound: true })
    const card = makeCard(CardFace.KING, Suit.SPADE)
    const next = applyPlay(table, play(0, [card]))
    expect(next.topCard).toBe(card)
    expect(next.tableCards).toEqual([card])
    expect(next.isFirstPlayOfRound).toBe(false)
    expect(next.playedThisRound).toEqual([0])
  })

  it('纯函数：不修改原 tableState', () => {
    const table = makeTableState({
      tableCards: [makeCard(CardFace.THREE, Suit.SPADE)],
      topCard: makeCard(CardFace.THREE, Suit.SPADE),
      isFirstPlayOfRound: false,
      playedThisRound: [1],
    })
    const snapshot = JSON.stringify(table)
    applyPlay(table, play(2, [makeCard(CardFace.FIVE, Suit.HEART)]))
    expect(JSON.stringify(table)).toBe(snapshot)
  })
})

describe('[EP-04] applyPlay — 技能牌（不改变 topCard）', () => {
  it('技能牌 A：topCard 保持不变，但加入 tableCards', () => {
    const topCard = makeCard(CardFace.KING, Suit.SPADE)
    const table = makeTableState({
      tableCards: [topCard],
      topCard,
      isFirstPlayOfRound: false,
      playedThisRound: [0],
    })
    const ace = makeCard(CardFace.ACE)
    const next = applyPlay(table, play(1, [ace]))
    expect(next.topCard).toBe(topCard)
    expect(next.tableCards).toEqual([topCard, ace])
    expect(next.playedThisRound).toEqual([0, 1])
  })
})

describe('[EP-04] applyPlay — 万能牌化身', () => {
  it('化身为妖怪牌：化身牌成为 topCard（含声明花色）', () => {
    const wild = makeWildCard()
    const table = makeTableState({ isFirstPlayOfRound: false })
    const next = applyPlay(
      table,
      play(0, [wild], [
        { wildCard: wild, transformToType: CardType.MONSTER, transformToFace: CardFace.KING, transformToSuit: Suit.HEART },
      ]),
    )
    expect(next.topCard).not.toBeNull()
    expect(next.topCard!.type).toBe(CardType.MONSTER)
    expect(next.topCard!.face).toBe(CardFace.KING)
    expect(next.topCard!.suit).toBe(Suit.HEART)
    expect(next.tableCards).toHaveLength(1)
    expect(next.tableCards[0].isWild).toBe(true)
  })

  it('化身为技能牌：topCard 保持 null（首手打化身A）', () => {
    const wild = makeWildCard()
    const table = makeTableState({ isFirstPlayOfRound: true })
    const next = applyPlay(
      table,
      play(0, [wild], [
        { wildCard: wild, transformToType: CardType.SKILL, transformToFace: CardFace.ACE, transformToSuit: Suit.NONE },
      ]),
    )
    expect(next.topCard).toBeNull()
    expect(next.tableCards).toHaveLength(1)
    expect((next.tableCards[0] as { isSkillTransformed?: boolean }).isSkillTransformed).toBe(true)
  })
})

describe('[EP-04] applyPlay — 多张妖怪牌首手（GDD-3 §5.3）', () => {
  it('同点数多张：花色最高的成为 topCard', () => {
    const diamondK = makeCard(CardFace.KING, Suit.DIAMOND)
    const spadeK = makeCard(CardFace.KING, Suit.SPADE)
    const heartK = makeCard(CardFace.KING, Suit.HEART)
    const table = makeTableState({ isFirstPlayOfRound: true })
    const next = applyPlay(table, play(0, [diamondK, spadeK, heartK]))
    expect(next.tableCards).toHaveLength(3)
    expect(next.topCard).toBe(spadeK)
    expect(next.isFirstPlayOfRound).toBe(false)
  })
})

describe('[EP-04] buildPlayResultEvent', () => {
  it('常规出牌 → PLAY_SUCCESS，不触发脱身', () => {
    const action = play(0, [makeCard(CardFace.KING, Suit.SPADE)])
    const next = applyPlay(makeTableState(), action)
    const event = buildPlayResultEvent(action, next, 4)
    expect(event.type).toBe('PLAY_SUCCESS')
    expect(event.playerSeat).toBe(0)
    expect(event.newTopCard).toBe(next.topCard)
    expect(event.triggersEscape).toBe(false)
    expect(event.skillEffect).toBeUndefined()
  })

  it('手牌打空 → triggersEscape = true', () => {
    const action = play(2, [makeCard(CardFace.THREE, Suit.SPADE)])
    const next = applyPlay(makeTableState(), action)
    const event = buildPlayResultEvent(action, next, 0)
    expect(event.triggersEscape).toBe(true)
  })

  it('技能牌 → PLAY_SKILL_TRIGGERED 并携带效果', () => {
    const action = play(1, [makeCard(CardFace.ACE)])
    const next = applyPlay(makeTableState(), action)
    const event = buildPlayResultEvent(action, next, 3, SkillEffect.SKIP)
    expect(event.type).toBe('PLAY_SKILL_TRIGGERED')
    expect(event.skillEffect).toBe(SkillEffect.SKIP)
    expect(event.triggersEscape).toBe(false)
  })

  it('PASS 动作 → type 为 PASS 并携带 passChain', () => {
    const action: PlayAction = { type: 'PASS', playerSeat: 1, cards: [] }
    const table = makeTableState({ isFirstPlayOfRound: false })
    const event = buildPlayResultEvent(action, table, 3, undefined, {
      type: 'PASS_CHAIN',
      passingPlayer: 1,
      penaltyScore: 2,
      steps: [],
    })
    expect(event.type).toBe('PASS')
    expect(event.passChain).toBeDefined()
    expect(event.passChain!.penaltyScore).toBe(2)
  })
})
