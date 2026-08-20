/**
 * EP-05 测试证据：escape-skip 脱身跳过
 *
 * 验证 GDD-4 §5：
 *   - 出牌权传递时跳过所有已脱身玩家
 *   - 终局 2 人不跳过（对方是唯一目标，自然满足）
 *   - 全部他人脱身 → 返回自身
 */
import { skipEscapedPlayers } from '@xiyou/game-core'
import { PlayDirection } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

describe('[EP-05] skipEscapedPlayers', () => {
  it('跳过单个脱身玩家', () => {
    expect(skipEscapedPlayers(0, PlayDirection.CLOCKWISE, 4, [1])).toBe(2)
  })

  it('跳过多个连续脱身玩家', () => {
    expect(skipEscapedPlayers(0, PlayDirection.CLOCKWISE, 5, [1, 2, 3])).toBe(4)
    expect(skipEscapedPlayers(4, PlayDirection.COUNTERCLOCKWISE, 5, [3, 2])).toBe(1)
  })

  it('跨边界循环跳过（3→0 顺时针越过边界）', () => {
    expect(skipEscapedPlayers(3, PlayDirection.CLOCKWISE, 4, [0])).toBe(1)
  })

  it('终局 2 人：对方未脱身，直接返回对方（不产生额外跳过）', () => {
    // 活跃 0 与 3（1、2 脱身），0 出完牌传 3
    expect(skipEscapedPlayers(0, PlayDirection.CLOCKWISE, 4, [1, 2])).toBe(3)
    expect(skipEscapedPlayers(3, PlayDirection.CLOCKWISE, 4, [1, 2])).toBe(0)
  })

  it('其余玩家全部脱身 → 返回自身', () => {
    expect(skipEscapedPlayers(1, PlayDirection.CLOCKWISE, 4, [0, 2, 3])).toBe(1)
  })

  it('无人脱身时等同普通步进', () => {
    expect(skipEscapedPlayers(1, PlayDirection.CLOCKWISE, 4, [])).toBe(2)
    expect(skipEscapedPlayers(1, PlayDirection.COUNTERCLOCKWISE, 4, [])).toBe(0)
  })
})
