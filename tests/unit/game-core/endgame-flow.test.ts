/**
 * EP-05 测试证据：endgame-flow 终局2人流程
 *
 * 验证 GDD-4 §6 终局规则：
 *   - 终局弃牌 → 直接 GAME_OVER（受罚=场上牌数，不摸牌不开新回合）
 *   - 打出最后一张牌 → 脱身 → 活跃降至1 → 直接 GAME_OVER
 *   - 终局技能牌 A/2 → 出牌权传给对方（2人时等同A）
 *   - 未脱身 → 对方继续
 */
import { resolveEndgameTurn } from '@xiyou/game-core'
import { CardFace, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeScoreBoard, makeTableState } from './test-helpers'

import type { PlayAction } from '@xiyou/shared'

/** 构造终局输入：4人局、1/2号已脱身、0与3终局对决 */
function makeEndgameInput(
  action: PlayAction,
  overrides: {
    tableCardCount?: number
    handCardCounts?: number[]
  } = {},
) {
  const tableCardCount = overrides.tableCardCount ?? 0
  const tableCards = Array.from({ length: tableCardCount }, (_, i) =>
    i % 2 === 0 ? makeCard(CardFace.KING, Suit.SPADE) : makeCard(CardFace.ACE),
  )
  return {
    action,
    tableState: makeTableState({
      tableCards,
      topCard: tableCardCount > 0 ? tableCards[0] : null,
      isFirstPlayOfRound: false,
      playedThisRound: [0, 3],
    }),
    scoreBoard: makeScoreBoard(4, [1, 2]),
    handCardCounts: overrides.handCardCounts ?? [2, 0, 0, 3],
  }
}

describe('[EP-05] resolveEndgameTurn — 终局弃牌', () => {
  it('弃牌 → 游戏结束，惩罚 = 场上牌数', () => {
    const action: PlayAction = { type: 'PASS', playerSeat: 0, cards: [] }
    const input = makeEndgameInput(action, { tableCardCount: 5 })
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(true)
    expect(outcome.result.reason).toBe('ENDGAME_PASS')
    expect(outcome.result.penalizedPlayer).toBe(0)
    expect(outcome.result.penaltyApplied).toBe(5)
    // 计分板：弃牌者惩罚累加、passCount+1、游戏结束
    expect(outcome.scoreBoard.players[0].penaltyScore).toBe(5)
    expect(outcome.scoreBoard.players[0].passCount).toBe(1)
    expect(outcome.scoreBoard.isGameOver).toBe(true)
  })

  it('终局弃牌不触发全场摸牌与新回合（无摸牌步骤）', () => {
    const action: PlayAction = { type: 'PASS', playerSeat: 3, cards: [] }
    const input = makeEndgameInput(action)
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(true)
    // result 无 nextPlayer —— 不进入新回合
    expect(outcome.result.nextPlayer).toBeUndefined()
  })
})

describe('[EP-05] resolveEndgameTurn — 终局脱身', () => {
  it('打出最后一张牌 → 脱身 → 活跃降至1 → 直接 GAME_OVER', () => {
    const action: PlayAction = {
      type: 'PLAY',
      playerSeat: 0,
      cards: [makeCard(CardFace.KING, Suit.SPADE)],
    }
    // 0 号仅剩 1 张手牌
    const input = makeEndgameInput(action, { handCardCounts: [1, 0, 0, 3] })
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(true)
    expect(outcome.result.reason).toBe('ENDGAME_ESCAPE')
    expect(outcome.result.escapedPlayer).toBe(0)
    expect(outcome.scoreBoard.players[0].isEscaped).toBe(true)
    expect(outcome.scoreBoard.players[0].isActive).toBe(false)
    expect(outcome.scoreBoard.activePlayerCount).toBe(1)
    expect(outcome.scoreBoard.isGameOver).toBe(true)
  })

  it('最后一张是技能牌A → 同样脱身', () => {
    const action: PlayAction = {
      type: 'PLAY',
      playerSeat: 3,
      cards: [makeCard(CardFace.ACE)],
    }
    const input = makeEndgameInput(action, { handCardCounts: [2, 0, 0, 1] })
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(true)
    expect(outcome.result.escapedPlayer).toBe(3)
  })
})

describe('[EP-05] resolveEndgameTurn — 终局继续', () => {
  it('普通出牌未脱身 → 对方获得出牌权', () => {
    const action: PlayAction = {
      type: 'PLAY',
      playerSeat: 0,
      cards: [makeCard(CardFace.KING, Suit.SPADE)],
    }
    const input = makeEndgameInput(action, { handCardCounts: [3, 0, 0, 3] })
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(false)
    expect(outcome.result.nextPlayer).toBe(3)
    // 出的牌成为 topCard 并进入 tableCards
    expect(outcome.tableState.topCard).toBe(action.cards[0])
    expect(outcome.tableState.tableCards).toContain(action.cards[0])
  })

  it('终局技能牌A（跳过）→ 出牌权传给对方，topCard 不变', () => {
    const topCard = makeCard(CardFace.KING, Suit.SPADE)
    const action: PlayAction = { type: 'PLAY', playerSeat: 0, cards: [makeCard(CardFace.ACE)] }
    const input = makeEndgameInput(action, { handCardCounts: [3, 0, 0, 3] })
    input.tableState.topCard = topCard
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(false)
    expect(outcome.result.nextPlayer).toBe(3)
    expect(outcome.tableState.topCard).toBe(topCard)
    expect(outcome.tableState.tableCards).toContain(action.cards[0])
  })

  it('终局技能牌2（翻转）→ 2人时等同A：出牌权传给对方', () => {
    const action: PlayAction = { type: 'PLAY', playerSeat: 3, cards: [makeCard(CardFace.TWO)] }
    const input = makeEndgameInput(action, { handCardCounts: [2, 0, 0, 4] })
    const outcome = resolveEndgameTurn(input)
    expect(outcome.result.isGameOver).toBe(false)
    expect(outcome.result.nextPlayer).toBe(0)
  })
})

describe('[EP-05] resolveEndgameTurn — 纯函数', () => {
  it('不修改输入的 scoreBoard / tableState', () => {
    const action: PlayAction = {
      type: 'PLAY',
      playerSeat: 0,
      cards: [makeCard(CardFace.KING, Suit.SPADE)],
    }
    const input = makeEndgameInput(action, { handCardCounts: [1, 0, 0, 3] })
    const scoreSnap = JSON.stringify(input.scoreBoard)
    const tableSnap = JSON.stringify(input.tableState)
    resolveEndgameTurn(input)
    expect(JSON.stringify(input.scoreBoard)).toBe(scoreSnap)
    expect(JSON.stringify(input.tableState)).toBe(tableSnap)
  })
})
