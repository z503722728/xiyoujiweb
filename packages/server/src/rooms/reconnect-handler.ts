/**
 * EP-06-07：重连机制
 *
 * 方案（ADR-005 已确认）：RESTORE_STATE（全量快照恢复）
 *   - handleReconnect(connectionId, roomId, seatIndex, reconnectToken)
 *   - 校验 reconnectToken 匹配座位归属；失败返回 SEAT_MISMATCH
 *   - 成功：恢复 isOnline=true、更新 connectionId、发送全量快照 STATE_SNAPSHOT、
 *     广播 PLAYER_RECONNECTED、广播更新后的公共状态
 *   - 该玩家有出牌权且计时器运行中 → 恢复剩余时间（不重置计时器），重发 TURN_NOTIFICATION
 */
import { MessageType } from '@xiyou/shared'

import type { RoomManager } from './room-manager'
import type { ConnectionManager } from '../network/connection-manager'
import type { StateSyncEngine } from '../sync/state-sync-engine'

export type ReconnectResult =
  | { ok: true; fullSnapshotRequired: true }
  | { ok: false; error: 'ROOM_NOT_FOUND' | 'SEAT_MISMATCH' | 'SEAT_TAKEN' | 'NOT_DISCONNECTED'; message: string }

export interface ReconnectHandlerDeps {
  rooms: RoomManager
  connections: ConnectionManager
  sync: StateSyncEngine
}

export class ReconnectHandler {
  constructor(private deps: ReconnectHandlerDeps) {}

  handleReconnect(
    connectionId: string,
    roomId: string,
    seatIndex: number,
    reconnectToken: string,
  ): ReconnectResult {
    const room = this.deps.rooms.getRoom(roomId)
    if (!room) {
      return { ok: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' }
    }

    const player = room.players[seatIndex]
    if (!player) {
      return { ok: false, error: 'SEAT_MISMATCH', message: '座位号与玩家不匹配' }
    }

    // 身份校验：reconnectToken 必须匹配（ADR-005）
    const expectedToken = this.deps.rooms.getToken(roomId, seatIndex)
    if (!expectedToken || expectedToken !== reconnectToken) {
      return { ok: false, error: 'SEAT_MISMATCH', message: '重连令牌校验失败' }
    }

    if (player.isOnline && player.connectionId !== '') {
      // 座位已有活跃连接 → 拒绝顶号
      return { ok: false, error: 'SEAT_TAKEN', message: '该座位当前已有在线连接' }
    }

    // 恢复在线状态并绑定新连接
    this.deps.rooms.markOnline(roomId, seatIndex, connectionId)
    this.deps.connections.bind(connectionId, roomId, seatIndex)
    this.deps.rooms.cancelLobbyRemoval(roomId, seatIndex)

    const session = this.deps.rooms.getSession(roomId)
    if (session) {
      // 1. 全量快照恢复（GDD-5 §3.1）
      this.deps.sync.sendFullSnapshot(connectionId, session.getFullSnapshot(seatIndex))

      // 2. 该玩家当前有出牌权 → 计时器继续运行不重置，重发 TURN_NOTIFICATION
      if (session.isTurnTimerRunning(seatIndex)) {
        const remaining = session.getTurnRemainingMs(seatIndex)
        if (remaining !== null && remaining > 0) {
          const tableState = session.getTableState()
          this.deps.sync.sendTurnNotification(connectionId, {
            yourSeat: seatIndex,
            topCard: tableState.topCard,
            isFirstPlayOfRound: tableState.isFirstPlayOfRound,
            playableCardIds: session.getPlayableCards(seatIndex),
          })
        }
      }

      // 3. 公共状态更新（isOnline 变化）
      this.deps.sync.broadcastPublicState(room, session.getPublicState())
    } else {
      // 大厅重连：广播房间更新
      this.deps.sync.sendToRoom(room, {
        type: MessageType.ROOM_UPDATED,
        targetPlayer: 'BROADCAST',
        payload: { room },
      })
    }

    // 4. 广播 PLAYER_RECONNECTED
    this.deps.sync.sendToRoom(room, {
      type: MessageType.PLAYER_RECONNECTED,
      targetPlayer: 'BROADCAST',
      payload: { seatIndex, displayName: player.displayName },
    })

    return { ok: true, fullSnapshotRequired: true }
  }
}
