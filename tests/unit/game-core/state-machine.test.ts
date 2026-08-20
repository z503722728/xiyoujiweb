/**
 * EP-05 测试证据：state-machine 回合状态机
 *
 * 验证 GDD-4 §2 状态流转规则：
 *   - 7 状态全部合法转换
 *   - 非法转换返回错误标记（保留原阶段）
 */
import { transitionPhase } from '@xiyou/game-core'
import { GamePhase, TransitionTrigger } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

describe('[EP-05] transitionPhase — 合法转换', () => {
  it('WAITING + ALL_READY → DEALING', () => {
    expect(transitionPhase(GamePhase.WAITING, TransitionTrigger.ALL_READY)).toBe(GamePhase.DEALING)
  })

  it('DEALING + DEAL_COMPLETE → ROUND_START', () => {
    expect(transitionPhase(GamePhase.DEALING, TransitionTrigger.DEAL_COMPLETE)).toBe(GamePhase.ROUND_START)
  })

  it('ROUND_START + FIRST_PLAY_MADE → PLAYING', () => {
    expect(transitionPhase(GamePhase.ROUND_START, TransitionTrigger.FIRST_PLAY_MADE)).toBe(GamePhase.PLAYING)
  })

  it('PLAYING + PASS → PASS_RESOLVING', () => {
    expect(transitionPhase(GamePhase.PLAYING, TransitionTrigger.PASS)).toBe(GamePhase.PASS_RESOLVING)
  })

  it('PASS_RESOLVING + PASS_RESOLVED → ROUND_START（活跃>2人）', () => {
    expect(
      transitionPhase(GamePhase.PASS_RESOLVING, TransitionTrigger.PASS_RESOLVED, 3),
    ).toBe(GamePhase.ROUND_START)
  })

  it('PASS_RESOLVING + PASS_RESOLVED → ENDGAME（活跃≤2人）', () => {
    expect(
      transitionPhase(GamePhase.PASS_RESOLVING, TransitionTrigger.PASS_RESOLVED, 2),
    ).toBe(GamePhase.ENDGAME)
  })

  it('PLAYING + ESCAPE_TRIGGERED → ENDGAME（剩2人）', () => {
    expect(
      transitionPhase(GamePhase.PLAYING, TransitionTrigger.ESCAPE_TRIGGERED, 2),
    ).toBe(GamePhase.ENDGAME)
  })

  it('PLAYING + ESCAPE_TRIGGERED 未触终局 → 保持 PLAYING（非错误）', () => {
    expect(
      transitionPhase(GamePhase.PLAYING, TransitionTrigger.ESCAPE_TRIGGERED, 3),
    ).toBe(GamePhase.PLAYING)
  })

  it('ENDGAME + ENDGAME_PASS → GAME_OVER', () => {
    expect(transitionPhase(GamePhase.ENDGAME, TransitionTrigger.ENDGAME_PASS)).toBe(GamePhase.GAME_OVER)
  })

  it('ENDGAME + ENDGAME_ESCAPE → GAME_OVER', () => {
    expect(transitionPhase(GamePhase.ENDGAME, TransitionTrigger.ENDGAME_ESCAPE)).toBe(GamePhase.GAME_OVER)
  })

  it('GAME_OVER + ALL_READY → WAITING（再来一局）', () => {
    expect(transitionPhase(GamePhase.GAME_OVER, TransitionTrigger.ALL_READY)).toBe(GamePhase.WAITING)
  })
})

describe('[EP-05] transitionPhase — 非法转换', () => {
  const cases: [GamePhase, TransitionTrigger][] = [
    [GamePhase.WAITING, TransitionTrigger.DEAL_COMPLETE],
    [GamePhase.WAITING, TransitionTrigger.PASS],
    [GamePhase.DEALING, TransitionTrigger.ALL_READY],
    [GamePhase.DEALING, TransitionTrigger.FIRST_PLAY_MADE],
    [GamePhase.ROUND_START, TransitionTrigger.PASS],
    [GamePhase.PLAYING, TransitionTrigger.DEAL_COMPLETE],
    [GamePhase.PLAYING, TransitionTrigger.ALL_READY],
    [GamePhase.PASS_RESOLVING, TransitionTrigger.PASS],
    [GamePhase.ENDGAME, TransitionTrigger.PASS],
    [GamePhase.ENDGAME, TransitionTrigger.DEAL_COMPLETE],
    [GamePhase.GAME_OVER, TransitionTrigger.PASS],
    [GamePhase.GAME_OVER, TransitionTrigger.DEAL_COMPLETE],
  ]

  for (const [phase, trigger] of cases) {
    it(`${phase} + ${trigger} → 错误标记且保留原阶段`, () => {
      const result = transitionPhase(phase, trigger)
      expect(result).toEqual({ error: true, phase })
    })
  }

  it('错误结果不等于任何合法阶段（判别联合）', () => {
    const result = transitionPhase(GamePhase.WAITING, TransitionTrigger.PASS)
    expect(typeof result).toBe('object')
    expect((result as { error: boolean }).error).toBe(true)
  })
})
