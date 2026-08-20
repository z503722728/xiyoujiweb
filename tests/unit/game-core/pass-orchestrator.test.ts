/**
 * EP-04 测试证据：pass-orchestrator 弃牌5步编排
 *
 * 验证 GDD-3 §8.4 弃牌处理流程事件链：
 *   1. SCORING     弃牌者 penalty += tableCards 数量
 *   2. CLEAR_TABLE 清空场上牌
 *   3. DRAW_ALL    活跃玩家各摸1张（脱身不摸，底牌不足部分摸）
 *   4. NEW_ROUND   弃牌者为新回合起始
 *   5. DIRECTION_CONTINUE 方向不变
 */
import { orchestratePass } from '@xiyou/game-core'
import { CardFace, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard, makeScoreBoard, makeTableState } from './test-helpers'

describe('[EP-04] orchestratePass — 5步事件链构建', () => {
  it('按固定顺序生成 5 个步骤，全部 PENDING', () => {
    const table = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE), makeCard(CardFace.ACE)],
      topCard: makeCard(CardFace.KING, Suit.SPADE),
      isFirstPlayOfRound: false,
    })
    const event = orchestratePass(
      1,
      table,
      makeScoreBoard(4),
      [makeCard(CardFace.FIVE, Suit.SPADE)],
      [[], [], [], []],
    )
    expect(event.type).toBe('PASS_CHAIN')
    expect(event.passingPlayer).toBe(1)
    expect(event.steps.map((s) => s.step)).toEqual([
      'SCORING',
      'CLEAR_TABLE',
      'DRAW_ALL',
      'NEW_ROUND',
      'DIRECTION_CONTINUE',
    ])
    expect(event.steps.every((s) => s.status === 'PENDING')).toBe(true)
  })

  it('SCORING：惩罚 = 场上牌数', () => {
    const table = makeTableState({
      tableCards: [
        makeCard(CardFace.KING, Suit.SPADE),
        makeCard(CardFace.QUEEN, Suit.HEART),
        makeCard(CardFace.ACE),
      ],
      isFirstPlayOfRound: false,
    })
    const event = orchestratePass(2, table, makeScoreBoard(4), [], [[], [], [], []])
    expect(event.penaltyScore).toBe(3)
    const scoring = event.steps[0]
    expect(scoring.step).toBe('SCORING')
    expect((scoring.data as { penaltyScore: number }).penaltyScore).toBe(3)
  })

  it('CLEAR_TABLE：记录清除的牌数', () => {
    const table = makeTableState({
      tableCards: [makeCard(CardFace.KING), makeCard(CardFace.ACE)],
      isFirstPlayOfRound: false,
    })
    const event = orchestratePass(0, table, makeScoreBoard(3), [], [[], [], []])
    const clear = event.steps[1]
    expect(clear.step).toBe('CLEAR_TABLE')
    expect((clear.data as { cardsCleared: number }).cardsCleared).toBe(2)
  })

  it('DRAW_ALL：仅活跃玩家摸牌，脱身玩家不摸', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const scoreBoard = makeScoreBoard(4, [3]) // 3 号脱身
    const drawPile = [
      makeCard(CardFace.FIVE, Suit.SPADE),
      makeCard(CardFace.SIX, Suit.HEART),
      makeCard(CardFace.SEVEN, Suit.CLUB),
    ]
    const event = orchestratePass(1, table, scoreBoard, drawPile, [[], [], [], []])
    const draw = event.steps[2]
    expect(draw.step).toBe('DRAW_ALL')
    const draws = (draw.data as { draws: { seat: number; cardId: string | null }[] }).draws
    expect(draws.map((d) => d.seat)).toEqual([0, 1, 2])
    expect(draws.every((d) => d.cardId !== null)).toBe(true)
  })

  it('DRAW_ALL：底牌不足时部分摸（后摸者无牌）', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const drawPile = [makeCard(CardFace.FIVE, Suit.SPADE)] // 仅 1 张
    const event = orchestratePass(
      0,
      table,
      makeScoreBoard(3),
      drawPile,
      [[], [], []],
    )
    const draws = (event.steps[2].data as { draws: { seat: number; cardId: string | null }[] }).draws
    expect(draws).toHaveLength(3)
    expect(draws[0].cardId).not.toBeNull()
    expect(draws[1].cardId).toBeNull()
    expect(draws[2].cardId).toBeNull()
  })

  it('NEW_ROUND：弃牌者为起始玩家，isFirstPlayOfRound = true', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const event = orchestratePass(2, table, makeScoreBoard(4), [], [[], [], [], []])
    const newRound = event.steps[3]
    expect(newRound.step).toBe('NEW_ROUND')
    const data = newRound.data as { starterSeat: number; isFirstPlayOfRound: boolean }
    expect(data.starterSeat).toBe(2)
    expect(data.isFirstPlayOfRound).toBe(true)
  })

  it('DIRECTION_CONTINUE：方向保持不变', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const event = orchestratePass(0, table, makeScoreBoard(4), [], [[], [], [], []])
    const dir = event.steps[4]
    expect(dir.step).toBe('DIRECTION_CONTINUE')
    expect((dir.data as { direction: string }).direction).toBe('UNCHANGED')
  })

  it('纯函数：不修改输入状态', () => {
    const table = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE)],
      isFirstPlayOfRound: false,
    })
    const scoreBoard = makeScoreBoard(3)
    const tableSnap = JSON.stringify(table)
    const scoreSnap = JSON.stringify(scoreBoard)
    orchestratePass(0, table, scoreBoard, [], [[], [], []])
    expect(JSON.stringify(table)).toBe(tableSnap)
    expect(JSON.stringify(scoreBoard)).toBe(scoreSnap)
  })
})
