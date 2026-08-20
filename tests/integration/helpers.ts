/**
 * 集成测试共享工具
 *
 * - TestClient：真实 WebSocket 客户端包装（连接 / 等待消息 / 发送 / 关闭）
 * - createRoomManagerHarness：内存版联机服务装配（房间 + 会话 + 同步 + 防作弊）
 * - FakeSocket：ConnectionManager 可用的内存 socket（捕获出站消息）
 * - 游戏驱动 driver：简单"AI"把一局游戏打完（覆盖脱身/终局/结束路径）
 */

import { AntiCheatValidator } from '@xiyou/server/anti-cheat/validator'
import { GameSession } from '@xiyou/server/game/game-session'
import { ConnectionManager } from '@xiyou/server/network/connection-manager'
import { RoomManager } from '@xiyou/server/rooms/room-manager'
import { StateSyncEngine } from '@xiyou/server/sync/state-sync-engine'
import {
  CardFace,
  CardType,
  Suit,
} from '@xiyou/shared'
import { WebSocket } from 'ws'

import type { GameStateSnapshot } from '@xiyou/shared'

// ===== 真实 WebSocket 客户端 =====

export interface TestClient {
  ws: WebSocket
  /** 已收到的全部消息 */
  messages: Record<string, unknown>[]
  /** 等待满足条件的下一条消息 */
  waitFor: (predicate: (msg: Record<string, unknown>) => boolean, timeoutMs?: number) => Promise<Record<string, unknown>>
  /** 等待指定类型消息 */
  waitForType: (type: string, timeoutMs?: number) => Promise<Record<string, unknown>>
  send: (obj: unknown) => void
  close: () => Promise<void>
}

/** 连接测试服务器，返回消息收集客户端 */
export function connect(port: number, timeoutMs = 5000): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`)

    const messages: Record<string, unknown>[] = []
    const waiters: Array<{
      predicate: (m: Record<string, unknown>) => boolean
      resolve: (m: Record<string, unknown>) => void
      timer: ReturnType<typeof setTimeout>
    }> = []

    const client: TestClient = {
      ws,
      messages,
      waitFor(predicate, t = timeoutMs) {
        return waitForMessage(messages, waiters, predicate, t)
      },
      waitForType(type, t = timeoutMs) {
        return waitForMessage(messages, waiters, (m) => m.type === type, t)
      },
      send(obj: unknown) {
        ws.send(JSON.stringify(obj))
      },
      close() {
        return new Promise<void>((res) => {
          if (ws.readyState === WebSocket.CLOSED) {
            res()
            return
          }
          ws.once('close', () => res())
          try {
            ws.close()
          } catch {
            res()
          }
        })
      },
    }

    ws.on('open', () => resolve(client))
    ws.on('error', (err) => reject(err))
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as Record<string, unknown>
      messages.push(msg)
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i]
        if (w.predicate(msg)) {
          clearTimeout(w.timer)
          waiters.splice(i, 1)
          w.resolve(msg)
          break
        }
      }
    })
  })
}

/** 等待满足条件的消息（含已到达的历史消息） */
function waitForMessage(
  messages: Record<string, unknown>[],
  waiters: Array<{
    predicate: (m: Record<string, unknown>) => boolean
    resolve: (m: Record<string, unknown>) => void
    timer: ReturnType<typeof setTimeout>
  }>,
  predicate: (m: Record<string, unknown>) => boolean,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  return new Promise((res, rej) => {
    const existing = messages.find(predicate)
    if (existing) {
      res(existing)
      return
    }
    const timer = setTimeout(() => {
      const idx = waiters.indexOf(waiter)
      if (idx >= 0) waiters.splice(idx, 1)
      rej(new Error(`waitFor 超时(${timeoutMs}ms)`) as Error)
    }, timeoutMs)
    // 挂起的等待计时器不阻止 vitest 进程退出
    timer.unref?.()
    const waiter = { predicate, resolve: res, timer }
    waiters.push(waiter)
  })
}

/** 快速等待指定毫秒（真实计时） */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ===== 内存版联机服务装配 =====

/** 内存 socket：捕获所有出站消息 */
export class FakeSocket {
  readyState = 1 // WebSocket.OPEN
  sent: string[] = []
  closed = false

  send(data: string): void {
    this.sent.push(data)
  }

  close(_code?: number, _reason?: string): void {
    this.closed = true
    this.readyState = 3 // CLOSED
  }
}

export interface HarnessOptions {
  turnTimeoutMs?: number
  frequentDisconnectTimeoutMs?: number
  frequentDisconnectThreshold?: number
  lobbySeatHoldMs?: number
  /** 注入随机数生成器（邀请码/起始玩家，测试可复现） */
  rng?: () => number
}

export interface Harness {
  connections: ConnectionManager
  sync: StateSyncEngine
  antiCheat: AntiCheatValidator
  rooms: RoomManager
  /** connectionId → FakeSocket（捕获出站消息） */
  sockets: Map<string, FakeSocket>
  /** 注册 N 个在线连接，返回各连接的 connectionId */
  registerConnections: (n: number) => string[]
  /** 创建满员房间（全部在线并准备），返回各座位的 connectionId */
  setupRoom: (playerCount: number, maxPlayers?: number) => { connectionIds: string[]; roomId: string }
  /** 创建大厅房间（WAITING，已绑定连接，未准备），返回各座位的 connectionId */
  setupLobby: (playerCount: number, maxPlayers?: number) => {
    connectionIds: string[]
    roomId: string
    inviteCode: string
  }
  /** 解析某连接收到的全部出站消息 */
  messagesOf: (connectionId: string) => Record<string, unknown>[]
}

export function createHarness(options: HarnessOptions = {}): Harness {
  const connections = new ConnectionManager()
  const sync = new StateSyncEngine(connections)
  const antiCheat = new AntiCheatValidator()
  const socketByConnectionId = new Map<string, FakeSocket>()
  const rooms = new RoomManager(
    {
      config: { lobbySeatHoldMs: options.lobbySeatHoldMs ?? 300_000 },
      createSession: (room, gameId) =>
        new GameSession({
          room,
          gameId,
          sync,
          antiCheat,
          config: {
            turnTimeoutMs: options.turnTimeoutMs ?? 60_000,
            frequentDisconnectTimeoutMs: options.frequentDisconnectTimeoutMs ?? 30_000,
            frequentDisconnectThreshold: options.frequentDisconnectThreshold ?? 5,
          },
        }),
    },
    options.rng,
  )

  return {
    connections,
    sync,
    antiCheat,
    rooms,
    sockets: socketByConnectionId,
    registerConnections(n) {
      const ids: string[] = []
      for (let i = 0; i < n; i++) {
        const socket = new FakeSocket()
        const info = connections.register(socket as unknown as WebSocket)
        socketByConnectionId.set(info.connectionId, socket)
        ids.push(info.connectionId)
      }
      return ids
    },
    setupRoom(playerCount, maxPlayers = 12) {
      const ids = this.registerConnections(playerCount)
      const room = rooms.createRoom('房主', maxPlayers, ids[0])
      for (let i = 1; i < playerCount; i++) {
        const r = rooms.joinRoom(room.inviteCode, `玩家${i}`, ids[i])
        if (!r.success || !r.room) throw new Error(`加入房间失败: ${r.error}`)
      }
      // 绑定每个连接到座位（掉线/重连处理依赖 ConnectionInfo.roomId/seatIndex）
      for (let i = 0; i < ids.length; i++) {
        connections.bind(ids[i], room.roomId, i)
      }
      for (const p of rooms.getRoom(room.roomId)?.players ?? []) {
        if (p.seatIndex !== 0) {
          rooms.setReady(room.roomId, p.seatIndex, true)
        }
      }
      return { connectionIds: ids, roomId: room.roomId }
    },
    setupLobby(playerCount, maxPlayers = 12) {
      const ids = this.registerConnections(playerCount)
      const room = rooms.createRoom('房主', maxPlayers, ids[0])
      for (let i = 1; i < playerCount; i++) {
        const r = rooms.joinRoom(room.inviteCode, `玩家${i}`, ids[i])
        if (!r.success || !r.room) throw new Error(`加入房间失败: ${r.error}`)
      }
      for (let i = 0; i < ids.length; i++) {
        connections.bind(ids[i], room.roomId, i)
      }
      return { connectionIds: ids, roomId: room.roomId, inviteCode: room.inviteCode }
    },
    messagesOf(connectionId) {
      return parseSent(socketByConnectionId.get(connectionId) ?? new FakeSocket())
    },
  }
}

/** 从 FakeSocket 取全部出站消息（已解析） */
export function parseSent(socket: FakeSocket): Record<string, unknown>[] {
  return socket.sent.map((s) => JSON.parse(s) as Record<string, unknown>)
}

// ===== 游戏驱动（简单 AI：出第一张可出的牌，否则弃牌） =====

/**
 * 简单 AI 驱动一局游戏直至结束。
 * - 当前玩家：session.getCurrentPlayerSeat()
 * - 有可出牌（非万能）→ 出第一张；只有万能 → 化身 A；无可出 → 弃牌
 * @returns 到达终局/结束前的动作次数（守卫上限内）
 */
export function driveGameToEnd(session: GameSession, maxMoves = 600): number {
  let moves = 0
  while (!session.isGameOver() && moves < maxMoves) {
    const seat = session.getCurrentPlayerSeat()
    driveOneTurn(session, seat)
    moves += 1
  }
  return moves
}

/** 驱动单个回合动作（返回执行的动作） */
export function driveOneTurn(
  session: GameSession,
  seat: number,
): 'PLAY' | 'PASS' {
  const playable = session.getPlayableCards(seat)
  const hand = session.getFullSnapshot(seat).private.myHand
  const nonWildPlayable = playable.filter((id) => {
    const card = hand.find((c) => c.cardId === id)
    return card !== undefined && !card.isWild
  })

  if (nonWildPlayable.length > 0) {
    session.handlePlayAction(seat, [nonWildPlayable[0]])
    return 'PLAY'
  }

  const wild = hand.find((c) => c.isWild)
  if (wild) {
    session.handlePlayAction(seat, [wild.cardId], [
      {
        wildCard: wild,
        transformToType: CardType.SKILL,
        transformToFace: CardFace.ACE,
        transformToSuit: Suit.NONE,
      },
    ])
    return 'PLAY'
  }

  session.handlePassAction(seat)
  return 'PASS'
}

/** 从快照取某玩家手牌 */
export function getHand(snapshot: GameStateSnapshot): GameStateSnapshot['private']['myHand'] {
  return snapshot.private.myHand
}
