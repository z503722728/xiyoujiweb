/**
 * EP-06-08 集成测试：出牌超时计时器
 *
 * 覆盖：启动/运行/清除/超时回调/剩余时间/重连恢复（不重置）/进度
 */
import { isDisableTurnTimerEnvSet } from '@xiyou/server/config'
import { TurnTimer } from '@xiyou/server/game/turn-timer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'


describe('EP-06-08 TurnTimer 出牌计时器', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('start 后计时器运行，超时触发 onTimeout', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(60_000, onTimeout)

    expect(timer.isRunning()).toBe(false)
    timer.start()
    expect(timer.isRunning()).toBe(true)

    vi.advanceTimersByTime(59_000)
    expect(onTimeout).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1_000)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(timer.isRunning()).toBe(false)
  })

  it('clear 清除计时器，onTimeout 不再触发', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(60_000, onTimeout)

    timer.start()
    timer.clear()

    expect(timer.isRunning()).toBe(false)
    vi.advanceTimersByTime(120_000)
    expect(onTimeout).not.toHaveBeenCalled()
  })

  it('getRemainingMs 随时间递减', () => {
    const timer = new TurnTimer(60_000, () => {})
    timer.start()

    vi.advanceTimersByTime(10_000)
    expect(timer.getRemainingMs()).toBe(50_000)

    vi.advanceTimersByTime(25_000)
    expect(timer.getRemainingMs()).toBe(25_000)
  })

  it('超时后剩余时间为 0', () => {
    const timer = new TurnTimer(60_000, () => {})
    timer.start()
    vi.advanceTimersByTime(60_000)
    expect(timer.getRemainingMs()).toBe(0)
  })

  it('getProgress 返回 0~1 的剩余占比', () => {
    const timer = new TurnTimer(60_000, () => {})
    timer.start()

    expect(timer.getProgress()).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(timer.getProgress()).toBeCloseTo(0.5, 1)
    vi.advanceTimersByTime(60_000)
    expect(timer.getProgress()).toBe(0)
  })

  it('重连恢复：计时器继续运行不重置（读取剩余时间）', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(60_000, onTimeout)
    timer.start()

    vi.advanceTimersByTime(20_000)
    const remainingBefore = timer.getRemainingMs() // 40s
    expect(remainingBefore).toBe(40_000)

    // 模拟重连：不 reset，仅读取剩余时间
    vi.advanceTimersByTime(5_000)
    expect(timer.getRemainingMs()).toBe(35_000)

    vi.advanceTimersByTime(35_000)
    expect(onTimeout).toHaveBeenCalledTimes(1)
  })

  it('start 重复调用会重置计时（出牌后交给下一位）', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(60_000, onTimeout)
    timer.start()
    vi.advanceTimersByTime(50_000)

    timer.start() // 下一位玩家回合开始，重置
    expect(timer.getRemainingMs()).toBe(60_000)

    vi.advanceTimersByTime(60_000)
    expect(onTimeout).toHaveBeenCalledTimes(1)
  })

  it('短超时（频繁掉线 30s）同样生效', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(30_000, onTimeout)
    timer.start()
    vi.advanceTimersByTime(30_000)
    expect(onTimeout).toHaveBeenCalledTimes(1)
  })

  // ===== disabled 模式（开发阶段 DISABLE_TURN_TIMER） =====

  it('disabled 模式：start 为 no-op，超时永不触发', () => {
    const onTimeout = vi.fn()
    const timer = new TurnTimer(60_000, onTimeout, { disabled: true })

    timer.start()
    expect(timer.isRunning()).toBe(false)

    vi.advanceTimersByTime(600_000)
    expect(onTimeout).not.toHaveBeenCalled()
  })

  it('disabled 模式：getRemainingMs 保持满额（无倒计时）', () => {
    const timer = new TurnTimer(60_000, () => {}, { disabled: true })
    timer.start()

    vi.advanceTimersByTime(120_000)
    expect(timer.getRemainingMs()).toBe(60_000)
    expect(timer.isRunning()).toBe(false)
  })

  it('DISABLE_TURN_TIMER 环境变量解析：1/true 开启，其余关闭', () => {
    expect(isDisableTurnTimerEnvSet({ DISABLE_TURN_TIMER: '1' })).toBe(true)
    expect(isDisableTurnTimerEnvSet({ DISABLE_TURN_TIMER: 'true' })).toBe(true)
    expect(isDisableTurnTimerEnvSet({ DISABLE_TURN_TIMER: 'TRUE' })).toBe(true)
    expect(isDisableTurnTimerEnvSet({ DISABLE_TURN_TIMER: '0' })).toBe(false)
    expect(isDisableTurnTimerEnvSet({ DISABLE_TURN_TIMER: '' })).toBe(false)
    expect(isDisableTurnTimerEnvSet({})).toBe(false)
    expect(isDisableTurnTimerEnvSet(undefined)).toBe(false)
  })

  it('NODE_ENV=development 自动关闭出牌超时（其余环境不关闭）', () => {
    expect(isDisableTurnTimerEnvSet({ NODE_ENV: 'development' })).toBe(true)
    expect(isDisableTurnTimerEnvSet({ NODE_ENV: 'production' })).toBe(false)
    expect(isDisableTurnTimerEnvSet({ NODE_ENV: 'test' })).toBe(false)
    // 显式 DISABLE_TURN_TIMER=0 优先于 NODE_ENV=development
    expect(
      isDisableTurnTimerEnvSet({ NODE_ENV: 'development', DISABLE_TURN_TIMER: '0' }),
    ).toBe(false)
  })
})
