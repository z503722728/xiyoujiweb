/**
 * EP-06-04 集成测试：状态同步引擎
 *
 * 覆盖：公共状态增量广播（仅变更字段）、手牌私有同步（仅发本人）、
 * 全量快照、方向变更消息、公共状态哈希、序列号递增。
 */
import { GamePhase, MessageType, PlayDirection } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { createHarness, FakeSocket } from './helpers'

import type { PublicGameState } from '@xiyou/shared'


/** 构造一个最小公共状态 */
function makePublicState(overrides: Partial<PublicGameState> = {}): PublicGameState {
  return {
    phase: GamePhase.PLAYING,
    currentPlayerSeat: 0,
    direction: PlayDirection.CLOCKWISE,
    isFirstPlayOfRound: false,
    tableCards: [],
    topCard: null,
    players: [
      {
        seatIndex: 0,
        displayName: 'A',
        handCardCount: 5,
        penaltyScore: 0,
        isEscaped: false,
        escapeOrder: null,
        isOnline: true,
      },
    ],
    roundCount: 1,
    ...overrides,
  }
}

describe('EP-06-04 状态同步引擎', () => {
  it('增量广播：首次全量，重复广播仅传变更字段', () => {
    const h = createHarness()
    const ids = h.registerConnections(1)
    const room = h.rooms.createRoom('H', 8, ids[0])
    const socket = h.sockets.get(ids[0]) as FakeSocket

    const state1 = makePublicState()
    h.sync.broadcastPublicState(room, state1)

    const sent1 = JSON.parse(socket.sent[0]) as { type: string; payload: PublicGameState }
    expect(sent1.type).toBe(MessageType.STATE_PUBLIC)
    expect(sent1.payload).toMatchObject({ phase: GamePhase.PLAYING, roundCount: 1 })

    // 第二次广播仅 currentPlayerSeat 变化
    const state2 = makePublicState({ currentPlayerSeat: 1 })
    h.sync.broadcastPublicState(room, state2)

    const sent2 = JSON.parse(socket.sent[1]) as { type: string; payload: Partial<PublicGameState> }
    expect(Object.keys(sent2.payload)).toEqual(['currentPlayerSeat'])
    expect(sent2.payload.currentPlayerSeat).toBe(1)
  })

  it('字段无变化时广播空 diff', () => {
    const h = createHarness()
    const ids = h.registerConnections(1)
    const room = h.rooms.createRoom('H', 8, ids[0])
    const socket = h.sockets.get(ids[0]) as FakeSocket

    const state = makePublicState()
    h.sync.broadcastPublicState(room, state)
    h.sync.broadcastPublicState(room, state)

    const second = JSON.parse(socket.sent[1]) as { payload: object }
    expect(Object.keys(second.payload)).toHaveLength(0)
  })

  it('私有状态仅发送给对应玩家本人', () => {
    const h = createHarness()
    const ids = h.registerConnections(3)
    const room = h.rooms.createRoom('H', 8, ids[0])
    h.rooms.joinRoom(room.inviteCode, 'P1', ids[1])
    h.rooms.joinRoom(room.inviteCode, 'P2', ids[2])

    h.sync.syncPrivateState(room, 1, [{ cardId: 'secret_1' }] as never)

    const socket1 = h.sockets.get(ids[1]) as FakeSocket
    const socket0 = h.sockets.get(ids[0]) as FakeSocket
    const socket2 = h.sockets.get(ids[2]) as FakeSocket

    expect(socket1.sent).toHaveLength(1)
    const msg = JSON.parse(socket1.sent[0]) as { type: string; payload: { mySeat: number; myHand: unknown[] } }
    expect(msg.type).toBe(MessageType.STATE_PRIVATE)
    expect(msg.payload.mySeat).toBe(1)
    expect(socket0.sent).toHaveLength(0)
    expect(socket2.sent).toHaveLength(0)
  })

  it('全量快照发送给指定连接', () => {
    const h = createHarness()
    const ids = h.registerConnections(1)
    const socket = h.sockets.get(ids[0]) as FakeSocket

    h.sync.sendFullSnapshot(ids[0], {
      public: makePublicState(),
      private: { myHand: [], mySeat: 0 },
    })

    const msg = JSON.parse(socket.sent[0]) as { type: string; payload: object }
    expect(msg.type).toBe(MessageType.STATE_SNAPSHOT)
    expect(msg.payload).toMatchObject({
      public: { phase: GamePhase.PLAYING },
      private: { mySeat: 0 },
    })
  })

  it('方向变更消息广播给全员', () => {
    const h = createHarness()
    const ids = h.registerConnections(3)
    const room = h.rooms.createRoom('H', 8, ids[0])
    h.rooms.joinRoom(room.inviteCode, 'P1', ids[1])
    h.rooms.joinRoom(room.inviteCode, 'P2', ids[2])

    h.sync.syncDirectionChange(room, PlayDirection.COUNTERCLOCKWISE, 0, 3)

    for (const id of ids) {
      const socket = h.sockets.get(id) as FakeSocket
      expect(socket.sent).toHaveLength(1)
      const msg = JSON.parse(socket.sent[0]) as {
        type: string
        payload: { newDirection: PlayDirection; triggeredBy: number; nextPlayerSeat: number }
      }
      expect(msg.type).toBe(MessageType.DIRECTION_CHANGED)
      expect(msg.payload.newDirection).toBe(PlayDirection.COUNTERCLOCKWISE)
      expect(msg.payload.triggeredBy).toBe(0)
      expect(msg.payload.nextPlayerSeat).toBe(3)
    }
  })

  it('公共状态哈希：确定性且状态不同哈希不同', () => {
    const h = createHarness()
    const stateA = makePublicState()
    const stateB = makePublicState({ roundCount: 2 })

    const hashA1 = h.sync.computeStateHash(stateA)
    const hashA2 = h.sync.computeStateHash(stateA)
    const hashB = h.sync.computeStateHash(stateB)

    expect(hashA1).toBe(hashA2)
    expect(hashA1).not.toBe(hashB)
    expect(hashA1).toMatch(/^[0-9a-f]{64}$/)
  })

  it('离线玩家不接收广播', () => {
    const h = createHarness()
    const ids = h.registerConnections(2)
    const room = h.rooms.createRoom('H', 8, ids[0])
    h.rooms.joinRoom(room.inviteCode, 'P1', ids[1])
    h.rooms.markOffline(room.roomId, 1, ids[1])

    h.sync.broadcastPublicState(room, makePublicState())

    const socket0 = h.sockets.get(ids[0]) as FakeSocket
    const socket1 = h.sockets.get(ids[1]) as FakeSocket
    expect(socket0.sent.length).toBeGreaterThan(0)
    expect(socket1.sent).toHaveLength(0)
  })

  it('出站消息序列号递增', () => {
    const h = createHarness()
    const ids = h.registerConnections(1)
    const room = h.rooms.createRoom('H', 8, ids[0])
    const socket = h.sockets.get(ids[0]) as FakeSocket

    h.sync.broadcastPublicState(room, makePublicState())
    h.sync.syncPrivateState(room, 0, [])

    const seqs = socket.sent.map((s) => (JSON.parse(s) as { sequenceNumber: number }).sequenceNumber)
    expect(seqs).toEqual([1, 2])
  })
})
