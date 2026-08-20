/**
 * EP-04 测试证据：skill-effects 技能牌效果执行
 *
 * 验证 GDD-3 §6：
 *   - A（ACE）→ SKIP：跳过下一位（按方向、跳过脱身玩家），方向不变
 *   - 2（TWO）→ REVERSE：方向翻转，出牌权传给上一位实际出牌者
 *   - 万能牌化身 A/2 同样触发（isSkillTransformed）
 *   - 技能牌不改变 topCard，不修改输入状态（纯函数）
 */
import { executeSkillEffect } from '@xiyou/game-core'
import {
  CardFace,
  CardType,
  PlayDirection,
  SkillEffect,
  Suit,
} from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import {
  makeCard,
  makeTableState,
  makeWildCard,
} from './test-helpers'

import type { TransformedCard } from '@xiyou/shared'

/** 构造万能牌化身后的牌（化身面值 + 花色） */
function makeTransformedSkill(face: CardFace.ACE | CardFace.TWO): TransformedCard {
  const wild = makeWildCard()
  return {
    ...wild,
    type: CardType.SKILL,
    face,
    suit: Suit.NONE,
    sortRank: 0,
    originalCard: wild,
    transform: {
      wildCard: wild,
      transformToType: CardType.SKILL,
      transformToFace: face,
      transformToSuit: Suit.NONE,
    },
    isSkillTransformed: true,
  }
}

describe('[EP-04] executeSkillEffect — A 牌（筋斗云·跳过）', () => {
  it('A → SKIP：出牌权传给同方向下一位，方向与 topCard 不变', () => {
    const topCard = makeCard(CardFace.KING, Suit.SPADE)
    const table = makeTableState({
      topCard,
      isFirstPlayOfRound: false,
      playedThisRound: [0, 1],
    })
    const result = executeSkillEffect(makeCard(CardFace.ACE), {
      playerSeat: 1,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 4,
      escapedSeats: [],
    })
    expect(result.skillEffect).toBe(SkillEffect.SKIP)
    expect(result.nextPlayerSeat).toBe(2)
    expect(result.newDirection).toBe(PlayDirection.CLOCKWISE)
    expect(result.newTopCard).toBe(topCard)
  })

  it('A 逆时针：传给上一位座位', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const result = executeSkillEffect(makeCard(CardFace.ACE), {
      playerSeat: 1,
      tableState: table,
      direction: PlayDirection.COUNTERCLOCKWISE,
      playerCount: 4,
      escapedSeats: [],
    })
    expect(result.skillEffect).toBe(SkillEffect.SKIP)
    expect(result.nextPlayerSeat).toBe(0)
  })

  it('A 跳过已脱身玩家', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    const result = executeSkillEffect(makeCard(CardFace.ACE), {
      playerSeat: 0,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 4,
      escapedSeats: [1, 2], // 仅 0、3 活跃
    })
    expect(result.nextPlayerSeat).toBe(3)
  })

  it('纯函数：不修改 tableState', () => {
    const table = makeTableState({
      tableCards: [makeCard(CardFace.KING, Suit.SPADE)],
      isFirstPlayOfRound: false,
      playedThisRound: [0],
    })
    const snapshot = JSON.stringify(table)
    executeSkillEffect(makeCard(CardFace.ACE), {
      playerSeat: 0,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 3,
      escapedSeats: [],
    })
    expect(JSON.stringify(table)).toBe(snapshot)
  })
})

describe('[EP-04] executeSkillEffect — 2 牌（乾坤袋·翻转）', () => {
  it('2 → REVERSE：方向翻转，传给上一位实际出牌者', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      playedThisRound: [3, 1, 2], // 当前玩家2，上一位出牌者是1
    })
    const result = executeSkillEffect(makeCard(CardFace.TWO), {
      playerSeat: 2,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 4,
      escapedSeats: [],
    })
    expect(result.skillEffect).toBe(SkillEffect.REVERSE)
    expect(result.newDirection).toBe(PlayDirection.COUNTERCLOCKWISE)
    expect(result.nextPlayerSeat).toBe(1)
  })

  it('2 翻转后再翻回：COUNTERCLOCKWISE → CLOCKWISE', () => {
    const table = makeTableState({
      isFirstPlayOfRound: false,
      playedThisRound: [0, 1],
    })
    const result = executeSkillEffect(makeCard(CardFace.TWO), {
      playerSeat: 1,
      tableState: table,
      direction: PlayDirection.COUNTERCLOCKWISE,
      playerCount: 2,
      escapedSeats: [],
    })
    expect(result.newDirection).toBe(PlayDirection.CLOCKWISE)
  })

  it('2 在回合首牌打出（无上一位出牌者）→ 按 8.5：翻转方向后第一个活跃玩家', () => {
    // 座位 0..3，当前 1 首出 2，翻转为 COUNTERCLOCKWISE → 下一活跃 = 0
    const table = makeTableState({
      isFirstPlayOfRound: true,
      playedThisRound: [1],
    })
    const result = executeSkillEffect(makeCard(CardFace.TWO), {
      playerSeat: 1,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 4,
      escapedSeats: [0],
    })
    // 0 已脱身 → COUNTERCLOCKWISE 方向的下一活跃是 3
    expect(result.nextPlayerSeat).toBe(3)
    expect(result.newDirection).toBe(PlayDirection.COUNTERCLOCKWISE)
  })

  it('上一位玩家弃牌时追溯到更上一位实际出牌者', () => {
    // playedThisRound 只记录实际出牌者：[0, 1]，当前玩家 3（2 已弃牌不在序列）
    const table = makeTableState({
      isFirstPlayOfRound: false,
      playedThisRound: [0, 1, 3],
    })
    const result = executeSkillEffect(makeCard(CardFace.TWO), {
      playerSeat: 3,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 4,
      escapedSeats: [],
    })
    // 3 的上一位实际出牌者是 1
    expect(result.nextPlayerSeat).toBe(1)
  })
})

describe('[EP-04] executeSkillEffect — 万能牌化身技能牌（7.2）', () => {
  it('万能牌化身 A → 同样触发 SKIP', () => {
    const transformed = makeTransformedSkill(CardFace.ACE)
    const table = makeTableState({ isFirstPlayOfRound: false })
    const result = executeSkillEffect(transformed, {
      playerSeat: 0,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 3,
      escapedSeats: [],
    })
    expect(result.skillEffect).toBe(SkillEffect.SKIP)
    expect(result.nextPlayerSeat).toBe(1)
  })

  it('万能牌化身 2 → 同样触发 REVERSE', () => {
    const transformed = makeTransformedSkill(CardFace.TWO)
    const table = makeTableState({
      isFirstPlayOfRound: false,
      playedThisRound: [2, 1],
    })
    const result = executeSkillEffect(transformed, {
      playerSeat: 1,
      tableState: table,
      direction: PlayDirection.CLOCKWISE,
      playerCount: 3,
      escapedSeats: [],
    })
    expect(result.skillEffect).toBe(SkillEffect.REVERSE)
    expect(result.newDirection).toBe(PlayDirection.COUNTERCLOCKWISE)
    expect(result.nextPlayerSeat).toBe(2)
  })
})

describe('[EP-04] executeSkillEffect — 非技能牌', () => {
  it('常规牌传入 → 抛出错误（调用方编程错误）', () => {
    const table = makeTableState({ isFirstPlayOfRound: false })
    expect(() =>
      executeSkillEffect(makeCard(CardFace.KING, Suit.SPADE), {
        playerSeat: 0,
        tableState: table,
        direction: PlayDirection.CLOCKWISE,
        playerCount: 3,
        escapedSeats: [],
      }),
    ).toThrow()
  })
})
