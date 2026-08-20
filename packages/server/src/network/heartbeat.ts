/**
 * EP-06-01：心跳管理
 *
 * - 每 30s 向所有连接发送 HEARTBEAT（附带公共状态哈希 + 当前序列号）
 * - 每 60s 检查一次：lastSeenAt 超过阈值且无响应 → 判定掉线（onTimeout 回调）
 *
 * 客户端收到 HEARTBEAT 后回复 HEARTBEAT_ACK；服务端收到任意消息都刷新 lastSeenAt。
 */
import { MessageType } from '@xiyou/shared'

import type { ConnectionManager } from './connection-manager'

export interface HeartbeatOptions {
  /** 心跳发送间隔（ms） */
  intervalMs: number
  /** 心跳超时阈值（ms） */
  timeoutMs: number
}

export interface HeartbeatManagerDeps {
  connections: ConnectionManager
  options: HeartbeatOptions
  /** 掉线回调（判定掉线后由调用方执行断线处理） */
  onTimeout: (connectionId: string) => void
  /** 计算某连接所属房间的公共状态哈希（无会话返回 null） */
  stateHashFor: (connectionId: string) => string | null
}

export class HeartbeatManager {
  private sendTimer: ReturnType<typeof setInterval> | null = null
  private checkTimer: ReturnType<typeof setInterval> | null = null

  constructor(private deps: HeartbeatManagerDeps) {}

  start(): void {
    if (this.sendTimer) return
    const sendTimer = setInterval(() => this.sendHeartbeats(), this.deps.options.intervalMs)
    const checkTimer = setInterval(() => this.checkStaleConnections(), this.deps.options.timeoutMs)
    // unref：不阻止进程退出（服务端靠 ws 监听保持存活）
    sendTimer.unref?.()
    checkTimer.unref?.()
    this.sendTimer = sendTimer
    this.checkTimer = checkTimer
  }

  stop(): void {
    if (this.sendTimer) clearInterval(this.sendTimer)
    if (this.checkTimer) clearInterval(this.checkTimer)
    this.sendTimer = null
    this.checkTimer = null
  }

  /** 向所有连接发送心跳消息 */
  sendHeartbeats(): void {
    const { connections, stateHashFor } = this.deps
    // 快照连接列表，避免迭代过程中被修改
    const ids = [...connections.allIds()]
    for (const connectionId of ids) {
      const seq = connections.getOutboundSeq(connectionId)
      const hash = stateHashFor(connectionId)
      connections.send(connectionId, {
        type: MessageType.HEARTBEAT,
        targetPlayer: connectionId,
        payload: {
          publicStateHash: hash ?? 'NO_SESSION',
          sequenceNumber: seq,
        },
      })
    }
  }

  /** 检查超时未响应的连接，判定掉线 */
  checkStaleConnections(): void {
    const { connections, onTimeout, options } = this.deps
    const now = Date.now()
    const ids = [...connections.allIds()]
    for (const connectionId of ids) {
      const info = connections.get(connectionId)
      if (!info) continue
      if (now - info.lastSeenAt > options.timeoutMs) {
        onTimeout(connectionId)
      }
    }
  }
}
