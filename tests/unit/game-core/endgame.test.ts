/**
 * EP-03 测试证据：endgame 纯函数单元测试
 *
 * 验证 GDD-2 §4 终局判定：
 *   - checkEndgameTrigger(activePlayerCount) = activePlayerCount === 2
 *   - resolveEndgame(scoreBoard) 标记游戏结束
 */
import { checkEndgameTrigger, resolveEndgame } from '@xiyou/game-core'
import { describe, expect, it } from 'vitest'

import type { PlayerScoreState, ScoreBoard } from '@xiyou/shared'

function makePlayer(
  seat: number,
  overrides: Partial<PlayerScoreState> = {},
): PlayerScoreState {
  return {
    seatIndex: seat,
    displayName: `玩家${seat}`,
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

function makeScoreBoard(
  overrides: Partial<ScoreBoard> = {},
): ScoreBoard {
  return {
    players: [makePlayer(0), makePlayer(1), makePlayer(2), makePlayer(3)],
    activePlayerCount: 4,
    cardsOnTable: 0,
    isEndgame: false,
    isGameOver: false,
    escapeCounter: 0,
    ...overrides,
  }
}

describe('[EP-03] checkEndgameTrigger — GDD-2 §4.1 终局触发', () => {
  it('2 位活跃玩家 → 触发终局', () => {
    expect(checkEndgameTrigger(2)).toBe(true)
  })

  it('4 位活跃玩家 → 不触发', () => {
    expect(checkEndgameTrigger(4)).toBe(false)
  })

  it('3 位活跃玩家 → 不触发', () => {
    expect(checkEndgameTrigger(3)).toBe(false)
  })

  it('1 位活跃玩家 → 不触发（游戏应已结束）', () => {
    expect(checkEndgameTrigger(1)).toBe(false)
  })

  it('0 位活跃玩家 → 不触发', () => {
    expect(checkEndgameTrigger(0)).toBe(false)
  })
})

describe('[EP-03] resolveEndgame — GDD-2 §4.3 终局结算', () => {
  it('标记 isGameOver=true', () => {
    const board = makeScoreBoard({ isEndgame: true, isGameOver: false })
    const next = resolveEndgame(board)
    expect(next.isGameOver).toBe(true)
  })

  it('终局阶段结束 → isEndgame=false', () => {
    const board = makeScoreBoard({ isEndgame: true })
    const next = resolveEndgame(board)
    expect(next.isEndgame).toBe(false)
  })

  it('保留玩家数据不变（仅状态切换）', () => {
    const players = [
      makePlayer(0, { penaltyScore: 3 }),
      makePlayer(1, { penaltyScore: 5 }),
    ]
    const board = makeScoreBoard({
      players,
      activePlayerCount: 2,
      isEndgame: true,
    })
    const next = resolveEndgame(board)
    expect(next.players).toBe(players)
    expect(next.activePlayerCount).toBe(2)
  })

  it('纯函数：返回新对象，不修改原计分板', () => {
    const board = makeScoreBoard({ isEndgame: true, isGameOver: false })
    const next = resolveEndgame(board)
    expect(next).not.toBe(board)
    expect(board.isGameOver).toBe(false)
    expect(board.isEndgame).toBe(true)
  })
})
