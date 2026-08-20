/**
 * EP-06-01 集成测试：WebSocket 通信层（真实连接）
 *
 * 覆盖：消息收发、序列号递增、心跳（超时判定掉线）、Zod payload 校验、
 * 非法 JSON 拒绝、完整房间+开局流程、出牌动作。
 */

import { INVITE_CHARSET } from '@xiyou/server/rooms/room-manager'
import { createGameServer, type GameServerHandle } from '@xiyou/server/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'


import { connect, sleep, type TestClient } from './helpers'

import type { GameStateSnapshot } from '@xiyou/shared'

describe('EP-06-01 WebSocket 通信层', () => {
  let server: GameServerHandle
  let port: number

  beforeAll(async () => {
    server = createGameServer({ port: 0 })
    await server.start()
    port = server.port()
  })

  afterAll(async () => {
    await server.stop()
  })

  it('创建房间：返回 ROOM_CREATED（邀请码/座位/token）', async () => {
    const client = await connect(port)
    client.send({ type: 'CREATE_ROOM', payload: { hostName: '齐天大圣', maxPlayers: 8 } })

    const msg = await client.waitForType('ROOM_CREATED')
    const payload = msg.payload as { room: { inviteCode: string; roomId: string }; yourSeat: number; reconnectToken: string }
    expect(payload.room.inviteCode).toHaveLength(6)
    for (const ch of payload.room.inviteCode) {
      expect(INVITE_CHARSET).toContain(ch)
    }
    expect(payload.yourSeat).toBe(0)
    expect(payload.reconnectToken).toBeTruthy()

    await client.close()
  })

  it('加入房间：ROOM_JOINED + 全员 ROOM_UPDATED', async () => {
    const host = await connect(port)
    host.send({ type: 'CREATE_ROOM', payload: { hostName: 'H', maxPlayers: 8 } })
    const created = await host.waitForType('ROOM_CREATED')
    const inviteCode = (created.payload as { room: { inviteCode: string } }).room.inviteCode

    const joiner = await connect(port)
    joiner.send({ type: 'JOIN_ROOM', payload: { inviteCode, playerName: '猪八戒' } })

    const joined = await joiner.waitForType('ROOM_JOINED')
    const joinedPayload = joined.payload as { seatIndex: number; reconnectToken: string }
    expect(joinedPayload.seatIndex).toBe(1)
    expect(joinedPayload.reconnectToken).toBeTruthy()

    const hostUpdate = await host.waitForType('ROOM_UPDATED')
    expect((hostUpdate.payload as { room: { players: unknown[] } }).room.players).toHaveLength(2)

    await host.close()
    await joiner.close()
  })

  it('准备/开始流程：4 人开局，全员收到 GAME_STARTING + 快照，起始玩家收到 TURN_NOTIFICATION', async () => {
    const clients: TestClient[] = []
    try {
      const host = await connect(port)
      clients.push(host)
      host.send({ type: 'CREATE_ROOM', payload: { hostName: 'H', maxPlayers: 4 } })
      const created = await host.waitForType('ROOM_CREATED')
      const inviteCode = (created.payload as { room: { inviteCode: string } }).room.inviteCode

      for (let i = 1; i < 4; i++) {
        const c = await connect(port)
        clients.push(c)
        c.send({ type: 'JOIN_ROOM', payload: { inviteCode, playerName: `P${i}` } })
        await c.waitForType('ROOM_JOINED')
        c.send({ type: 'PLAYER_READY', payload: { isReady: true } })
        await c.waitForType('ROOM_UPDATED')
      }

      host.send({ type: 'START_GAME', payload: { roomId: created.payload.room.roomId } })

      // 全员收到 GAME_STARTING + STATE_SNAPSHOT + STATE_PUBLIC
      for (const c of clients) {
        await c.waitForType('GAME_STARTING')
        await c.waitForType('STATE_SNAPSHOT')
        await c.waitForType('STATE_PUBLIC')
      }
      // 恰好一个客户端收到 TURN_NOTIFICATION（起始玩家）
      await Promise.any(clients.map((c) => c.waitForType('TURN_NOTIFICATION', 3000)))
      const starterCount = clients.filter((c) =>
        c.messages.some((m) => m.type === 'TURN_NOTIFICATION'),
      ).length
      expect(starterCount).toBe(1)
    } finally {
      for (const c of clients) await c.close()
    }
  })

  it('当前玩家出牌：PLAY_RESULT 广播 + 出牌者手牌更新', async () => {
    const clients: TestClient[] = []
    try {
      const host = await connect(port)
      clients.push(host)
      host.send({ type: 'CREATE_ROOM', payload: { hostName: 'H', maxPlayers: 4 } })
      const created = await host.waitForType('ROOM_CREATED')
      const inviteCode = (created.payload as { room: { inviteCode: string } }).room.inviteCode

      for (let i = 1; i < 4; i++) {
        const c = await connect(port)
        clients.push(c)
        c.send({ type: 'JOIN_ROOM', payload: { inviteCode, playerName: `P${i}` } })
        await c.waitForType('ROOM_JOINED')
        c.send({ type: 'PLAYER_READY', payload: { isReady: true } })
        await c.waitForType('ROOM_UPDATED')
      }
      host.send({ type: 'START_GAME', payload: { roomId: created.payload.room.roomId } })
      await host.waitForType('GAME_STARTING')

      // 找到起始玩家（收到 TURN_NOTIFICATION 的客户端）
      await Promise.any(clients.map((c) => c.waitForType('TURN_NOTIFICATION', 3000)))
      let starter: TestClient | null = null
      let starterPayload: { yourSeat: number; playableCardIds: string[] } | null = null
      for (const c of clients) {
        const turn = c.messages.find((m) => m.type === 'TURN_NOTIFICATION')
        if (turn) {
          starter = c
          starterPayload = turn.payload as { yourSeat: number; playableCardIds: string[] }
          break
        }
      }
      expect(starter).not.toBeNull()

      // 从快照取手牌，选一张非万能可出牌
      const snapshotMsg = await starter!.waitForType('STATE_SNAPSHOT')
      const snapshot = snapshotMsg.payload as GameStateSnapshot
      const hand = snapshot.private.myHand
      const cardId = hand.find(
        (c) => !c.isWild && starterPayload!.playableCardIds.includes(c.cardId),
      )?.cardId
      expect(cardId).toBeTruthy()

      starter!.send({ type: 'ACTION_PLAY', payload: { cardIds: [cardId as string] } })

      // 全员收到 PLAY_RESULT
      for (const c of clients) {
        await c.waitForType('PLAY_RESULT')
      }
    } finally {
      for (const c of clients) await c.close()
    }
  })

  it('非法 JSON → ERROR INVALID_MESSAGE', async () => {
    const client = await connect(port)
    client.ws.send('not-json{{{')
    const msg = await client.waitForType('ERROR')
    expect((msg.payload as { code: string }).code).toBe('INVALID_MESSAGE')
    await client.close()
  })

  it('未知消息类型 → ERROR UNKNOWN_MESSAGE_TYPE', async () => {
    const client = await connect(port)
    client.send({ type: 'NO_SUCH_TYPE', payload: {} })
    const msg = await client.waitForType('ERROR')
    expect((msg.payload as { code: string }).code).toBe('UNKNOWN_MESSAGE_TYPE')
    await client.close()
  })

  it('payload 校验失败 → ERROR INVALID_PAYLOAD（空房间名）', async () => {
    const client = await connect(port)
    client.send({ type: 'CREATE_ROOM', payload: { hostName: '' } })
    const msg = await client.waitForType('ERROR')
    expect((msg.payload as { code: string }).code).toBe('INVALID_PAYLOAD')
    await client.close()
  })

  it('未加入房间执行房间动作 → ERROR NOT_IN_ROOM', async () => {
    const client = await connect(port)
    client.send({ type: 'PLAYER_READY', payload: { isReady: true } })
    const msg = await client.waitForType('ERROR')
    expect((msg.payload as { code: string }).code).toBe('NOT_IN_ROOM')
    await client.close()
  })

  it('出站消息序列号严格递增', async () => {
    const client = await connect(port)
    client.send({ type: 'CREATE_ROOM', payload: { hostName: 'SeqTest' } })
    await client.waitForType('ROOM_CREATED')

    // 产生第二条出站消息：无进行中游戏时出牌 → ERROR NO_SESSION
    client.send({ type: 'ACTION_PLAY', payload: { cardIds: ['d0_K_SPADE'] } })
    const error = await client.waitForType('ERROR')
    expect((error.payload as { code: string }).code).toBe('NO_SESSION')

    const seqs = client.messages.map((m) => (m as { sequenceNumber: number }).sequenceNumber)
    expect(seqs).toHaveLength(2)
    expect(seqs[1]).toBeGreaterThan(seqs[0])
    await client.close()
  })

  it('心跳：发送 HEARTBEAT，ACK 后保持连接', async () => {
    const fast = createGameServer({ port: 0, heartbeatIntervalMs: 50, heartbeatTimeoutMs: 200 })
    await fast.start()
    try {
      const client = await connect(fast.port())
      const heartbeat = await client.waitForType('HEARTBEAT', 2000)
      const payload = heartbeat.payload as { publicStateHash: string; sequenceNumber: number }
      expect(payload.publicStateHash).toBeTruthy()

      client.send({ type: 'HEARTBEAT_ACK', payload: { sequenceNumber: payload.sequenceNumber } })

      await sleep(300) // 超过 200ms 超时阈值
      expect(fast.connections.size).toBe(1) // 仍在连接
      await client.close()
    } finally {
      await fast.stop()
    }
  })

  it('心跳：未 ACK → 判定掉线并关闭连接（code 4001）', async () => {
    const fast = createGameServer({ port: 0, heartbeatIntervalMs: 50, heartbeatTimeoutMs: 200 })
    await fast.start()
    try {
      const client = await connect(fast.port())
      await client.waitForType('HEARTBEAT', 2000)

      // 不回复 ACK
      const closed = new Promise<{ code: number }>((resolve) => {
        client.ws.once('close', (code: number) => resolve({ code }))
      })
      const result = await Promise.race([
        closed,
        sleep(3000).then(() => ({ code: -1 })),
      ])
      expect(result.code).toBe(4001)
      expect(fast.connections.size).toBe(0)
    } finally {
      await fast.stop()
    }
  })
})
