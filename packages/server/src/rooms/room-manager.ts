/**
 * EP-06-02：房间管理
 *
 * 职责：
 *   - createRoom / joinRoom / setReady / startGame / leaveRoom / closeRoom
 *   - 6 位邀请码生成（30 字符集，去 0/O/1/I/L，碰撞检测重新生成）
 *   - 4-12 人弹性座位分配
 *   - 房主权限与掉线转移（GDD-5 §8.4）
 *   - reconnectToken 管理（ADR-005）
 *   - 房间状态机：WAITING → IN_GAME → GAME_OVER → WAITING
 *   - 大厅阶段掉线座位 5 分钟保留（ADR-005）
 *
 * 服务端权威：房间状态全部在内存维护，客户端只通过消息操作。
 */
import { randomUUID } from 'node:crypto'

import { JoinRoomError, RoomState } from '@xiyou/shared'

import type { GameSession } from '../game/game-session'
import type { JoinResult, Room, RoomPlayer } from '@xiyou/shared'


/** 邀请码字符集：30 字符，去除易混淆的 0/O/1/I/L */
export const INVITE_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const INVITE_CODE_LENGTH = 6

export interface RoomManagerDeps {
  /** 游戏会话工厂（由上层注入，避免循环依赖） */
  createSession: (room: Room, gameId: string) => GameSession
  config: {
    lobbySeatHoldMs: number
  }
}

export interface SetReadyResult {
  ok: boolean
  error?: string
  message?: string
  room?: Room
}

export interface StartGameResult {
  success: boolean
  error?: 'ROOM_NOT_FOUND' | 'NOT_HOST' | 'NOT_ENOUGH_PLAYERS' | 'NOT_ALL_READY' | 'GAME_IN_PROGRESS'
  message?: string
  room?: Room
  gameId?: string
}

export interface LeaveRoomResult {
  ok: boolean
  error?: string
  message?: string
  room?: Room
  /** 房间因最后一人离开而被关闭 */
  roomClosed?: boolean
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isInteger(value)) return min
  return Math.min(max, Math.max(min, value))
}

/**
 * 房间管理器
 */
export class RoomManager {
  private rooms = new Map<string, Room>()
  private inviteIndex = new Map<string, string>()
  /** roomId → seatIndex → reconnectToken */
  private tokens = new Map<string, string[]>()
  /** roomId → 当前游戏会话 */
  private sessions = new Map<string, GameSession>()
  /** roomId → seatIndex → 大厅掉线移除计时器 */
  private lobbyTimers = new Map<string, Map<number, ReturnType<typeof setTimeout>>>()

  constructor(
    private deps: RoomManagerDeps,
    private rng: () => number = Math.random,
  ) {}

  // ===== 创建 / 加入 =====

  /**
   * GDD-5 §2.2：创建房间
   * 房主默认已准备、默认座位 0。
   */
  createRoom(hostName: string, maxPlayers: number, connectionId: string): Room {
    const roomId = randomUUID()
    const room: Room = {
      roomId,
      inviteCode: this.generateInviteCode(),
      hostSeat: 0,
      roomState: RoomState.WAITING,
      players: [
        {
          seatIndex: 0,
          displayName: hostName,
          connectionId,
          isReady: true,
          isHost: true,
          isOnline: true,
          joinedAt: Date.now(),
        },
      ],
      maxPlayers: clampInt(maxPlayers, 2, 12),
      minPlayers: 2,
      createdAt: Date.now(),
      currentGameId: null,
    }
    this.rooms.set(roomId, room)
    this.inviteIndex.set(room.inviteCode, roomId)
    this.tokens.set(roomId, [randomUUID()])
    return room
  }

  /**
   * GDD-5 §2.3：邀请码加入
   * 座位按序分配，加入时生成 reconnectToken。
   */
  joinRoom(inviteCode: string, playerName: string, connectionId: string): JoinResult {
    const normalized = inviteCode.trim().toUpperCase()
    const roomId = this.inviteIndex.get(normalized)
    const room = roomId ? this.rooms.get(roomId) : undefined

    if (!room) {
      return { success: false, error: JoinRoomError.ROOM_NOT_FOUND, message: '房间不存在，请检查邀请码' }
    }
    if (room.roomState !== RoomState.WAITING) {
      return { success: false, error: JoinRoomError.GAME_IN_PROGRESS, message: '游戏进行中，无法加入' }
    }
    if (room.players.length >= room.maxPlayers) {
      return { success: false, error: JoinRoomError.ROOM_FULL, message: `房间已满（${room.maxPlayers}/${room.maxPlayers}人）` }
    }

    const seatIndex = room.players.length
    room.players.push({
      seatIndex,
      displayName: playerName,
      connectionId,
      isReady: false,
      isHost: false,
      isOnline: true,
      joinedAt: Date.now(),
    })
    this.ensureTokens(room.roomId, room.players.length)
    return { success: true, room, seatIndex }
  }

  // ===== 准备 / 开始 =====

  /**
   * 设置玩家准备状态（仅 WAITING 阶段有效；房主不可取消准备）。
   */
  setReady(roomId: string, seatIndex: number, isReady: boolean): SetReadyResult {
    const room = this.rooms.get(roomId)
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' }
    if (room.roomState !== RoomState.WAITING) {
      return { ok: false, error: 'GAME_IN_PROGRESS', message: '游戏已开始' }
    }
    const player = room.players[seatIndex]
    if (!player) return { ok: false, error: 'SEAT_NOT_FOUND', message: '座位不存在' }
    if (seatIndex === room.hostSeat && !isReady) {
      return { ok: false, error: 'HOST_CANNOT_UNREADY', message: '房主始终准备' }
    }
    player.isReady = isReady
    return { ok: true, room }
  }

  /**
   * GDD-5 §2.4：开始游戏
   * 校验：房主权限 + 人数 ≥ 2 + 全员准备 + 房间处于 WAITING。
   */
  startGame(roomId: string, requesterConnectionId: string): StartGameResult {
    const room = this.rooms.get(roomId)
    if (!room) return { success: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' }
    if (room.roomState !== RoomState.WAITING) {
      return { success: false, error: 'GAME_IN_PROGRESS', message: '游戏已在进行' }
    }
    const host = room.players[room.hostSeat]
    if (!host || host.connectionId !== requesterConnectionId) {
      return { success: false, error: 'NOT_HOST', message: '只有房主可以开始游戏' }
    }
    if (room.players.length < room.minPlayers) {
      return { success: false, error: 'NOT_ENOUGH_PLAYERS', message: `至少需要 ${room.minPlayers} 名玩家才能开始` }
    }
    if (!room.players.every((p) => p.isReady)) {
      return { success: false, error: 'NOT_ALL_READY', message: '所有玩家需准备后才能开始' }
    }

    const gameId = randomUUID()
    room.roomState = RoomState.IN_GAME
    room.currentGameId = gameId
    // 游戏进行中准备状态无意义，统一重置（下一局需重新准备）
    for (const p of room.players) p.isReady = false

    const session = this.deps.createSession(room, gameId)
    this.sessions.set(roomId, session)
    return { success: true, room, gameId }
  }

  // ===== 离开 / 关闭 =====

  /**
   * 玩家离开房间。
   * - 仅 WAITING / GAME_OVER 阶段允许（游戏中离开按掉线处理，保留座位）
   * - 房主离开 → 权限转移给最早加入的在线玩家；无人则关闭房间
   */
  leaveRoom(roomId: string, seatIndex: number): LeaveRoomResult {
    const room = this.rooms.get(roomId)
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' }
    if (room.roomState === RoomState.IN_GAME) {
      return { ok: false, error: 'GAME_IN_PROGRESS', message: '游戏中不能离开，请使用掉线处理' }
    }
    const player = room.players[seatIndex]
    if (!player) return { ok: false, error: 'SEAT_NOT_FOUND', message: '座位不存在' }

    room.players.splice(seatIndex, 1)
    this.shiftTokens(roomId, seatIndex)
    this.cancelLobbyRemoval(roomId, seatIndex)

    // 座位重排
    room.players.forEach((p, i) => {
      p.seatIndex = i
    })

    // 房主离开：转移权限
    if (room.hostSeat === seatIndex || !room.players.some((p) => p.isHost)) {
      const nextHost = room.players.find((p) => p.isOnline) ?? room.players[0]
      if (nextHost) {
        room.players.forEach((p) => (p.isHost = false))
        nextHost.isHost = true
        nextHost.isReady = true
        room.hostSeat = nextHost.seatIndex
      } else {
        this.closeRoom(roomId)
        return { ok: true, room, roomClosed: true }
      }
    }

    return { ok: true, room }
  }

  /** 关闭并清理房间（含大厅计时器） */
  closeRoom(roomId: string): Room | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const timers = this.lobbyTimers.get(roomId)
    if (timers) {
      for (const t of timers.values()) clearTimeout(t)
      this.lobbyTimers.delete(roomId)
    }
    this.rooms.delete(roomId)
    this.inviteIndex.delete(room.inviteCode)
    this.tokens.delete(roomId)
    this.sessions.delete(roomId)
    return room
  }

  /**
   * 释放全部资源（服务停机时调用）：
   * 清除所有大厅保留计时器与进行中会话的出牌计时器，
   * 避免残留 setTimeout 阻止进程退出。
   */
  dispose(): void {
    for (const timers of this.lobbyTimers.values()) {
      for (const t of timers.values()) clearTimeout(t)
    }
    this.lobbyTimers.clear()
    for (const session of this.sessions.values()) {
      session.dispose()
    }
    this.sessions.clear()
    this.rooms.clear()
    this.inviteIndex.clear()
    this.tokens.clear()
  }

  // ===== 查询 =====

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId)
  }

  getRoomByInviteCode(inviteCode: string): Room | undefined {
    const roomId = this.inviteIndex.get(inviteCode.trim().toUpperCase())
    return roomId ? this.rooms.get(roomId) : undefined
  }

  /** 通过连接 ID 查找玩家所在房间 */
  getRoomByConnectionId(connectionId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.connectionId === connectionId)
      if (player) return room
    }
    return undefined
  }

  /** 通过连接 ID 查找玩家座位 */
  getSeatByConnectionId(connectionId: string): { room: Room; seatIndex: number } | undefined {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.connectionId === connectionId)
      if (player) return { room, seatIndex: player.seatIndex }
    }
    return undefined
  }

  getSession(roomId: string): GameSession | undefined {
    return this.sessions.get(roomId)
  }

  getToken(roomId: string, seatIndex: number): string | undefined {
    const tokens = this.tokens.get(roomId)
    return tokens?.[seatIndex]
  }

  /** 大厅阶段玩家被移除（掉线超时），保留房间状态 */
  forceRemovePlayer(roomId: string, seatIndex: number): Room | undefined {
    const room = this.rooms.get(roomId)
    if (!room) return undefined
    const player = room.players[seatIndex]
    if (!player) return room
    if (player.isOnline) return room // 已重连，不处理

    const result = this.leaveRoom(roomId, seatIndex)
    return result.room ?? room
  }

  // ===== 掉线 / 重连辅助 =====

  /** 标记玩家离线（掉线） */
  markOffline(roomId: string, seatIndex: number, connectionId: string): boolean {
    const room = this.rooms.get(roomId)
    const player = room?.players[seatIndex]
    if (!player) return false
    // 若该座位已被新连接接管（重连），则忽略旧连接的掉线
    if (player.connectionId !== connectionId) return false
    player.isOnline = false
    player.connectionId = ''
    return true
  }

  /** 标记玩家在线（重连成功）并更新连接 ID */
  markOnline(roomId: string, seatIndex: number, connectionId: string): boolean {
    const room = this.rooms.get(roomId)
    const player = room?.players[seatIndex]
    if (!player) return false
    player.isOnline = true
    player.connectionId = connectionId
    return true
  }

  /** 大厅掉线座位保留计时：5 分钟超时移除（仅 WAITING 阶段） */
  scheduleLobbyRemoval(
    roomId: string,
    seatIndex: number,
    onRemoved?: (roomId: string, seatIndex: number) => void,
  ): void {
    const room = this.rooms.get(roomId)
    if (!room) return
    let timers = this.lobbyTimers.get(roomId)
    if (!timers) {
      timers = new Map()
      this.lobbyTimers.set(roomId, timers)
    }
    this.cancelLobbyRemoval(roomId, seatIndex)
    const timersMap = timers
    const timer = setTimeout(() => {
      timersMap.delete(seatIndex)
      const current = this.rooms.get(roomId)
      const player = current?.players[seatIndex]
      if (current && player && !player.isOnline && current.roomState === RoomState.WAITING) {
        this.forceRemovePlayer(roomId, seatIndex)
        onRemoved?.(roomId, seatIndex)
      }
    }, this.deps.config.lobbySeatHoldMs)
    // unref：残留保留计时器不阻止进程退出
    timer.unref?.()
    timers.set(seatIndex, timer)
  }

  cancelLobbyRemoval(roomId: string, seatIndex: number): void {
    const timers = this.lobbyTimers.get(roomId)
    const t = timers?.get(seatIndex)
    if (t) {
      clearTimeout(t)
      timers?.delete(seatIndex)
    }
  }

  // ===== 内部工具 =====

  /** 6 位邀请码生成（30 字符集 + 碰撞检测） */
  generateInviteCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = ''
      for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
        const idx = Math.floor(this.rng() * INVITE_CHARSET.length)
        code += INVITE_CHARSET[idx]
      }
      if (!this.inviteIndex.has(code)) {
        return code
      }
    }
    throw new Error('邀请码生成失败：多次碰撞')
  }

  private ensureTokens(roomId: string, length: number): void {
    let tokens = this.tokens.get(roomId)
    if (!tokens) {
      tokens = []
      this.tokens.set(roomId, tokens)
    }
    while (tokens.length < length) {
      tokens.push(randomUUID())
    }
  }

  /** 座位移除后同步平移 token 数组 */
  private shiftTokens(roomId: string, removedSeat: number): void {
    const tokens = this.tokens.get(roomId)
    if (!tokens) return
    tokens.splice(removedSeat, 1)
  }
}

export type { RoomPlayer }
