/**
 * EP-07-02 测试证据：WebSocket 客户端逻辑（Fake WebSocket）
 *
 * 覆盖：
 *   - 连接生命周期：connect / open / send / close / 状态机
 *   - 序列号：按序处理 / 乱序缓冲重排 / 重复丢弃 / 跳跃请求快照
 *   - 心跳：HEARTBEAT → HEARTBEAT_ACK（携带本地序列号与哈希）；哈希不一致请求快照
 *   - 心跳超时触发重连；指数退避（1s→2s→4s）；重连携带 reconnectToken
 *   - 消息订阅 onMessage / 退订
 *
 * 运行：pnpm test:unit
 */
import {
  XiyouWsClient,
  type WsClientOptions,
} from '@xiyou/client/network/ws-client'
import { useGameStore } from '@xiyou/client/stores/game-store'
import { useNetStore } from '@xiyou/client/stores/net-store'
import { useUiStore } from '@xiyou/client/stores/ui-store'
import {
  GamePhase,
  MessageType,
  PlayDirection,
  RoomState,
  type PublicGameState,
  type Room,
  type WebSocketMessage,
} from '@xiyou/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'


// ===== Fake WebSocket =====

type Listener = (event: unknown) => void

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 3

  url: string
  readyState = FakeWebSocket.CONNECTING
  sent: string[] = []
  closeCalled = false
  private readonly listeners = new Map<string, Listener[]>()

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  addEventListener(type: string, cb: Listener): void {
    const list = this.listeners.get(type) ?? []
    list.push(cb)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, cb: Listener): void {
    const list = (this.listeners.get(type) ?? []).filter((l) => l !== cb)
    this.listeners.set(type, list)
  }

  private emit(type: string, event: unknown): void {
    for (const cb of this.listeners.get(type) ?? []) cb(event)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(code = 1000, reason = ''): void {
    this.closeCalled = true
    this.readyState = FakeWebSocket.CLOSED
    this.emit('close', { code, reason })
  }

  // ---- 测试控制 ----

  open(): void {
    this.readyState = FakeWebSocket.OPEN
    this.emit('open', {})
  }

  receive(message: object): void {
    this.emit('message', { data: JSON.stringify(message) })
  }

  fail(): void {
    this.readyState = FakeWebSocket.CLOSED
    this.emit('close', { code: 1006, reason: 'abnormal' })
  }

  lastSentMessage(): { type: string; payload: unknown } | null {
    if (this.sent.length === 0) return null
    return JSON.parse(this.sent[this.sent.length - 1]) as {
      type: string
      payload: unknown
    }
  }

  sentTypes(): string[] {
    return this.sent.map(
      (raw) => (JSON.parse(raw) as { type: string }).type,
    )
  }
}

// ===== 工具 =====

function makeMessage<T extends MessageType>(
  type: T,
  payload: object,
  sequenceNumber: number,
): WebSocketMessage {
  return {
    type,
    targetPlayer: 'me',
    payload,
    timestamp: Date.now(),
    sequenceNumber,
  }
}

function makePublicState(overrides: Partial<PublicGameState> = {}): PublicGameState {
  return {
    phase: GamePhase.PLAYING,
    currentPlayerSeat: 0,
    direction: PlayDirection.CLOCKWISE,
    isFirstPlayOfRound: false,
    tableCards: [],
    topCard: null,
    players: [],
    roundCount: 1,
    ...overrides,
  }
}

function makeRoom(): Room {
  return {
    roomId: 'room-1',
    inviteCode: 'ABC123',
    hostSeat: 0,
    roomState: RoomState.WAITING,
    players: [],
    maxPlayers: 8,
    minPlayers: 4,
    createdAt: 1,
    currentGameId: null,
  }
}

/** 冲刷微任务（handleHeartbeat 内部 await 链） */
function flushMicrotasks(): Promise<void> {
  return Promise.resolve().then(() => Promise.resolve())
}

function makeClient(options: Partial<WsClientOptions> = {}): XiyouWsClient {
  return new XiyouWsClient({
    url: 'ws://localhost:5173/ws',
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    hashFunction: () => 'local-hash',
    ...options,
  })
}

function resetAll(): void {
  FakeWebSocket.instances = []
  useGameStore.getState().resetGame()
  useNetStore.getState().resetNet()
  useUiStore.setState({
    selectedCardIds: [],
    wildTransforms: [],
    showRestraintCard: false,
    showWildPanel: false,
    showPassConfirm: false,
    tutorialState: useUiStore.getState().tutorialState,
    settings: useUiStore.getState().settings,
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  resetAll()
})

afterEach(() => {
  vi.useRealTimers()
})

// ===== 连接生命周期 =====

describe('XiyouWsClient — 连接生命周期', () => {
  it('connect → open 后状态为 CONNECTED，send 可发送', () => {
    const client = makeClient()
    client.connect()
    expect(useNetStore.getState().connectionStatus).toBe('CONNECTING')

    const ws = FakeWebSocket.instances[0]
    ws.open()
    expect(useNetStore.getState().connectionStatus).toBe('CONNECTED')

    const ok = client.send(MessageType.ACTION_PASS, {})
    expect(ok).toBe(true)
    expect(ws.lastSentMessage()).toEqual({
      type: MessageType.ACTION_PASS,
      payload: {},
    })
  })

  it('未连接时 send 返回 false', () => {
    const client = makeClient()
    expect(client.send(MessageType.ACTION_PASS, {})).toBe(false)
    expect(client.isConnected()).toBe(false)
  })

  it('close() 主动断开置 DISCONNECTED 且不触发重连', () => {
    const client = makeClient()
    client.connect()
    FakeWebSocket.instances[0].open()
    client.close()

    expect(useNetStore.getState().connectionStatus).toBe('DISCONNECTED')
    expect(FakeWebSocket.instances[0].closeCalled).toBe(true)
    vi.advanceTimersByTime(10000)
    expect(FakeWebSocket.instances.length).toBe(1)
  })

  it('onMessage 订阅并支持退订', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    const received: MessageType[] = []
    const unsub = client.onMessage((m) => received.push(m.type))

    ws.receive(makeMessage(MessageType.GAME_OVER, { finalRanking: [], winner: 0, reason: 'x' }, 1))
    expect(received).toEqual([MessageType.GAME_OVER])

    unsub()
    ws.receive(makeMessage(MessageType.GAME_OVER, { finalRanking: [], winner: 0, reason: 'x' }, 2))
    expect(received).toEqual([MessageType.GAME_OVER])
  })
})

// ===== 序列号处理 =====

describe('XiyouWsClient — 序列号校验与乱序重排', () => {
  it('按序消息依次处理并写入 store', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(
      makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 1),
    )
    expect(useGameStore.getState().phase).toBe(GamePhase.PLAYING)
    expect(useNetStore.getState().lastSequenceNumber).toBe(1)

    ws.receive(
      makeMessage(
        MessageType.STATE_PUBLIC,
        makePublicState({ phase: GamePhase.ENDGAME }),
        2,
      ),
    )
    expect(useGameStore.getState().phase).toBe(GamePhase.ENDGAME)
    expect(useNetStore.getState().lastSequenceNumber).toBe(2)
  })

  it('乱序消息缓冲并按序重排（先收 seq2 后收 seq1）', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    const received: MessageType[] = []
    client.onMessage((m) => received.push(m.type))

    // 先收到 seq2（跳跃 → 缓冲）
    ws.receive(
      makeMessage(
        MessageType.STATE_PUBLIC,
        makePublicState({ phase: GamePhase.ENDGAME }),
        2,
      ),
    )
    expect(received).toEqual([])
    expect(useGameStore.getState().phase).toBe(GamePhase.WAITING)
    expect(useNetStore.getState().lastSequenceNumber).toBe(0)

    // 再收到 seq1 → 补位消费 seq2
    ws.receive(
      makeMessage(
        MessageType.STATE_PUBLIC,
        makePublicState({ phase: GamePhase.PLAYING }),
        1,
      ),
    )
    expect(received).toEqual([MessageType.STATE_PUBLIC, MessageType.STATE_PUBLIC])
    expect(useGameStore.getState().phase).toBe(GamePhase.ENDGAME)
    expect(useNetStore.getState().lastSequenceNumber).toBe(2)
  })

  it('重复/过期消息被丢弃', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    let count = 0
    client.onMessage(() => {
      count += 1
    })

    ws.receive(makeMessage(MessageType.TURN_NOTIFICATION, { yourSeat: 0, topCard: null, isFirstPlayOfRound: true, playableCardIds: [] }, 1))
    ws.receive(makeMessage(MessageType.TURN_NOTIFICATION, { yourSeat: 0, topCard: null, isFirstPlayOfRound: true, playableCardIds: [] }, 1))
    ws.receive(makeMessage(MessageType.TURN_NOTIFICATION, { yourSeat: 0, topCard: null, isFirstPlayOfRound: true, playableCardIds: [] }, 0))

    expect(count).toBe(1)
    expect(useNetStore.getState().lastSequenceNumber).toBe(1)
  })

  it('序列号跳跃时请求 STATE_SNAPSHOT（有房间上下文）', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    // 建立房间（seq1）
    ws.receive(
      makeMessage(
        MessageType.ROOM_CREATED,
        { room: makeRoom(), yourSeat: 0, reconnectToken: 'tok' },
        1,
      ),
    )
    expect(useNetStore.getState().roomId).toBe('room-1')

    // 跳跃到 seq5 → 请求快照
    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 5))
    expect(ws.sentTypes()).toContain(MessageType.REQUEST_SNAPSHOT)
    expect(ws.lastSentMessage()).toEqual({
      type: MessageType.REQUEST_SNAPSHOT,
      payload: { roomId: 'room-1' },
    })
  })

  it('快照请求带冷却（不刷屏）', () => {
    const client = makeClient({
      snapshotRequestCooldownMs: 3000,
    })
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(makeMessage(MessageType.ROOM_CREATED, { room: makeRoom(), yourSeat: 0, reconnectToken: 'tok' }, 1))
    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 5))
    expect(ws.sentTypes().filter((t) => t === MessageType.REQUEST_SNAPSHOT)).toHaveLength(1)

    // 冷却期内再次跳跃 → 不再请求
    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 7))
    expect(ws.sentTypes().filter((t) => t === MessageType.REQUEST_SNAPSHOT)).toHaveLength(1)
  })
})

// ===== 心跳与哈希 =====

describe('XiyouWsClient — 心跳与公共状态哈希比对', () => {
  it('收到 HEARTBEAT 回复 HEARTBEAT_ACK（携带本地序列号与哈希）', async () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 1))
    expect(useGameStore.getState().publicState).not.toBeNull()

    ws.receive(
      makeMessage(
        MessageType.HEARTBEAT,
        { publicStateHash: 'server-hash', sequenceNumber: 1 },
        2,
      ),
    )
    await flushMicrotasks()

    const ack = ws.sentTypes().includes(MessageType.HEARTBEAT_ACK)
    expect(ack).toBe(true)
    const ackMsg = ws.sent
      .map((raw) => JSON.parse(raw) as { type: string; payload: Record<string, unknown> })
      .find((m) => m.type === MessageType.HEARTBEAT_ACK)
    expect(ackMsg?.payload).toEqual({
      // 客户端回报本地最近已处理序列号（含刚处理的 HEARTBEAT 自身）
      sequenceNumber: 2,
      publicStateHash: 'local-hash',
    })
  })

  it('哈希不一致 → 请求全量快照', async () => {
    const client = makeClient({ hashFunction: () => 'local-hash' })
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(makeMessage(MessageType.ROOM_CREATED, { room: makeRoom(), yourSeat: 0, reconnectToken: 'tok' }, 1))
    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 2))

    ws.receive(
      makeMessage(MessageType.HEARTBEAT, { publicStateHash: 'server-hash', sequenceNumber: 2 }, 3),
    )
    await flushMicrotasks()
    expect(ws.sentTypes()).toContain(MessageType.REQUEST_SNAPSHOT)
  })

  it('哈希一致 → 不请求快照', async () => {
    const client = makeClient({ hashFunction: () => 'same-hash' })
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(makeMessage(MessageType.ROOM_CREATED, { room: makeRoom(), yourSeat: 0, reconnectToken: 'tok' }, 1))
    ws.receive(makeMessage(MessageType.STATE_PUBLIC, makePublicState(), 2))

    ws.receive(
      makeMessage(MessageType.HEARTBEAT, { publicStateHash: 'same-hash', sequenceNumber: 2 }, 3),
    )
    await flushMicrotasks()
    expect(ws.sentTypes()).not.toContain(MessageType.REQUEST_SNAPSHOT)
  })

  it('心跳超时（无任何消息）→ 强制关闭连接并触发重连', () => {
    const client = makeClient({
      heartbeatTimeoutMs: 30000,
      heartbeatCheckIntervalMs: 5000,
      reconnectBaseDelayMs: 1000,
    })
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()
    expect(useNetStore.getState().connectionStatus).toBe('CONNECTED')

    // 30s 整未超时，35s 超时
    vi.advanceTimersByTime(30000)
    expect(ws.closeCalled).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(ws.closeCalled).toBe(true)
    expect(useNetStore.getState().connectionStatus).toBe('RECONNECTING')

    // 退避 1s 后重连
    vi.advanceTimersByTime(1000)
    expect(FakeWebSocket.instances.length).toBe(2)
  })
})

// ===== 重连 =====

describe('XiyouWsClient — 指数退避重连', () => {
  it('断线后按 1s→2s→4s 指数退避重连', () => {
    const client = makeClient({
      reconnectBaseDelayMs: 1000,
      reconnectMaxDelayMs: 4000,
    })
    client.connect()
    FakeWebSocket.instances[0].open()

    // 第一次断线：退避 1s
    FakeWebSocket.instances[0].fail()
    expect(useNetStore.getState().connectionStatus).toBe('RECONNECTING')
    expect(useNetStore.getState().reconnectAttempts).toBe(1)
    vi.advanceTimersByTime(999)
    expect(FakeWebSocket.instances.length).toBe(1)
    vi.advanceTimersByTime(1)
    expect(FakeWebSocket.instances.length).toBe(2)

    // 未连接即断线：退避 2s
    FakeWebSocket.instances[1].fail()
    expect(useNetStore.getState().reconnectAttempts).toBe(2)
    vi.advanceTimersByTime(1999)
    expect(FakeWebSocket.instances.length).toBe(2)
    vi.advanceTimersByTime(1)
    expect(FakeWebSocket.instances.length).toBe(3)

    // 未连接即断线：退避 4s（达上限）
    FakeWebSocket.instances[2].fail()
    expect(useNetStore.getState().reconnectAttempts).toBe(3)
    vi.advanceTimersByTime(4000)
    expect(FakeWebSocket.instances.length).toBe(4)
  })

  it('重连成功后重置重连计数', () => {
    const client = makeClient({ reconnectBaseDelayMs: 1000 })
    client.connect()
    FakeWebSocket.instances[0].open()

    FakeWebSocket.instances[0].fail()
    expect(useNetStore.getState().reconnectAttempts).toBe(1)
    vi.advanceTimersByTime(1000)
    FakeWebSocket.instances[1].open()

    expect(useNetStore.getState().connectionStatus).toBe('CONNECTED')
    expect(useNetStore.getState().reconnectAttempts).toBe(0)
  })

  it('重连时携带 reconnectToken（sessionStorage 会话恢复）', () => {
    const client = makeClient({ reconnectBaseDelayMs: 1000 })
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    // 建立会话（ROOM_CREATED 下发 reconnectToken）
    ws.receive(
      makeMessage(
        MessageType.ROOM_CREATED,
        { room: makeRoom(), yourSeat: 3, reconnectToken: 'token-abc' },
        1,
      ),
    )

    ws.fail()
    vi.advanceTimersByTime(1000)
    const ws2 = FakeWebSocket.instances[1]
    ws2.open()

    const reconnectMsg = ws2.sent
      .map((raw) => JSON.parse(raw) as { type: string; payload: Record<string, unknown> })
      .find((m) => m.type === MessageType.RECONNECT)
    expect(reconnectMsg?.payload).toEqual({
      roomId: 'room-1',
      seatIndex: 3,
      reconnectToken: 'token-abc',
    })
  })

  it('达到最大重连次数后进入 DISCONNECTED', () => {
    const client = makeClient({
      reconnectBaseDelayMs: 1000,
      maxReconnectAttempts: 2,
    })
    client.connect()
    FakeWebSocket.instances[0].open()

    FakeWebSocket.instances[0].fail() // attempts=1
    vi.advanceTimersByTime(1000)
    FakeWebSocket.instances[1].fail() // attempts=2（达上限）
    expect(useNetStore.getState().reconnectAttempts).toBe(2)
    expect(useNetStore.getState().connectionStatus).toBe('RECONNECTING')

    // 第二次退避后仍会尝试最后一次连接
    vi.advanceTimersByTime(2000)
    expect(FakeWebSocket.instances.length).toBe(3)

    // 最后一次连接也失败 → 达到上限 → DISCONNECTED（计数不再增长）
    FakeWebSocket.instances[2].fail()
    expect(useNetStore.getState().reconnectAttempts).toBe(2)
    expect(useNetStore.getState().connectionStatus).toBe('DISCONNECTED')
  })
})

// ===== 状态写入 =====

describe('XiyouWsClient — 消息写入 store', () => {
  it('ROOM_CREATED 写入 netStore 并保存重连会话', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(
      makeMessage(
        MessageType.ROOM_CREATED,
        { room: makeRoom(), yourSeat: 0, reconnectToken: 'tok-1' },
        1,
      ),
    )

    const net = useNetStore.getState()
    expect(net.room?.roomId).toBe('room-1')
    expect(net.inviteCode).toBe('ABC123')
    expect(net.mySeat).toBe(0)
    expect(client.loadSession()).toEqual({
      roomId: 'room-1',
      seatIndex: 0,
      reconnectToken: 'tok-1',
    })
  })

  it('STATE_PRIVATE 写入 myHand / mySeat', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(
      makeMessage(
        MessageType.STATE_PRIVATE,
        { myHand: [], mySeat: 2 },
        1,
      ),
    )
    expect(useGameStore.getState().mySeat).toBe(2)
    expect(useGameStore.getState().myHand).toEqual([])
  })

  it('TURN_NOTIFICATION 写入可出牌列表', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(
      makeMessage(
        MessageType.TURN_NOTIFICATION,
        { yourSeat: 1, topCard: null, isFirstPlayOfRound: true, playableCardIds: ['c1', 'c2'] },
        1,
      ),
    )
    expect(useGameStore.getState().isMyTurn).toBe(true)
    expect(useGameStore.getState().playableCardIds).toEqual(['c1', 'c2'])
  })

  it('STATE_SNAPSHOT 全量恢复', () => {
    const client = makeClient()
    client.connect()
    const ws = FakeWebSocket.instances[0]
    ws.open()

    ws.receive(
      makeMessage(
        MessageType.STATE_SNAPSHOT,
        {
          public: makePublicState({ phase: GamePhase.GAME_OVER }),
          private: { myHand: [], mySeat: 0 },
        },
        1,
      ),
    )
    expect(useGameStore.getState().phase).toBe(GamePhase.GAME_OVER)
    expect(useGameStore.getState().publicState?.phase).toBe(GamePhase.GAME_OVER)
  })
})
