/**
 * EP-06-01：WebSocket 连接管理
 *
 * 职责：
 *   - 连接建立时分配 connectionId（crypto.randomUUID）
 *   - 维护连接 → 房间/座位绑定关系
 *   - 出站消息统一入口：按连接分配递增序列号 seq 后发送
 *   - 心跳探测的 lastSeenAt 维护
 *
 * 单线程事件循环保证同房间请求串行处理（GDD-5 §8.1）。
 */
import { randomUUID } from 'node:crypto'

import { WebSocket } from 'ws'

import type { MessagePayloadMap, MessageType, Room } from '@xiyou/shared'

/** 连接信息 */
export interface ConnectionInfo {
  connectionId: string
  ws: WebSocket
  /** 已加入的房间 ID（未加入为 null） */
  roomId: string | null
  /** 房间内座位号（未加入为 null） */
  seatIndex: number | null
  /** 最近一次收到客户端消息的时间（心跳超时判定） */
  lastSeenAt: number
  /** 出站消息序列号（每条出站消息递增） */
  outboundSeq: number
}

/** 出站消息（seq 与 timestamp 由 ConnectionManager 填充） */
export type OutgoingMessage<T extends MessageType = MessageType> = {
  type: T
  targetPlayer: string
  payload: MessagePayloadMap[T]
}

/**
 * 连接管理器
 * 所有出站消息都必须经由 send()，保证 seq 递增与统一序列化。
 */
export class ConnectionManager {
  private connections = new Map<string, ConnectionInfo>()

  /** 注册新连接，返回分配好 connectionId 的连接信息 */
  register(ws: WebSocket): ConnectionInfo {
    const connectionId = randomUUID()
    const info: ConnectionInfo = {
      connectionId,
      ws,
      roomId: null,
      seatIndex: null,
      lastSeenAt: Date.now(),
      outboundSeq: 0,
    }
    this.connections.set(connectionId, info)
    return info
  }

  /** 注销连接（掉线/断开时调用），返回被移除的连接信息 */
  unregister(connectionId: string): ConnectionInfo | undefined {
    const info = this.connections.get(connectionId)
    if (info) {
      this.connections.delete(connectionId)
    }
    return info
  }

  get(connectionId: string): ConnectionInfo | undefined {
    return this.connections.get(connectionId)
  }

  get size(): number {
    return this.connections.size
  }

  /** 全部在线连接 ID（迭代时如需安全，请先快照） */
  allIds(): IterableIterator<string> {
    return this.connections.keys()
  }

  /** 绑定连接到房间座位（加入/重连成功后） */
  bind(connectionId: string, roomId: string, seatIndex: number): boolean {
    const info = this.connections.get(connectionId)
    if (!info) return false
    info.roomId = roomId
    info.seatIndex = seatIndex
    info.lastSeenAt = Date.now()
    return true
  }

  /** 解绑连接（离开房间） */
  unbind(connectionId: string): boolean {
    const info = this.connections.get(connectionId)
    if (!info) return false
    info.roomId = null
    info.seatIndex = null
    return true
  }

  /** 记录一次客户端活动（心跳/任意消息均视为存活） */
  touch(connectionId: string): void {
    const info = this.connections.get(connectionId)
    if (info) info.lastSeenAt = Date.now()
  }

  /** 当前出站序列号（心跳消息附带，供客户端比对） */
  getOutboundSeq(connectionId: string): number {
    return this.connections.get(connectionId)?.outboundSeq ?? 0
  }

  /** 发送消息到单个连接，分配递增 seq */
  send<T extends MessageType>(
    connectionId: string,
    message: OutgoingMessage<T>,
  ): boolean {
    const info = this.connections.get(connectionId)
    if (!info) return false

    info.outboundSeq += 1
    const envelope = {
      type: message.type,
      targetPlayer: message.targetPlayer,
      payload: message.payload,
      timestamp: Date.now(),
      sequenceNumber: info.outboundSeq,
    }

    try {
      if (info.ws.readyState === WebSocket.OPEN) {
        info.ws.send(JSON.stringify(envelope))
        return true
      }
    } catch {
      // 发送失败（连接已关闭等），忽略——由心跳/close 事件兜底
    }
    return false
  }

  /** 广播给房间内所有在线玩家（GDD-5 §3.4） */
  sendToRoom<T extends MessageType>(room: Room, message: OutgoingMessage<T>): void {
    for (const player of room.players) {
      if (player.isOnline && player.connectionId !== '') {
        this.send(player.connectionId, message)
      }
    }
  }

  /** 发送给房间内指定座位的在线玩家 */
  sendToSeat<T extends MessageType>(
    room: Room,
    seatIndex: number,
    message: OutgoingMessage<T>,
  ): boolean {
    const player = room.players[seatIndex]
    if (!player || !player.isOnline || player.connectionId === '') return false
    return this.send(player.connectionId, message)
  }

  /** 关闭所有连接（服务端停机） */
  closeAll(): void {
    for (const info of this.connections.values()) {
      try {
        if (info.ws.readyState === WebSocket.OPEN) {
          info.ws.close(1001, '服务器关闭')
        }
      } catch {
        // 忽略关闭异常
      }
    }
    this.connections.clear()
  }
}
