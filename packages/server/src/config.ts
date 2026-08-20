/**
 * EP-06：服务端运行配置
 *
 * 集中管理联机系统的时间参数：
 *   - 心跳：30s 发送 PING，60s 无响应判定掉线（GDD-5 §4.1）
 *   - 出牌超时：60s 自动弃牌（GDD-5 §8.5 / ADR-005）
 *   - 频繁掉线：一局内 ≥5 次 → 超时缩短至 30s（ADR-005）
 *   - 大厅座位保留：5 分钟（ADR-005 / GDD-5 §8.4）
 */
export interface ServerConfig {
  /** 服务监听端口 */
  port: number
  /** 心跳发送间隔（ms） */
  heartbeatIntervalMs: number
  /** 心跳超时阈值（ms），超过判定掉线 */
  heartbeatTimeoutMs: number
  /** 出牌超时（ms），超时自动弃牌 */
  turnTimeoutMs: number
  /** 频繁掉线玩家的出牌超时（ms） */
  frequentDisconnectTimeoutMs: number
  /** 频繁掉线判定阈值（一局内掉线次数） */
  frequentDisconnectThreshold: number
  /** 大厅阶段座位保留时长（ms），超时移除玩家 */
  lobbySeatHoldMs: number
  /**
   * 关闭出牌超时倒计时（开发阶段用）
   * 环境变量 DISABLE_TURN_TIMER=1/true 时启动，TurnTimer 变为 no-op
   */
  disableTurnTimer: boolean
}

export const DEFAULT_CONFIG: ServerConfig = {
  port: 3000,
  heartbeatIntervalMs: 30_000,
  heartbeatTimeoutMs: 60_000,
  turnTimeoutMs: 60_000,
  frequentDisconnectTimeoutMs: 30_000,
  frequentDisconnectThreshold: 5,
  lobbySeatHoldMs: 5 * 60_000,
  disableTurnTimer: false,
}

/** 环境变量开关解析：DISABLE_TURN_TIMER=1/true（大小写不敏感），或 NODE_ENV=development 自动关闭 */
export function isDisableTurnTimerEnvSet(
  env: Record<string, string | undefined> = process.env,
): boolean {
  // 显式开关优先：DISABLE_TURN_TIMER=1/true 开启，其余显式值尊重用户配置
  const raw = env.DISABLE_TURN_TIMER
  if (raw !== undefined && raw.trim() !== '') {
    const v = raw.trim().toLowerCase()
    return v === '1' || v === 'true'
  }
  // 开发模式自动跳过出牌超时（测试阶段避免 60s 倒计时压力）
  return (env.NODE_ENV ?? '').trim().toLowerCase() === 'development'
}
