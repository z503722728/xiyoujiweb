/**
 * EP-06-06 / EP-06-07 集成测试：掉线处理与重连机制
 *
 * 覆盖：他人回合掉线、自己回合掉线（计时器继续）、超时 FORCE_PASS、
 * 大厅掉线 5 分钟保留、房主转移、重连身份校验（token）、全量快照恢复、
 * 重连恢复剩余时间（不重置）、频繁掉线缩短超时。
 */


import { DisconnectHandler } from '@xiyou/server/rooms/disconnect-handler'
import { ReconnectHandler } from '@xiyou/server/rooms/reconnect-handler'
import { MessageType, RoomState } from '@xiyou/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHarness, type Harness } from './helpers'

import type { GameStateSnapshot } from '@xiyou/shared'

interface DisconnectFixture {
  h: Harness
  disconnectHandler: DisconnectHandler
  reconnectHandler: ReconnectHandler
}

function setupDisconnect(
  overrides: { turnTimeoutMs?: number; frequentDisconnectThreshold?: number; lobbySeatHoldMs?: number } = {},
): DisconnectFixture {
  const h = createHarness({
    turnTimeoutMs: overrides.turnTimeoutMs ?? 60_000,
    frequentDisconnectTimeoutMs: 30_000,
    frequentDisconnectThreshold: overrides.frequentDisconnectThreshold ?? 5,
    lobbySeatHoldMs: overrides.lobbySeatHoldMs ?? 5_000,
  })
  const disconnectHandler = new DisconnectHandler({
    rooms: h.rooms,
    connections: h.connections,
    sync: h.sync,
    config: {
      lobbySeatHoldMs: overrides.lobbySeatHoldMs ?? 5_000,
      frequentDisconnectThreshold: overrides.frequentDisconnectThreshold ?? 5,
    },
  })
  const reconnectHandler = new ReconnectHandler({ rooms: h.rooms, connections: h.connections, sync: h.sync })
  return { h, disconnectHandler, reconnectHandler }
}

/** 4 人局开始并返回 { session, ids, roomId } */
function startGame(fx: DisconnectFixture): { session: ReturnType<Harness['rooms']['getSession']>; ids: string[]; roomId: string } {
  const { connectionIds: ids, roomId } = fx.h.setupRoom(4)
  fx.h.rooms.startGame(roomId, ids[0])
  const session = fx.h.rooms.getSession(roomId)
  if (!session) throw new Error('会话不存在')
  session.initGame()
  return { session, ids, roomId }
}

describe('EP-06-06/07 掉线与重连', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('他人回合掉线：标记离线、广播 PLAYER_DISCONNECTED、计数+1', () => {
    const fx = setupDisconnect()
    const { session, ids, roomId } = startGame(fx)

    const current = session.getCurrentPlayerSeat()
    const offlineSeat = (current + 1) % 4
    const room = fx.h.rooms.getRoom(roomId) as NonNullable<ReturnType<Harness['rooms']['getRoom']>>

    fx.disconnectHandler.handleDisconnect(ids[offlineSeat])

    expect(room.players[offlineSeat].isOnline).toBe(false)
    expect(session.getDisconnectCount(offlineSeat)).toBe(1)

    // 广播 PLAYER_DISCONNECTED
    const msgs = fx.h.messagesOf(ids[current])
    expect(msgs.some((m) => m.type === MessageType.PLAYER_DISCONNECTED)).toBe(true)
    // 公共状态同步 isOnline=false
    const publicState = session.getPublicState()
    expect(publicState.players[offlineSeat].isOnline).toBe(false)

    // 游戏继续：当前玩家仍可出牌
    const playable = session.getPlayableCards(current)
    expect(playable.length).toBeGreaterThan(0)
  })

  it('自己回合掉线：计时器继续运行，超时 FORCE_PASS 自动弃牌', () => {
    const fx = setupDisconnect({ turnTimeoutMs: 60_000 })
    const { session, ids } = startGame(fx)

    const seat = session.getCurrentPlayerSeat()
    fx.disconnectHandler.handleDisconnect(ids[seat])

    expect(session.isTurnTimerRunning(seat)).toBe(true)

    vi.advanceTimersByTime(60_000)

    // 自动弃牌：弃牌者成为新回合起始（仍是该座位），PASS_RESULT 广播
    expect(session.getCurrentPlayerSeat()).toBe(seat)
    expect(session.getPublicState().isFirstPlayOfRound).toBe(true)
    const msgs = fx.h.messagesOf(ids[(seat + 1) % 4])
    const passResults = msgs.filter((m) => m.type === MessageType.PASS_RESULT)
    expect(passResults.length).toBe(1)
  })

  it('重连：token 校验成功 → 恢复在线、全量快照、广播 PLAYER_RECONNECTED', () => {
    const fx = setupDisconnect()
    const { session, ids, roomId } = startGame(fx)

    const offlineSeat = (session.getCurrentPlayerSeat() + 1) % 4
    const token = fx.h.rooms.getToken(roomId, offlineSeat) as string
    fx.disconnectHandler.handleDisconnect(ids[offlineSeat])

    const newIds = fx.h.registerConnections(1)
    const result = fx.reconnectHandler.handleReconnect(newIds[0], roomId, offlineSeat, token)

    expect(result.ok).toBe(true)
    expect(result.fullSnapshotRequired).toBe(true)
    const room = fx.h.rooms.getRoom(roomId) as NonNullable<ReturnType<Harness['rooms']['getRoom']>>
    expect(room.players[offlineSeat].isOnline).toBe(true)
    expect(room.players[offlineSeat].connectionId).toBe(newIds[0])

    // 全量快照
    const msgs = fx.h.messagesOf(newIds[0])
    const snapshot = msgs.find((m) => m.type === MessageType.STATE_SNAPSHOT) as {
      payload: GameStateSnapshot
    }
    expect(snapshot).toBeDefined()
    expect(snapshot.payload.private.mySeat).toBe(offlineSeat)

    // 广播 PLAYER_RECONNECTED
    const otherMsgs = fx.h.messagesOf(ids[(offlineSeat + 1) % 4])
    expect(otherMsgs.some((m) => m.type === MessageType.PLAYER_RECONNECTED)).toBe(true)
  })

  it('重连：token 不匹配 → SEAT_MISMATCH', () => {
    const fx = setupDisconnect()
    const { session, ids, roomId } = startGame(fx)

    const offlineSeat = (session.getCurrentPlayerSeat() + 1) % 4
    fx.disconnectHandler.handleDisconnect(ids[offlineSeat])

    const newIds = fx.h.registerConnections(1)
    const result = fx.reconnectHandler.handleReconnect(newIds[0], roomId, offlineSeat, 'wrong-token')

    expect(result.ok).toBe(false)
    expect(result.error).toBe('SEAT_MISMATCH')
  })

  it('重连：座位号不匹配 → SEAT_MISMATCH；房间不存在 → ROOM_NOT_FOUND', () => {
    const fx = setupDisconnect()
    const { session, ids, roomId } = startGame(fx)

    const seat = session.getCurrentPlayerSeat()
    const token = fx.h.rooms.getToken(roomId, seat) as string
    fx.disconnectHandler.handleDisconnect(ids[seat])

    const newIds = fx.h.registerConnections(2)

    const badSeat = fx.reconnectHandler.handleReconnect(newIds[0], roomId, 99, token)
    expect(badSeat.ok).toBe(false)
    expect(badSeat.error).toBe('SEAT_MISMATCH')

    const noRoom = fx.reconnectHandler.handleReconnect(newIds[1], 'no-such-room', seat, token)
    expect(noRoom.ok).toBe(false)
    expect(noRoom.error).toBe('ROOM_NOT_FOUND')
  })

  it('重连：座位已被占用（顶号）→ SEAT_TAKEN', () => {
    const fx = setupDisconnect()
    const { session, roomId } = startGame(fx)

    const seat = session.getCurrentPlayerSeat()
    const token = fx.h.rooms.getToken(roomId, seat) as string

    // 未掉线直接重连 → 拒绝顶号
    const newIds = fx.h.registerConnections(1)
    const result = fx.reconnectHandler.handleReconnect(newIds[0], roomId, seat, token)
    expect(result.ok).toBe(false)
    expect(result.error).toBe('SEAT_TAKEN')
  })

  it('重连恢复剩余时间：计时器不重置', () => {
    const fx = setupDisconnect({ turnTimeoutMs: 60_000 })
    const { session, ids, roomId } = startGame(fx)

    const seat = session.getCurrentPlayerSeat()
    const token = fx.h.rooms.getToken(roomId, seat) as string
    fx.disconnectHandler.handleDisconnect(ids[seat])

    // 计时器已运行 10s
    vi.advanceTimersByTime(10_000)
    expect(session.getTurnRemainingMs(seat)).toBe(50_000)

    const newIds = fx.h.registerConnections(1)
    const result = fx.reconnectHandler.handleReconnect(newIds[0], roomId, seat, token)
    expect(result.ok).toBe(true)

    // 未重置：剩余时间仍是 50s
    expect(session.isTurnTimerRunning(seat)).toBe(true)
    expect(session.getTurnRemainingMs(seat)).toBe(50_000)

    // 重发 TURN_NOTIFICATION
    const msgs = fx.h.messagesOf(newIds[0])
    expect(msgs.some((m) => m.type === MessageType.TURN_NOTIFICATION)).toBe(true)
  })

  it('大厅掉线：保留 5 分钟超时移除', () => {
    const fx = setupDisconnect({ lobbySeatHoldMs: 5_000 })
    const h = fx.h
    const { connectionIds: ids, roomId } = h.setupLobby(3)
    const room = h.rooms.getRoom(roomId) as NonNullable<ReturnType<Harness['rooms']['getRoom']>>

    fx.disconnectHandler.handleDisconnect(ids[1])
    expect(room.players).toHaveLength(3)
    expect(room.players[1].isOnline).toBe(false)

    vi.advanceTimersByTime(5_000)

    expect(room.players).toHaveLength(2)
    expect(room.players.map((p) => p.displayName)).not.toContain('玩家1')
  })

  it('大厅房主掉线：权限转移给最早加入的在线玩家', () => {
    const fx = setupDisconnect()
    const h = fx.h
    const { connectionIds: ids, roomId } = h.setupLobby(3)
    const room = h.rooms.getRoom(roomId) as NonNullable<ReturnType<Harness['rooms']['getRoom']>>

    fx.disconnectHandler.handleDisconnect(ids[0]) // 房主掉线

    expect(room.hostSeat).toBe(1)
    expect(room.players[1].isHost).toBe(true)
  })

  it('频繁掉线（≥5 次/局）→ 下次出牌超时缩短至 30s', () => {
    const fx = setupDisconnect({ turnTimeoutMs: 60_000, frequentDisconnectThreshold: 5 })
    const { session, ids, roomId } = startGame(fx)

    const seat = session.getCurrentPlayerSeat()
    const token = fx.h.rooms.getToken(roomId, seat) as string

    // 5 次掉线-重连循环
    let currentId = ids[seat]
    for (let i = 0; i < 5; i++) {
      fx.disconnectHandler.handleDisconnect(currentId)
      if (i < 4) {
        const newId = fx.h.registerConnections(1)[0]
        const r = fx.reconnectHandler.handleReconnect(newId, roomId, seat, token)
        if (!r.ok) throw new Error('重连失败')
        currentId = newId
      }
    }
    expect(session.getDisconnectCount(seat)).toBe(5)

    // 统计广播时用另一位在线玩家的 socket（seat 已被 5 次掉线标记离线）
    const observerSeat = (seat + 1) % 4
    const observerId = ids[observerSeat]
    const countPass = (): number =>
      fx.h.messagesOf(observerId).filter((m) => m.type === MessageType.PASS_RESULT).length

    // 当前回合的计时器仍是 60s（回合开始时计数未达标）
    vi.advanceTimersByTime(60_000) // 第一次 FORCE_PASS
    expect(countPass()).toBe(1)
    // 弃牌者成为新回合起始（座位不变），此时 getTurnTimeoutMs = 30s
    expect(session.getCurrentPlayerSeat()).toBe(seat)

    // 30s 后第二次 FORCE_PASS 触发（若仍 60s 则不会触发）
    vi.advanceTimersByTime(30_000)
    expect(countPass()).toBe(2)
  })

  it('房间大厅掉线重连：ROOM_UPDATED 广播', () => {
    const fx = setupDisconnect()
    const h = fx.h
    const { connectionIds: ids, roomId } = h.setupLobby(2)
    const room = h.rooms.getRoom(roomId) as NonNullable<ReturnType<Harness['rooms']['getRoom']>>

    const token = h.rooms.getToken(roomId, 1) as string
    fx.disconnectHandler.handleDisconnect(ids[1])

    const newId = h.registerConnections(1)[0]
    const result = fx.reconnectHandler.handleReconnect(newId, roomId, 1, token)
    expect(result.ok).toBe(true)
    expect(room.roomState).toBe(RoomState.WAITING)

    const msgs = h.messagesOf(newId)
    expect(msgs.some((m) => m.type === MessageType.ROOM_UPDATED)).toBe(true)
    expect(h.messagesOf(ids[0]).some((m) => m.type === MessageType.PLAYER_RECONNECTED)).toBe(true)
  })
})
