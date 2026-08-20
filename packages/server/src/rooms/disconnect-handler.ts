/**
 * EP-06-06：掉线处理
 *
 * 方案（ADR-005 已确认）：WAIT_RECONNECT + 超时 FORCE_PASS
 *   - handleDisconnect(connectionId)：标记 isOnline=false，广播 PLAYER_DISCONNECTED
 *   - 他人回合掉线：游戏继续等待重连
 *   - 自己回合掉线：出牌计时器继续运行，超时 FORCE_PASS（由 GameSession 处理）
 *   - 大厅掉线：座位保留 5 分钟，超时移除
 *   - 房主大厅掉线：权限转移给最早加入的在线玩家（GDD-5 §8.4）
 *   - 频繁掉线检测：一局内 ≥5 次 → 下次出牌超时缩短至 30s
 */
import { MessageType, RoomState } from '@xiyou/shared'

import type { RoomManager } from './room-manager'
import type { ConnectionManager } from '../network/connection-manager'
import type { StateSyncEngine } from '../sync/state-sync-engine'
import type { Room } from '@xiyou/shared'


export interface DisconnectHandlerDeps {
  rooms: RoomManager
  connections: ConnectionManager
  sync: StateSyncEngine
  config: {
    lobbySeatHoldMs: number
    frequentDisconnectThreshold: number
  }
}

export class DisconnectHandler {
  constructor(private deps: DisconnectHandlerDeps) {}

  /**
   * 处理连接断开（close / error / 心跳超时统一入口）。
   * 幂等：同一连接重复触发时直接返回。
   */
  handleDisconnect(connectionId: string): void {
    const info = this.deps.connections.get(connectionId)
    if (!info) return // 已处理（close/error 双触发）

    const roomId = info.roomId
    const seatIndex = info.seatIndex
    this.deps.connections.unregister(connectionId)

    // 从未加入房间：直接结束
    if (roomId === null || seatIndex === null) return

    const room = this.deps.rooms.getRoom(roomId)
    if (!room) return

    // 标记离线（若该座位已被重连连接接管则忽略）
    const marked = this.deps.rooms.markOffline(roomId, seatIndex, connectionId)
    if (!marked) return

    const player = room.players[seatIndex]
    if (!player) return

    // 游戏中：记录频繁掉线计数（影响超时缩短）
    const session = this.deps.rooms.getSession(roomId)
    if (session) {
      session.notifyDisconnect(seatIndex)
    }

    // 广播 PLAYER_DISCONNECTED
    this.deps.sync.sendToRoom(room, {
      type: MessageType.PLAYER_DISCONNECTED,
      targetPlayer: 'BROADCAST',
      payload: { seatIndex, displayName: player.displayName },
    })

    if (room.roomState === RoomState.WAITING) {
      // —— 大厅阶段 ——
      // 房主掉线 → 权限转移给最早加入的在线玩家
      if (room.hostSeat === seatIndex) {
        this.transferHost(room)
      }
      // 座位保留 5 分钟，超时移除
      this.deps.rooms.scheduleLobbyRemoval(roomId, seatIndex, (removedRoomId, removedSeat) => {
        const r = this.deps.rooms.getRoom(removedRoomId)
        const removed = r?.players[removedSeat]
        if (r && removed) {
          this.deps.sync.sendToRoom(r, {
            type: MessageType.PLAYER_DISCONNECTED,
            targetPlayer: 'BROADCAST',
            payload: { seatIndex: removedSeat, displayName: removed.displayName },
          })
        }
        if (r) {
          this.deps.sync.sendToRoom(r, {
            type: MessageType.ROOM_UPDATED,
            targetPlayer: 'BROADCAST',
            payload: { room: r },
          })
        }
      })
      // 广播 ROOM_UPDATED（在线状态变化）
      this.deps.sync.sendToRoom(room, {
        type: MessageType.ROOM_UPDATED,
        targetPlayer: 'BROADCAST',
        payload: { room },
      })
    } else if (session) {
      // —— 游戏中：公共状态更新（isOnline=false 反映到 PublicPlayerInfo）——
      this.deps.sync.broadcastPublicState(room, session.getPublicState())
    }
  }

  /** 房主权限转移：最早加入的在线玩家成为新房主 */
  private transferHost(room: Room): void {
    // 按 seatIndex 升序（加入顺序）找第一个在线玩家
    const nextHost = [...room.players]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .find((p) => p.isOnline)
    if (!nextHost) return // 无人在线，房间将在 5 分钟后关闭

    room.players.forEach((p) => (p.isHost = false))
    nextHost.isHost = true
    nextHost.isReady = true
    room.hostSeat = nextHost.seatIndex
  }
}
