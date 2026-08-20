/**
 * EP-06-01：消息分发器
 *
 * 统一入口：connection.on('message') → 解析（JSON + Zod 校验）→ 按 MessageType 路由
 * 单线程事件循环保证同房间请求串行处理（GDD-5 §8.1）：
 *   - 第一个请求处理完成后，后续请求重新校验回合归属，失败返回 NOT_YOUR_TURN
 *
 * 处理原则：
 *   - 房间动作类消息要求连接已绑定房间座位（否则 NOT_IN_ROOM）
 *   - 动作失败统一回发 ERROR（含错误码）
 *   - 成功动作的状态广播由 GameSession 内部的同步引擎完成
 */
import { MessageType } from '@xiyou/shared'


import { parseIncomingMessage } from './message-parser'

import type { ConnectionManager } from './connection-manager'
import type { ReconnectHandler } from '../rooms/reconnect-handler'
import type { RoomManager } from '../rooms/room-manager'
import type {
  ActionPassPayload,
  ActionPlayPayload,
  ActionWildTransformPayload,
  CreateRoomPayload,
  HeartbeatAckPayload,
  JoinRoomPayload,
  LeaveRoomPayload,
  PlayerReadyPayload,
  ReconnectPayload,
  RequestSnapshotPayload,
  Room,
  StartGamePayload,
} from '@xiyou/shared'

export interface MessageDispatcherDeps {
  connections: ConnectionManager
  rooms: RoomManager
  reconnect: ReconnectHandler
}

export class MessageDispatcher {
  constructor(private deps: MessageDispatcherDeps) {}

  /** 统一消息入口（ws 'message' 事件回调） */
  handle(connectionId: string, raw: string): void {
    const parsed = parseIncomingMessage(raw)
    if (!parsed.ok) {
      console.warn(`[dispatcher] 拒绝消息: ${parsed.code} — ${parsed.error}`)
      this.sendError(connectionId, parsed.code, parsed.error)
      return
    }
    this.route(connectionId, parsed.message)
  }

  // ===== 路由 =====

  private route(
    connectionId: string,
    message: { type: MessageType; payload: unknown },
  ): void {
    const { type, payload } = message
    switch (type) {
      case MessageType.CREATE_ROOM:
        this.onCreateRoom(connectionId, payload as CreateRoomPayload)
        return
      case MessageType.JOIN_ROOM:
        this.onJoinRoom(connectionId, payload as JoinRoomPayload)
        return
      case MessageType.LEAVE_ROOM:
        this.onLeaveRoom(connectionId, payload as LeaveRoomPayload)
        return
      case MessageType.START_GAME:
        this.onStartGame(connectionId, payload as StartGamePayload)
        return
      case MessageType.RECONNECT:
        this.onReconnect(connectionId, payload as ReconnectPayload)
        return
      case MessageType.REQUEST_SNAPSHOT:
        this.onRequestSnapshot(connectionId, payload as RequestSnapshotPayload)
        return
      case MessageType.PLAYER_READY:
        this.onPlayerReady(connectionId, payload as PlayerReadyPayload)
        return
      case MessageType.ACTION_PLAY:
        this.onActionPlay(connectionId, payload as ActionPlayPayload)
        return
      case MessageType.ACTION_PASS:
        this.onActionPass(connectionId, payload as ActionPassPayload)
        return
      case MessageType.ACTION_WILD_TRANSFORM:
        this.onActionWildTransform(connectionId, payload as ActionWildTransformPayload)
        return
      case MessageType.HEARTBEAT:
      case MessageType.HEARTBEAT_ACK:
        // 任意消息均刷新存活时间；心跳本身由服务端主动发送
        this.deps.connections.touch(connectionId)
        if (type === MessageType.HEARTBEAT_ACK) {
          void (payload as HeartbeatAckPayload)
        }
        return
      default:
        this.sendError(connectionId, 'UNSUPPORTED_MESSAGE_TYPE', `服务端不支持该消息类型: ${type}`)
    }
  }

  // ===== 房间命令 =====

  private onCreateRoom(connectionId: string, payload: CreateRoomPayload): void {
    const room = this.deps.rooms.createRoom(payload.hostName, payload.maxPlayers ?? 8, connectionId)
    this.deps.connections.bind(connectionId, room.roomId, 0)
    const token = this.deps.rooms.getToken(room.roomId, 0)
    this.deps.connections.send(connectionId, {
      type: MessageType.ROOM_CREATED,
      targetPlayer: connectionId,
      payload: {
        room,
        yourSeat: 0,
        reconnectToken: token ?? '',
      },
    })
  }

  private onJoinRoom(connectionId: string, payload: JoinRoomPayload): void {
    const result = this.deps.rooms.joinRoom(payload.inviteCode, payload.playerName, connectionId)
    if (!result.success || !result.room || result.seatIndex === undefined) {
      this.sendError(connectionId, result.error ?? 'JOIN_FAILED', result.message ?? '加入房间失败')
      return
    }
    const room = result.room
    const seatIndex = result.seatIndex
    this.deps.connections.bind(connectionId, room.roomId, seatIndex)
    const token = this.deps.rooms.getToken(room.roomId, seatIndex)
    this.deps.connections.send(connectionId, {
      type: MessageType.ROOM_JOINED,
      targetPlayer: connectionId,
      payload: {
        room,
        seatIndex,
        reconnectToken: token ?? '',
      },
    })
    // 广播房间状态更新给全员
    this.deps.connections.sendToRoom(room, {
      type: MessageType.ROOM_UPDATED,
      targetPlayer: 'BROADCAST',
      payload: { room },
    })
  }

  private onPlayerReady(connectionId: string, payload: PlayerReadyPayload): void {
    const bound = this.requireSeat(connectionId)
    if (!bound) return
    const result = this.deps.rooms.setReady(bound.room.roomId, bound.seatIndex, payload.isReady)
    if (!result.ok || !result.room) {
      this.sendError(connectionId, result.error ?? 'READY_FAILED', result.message ?? '设置准备失败')
      return
    }
    const room = result.room
    // 广播 PLAYER_READY + ROOM_UPDATED
    this.deps.connections.sendToRoom(room, {
      type: MessageType.PLAYER_READY,
      targetPlayer: 'BROADCAST',
      payload: { seatIndex: bound.seatIndex, isReady: payload.isReady },
    })
    this.deps.connections.sendToRoom(room, {
      type: MessageType.ROOM_UPDATED,
      targetPlayer: 'BROADCAST',
      payload: { room },
    })
  }

  private onStartGame(connectionId: string, payload: StartGamePayload): void {
    const result = this.deps.rooms.startGame(payload.roomId, connectionId)
    if (!result.success || !result.gameId) {
      this.sendError(connectionId, result.error ?? 'START_FAILED', result.message ?? '开始游戏失败')
      return
    }
    const session = this.deps.rooms.getSession(payload.roomId)
    if (!session) {
      this.sendError(connectionId, 'SESSION_NOT_FOUND', '游戏会话创建失败')
      return
    }
    try {
      // 发牌 + 初始状态同步（GAME_STARTING → 快照 → STATE_PUBLIC → TURN_NOTIFICATION）
      session.initGame()
    } catch (err) {
      console.error('[dispatcher] initGame 失败:', err)
      this.sendError(connectionId, 'INIT_GAME_FAILED', '游戏初始化失败')
    }
  }

  private onLeaveRoom(connectionId: string, payload: LeaveRoomPayload): void {
    const bound = this.requireSeat(connectionId)
    if (!bound) return
    const result = this.deps.rooms.leaveRoom(payload.roomId, bound.seatIndex)
    if (!result.ok) {
      this.sendError(connectionId, result.error ?? 'LEAVE_FAILED', result.message ?? '离开房间失败')
      return
    }
    this.deps.connections.unbind(connectionId)
    if (result.roomClosed || !result.room) {
      // 房间已关闭
      this.deps.connections.send(connectionId, {
        type: MessageType.ROOM_CLOSED,
        targetPlayer: connectionId,
        payload: { roomId: payload.roomId, reason: '房间已关闭' },
      })
      return
    }
    this.deps.connections.sendToRoom(result.room, {
      type: MessageType.ROOM_UPDATED,
      targetPlayer: 'BROADCAST',
      payload: { room: result.room },
    })
  }

  private onReconnect(connectionId: string, payload: ReconnectPayload): void {
    const result = this.deps.reconnect.handleReconnect(
      connectionId,
      payload.roomId,
      payload.seatIndex,
      payload.reconnectToken,
    )
    if (!result.ok) {
      this.sendError(connectionId, result.error, result.message)
      return
    }
    // 成功：快照与广播已由 ReconnectHandler 完成
  }

  private onRequestSnapshot(connectionId: string, payload: RequestSnapshotPayload): void {
    const conn = this.deps.connections.get(connectionId)
    if (!conn || conn.seatIndex === null) {
      this.sendError(connectionId, 'NOT_IN_ROOM', '尚未加入房间')
      return
    }
    const session = this.deps.rooms.getSession(payload.roomId)
    if (!session) {
      this.sendError(connectionId, 'NO_SESSION', '当前房间没有进行中的游戏')
      return
    }
    this.deps.connections.send(connectionId, {
      type: MessageType.STATE_SNAPSHOT,
      targetPlayer: connectionId,
      payload: session.getFullSnapshot(conn.seatIndex),
    })
  }

  // ===== 游戏动作 =====

  private onActionPlay(connectionId: string, payload: ActionPlayPayload): void {
    const bound = this.requireSeat(connectionId)
    if (!bound) return
    const session = this.requireSession(bound.room.roomId, connectionId)
    if (!session) return

    const result = session.handlePlayAction(bound.seatIndex, payload.cardIds, payload.wildTransforms)
    if (!result.ok) {
      this.sendError(connectionId, result.errorCode ?? 'ACTION_REJECTED', result.message ?? '出牌被拒绝')
    }
  }

  private onActionPass(connectionId: string, _payload: ActionPassPayload): void {
    const bound = this.requireSeat(connectionId)
    if (!bound) return
    const session = this.requireSession(bound.room.roomId, connectionId)
    if (!session) return

    const result = session.handlePassAction(bound.seatIndex)
    if (!result.ok) {
      this.sendError(connectionId, result.errorCode ?? 'ACTION_REJECTED', result.message ?? '弃牌被拒绝')
    }
  }

  private onActionWildTransform(connectionId: string, payload: ActionWildTransformPayload): void {
    const bound = this.requireSeat(connectionId)
    if (!bound) return
    const session = this.requireSession(bound.room.roomId, connectionId)
    if (!session) return

    // 万能牌化身预声明校验（权威校验仍在 ACTION_PLAY 中执行）
    const cardId = payload.transform.wildCard.cardId
    const card = session.getHandCard(bound.seatIndex, cardId)
    if (!card || !card.isWild) {
      this.sendError(connectionId, 'INVALID_WILD_TRANSFORM', '万能牌不在手牌中')
      return
    }
  }

  // ===== 辅助 =====

  /** 校验连接已绑定座位，否则回发 NOT_IN_ROOM */
  private requireSeat(
    connectionId: string,
  ): { room: Room; seatIndex: number } | null {
    const conn = this.deps.connections.get(connectionId)
    if (!conn || conn.roomId === null || conn.seatIndex === null) {
      this.sendError(connectionId, 'NOT_IN_ROOM', '尚未加入房间')
      return null
    }
    const room = this.deps.rooms.getRoom(conn.roomId)
    if (!room) {
      this.sendError(connectionId, 'ROOM_NOT_FOUND', '房间不存在')
      return null
    }
    return { room, seatIndex: conn.seatIndex }
  }

  private requireSession(roomId: string, connectionId: string): ReturnType<RoomManager['getSession']> | null {
    const session = this.deps.rooms.getSession(roomId)
    if (!session) {
      this.sendError(connectionId, 'NO_SESSION', '当前房间没有进行中的游戏')
      return null
    }
    return session
  }

  private sendError(
    connectionId: string,
    code: string,
    message: string,
    relatedSequenceNumber?: number,
  ): void {
    this.deps.connections.send(connectionId, {
      type: MessageType.ERROR,
      targetPlayer: connectionId,
      payload: { code, message, relatedSequenceNumber },
    })
  }
}
