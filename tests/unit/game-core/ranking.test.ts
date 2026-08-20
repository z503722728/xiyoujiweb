/**
 * EP-03 测试证据：ranking 纯函数单元测试
 *
 * 验证 GDD-2 §5 胜负排名（7.1 已修正：并列排名，不看脱身顺序）：
 *   - calculateFinalRanking：penaltyScore 升序，相同分数并列
 *     - [3,5,5,8] → [1,2,2,4]
 *     - [5,5,5] → [1,1,1]
 *   - getWinner：返回排名第 1 的玩家
 *   - 不看脱身顺序
 */
import { calculateFinalRanking, getWinner } from '@xiyou/game-core'
import { describe, expect, it } from 'vitest'

import type { PlayerScoreState, ScoreBoard } from '@xiyou/shared'

function makePlayer(
  seat: number,
  score: number,
  overrides: Partial<PlayerScoreState> = {},
): PlayerScoreState {
  return {
    seatIndex: seat,
    displayName: `玩家${seat}`,
    penaltyScore: score,
    passCount: 0,
    isEscaped: false,
    escapeOrder: null,
    escapedAt: null,
    handCardCount: 0,
    isActive: false,
    finalRank: null,
    ...overrides,
  }
}

function makeScoreBoard(players: PlayerScoreState[]): ScoreBoard {
  return {
    players,
    activePlayerCount: 0,
    cardsOnTable: 0,
    isEndgame: false,
    isGameOver: true,
    escapeCounter: players.length,
  }
}

describe('[EP-03] calculateFinalRanking — GDD-2 §5.1 排名计算', () => {
  it('标准场景 [3,5,5,8] → [1,2,2,4]', () => {
    const board = makeScoreBoard([
      makePlayer(0, 8),
      makePlayer(1, 3),
      makePlayer(2, 5),
      makePlayer(3, 5),
    ])
    const ranked = calculateFinalRanking(board)
    const ranks = ranked.map((p) => p.finalRank)
    expect(ranks).toEqual([1, 2, 2, 4])
    // 排序后按分数升序
    expect(ranked.map((p) => p.penaltyScore)).toEqual([3, 5, 5, 8])
  })

  it('3 人并列 [5,5,5] → [1,1,1]', () => {
    const board = makeScoreBoard([
      makePlayer(0, 5),
      makePlayer(1, 5),
      makePlayer(2, 5),
    ])
    const ranked = calculateFinalRanking(board)
    expect(ranked.map((p) => p.finalRank)).toEqual([1, 1, 1])
  })

  it('无并列 [3,5,8,12] → [1,2,3,4]', () => {
    const board = makeScoreBoard([
      makePlayer(0, 12),
      makePlayer(1, 3),
      makePlayer(2, 8),
      makePlayer(3, 5),
    ])
    const ranked = calculateFinalRanking(board)
    expect(ranked.map((p) => p.finalRank)).toEqual([1, 2, 3, 4])
  })

  it('两人并列冠军 [3,3,8] → [1,1,3]', () => {
    const board = makeScoreBoard([
      makePlayer(0, 8),
      makePlayer(1, 3),
      makePlayer(2, 3),
    ])
    const ranked = calculateFinalRanking(board)
    expect(ranked.map((p) => p.finalRank)).toEqual([1, 1, 3])
  })

  it('不看脱身顺序（同分数不同 escapeOrder → 并列）', () => {
    const board = makeScoreBoard([
      makePlayer(0, 5, { escapeOrder: 0 }), // 先脱身
      makePlayer(1, 5, { escapeOrder: 1 }), // 后脱身
      makePlayer(2, 5, { escapeOrder: 2 }), // 最后脱身
    ])
    const ranked = calculateFinalRanking(board)
    // 三人分数相同，并列第 1，不看脱身顺序
    expect(ranked.map((p) => p.finalRank)).toEqual([1, 1, 1])
  })

  it('脱身顺序不打破同分并列（5/5/8，escapeOrder 不同）', () => {
    const board = makeScoreBoard([
      makePlayer(0, 8, { escapeOrder: 0 }),
      makePlayer(1, 5, { escapeOrder: 2 }),
      makePlayer(2, 5, { escapeOrder: 1 }),
    ])
    const ranked = calculateFinalRanking(board)
    // 两个 5 分玩家并列第 1，8 分玩家第 3，escapeOrder 不影响
    expect(ranked.map((p) => p.finalRank)).toEqual([1, 1, 3])
  })

  it('零分玩家排名第 1', () => {
    const board = makeScoreBoard([
      makePlayer(0, 0),
      makePlayer(1, 4),
      makePlayer(2, 7),
    ])
    const ranked = calculateFinalRanking(board)
    expect(ranked[0].penaltyScore).toBe(0)
    expect(ranked[0].finalRank).toBe(1)
  })

  it('纯函数：不修改原计分板的玩家数组与对象', () => {
    const board = makeScoreBoard([
      makePlayer(0, 5),
      makePlayer(1, 3),
    ])
    const originalRanks = board.players.map((p) => p.finalRank)
    calculateFinalRanking(board)
    expect(board.players.map((p) => p.finalRank)).toEqual(originalRanks)
  })

  it('返回的玩家对象为新对象（不引用原对象）', () => {
    const board = makeScoreBoard([makePlayer(0, 5)])
    const ranked = calculateFinalRanking(board)
    expect(ranked[0]).not.toBe(board.players[0])
  })
})

describe('[EP-03] getWinner — GDD-2 §5.3 胜利者', () => {
  it('返回排名第 1 的玩家', () => {
    const board = makeScoreBoard([
      makePlayer(0, 8),
      makePlayer(1, 3),
      makePlayer(2, 5),
    ])
    const ranked = calculateFinalRanking(board)
    const winner = getWinner(ranked)
    expect(winner.penaltyScore).toBe(3)
    expect(winner.finalRank).toBe(1)
    expect(winner.seatIndex).toBe(1)
  })

  it('并列冠军时返回其中一个第 1 名', () => {
    const board = makeScoreBoard([
      makePlayer(0, 5),
      makePlayer(1, 5),
      makePlayer(2, 8),
    ])
    const ranked = calculateFinalRanking(board)
    const winner = getWinner(ranked)
    expect(winner.finalRank).toBe(1)
    expect(winner.penaltyScore).toBe(5)
  })

  it('接受 calculateFinalRanking 的返回值', () => {
    const board = makeScoreBoard([
      makePlayer(0, 12),
      makePlayer(1, 3),
      makePlayer(2, 7),
    ])
    const ranked = calculateFinalRanking(board)
    expect(getWinner(ranked).seatIndex).toBe(1)
  })
})
