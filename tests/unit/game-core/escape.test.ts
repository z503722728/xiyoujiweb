/**
 * EP-03 测试证据：escape 纯函数单元测试
 *
 * 验证 GDD-2 §6 脱身追踪：
 *   - checkEscape(hand) = hand.length === 0
 *   - applyEscape(scoreState, escapeOrder) 返回新对象，标记脱身
 */
import { applyEscape, checkEscape } from '@xiyou/game-core'
import { CardFace, CardType, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card, PlayerScoreState } from '@xiyou/shared'

function makeCard(id: string): Card {
  return {
    cardId: id,
    deckIndex: 0,
    type: CardType.MONSTER,
    face: CardFace.KING,
    suit: Suit.SPADE,
    sortRank: 7,
    displayName: 'K',
    isWild: false,
  }
}

function makeScoreState(
  overrides: Partial<PlayerScoreState> = {},
): PlayerScoreState {
  return {
    seatIndex: 0,
    displayName: '玩家0',
    penaltyScore: 0,
    passCount: 0,
    isEscaped: false,
    escapeOrder: null,
    escapedAt: null,
    handCardCount: 5,
    isActive: true,
    finalRank: null,
    ...overrides,
  }
}

describe('[EP-03] checkEscape — GDD-2 §6.1 脱身判定', () => {
  it('空手牌 → 脱身', () => {
    expect(checkEscape([])).toBe(true)
  })

  it('非空手牌 → 未脱身', () => {
    expect(checkEscape([makeCard('a')])).toBe(false)
  })

  it('多张手牌 → 未脱身', () => {
    expect(checkEscape([makeCard('a'), makeCard('b'), makeCard('c')])).toBe(
      false,
    )
  })

  it('纯函数：不修改输入数组', () => {
    const hand = [makeCard('a'), makeCard('b')]
    const snapshot = hand.map((c) => c.cardId)
    checkEscape(hand)
    expect(hand.map((c) => c.cardId)).toEqual(snapshot)
  })
})

describe('[EP-03] applyEscape — GDD-2 §6.2 脱身处理', () => {
  it('标记 isEscaped=true', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 0, 1000)
    expect(next.isEscaped).toBe(true)
  })

  it('标记 isActive=false（不再参与回合）', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 0, 1000)
    expect(next.isActive).toBe(false)
  })

  it('写入 escapeOrder', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 2, 1000)
    expect(next.escapeOrder).toBe(2)
  })

  it('写入 escapedAt 时间戳', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 0, 12345)
    expect(next.escapedAt).toBe(12345)
  })

  it('手牌数归零', () => {
    const state = makeScoreState({ handCardCount: 3 })
    const next = applyEscape(state, 0, 1000)
    expect(next.handCardCount).toBe(0)
  })

  it('保留其他字段不变（分数/弃牌次数等）', () => {
    const state = makeScoreState({
      seatIndex: 4,
      displayName: '八戒',
      penaltyScore: 7,
      passCount: 2,
    })
    const next = applyEscape(state, 1, 1000)
    expect(next.seatIndex).toBe(4)
    expect(next.displayName).toBe('八戒')
    expect(next.penaltyScore).toBe(7)
    expect(next.passCount).toBe(2)
  })

  it('纯函数：返回新对象，不修改原状态', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 0, 1000)
    expect(next).not.toBe(state)
    expect(state.isEscaped).toBe(false)
    expect(state.isActive).toBe(true)
    expect(state.escapeOrder).toBeNull()
  })

  it('可选时间戳参数默认为 Date.now()（不传仍可工作）', () => {
    const state = makeScoreState()
    const next = applyEscape(state, 0)
    expect(typeof next.escapedAt).toBe('number')
    expect(next.escapedAt).toBeGreaterThan(0)
  })
})
