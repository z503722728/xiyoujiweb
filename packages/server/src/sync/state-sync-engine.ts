/**
 * EP-06-04：状态同步引擎
 *
 * 职责（GDD-5 §3 / §7.2）：
 *   - broadcastPublicState —— 公共状态广播全员（含脱身玩家），增量 diff 仅传变更字段
 *   - syncPrivateState     —— 手牌私有同步，仅发给对应玩家（脱身玩家不接收他人手牌）
 *   - sendFullSnapshot     —— 全量快照（重连 / REQUEST_SNAPSHOT 用）
 *   - syncDirectionChange  —— 方向变更消息先于出牌权消息发送（共享序列号空间）
 *   - computeStateHash     —— 公共状态哈希（心跳附带，客户端比对）
 *
 * 消息序列号由 ConnectionManager 统一分配，保证客户端按序处理。
 */
import { createHash } from 'node:crypto'

import { MessageType, PlayDirection } from '@xiyou/shared'

import type { ConnectionManager, OutgoingMessage } from '../network/connection-manager'
import type {
  Card,
  GameStateSnapshot,
  PrivateGameState,
  PublicGameState,
  Room,
  StatePublicPayload,
  TurnNotificationPayload,
} from '@xiyou/shared'


/**
 * 增量状态载荷：与完整 PublicGameState 相比仅含变更字段
 * 客户端收到后做字段合并（协议为兼容增量而允许 Partial）。
 */
type PublicStateDiff = Partial<PublicGameState>

export class StateSyncEngine {
  /** roomId → 最近一次广播的公共状态（增量 diff 基准） */
  private lastPublicState = new Map<string, PublicGameState>()

  constructor(private connections: ConnectionManager) {}

  /** 发送单条消息到指定连接 */
  sendTo<T extends MessageType>(connectionId: string, message: OutgoingMessage<T>): boolean {
    return this.connections.send(connectionId, message)
  }

  /** 广播到房间所有在线玩家 */
  sendToRoom<T extends MessageType>(room: Room, message: OutgoingMessage<T>): void {
    this.connections.sendToRoom(room, message)
  }

  /** 发送到指定座位 */
  sendToSeat<T extends MessageType>(
    room: Room,
    seatIndex: number,
    message: OutgoingMessage<T>,
  ): boolean {
    return this.connections.sendToSeat(room, seatIndex, message)
  }

  /**
   * GDD-5 §3.4：公共状态广播（增量 diff）
   * 与上次广播比较，仅传变更字段；无缓存时全量发送。
   */
  broadcastPublicState(room: Room, publicState: PublicGameState): void {
    const diff = this.diffPublicState(room.roomId, publicState)
    this.lastPublicState.set(room.roomId, publicState)
    // 增量协议允许 Partial 载荷，客户端做字段合并
    const payload = diff as unknown as StatePublicPayload
    this.sendToRoom(room, {
      type: MessageType.STATE_PUBLIC,
      targetPlayer: 'BROADCAST',
      payload,
    })
  }

  /**
   * GDD-5 §3.3：手牌私有同步
   * 仅发送给对应玩家本人；脱身玩家不接收任何活跃玩家手牌（数据隔离）。
   */
  syncPrivateState(room: Room, seatIndex: number, hand: Card[]): void {
    const player = room.players[seatIndex]
    if (!player || !player.isOnline || player.connectionId === '') return
    const payload: PrivateGameState = {
      myHand: hand,
      mySeat: seatIndex,
    }
    this.connections.send(player.connectionId, {
      type: MessageType.STATE_PRIVATE,
      targetPlayer: player.connectionId,
      payload,
    })
  }

  /** 全量快照（重连 / 状态不一致恢复） */
  sendFullSnapshot(connectionId: string, snapshot: GameStateSnapshot): void {
    this.connections.send(connectionId, {
      type: MessageType.STATE_SNAPSHOT,
      targetPlayer: connectionId,
      payload: snapshot,
    })
  }

  /**
   * GDD-5 §3.5：方向变更同步
   * 方向变更消息必须在下一位玩家出牌权消息之前发送（序列号保证顺序）。
   */
  syncDirectionChange(
    room: Room,
    newDirection: PlayDirection,
    triggeredBy: number,
    nextPlayerSeat: number,
  ): void {
    this.sendToRoom(room, {
      type: MessageType.DIRECTION_CHANGED,
      targetPlayer: 'BROADCAST',
      payload: {
        newDirection,
        triggeredBy,
        nextPlayerSeat,
      },
    })
  }

  /** TURN_NOTIFICATION（私有，仅发当前出牌玩家） */
  sendTurnNotification(connectionId: string, payload: TurnNotificationPayload): void {
    this.connections.send(connectionId, {
      type: MessageType.TURN_NOTIFICATION,
      targetPlayer: connectionId,
      payload,
    })
  }

  /**
   * GDD-5 §8.2：公共状态哈希
   * 心跳附带，客户端比对本地哈希；不一致时请求全量快照。
   */
  computeStateHash(state: unknown): string {
    return createHash('sha256').update(JSON.stringify(state)).digest('hex')
  }

  /** 获取某房间最近一次广播的公共状态哈希（无缓存返回 null） */
  getPublicStateHash(roomId: string): string | null {
    const state = this.lastPublicState.get(roomId)
    return state ? this.computeStateHash(state) : null
  }

  /** 增量 diff：与缓存比较，返回变更字段 */
  private diffPublicState(roomId: string, next: PublicGameState): PublicStateDiff {
    const prev = this.lastPublicState.get(roomId)
    if (!prev) return next

    const diff: PublicStateDiff = {}
    if (!deepEqual(prev.phase, next.phase)) diff.phase = next.phase
    if (!deepEqual(prev.currentPlayerSeat, next.currentPlayerSeat)) {
      diff.currentPlayerSeat = next.currentPlayerSeat
    }
    if (!deepEqual(prev.direction, next.direction)) diff.direction = next.direction
    if (!deepEqual(prev.isFirstPlayOfRound, next.isFirstPlayOfRound)) {
      diff.isFirstPlayOfRound = next.isFirstPlayOfRound
    }
    if (!deepEqual(prev.tableCards, next.tableCards)) diff.tableCards = next.tableCards
    if (!deepEqual(prev.topCard, next.topCard)) diff.topCard = next.topCard
    if (!deepEqual(prev.players, next.players)) diff.players = next.players
    if (!deepEqual(prev.roundCount, next.roundCount)) diff.roundCount = next.roundCount
    return diff
  }
}

/** 深度比较（JSON 序列化，字段顺序一致的纯数据对象） */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  return JSON.stringify(a) === JSON.stringify(b)
}
