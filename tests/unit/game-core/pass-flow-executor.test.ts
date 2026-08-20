/**
 * EP-05 测试证据：pass-flow-executor 弃牌流程执行
 *
 * 验证 GDD-3 §8.4 / GDD-4 §7.2 五步顺序执行：
 *   SCORING → CLEAR_TABLE → DRAW_ALL → NEW_ROUND → DIRECTION_CONTINUE
 */
import { executePassChain, orchestratePass } from '@xiyou/game-core'
import { CardFace, PlayDirection, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeScoreBoard, makeTableState } from './test-helpers'

import type { Card } from '@xiyou/shared'

function drawCards(count: number): Card[] {
  const faces = [
    CardFace.FIVE,
    CardFace.SIX,
    CardFace.SEVEN,
    CardFace.NINE,
    CardFace.EIGHT,
  ]
  return Array.from({ length: count }, (_, i) =>
    makeCard(faces[i % faces.length], Suit.SPADE),
  )
}

describe('[EP-05] executePassChain — 五步顺序执行', () => {
  it('完整链：计分 → 清场 → 全场摸牌 → 新回合 → 方向延续', () => {
    const tableCards = [
      makeCard(CardFace.KING, Suit.SPADE),
      makeCard(CardFace.QUEEN, Suit.HEART),
      makeCard(CardFace.ACE),
    ]
    const tableState = makeTableState({
      tableCards,
      topCard: tableCards[0],
      isFirstPlayOfRound: false,
      playedThisRound: [0, 1, 2],
    })
    const scoreBoard = makeScoreBoard(4)
    const drawPile = drawCards(4)
    const hands: Card[][] = [[], [], [], []]

    const event = orchestratePass(2, tableState, scoreBoard, drawPile, hands)
    const result = executePassChain(event, {
      tableState,
      scoreBoard,
      drawPile,
      hands,
      direction: PlayDirection.CLOCKWISE,
    })

    // SCORING：弃牌者惩罚 +3
    expect(result.scoreBoard.players[2].penaltyScore).toBe(3)
    expect(result.scoreBoard.players[2].passCount).toBe(1)

    // CLEAR_TABLE：场上牌清空
    expect(result.tableState.tableCards).toEqual([])
    expect(result.tableState.topCard).toBeNull()
    expect(result.scoreBoard.cardsOnTable).toBe(0)

    // DRAW_ALL：4 位活跃玩家各摸 1 张，底牌耗尽
    expect(result.hands[0]).toHaveLength(1)
    expect(result.hands[1]).toHaveLength(1)
    expect(result.hands[2]).toHaveLength(1)
    expect(result.hands[3]).toHaveLength(1)
    expect(result.drawPile).toHaveLength(0)
    expect(result.scoreBoard.players.every((p) => p.handCardCount === 6)).toBe(true)

    // NEW_ROUND：弃牌者为起始、首牌标记复位、出牌序列清空
    expect(result.tableState.isFirstPlayOfRound).toBe(true)
    expect(result.tableState.playedThisRound).toEqual([])
    expect(result.newRoundStarterSeat).toBe(2)

    // DIRECTION_CONTINUE：方向不变
    expect(result.direction).toBe(PlayDirection.CLOCKWISE)

    // 全部步骤标记 DONE
    expect(result.steps.every((s) => s.status === 'DONE')).toBe(true)
    expect(result.steps.map((s) => s.step)).toEqual([
      'SCORING',
      'CLEAR_TABLE',
      'DRAW_ALL',
      'NEW_ROUND',
      'DIRECTION_CONTINUE',
    ])
  })

  it('DRAW_ALL：脱身玩家不摸牌', () => {
    const tableState = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE)],
      isFirstPlayOfRound: false,
    })
    const scoreBoard = makeScoreBoard(4, [1]) // 1 号脱身
    const drawPile = drawCards(3)
    const hands: Card[][] = [[], [], [], []]

    const event = orchestratePass(0, tableState, scoreBoard, drawPile, hands)
    const result = executePassChain(event, {
      tableState,
      scoreBoard,
      drawPile,
      hands,
      direction: PlayDirection.COUNTERCLOCKWISE,
    })

    expect(result.hands[0]).toHaveLength(1)
    expect(result.hands[1]).toHaveLength(0) // 脱身不摸
    expect(result.hands[2]).toHaveLength(1)
    expect(result.hands[3]).toHaveLength(1)
    expect(result.drawPile).toHaveLength(0)
  })

  it('DRAW_ALL：底牌不足时部分摸牌（后摸者不罚）', () => {
    const tableState = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE)],
      isFirstPlayOfRound: false,
    })
    const scoreBoard = makeScoreBoard(3)
    const drawPile = drawCards(1) // 仅 1 张
    const hands: Card[][] = [[], [], []]

    const event = orchestratePass(1, tableState, scoreBoard, drawPile, hands)
    const result = executePassChain(event, {
      tableState,
      scoreBoard,
      drawPile,
      hands,
      direction: PlayDirection.CLOCKWISE,
    })

    const drawn = result.hands.filter((h) => h.length === 1).length
    expect(drawn).toBe(1)
    expect(result.drawPile).toHaveLength(0)
  })

  it('摸牌保留玩家已有手牌（追加而非替换）', () => {
    const existing = makeCard(CardFace.THREE, Suit.DIAMOND)
    const tableState = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE)],
      isFirstPlayOfRound: false,
    })
    const scoreBoard = makeScoreBoard(2)
    const drawPile = drawCards(2)
    const hands: Card[][] = [[existing], []]

    const event = orchestratePass(0, tableState, scoreBoard, drawPile, hands)
    const result = executePassChain(event, {
      tableState,
      scoreBoard,
      drawPile,
      hands,
      direction: PlayDirection.CLOCKWISE,
    })

    expect(result.hands[0]).toEqual([existing, expect.any(Object)])
    expect(result.hands[0][0]).toBe(existing)
  })

  it('纯函数：不修改任何输入状态', () => {
    const tableState = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE), makeCard(CardFace.ACE)],
      isFirstPlayOfRound: false,
      playedThisRound: [0],
    })
    const scoreBoard = makeScoreBoard(3)
    const drawPile = drawCards(3)
    const hands: Card[][] = [[], [], []]

    const snaps = [
      JSON.stringify(tableState),
      JSON.stringify(scoreBoard),
      JSON.stringify(drawPile),
      JSON.stringify(hands),
    ]
    const event = orchestratePass(0, tableState, scoreBoard, drawPile, hands)
    executePassChain(event, {
      tableState,
      scoreBoard,
      drawPile,
      hands,
      direction: PlayDirection.CLOCKWISE,
    })
    expect(JSON.stringify(tableState)).toBe(snaps[0])
    expect(JSON.stringify(scoreBoard)).toBe(snaps[1])
    expect(JSON.stringify(drawPile)).toBe(snaps[2])
    expect(JSON.stringify(hands)).toBe(snaps[3])
  })
})
