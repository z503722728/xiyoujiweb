/**
 * EP-06-08：出牌超时计时器
 *
 * 职责（GDD-5 §8.5 / ADR-005）：
 *   - 每次 TURN_NOTIFICATION 发送时启动 60s 计时器
 *   - 超时触发 FORCE_PASS（自动弃牌）
 *   - 主动出牌 / 弃牌时清除计时器
 *   - 重连恢复剩余时间（不重置计时器）
 *   - 局结束清除全部计时器
 *   - 频繁掉线玩家缩短至 30s（由 GameSession 决定 timeoutMs 传入）
 */
export interface TurnTimerOptions {
  /**
   * 禁用模式（开发阶段 DISABLE_TURN_TIMER=1）：
   * start() 不启动实际计时器，超时永不触发，玩家手动操作
   */
  disabled?: boolean
}

export class TurnTimer {
  private timer: ReturnType<typeof setTimeout> | null = null
  private remainingMs: number
  private deadline: number | null = null
  private readonly timeoutMs: number
  private readonly disabled: boolean

  constructor(
    timeoutMs: number,
    private readonly onTimeout: () => void,
    opts: TurnTimerOptions = {},
  ) {
    this.timeoutMs = timeoutMs
    this.remainingMs = timeoutMs
    this.disabled = opts.disabled ?? false
  }

  /** 启动计时（会先清除已有计时器）；disabled 模式下为 no-op */
  start(): void {
    if (this.disabled) return
    this.clear()
    this.remainingMs = this.timeoutMs
    this.deadline = Date.now() + this.timeoutMs
    const timer = setTimeout(() => {
      this.timer = null
      this.deadline = null
      this.remainingMs = 0
      this.onTimeout()
    }, this.timeoutMs)
    // unref：残留计时器不阻止进程退出（服务端靠 ws 监听保持存活）
    timer.unref?.()
    this.timer = timer
  }

  /** 清除计时器（主动出牌/弃牌/局结束时调用） */
  clear(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.deadline = null
  }

  /** 是否正在运行（disabled 模式恒为 false） */
  isRunning(): boolean {
    return !this.disabled && this.timer !== null
  }

  /** 剩余时间（ms）；重连恢复时使用，不重置 */
  getRemainingMs(): number {
    if (this.deadline === null) return this.remainingMs
    return Math.max(0, this.deadline - Date.now())
  }

  /** 剩余时间占比（0~1），供 UI 展示 */
  getProgress(): number {
    if (this.timeoutMs <= 0) return 0
    return Math.max(0, Math.min(1, this.getRemainingMs() / this.timeoutMs))
  }
}
