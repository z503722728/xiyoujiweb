import { RoomState } from '../enums/room-state'

/**
 * GDD-5 §2.1：房间玩家
 */
export interface RoomPlayer {
  /** 座位号 */
  seatIndex: number
  /** 玩家显示名 */
  displayName: string
  /** WebSocket 连接 ID */
  connectionId: string
  /** 是否已准备 */
  isReady: boolean
  /** 是否为房主 */
  isHost: boolean
  /** 是否在线 */
  isOnline: boolean
  /** 加入时间 */
  joinedAt: number
}

/**
 * GDD-5 §2.1：房间
 */
export interface Room {
  /** 房间唯一 ID（服务端生成） */
  roomId: string
  /** 邀请码（6 位字母数字，用户可读） */
  inviteCode: string
  /** 房主座位号 */
  hostSeat: number
  /** 房间状态 */
  roomState: RoomState
  /** 当前玩家列表 */
  players: RoomPlayer[]
  /** 最大玩家数（4-12） */
  maxPlayers: number
  /** 最小玩家数（4） */
  minPlayers: number
  /** 房间创建时间 */
  createdAt: number
  /** 当前游戏会话 ID（每局唯一） */
  currentGameId: string | null
}

/**
 * GDD-5 §2.3：加入房间结果
 */
export interface JoinResult {
  /** 是否成功 */
  success: boolean
  /** 错误码（失败时） */
  error?: 'ROOM_NOT_FOUND' | 'GAME_IN_PROGRESS' | 'ROOM_FULL'
  /** 错误消息 */
  message?: string
  /** 房间（成功时） */
  room?: Room
  /** 分配的座位号（成功时） */
  seatIndex?: number
}

/**
 * GDD-5 §2.4：房主权限
 */
export interface HostPermissions {
  /** 开始游戏（需所有人准备） */
  canStartGame: boolean
  /** 踢出玩家 */
  canKickPlayer: boolean
  /** 关闭房间 */
  canCloseRoom: boolean
  /** 设置最大玩家数（仅在 WAITING 状态） */
  canSetMaxPlayers: boolean
  /** 配置规则（扩展版本） */
  canReconfigureRules: boolean
}
