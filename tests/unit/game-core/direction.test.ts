/**
 * EP-05 测试证据：direction 出牌方向管理
 *
 * 验证 GDD-4 §3：
 *   - getNextPlayer 按方向步进并跳过脱身玩家
 *   - reverseDirection CLOCKWISE ↔ COUNTERCLOCKWISE
 *   - 其余玩家全部脱身时回到自身（终局保护）
 */
import { getNextPlayer, reverseDirection } from '@xiyou/game-core'
import { PlayDirection } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

describe('[EP-05] getNextPlayer — 基本方向', () => {
  it('顺时针：座位 +1 循环', () => {
    expect(getNextPlayer(0, PlayDirection.CLOCKWISE, 4, [])).toBe(1)
    expect(getNextPlayer(3, PlayDirection.CLOCKWISE, 4, [])).toBe(0)
  })

  it('逆时针：座位 -1 循环', () => {
    expect(getNextPlayer(2, PlayDirection.COUNTERCLOCKWISE, 4, [])).toBe(1)
    expect(getNextPlayer(0, PlayDirection.COUNTERCLOCKWISE, 4, [])).toBe(3)
  })
})

describe('[EP-05] getNextPlayer — 跳过脱身玩家', () => {
  it('顺时针跳过连续脱身的 1、2 号', () => {
    expect(getNextPlayer(0, PlayDirection.CLOCKWISE, 4, [1, 2])).toBe(3)
  })

  it('逆时针跳过脱身的 2 号', () => {
    expect(getNextPlayer(0, PlayDirection.COUNTERCLOCKWISE, 4, [2])).toBe(3)
  })

  it('仅剩两名活跃玩家（终局）：跳到对方', () => {
    expect(getNextPlayer(0, PlayDirection.CLOCKWISE, 4, [1, 2])).toBe(3)
    expect(getNextPlayer(3, PlayDirection.COUNTERCLOCKWISE, 4, [1, 2])).toBe(0)
  })

  it('其余玩家全部脱身 → 返回自身（不出死循环）', () => {
    expect(getNextPlayer(0, PlayDirection.CLOCKWISE, 4, [1, 2, 3])).toBe(0)
    expect(getNextPlayer(2, PlayDirection.COUNTERCLOCKWISE, 3, [0, 1])).toBe(2)
  })
})

describe('[EP-05] reverseDirection — 方向翻转', () => {
  it('CLOCKWISE → COUNTERCLOCKWISE', () => {
    expect(reverseDirection(PlayDirection.CLOCKWISE)).toBe(PlayDirection.COUNTERCLOCKWISE)
  })

  it('COUNTERCLOCKWISE → CLOCKWISE', () => {
    expect(reverseDirection(PlayDirection.COUNTERCLOCKWISE)).toBe(PlayDirection.CLOCKWISE)
  })

  it('两次翻转回到原方向', () => {
    const d = PlayDirection.CLOCKWISE
    expect(reverseDirection(reverseDirection(d))).toBe(d)
  })
})
