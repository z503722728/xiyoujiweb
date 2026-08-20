/**
 * GDD-5 §5：WebSocket 消息协议
 * 20 种 MessageType 的 payload 类型定义
 *
 * 消息分类：
 *   - 房间相关（6种）：ROOM_CREATED / ROOM_JOINED / ROOM_UPDATED / ROOM_CLOSED / PLAYER_READY / GAME_STARTING
 *   - 状态同步（4种）：STATE_PRIVATE / STATE_PUBLIC / STATE_SNAPSHOT / DIRECTION_CHANGED
 *   - 玩家动作（3种）：ACTION_PLAY / ACTION_PASS / ACTION_WILD_TRANSFORM
 *   - 动作结果（5种）：PLAY_RESULT / TURN_NOTIFICATION / ESCAPE_NOTIFICATION / PASS_RESULT / GAME_OVER
 *   - 错误（1种）：ERROR
 *   - 心跳（2种）：HEARTBEAT / HEARTBEAT_ACK
 */
import { MessageType } from '../enums/message-type'

import type { Card } from './card'
import type {
  PublicGameState,
  PrivateGameState,
  GameStateSnapshot,
} from './game-state'
import type { Room } from './room'
import type { PlayerScoreState } from './scoring'
import type { WildTransform } from './wild-transform'
import type { PlayDirection } from '../enums/play-direction'
import type { SkillEffect } from '../enums/transition-trigger'

/**
 * GDD-5 §5.1：WebSocket 消息封装
 */
export interface WebSocketMessage<T extends MessageType = MessageType, P = unknown> {
  /** 消息类型 */
  type: T
  /** 目标玩家 ID，'BROADCAST' 表示广播 */
  targetPlayer: string
  /** 消息内容 */
  payload: P
  /** 时间戳 */
  timestamp: number
  /** 消息序列号（用于有序处理） */
  sequenceNumber: number
}

// ===== 房间相关消息 payload =====

/** ROOM_CREATED payload */
export interface RoomCreatedPayload {
  room: Room
  /** 该玩家分配的座位号（房主固定为 0） */
  yourSeat: number
  /** 重连身份令牌（客户端存入 sessionStorage） */
  reconnectToken: string
}

/** ROOM_JOINED payload */
export interface RoomJoinedPayload {
  room: Room
  seatIndex: number
  /** 重连身份令牌（客户端存入 sessionStorage） */
  reconnectToken: string
}

/** ROOM_UPDATED payload */
export interface RoomUpdatedPayload {
  room: Room
}

/** ROOM_CLOSED payload */
export interface RoomClosedPayload {
  roomId: string
  reason: string
}

/** PLAYER_READY payload（客户端→服务端） */
export interface PlayerReadyPayload {
  isReady: boolean
}

/** PLAYER_READY payload（服务端→客户端广播） */
export interface PlayerReadyBroadcastPayload {
  seatIndex: number
  isReady: boolean
}

/** GAME_STARTING payload */
export interface GameStartingPayload {
  gameId: string
  playerCount: number
  deckCount: number
}

// ===== 状态同步消息 payload =====

/** STATE_PRIVATE payload (private, only sent to the corresponding player) */
export type StatePrivatePayload = PrivateGameState

/** STATE_PUBLIC payload (public broadcast) */
export type StatePublicPayload = PublicGameState

/** STATE_SNAPSHOT payload (full sync on reconnect) */
export type StateSnapshotPayload = GameStateSnapshot

/** DIRECTION_CHANGED payload */
export interface DirectionChangedPayload {
  newDirection: PlayDirection
  triggeredBy: number
  nextPlayerSeat: number
}

// ===== 玩家动作消息 payload（客户端→服务端） =====

/** ACTION_PLAY payload */
export interface ActionPlayPayload {
  /** 要出的牌的 cardId 列表 */
  cardIds: string[]
  /** 万能牌化身声明 */
  wildTransforms?: WildTransform[]
}

/** ACTION_PASS payload */
export type ActionPassPayload = Record<string, never>

/** ACTION_WILD_TRANSFORM payload */
export interface ActionWildTransformPayload {
  transform: WildTransform
}

// ===== 动作结果消息 payload（服务端→客户端） =====

/** PLAY_RESULT payload（广播） */
export interface PlayResultPayload {
  playerSeat: number
  /** 打出的牌（公共可见） */
  cardsPlayed: Card[]
  newTopCard: Card | null
  skillEffect?: SkillEffect
  triggersEscape: boolean
  escapedPlayer?: number
}

/** TURN_NOTIFICATION payload（私有，仅发送给当前出牌玩家） */
export interface TurnNotificationPayload {
  yourSeat: number
  topCard: Card | null
  isFirstPlayOfRound: boolean
  /** 可出牌列表（cardId 数组，供客户端高亮，但判定权在服务端） */
  playableCardIds: string[]
}

/** ESCAPE_NOTIFICATION payload（广播） */
export interface EscapeNotificationPayload {
  escapedPlayer: number
  escapeOrder: number
  activePlayerCount: number
  triggersEndgame: boolean
}

/** PASS_RESULT payload（广播） */
export interface PassResultPayload {
  passingPlayer: number
  penaltyScore: number
  cardsCleared: number
}

/** GAME_OVER payload（广播） */
export interface GameOverPayload {
  finalRanking: PlayerScoreState[]
  winner: number
  reason: string
}

// ===== 错误消息 payload =====

/** ERROR payload */
export interface ErrorPayload {
  code: string
  message: string
  /** 关联的原消息序列号（可选） */
  relatedSequenceNumber?: number
}

// ===== 心跳消息 payload =====

/** HEARTBEAT payload */
export interface HeartbeatPayload {
  /** 公共状态哈希（客户端比对用） */
  publicStateHash: string
  /** 当前序列号 */
  sequenceNumber: number
}

/** HEARTBEAT_ACK payload */
export interface HeartbeatAckPayload {
  /** 服务端确认的序列号 */
  sequenceNumber: number
  /** 服务端公共状态哈希 */
  publicStateHash: string
}

// ===== 客户端命令消息 payload（客户端→服务端） =====

/** CREATE_ROOM payload */
export interface CreateRoomPayload {
  /** 房主显示名 */
  hostName: string
  /** 最大玩家数（4-12，默认 8） */
  maxPlayers?: number
}

/** JOIN_ROOM payload */
export interface JoinRoomPayload {
  /** 6 位邀请码 */
  inviteCode: string
  /** 玩家显示名 */
  playerName: string
}

/** LEAVE_ROOM payload */
export interface LeaveRoomPayload {
  roomId: string
}

/** START_GAME payload */
export interface StartGamePayload {
  roomId: string
}

/** RECONNECT payload（掉线重连，身份验证） */
export interface ReconnectPayload {
  roomId: string
  seatIndex: number
  /** 加入房间时下发的重连令牌 */
  reconnectToken: string
}

/** REQUEST_SNAPSHOT payload（客户端检测状态不一致时请求全量快照） */
export interface RequestSnapshotPayload {
  roomId: string
}

// ===== 房间事件消息 payload（服务端→客户端广播） =====

/** PLAYER_DISCONNECTED payload */
export interface PlayerDisconnectedPayload {
  seatIndex: number
  displayName: string
}

/** PLAYER_RECONNECTED payload */
export interface PlayerReconnectedPayload {
  seatIndex: number
  displayName: string
}

// ===== 消息类型映射表 =====

/**
 * GDD-5 §5：消息类型 → payload 类型映射
 * 用于类型安全地构造和处理 WebSocket 消息
 */
export interface MessagePayloadMap {
  [MessageType.ROOM_CREATED]: RoomCreatedPayload
  [MessageType.ROOM_JOINED]: RoomJoinedPayload
  [MessageType.ROOM_UPDATED]: RoomUpdatedPayload
  [MessageType.ROOM_CLOSED]: RoomClosedPayload
  [MessageType.PLAYER_READY]: PlayerReadyBroadcastPayload
  [MessageType.GAME_STARTING]: GameStartingPayload

  [MessageType.STATE_PRIVATE]: StatePrivatePayload
  [MessageType.STATE_PUBLIC]: StatePublicPayload
  [MessageType.STATE_SNAPSHOT]: StateSnapshotPayload
  [MessageType.DIRECTION_CHANGED]: DirectionChangedPayload

  [MessageType.ACTION_PLAY]: ActionPlayPayload
  [MessageType.ACTION_PASS]: ActionPassPayload
  [MessageType.ACTION_WILD_TRANSFORM]: ActionWildTransformPayload

  [MessageType.PLAY_RESULT]: PlayResultPayload
  [MessageType.TURN_NOTIFICATION]: TurnNotificationPayload
  [MessageType.ESCAPE_NOTIFICATION]: EscapeNotificationPayload
  [MessageType.PASS_RESULT]: PassResultPayload
  [MessageType.GAME_OVER]: GameOverPayload

  [MessageType.ERROR]: ErrorPayload

  [MessageType.HEARTBEAT]: HeartbeatPayload
  [MessageType.HEARTBEAT_ACK]: HeartbeatAckPayload

  [MessageType.CREATE_ROOM]: CreateRoomPayload
  [MessageType.JOIN_ROOM]: JoinRoomPayload
  [MessageType.LEAVE_ROOM]: LeaveRoomPayload
  [MessageType.START_GAME]: StartGamePayload
  [MessageType.RECONNECT]: ReconnectPayload
  [MessageType.REQUEST_SNAPSHOT]: RequestSnapshotPayload

  [MessageType.PLAYER_DISCONNECTED]: PlayerDisconnectedPayload
  [MessageType.PLAYER_RECONNECTED]: PlayerReconnectedPayload
}

/**
 * 类型安全的 WebSocket 消息构造工具类型
 * 根据 MessageType 自动推断 payload 类型
 */
export type TypedWebSocketMessage<T extends MessageType> = WebSocketMessage<
  T,
  MessagePayloadMap[T]
>
