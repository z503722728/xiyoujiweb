/**
 * EP-05 测试证据：starter-selection 起始玩家选择
 *
 * 验证 GDD-4 §4：
 *   - 首回合随机（rng 注入可复现）
 *   - 后续回合起始 = 弃牌者
 */
import { selectFirstStarter, selectRoundStarter } from '@xiyou/game-core'
import { describe, expect, it } from 'vitest'

describe('[EP-05] selectFirstStarter — 首回合随机', () => {
  it('注入确定性 rng：结果可复现', () => {
    expect(selectFirstStarter(4, () => 0.0)).toBe(0)
    expect(selectFirstStarter(4, () => 0.5)).toBe(2)
    expect(selectFirstStarter(4, () => 0.99)).toBe(3)
  })

  it('结果始终在 [0, playerCount) 范围内', () => {
    for (let i = 0; i < 200; i++) {
      const seat = selectFirstStarter(5, Math.random)
      expect(seat).toBeGreaterThanOrEqual(0)
      expect(seat).toBeLessThan(5)
    }
  })

  it('默认使用 Math.random', () => {
    const seat = selectFirstStarter(3)
    expect(seat).toBeGreaterThanOrEqual(0)
    expect(seat).toBeLessThan(3)
  })
})

describe('[EP-05] selectRoundStarter — 后续回合起始玩家', () => {
  it('返回弃牌者座位号', () => {
    expect(selectRoundStarter(0)).toBe(0)
    expect(selectRoundStarter(3)).toBe(3)
  })
})
