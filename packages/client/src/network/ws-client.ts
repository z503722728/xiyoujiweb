/**
 * EP-07-02：WebSocket 客户端（网络层）
 *
 * 职责（docs/architecture/architecture.md §3.4 / GDD-5 §5）：
 *   - connect(url) / send(type, payload) / onMessage(handler) / close()
 *   - 序列号校验：跳跃时缓冲乱序消息并请求 STATE_SNAPSHOT；重复/过期消息丢弃
 *   - 心跳探活：服务端每 30s 发 HEARTBEAT，客户端回 HEARTBEAT_ACK；
 *     超过 heartbeatTimeoutMs 未收到任何消息 → 判定断线触发重连
 *   - 指数退避重连：1s → 2s → 4s → 8s → 上限 30s，重连携带 reconnectToken
 *     （sessionStorage 持久化，ADR-005）
 *   - 公共状态哈希比对：HEARTBEAT 附带的哈希与本地不一致 → 请求全量快照
 *   - 连接状态写入 netStore
 *
 * 设计约束：
 *   - 本层只做协议搬运与状态镜像写入，不解析游戏逻辑
 *   - gameStore 的 apply* 仅允许本层调用
 *   - WebSocketImpl / storage / hashFunction 可注入（测试用）
 */
import {
  MessageType,
  type DirectionChangedPayload,
  type ErrorPayload,
  type GameOverPayload,
  type GameStartingPayload,
  type HeartbeatPayload,
  type MessagePayloadMap,
  type PrivateGameState,
  type RoomClosedPayload,
  type RoomCreatedPayload,
  type RoomJoinedPayload,
  type RoomUpdatedPayload,
  type StateSnapshotPayload,
  type TurnNotificationPayload,
  type WebSocketMessage,
} from '@xiyou/shared'

import { applyGameOverLocally } from '../lib/net-sync'
import { useGameStore, type PublicStatePatch } from '../stores/game-store'
import { useNetStore, type ConnectionStatus } from '../stores/net-store'
import { useUiStore } from '../stores/ui-store'
import {
  createDefaultStorageAdapter,
  type StorageAdapter,
} from '../stores/ui-store'

import { computeStateHash, NO_SESSION_HASH } from './state-hash'

const WS_CONNECTING = 0
const WS_OPEN = 1
const WS_CLOSED = 3

/** 重连会话（roomId + 座位 + 令牌，ADR-005） */
export interface ReconnectSession {
  roomId: string
  seatIndex: number
  reconnectToken: string
}

export interface WsClientOptions {
  /** WebSocket 服务地址（如 ws://localhost:5173/ws） */
  url: string
  /** 心跳存活检查周期（ms，默认 5000） */
  heartbeatCheckIntervalMs?: number
  /** 心跳超时阈值：超过该时长未收到任何消息判定断线（默认 45000） */
  heartbeatTimeoutMs?: number
  /** 指数退避基础延迟（默认 1000） */
  reconnectBaseDelayMs?: number
  /** 指数退避最大延迟（默认 30000） */
  reconnectMaxDelayMs?: number
  /** 最大重连次数，0 = 无限（默认 0） */
  maxReconnectAttempts?: number
  /** 乱序缓冲上限（默认 32），超出后丢弃最旧 */
  maxPendingMessages?: number
  /** 快照请求冷却（默认 3000ms），避免序列号跳跃时刷屏 */
  snapshotRequestCooldownMs?: number
  /** WebSocket 实现（浏览器默认，测试注入 Fake） */
  WebSocketImpl?: typeof WebSocket
  /** 公共状态哈希函数（测试注入；默认 Web Crypto SHA-256） */
  hashFunction?: (state: unknown) => Promise<string> | string
  /** sessionStorage 适配器（测试注入） */
  storage?: StorageAdapter
  /** 连接状态变化回调 */
  onStatusChange?: (status: ConnectionStatus) => void
}

export type MessageHandler = (message: WebSocketMessage) => void

const RECONNECT_SESSION_KEY = 'xiyou.reconnect.session.v1'

export class XiyouWsClient {
  private socket: WebSocket | null = null
  private readonly options: Required<Pick<
    WsClientOptions,
    | 'heartbeatCheckIntervalMs'
    | 'heartbeatTimeoutMs'
    | 'reconnectBaseDelayMs'
    | 'reconnectMaxDelayMs'
    | 'maxReconnectAttempts'
    | 'maxPendingMessages'
    | 'snapshotRequestCooldownMs'
  >> &
    Pick<
      WsClientOptions,
      'url' | 'hashFunction' | 'onStatusChange' | 'WebSocketImpl'
    >
  private readonly storage: StorageAdapter

  private lastSeenAt = 0
  private checkTimer: ReturnType<typeof setInterval> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private userClosed = false
  private lastSnapshotRequestAt = 0

  /** 乱序消息缓冲：sequenceNumber → message */
  private readonly pendingMessages = new Map<number, WebSocketMessage>()
  private readonly subscribers = new Set<MessageHandler>()

  constructor(options: WsClientOptions) {
    this.options = {
      url: options.url,
      heartbeatCheckIntervalMs: options.heartbeatCheckIntervalMs ?? 5000,
      heartbeatTimeoutMs: options.heartbeatTimeoutMs ?? 45000,
      reconnectBaseDelayMs: options.reconnectBaseDelayMs ?? 1000,
      reconnectMaxDelayMs: options.reconnectMaxDelayMs ?? 30000,
      maxReconnectAttempts: options.maxReconnectAttempts ?? 0,
      maxPendingMessages: options.maxPendingMessages ?? 32,
      snapshotRequestCooldownMs: options.snapshotRequestCooldownMs ?? 3000,
      hashFunction: options.hashFunction,
      onStatusChange: options.onStatusChange,
      WebSocketImpl: options.WebSocketImpl,
    }
    this.storage = options.storage ?? createDefaultStorageAdapter()
  }

  // ===== 公开 API =====

  /** 建立连接（若已在连接/已连接则忽略） */
  connect(): void {
    if (
      this.socket &&
      (this.socket.readyState === WS_CONNECTING || this.socket.readyState === WS_OPEN)
    ) {
      return
    }
    this.userClosed = false

    const attempts = useNetStore.getState().reconnectAttempts
    this.setStatus(attempts > 0 ? 'RECONNECTING' : 'CONNECTING')

    const WSImpl = this.resolveWebSocket()
    if (!WSImpl) {
      this.setStatus('DISCONNECTED')
      return
    }
    try {
      const socket = new WSImpl(this.options.url)
      this.socket = socket
      socket.addEventListener('open', this.handleOpen)
      socket.addEventListener('message', this.handleMessageEvent)
      socket.addEventListener('close', this.handleCloseEvent)
      socket.addEventListener('error', this.handleErrorEvent)
      this.lastSeenAt = Date.now()
    } catch {
      // 构造失败（无效 URL 等）：按断线处理走重连
      this.socket = null
      this.handleConnectionFailure()
    }
  }

  /**
   * 发送客户端命令消息（客户端→服务端格式：{ type, payload }，
   * 与 packages/server/src/network/message-parser.ts 的入站结构一致）。
   */
  send<T extends MessageType>(type: T, payload: MessagePayloadMap[T]): boolean {
    const socket = this.socket
    if (!socket || socket.readyState !== WS_OPEN) return false
    socket.send(JSON.stringify({ type, payload }))
    return true
  }

  /** 订阅所有到达消息（序列号处理后、状态已写入 store 后回调）。返回退订函数。 */
  onMessage(handler: MessageHandler): () => void {
    this.subscribers.add(handler)
    return () => {
      this.subscribers.delete(handler)
    }
  }

  /** 当前是否处于已连接状态 */
  isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === WS_OPEN
  }

  /** 主动断开（不触发自动重连），保留会话便于稍后手动重连 */
  close(): void {
    this.userClosed = true
    this.stopHeartbeatCheck()
    this.clearReconnectTimer()
    this.pendingMessages.clear()
    const socket = this.socket
    this.socket = null
    if (socket && socket.readyState !== WS_CLOSED) {
      try {
        socket.close(1000, 'client-close')
      } catch {
        // 忽略关闭异常
      }
    }
    this.setStatus('DISCONNECTED')
  }

  /** 清除重连会话（离开房间/房间关闭时调用） */
  clearSession(): void {
    this.storage.removeItem(RECONNECT_SESSION_KEY)
  }

  /** 保存重连会话（创建/加入房间成功后由服务端下发 reconnectToken） */
  saveSession(session: ReconnectSession): void {
    try {
      this.storage.setItem(RECONNECT_SESSION_KEY, JSON.stringify(session))
    } catch {
      // 存储失败不影响本次会话
    }
  }

  /** 读取重连会话 */
  loadSession(): ReconnectSession | null {
    try {
      const raw = this.storage.getItem(RECONNECT_SESSION_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<ReconnectSession>
      if (
        typeof parsed.roomId === 'string' &&
        typeof parsed.seatIndex === 'number' &&
        typeof parsed.reconnectToken === 'string'
      ) {
        return parsed as ReconnectSession
      }
      return null
    } catch {
      return null
    }
  }

  // ===== 内部：连接事件 =====

  private resolveWebSocket(): typeof WebSocket | null {
    if (this.options.url === '') return null
    const injected = this.options.WebSocketImpl
    if (injected) return injected
    return globalThis.WebSocket ?? null
  }

  private readonly handleOpen = (): void => {
    this.lastSeenAt = Date.now()
    this.pendingMessages.clear()
    // 新连接上服务端序列号从 1 重新分配（ConnectionManager 按连接独立计数）
    useNetStore.getState().setLastSequenceNumber(0)
    useNetStore.getState().setReconnectAttempts(0)
    this.setStatus('CONNECTED')
    this.startHeartbeatCheck()

    // 掉线重连：携带 reconnectToken 请求恢复会话（ADR-005）
    const session = this.loadSession()
    if (session) {
      this.send(MessageType.RECONNECT, {
        roomId: session.roomId,
        seatIndex: session.seatIndex,
        reconnectToken: session.reconnectToken,
      })
    }
  }

  private readonly handleMessageEvent = (event: MessageEvent): void => {
    this.lastSeenAt = Date.now()
    const raw = this.decodeMessageData(event.data)
    if (raw === null) return
    const msg = this.parseMessage(raw)
    if (msg) this.enqueue(msg)
  }

  private decodeMessageData(data: unknown): string | null {
    if (typeof data === 'string') return data
    if (data instanceof ArrayBuffer) {
      try {
        return new TextDecoder().decode(data)
      } catch {
        return null
      }
    }
    // Blob / 其它二进制：非文本协议，客户端按文本兜底
    return null
  }

  private readonly handleCloseEvent = (): void => {
    this.stopHeartbeatCheck()
    this.clearReconnectTimer()
    this.pendingMessages.clear()
    this.socket = null
    if (this.userClosed) {
      this.setStatus('DISCONNECTED')
      return
    }
    this.scheduleReconnect()
  }

  private readonly handleErrorEvent = (): void => {
    // 错误后必然 close，由 handleCloseEvent 统一处理断线/重连
  }

  private handleConnectionFailure(): void {
    this.stopHeartbeatCheck()
    this.clearReconnectTimer()
    if (this.userClosed) {
      this.setStatus('DISCONNECTED')
      return
    }
    this.scheduleReconnect()
  }

  // ===== 内部：序列号与乱序处理 =====

  private parseMessage(raw: string): WebSocketMessage | null {
    try {
      const obj = JSON.parse(raw) as Partial<WebSocketMessage>
      if (obj && typeof obj.type === 'string') {
        return obj as WebSocketMessage
      }
      return null
    } catch {
      return null
    }
  }

  /** 按序列号有序入队：跳跃→缓冲+请求快照；乱序→缓冲等待补位 */
  private enqueue(msg: WebSocketMessage): void {
    const seq = msg.sequenceNumber
    if (typeof seq !== 'number') {
      // 无序列号消息直接处理（协议兜底）
      this.dispatch(msg)
      return
    }
    const last = useNetStore.getState().lastSequenceNumber
    if (seq <= last) {
      // 过期/重复消息（重连后旧连接残留等；服务端序列号从 1 起分配）
      return
    }
    if (seq === last + 1) {
      useNetStore.getState().setLastSequenceNumber(seq)
      this.dispatch(msg)
      this.drainPending()
      return
    }
    // 序列号跳跃：缓冲乱序消息，并请求全量快照兜底
    if (!this.pendingMessages.has(seq)) {
      this.pendingMessages.set(seq, msg)
      this.trimPending()
      this.requestSnapshot()
    }
  }

  /** 补位处理：按序消费缓冲中的后续消息 */
  private drainPending(): void {
    let next = useNetStore.getState().lastSequenceNumber + 1
    while (this.pendingMessages.has(next)) {
      const msg = this.pendingMessages.get(next)
      this.pendingMessages.delete(next)
      if (msg) {
        useNetStore.getState().setLastSequenceNumber(next)
        this.dispatch(msg)
      }
      next += 1
    }
  }

  private trimPending(): void {
    const max = this.options.maxPendingMessages
    while (this.pendingMessages.size > max) {
      const oldestSeq = Math.min(...this.pendingMessages.keys())
      this.pendingMessages.delete(oldestSeq)
    }
  }

  // ===== 内部：消息分发 =====

  private dispatch(msg: WebSocketMessage): void {
    this.applyToStores(msg)
    for (const handler of this.subscribers) {
      try {
        handler(msg)
      } catch (err) {
        console.error('[ws-client] 消息订阅者处理异常:', err)
      }
    }
  }

  /** 将状态同步类消息写入 gameStore / netStore（Network 层专属权限） */
  private applyToStores(msg: WebSocketMessage): void {
    switch (msg.type) {
      case MessageType.STATE_PUBLIC: {
        const p = msg.payload as PublicStatePatch
        useGameStore.getState().applyPublicState(p)
        break
      }
      case MessageType.STATE_PRIVATE: {
        const p = msg.payload as PrivateGameState
        useGameStore.getState().applyPrivateState(p.myHand, p.mySeat)
        break
      }
      case MessageType.STATE_SNAPSHOT: {
        const snap = msg.payload as StateSnapshotPayload
        useGameStore.getState().applySnapshot(snap)
        break
      }
      case MessageType.TURN_NOTIFICATION: {
        const p = msg.payload as TurnNotificationPayload
        useGameStore.getState().applyTurnNotification(p)
        break
      }
      case MessageType.DIRECTION_CHANGED: {
        const p = msg.payload as DirectionChangedPayload
        useGameStore.getState().applyDirectionChanged(p.newDirection, p.nextPlayerSeat)
        break
      }
      case MessageType.ROOM_CREATED: {
        const p = msg.payload as RoomCreatedPayload
        useNetStore.getState().setRoom(p.room)
        useNetStore.getState().setMySeat(p.yourSeat)
        this.saveSession({
          roomId: p.room.roomId,
          seatIndex: p.yourSeat,
          reconnectToken: p.reconnectToken,
        })
        break
      }
      case MessageType.ROOM_JOINED: {
        const p = msg.payload as RoomJoinedPayload
        useNetStore.getState().setRoom(p.room)
        useNetStore.getState().setMySeat(p.seatIndex)
        this.saveSession({
          roomId: p.room.roomId,
          seatIndex: p.seatIndex,
          reconnectToken: p.reconnectToken,
        })
        break
      }
      case MessageType.ROOM_UPDATED: {
        const p = msg.payload as RoomUpdatedPayload
        useNetStore.getState().setRoom(p.room)
        break
      }
      case MessageType.ROOM_CLOSED: {
        const p = msg.payload as RoomClosedPayload
        void p
        this.clearSession()
        useNetStore.getState().resetNet()
        useGameStore.getState().resetGame()
        useUiStore.getState().resetUi()
        break
      }
      case MessageType.GAME_STARTING: {
        const p = msg.payload as GameStartingPayload
        void p
        // 新一局开始：清空上一局镜像（排名/手牌/选中态）
        useGameStore.getState().resetGame()
        useUiStore.getState().resetUi()
        break
      }
      case MessageType.GAME_OVER: {
        applyGameOverLocally(msg.payload as GameOverPayload)
        break
      }
      case MessageType.ERROR: {
        const p = msg.payload as ErrorPayload
        useUiStore.getState().setErrorMessage(p.message)
        break
      }
      case MessageType.HEARTBEAT:
        void this.handleHeartbeat(msg.payload as HeartbeatPayload)
        break
      default:
        // 其余消息（PLAY_RESULT / PASS_RESULT / GAME_OVER / ERROR /
        // PLAYER_DISCONNECTED 等）转发给订阅者处理
        break
    }
  }

  // ===== 内部：心跳与哈希比对 =====

  private startHeartbeatCheck(): void {
    this.stopHeartbeatCheck()
    this.checkTimer = setInterval(() => {
      this.checkConnectionAlive()
    }, this.options.heartbeatCheckIntervalMs)
  }

  private stopHeartbeatCheck(): void {
    if (this.checkTimer !== null) {
      clearInterval(this.checkTimer)
      this.checkTimer = null
    }
  }

  /** 心跳超时判定：超过阈值未收到任何消息 → 强制关闭触发重连 */
  private checkConnectionAlive(): void {
    if (this.userClosed) return
    const socket = this.socket
    if (!socket || socket.readyState !== WS_OPEN) return
    if (Date.now() - this.lastSeenAt > this.options.heartbeatTimeoutMs) {
      try {
        socket.close(4000, 'heartbeat-timeout')
      } catch {
        // 关闭失败按断线处理
        this.handleConnectionFailure()
      }
    }
  }

  /**
   * HEARTBEAT 处理：
   * 1. 回复 HEARTBEAT_ACK（携带本地序列号 + 本地公共状态哈希）
   * 2. 比对服务端哈希，不一致 → 请求全量快照
   */
  private async handleHeartbeat(payload: HeartbeatPayload): Promise<void> {
    const lastSeq = useNetStore.getState().lastSequenceNumber
    const localState = useGameStore.getState().publicState
    const localHash = localState ? await this.hashState(localState) : null

    this.send(MessageType.HEARTBEAT_ACK, {
      sequenceNumber: lastSeq,
      publicStateHash: localHash ?? '',
    })

    const serverHash = payload.publicStateHash
    if (serverHash && serverHash !== NO_SESSION_HASH && localHash !== serverHash) {
      this.requestSnapshot()
    }
  }

  private async hashState(state: unknown): Promise<string> {
    if (this.options.hashFunction) {
      return Promise.resolve(this.options.hashFunction(state))
    }
    return computeStateHash(state)
  }

  // ===== 内部：重连与状态 =====

  private scheduleReconnect(): void {
    const attempts = useNetStore.getState().reconnectAttempts
    const maxAttempts = this.options.maxReconnectAttempts
    if (maxAttempts > 0 && attempts >= maxAttempts) {
      this.setStatus('DISCONNECTED')
      return
    }
    this.setStatus('RECONNECTING')
    const delay = Math.min(
      this.options.reconnectBaseDelayMs * 2 ** attempts,
      this.options.reconnectMaxDelayMs,
    )
    useNetStore.getState().setReconnectAttempts(attempts + 1)
    this.clearReconnectTimer()
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  /** 序列号跳跃/哈希不一致时请求全量快照（带冷却，避免刷屏） */
  private requestSnapshot(): void {
    const roomId = useNetStore.getState().roomId
    if (!roomId) return
    const now = Date.now()
    if (now - this.lastSnapshotRequestAt < this.options.snapshotRequestCooldownMs) {
      return
    }
    this.lastSnapshotRequestAt = now
    this.send(MessageType.REQUEST_SNAPSHOT, { roomId })
  }

  private setStatus(status: ConnectionStatus): void {
    useNetStore.getState().setConnectionStatus(status)
    this.options.onStatusChange?.(status)
  }
}

/** 便捷工厂：连接单例 */
export function createWsClient(options: WsClientOptions): XiyouWsClient {
  return new XiyouWsClient(options)
}
