/**
 * EP-03 测试证据：penalty 纯函数单元测试
 *
 * 验证 GDD-2 §3 弃牌惩罚：
 *   - calculatePassPenalty(tableCards) = tableCards.length
 *   - applyPass(scoreState, penalty) 返回新对象，累加分数与弃牌次数
 */
import { applyPass, calculatePassPenalty } from '@xiyou/game-core'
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

describe('[EP-03] calculatePassPenalty — GDD-2 §3.2 弃牌惩罚计算', () => {
  it('场上 0 张牌 → 惩罚 0', () => {
    expect(calculatePassPenalty([])).toBe(0)
  })

  it('场上 3 张牌 → 惩罚 3', () => {
    const cards = [makeCard('a'), makeCard('b'), makeCard('c')]
    expect(calculatePassPenalty(cards)).toBe(3)
  })

  it('惩罚 = 场上牌数（任意数量）', () => {
    const cards = Array.from({ length: 7 }, (_, i) => makeCard(`c${i}`))
    expect(calculatePassPenalty(cards)).toBe(7)
  })

  it('纯函数：不修改输入数组', () => {
    const cards = [makeCard('a'), makeCard('b')]
    const snapshot = cards.map((c) => c.cardId)
    calculatePassPenalty(cards)
    expect(cards.map((c) => c.cardId)).toEqual(snapshot)
  })
})

describe('[EP-03] applyPass — GDD-2 §3.3 弃牌处理', () => {
  it('累加惩罚分数', () => {
    const state = makeScoreState({ penaltyScore: 5 })
    const next = applyPass(state, 3)
    expect(next.penaltyScore).toBe(8)
  })

  it('递增弃牌次数', () => {
    const state = makeScoreState({ passCount: 2 })
    const next = applyPass(state, 4)
    expect(next.passCount).toBe(3)
  })

  it('惩罚为 0 时分数不变，但弃牌次数仍递增', () => {
    const state = makeScoreState({ penaltyScore: 5, passCount: 0 })
    const next = applyPass(state, 0)
    expect(next.penaltyScore).toBe(5)
    expect(next.passCount).toBe(1)
  })

  it('纯函数：返回新对象，不修改原状态', () => {
    const state = makeScoreState({ penaltyScore: 5, passCount: 1 })
    const next = applyPass(state, 3)
    expect(next).not.toBe(state)
    expect(state.penaltyScore).toBe(5)
    expect(state.passCount).toBe(1)
  })

  it('保留其他字段不变', () => {
    const state = makeScoreState({
      seatIndex: 3,
      displayName: '悟空',
      isEscaped: false,
      isActive: true,
      handCardCount: 4,
    })
    const next = applyPass(state, 2)
    expect(next.seatIndex).toBe(3)
    expect(next.displayName).toBe('悟空')
    expect(next.isEscaped).toBe(false)
    expect(next.isActive).toBe(true)
    expect(next.handCardCount).toBe(4)
  })
})
