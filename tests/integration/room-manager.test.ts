/**
 * EP-06-02 集成测试：房间管理
 *
 * 覆盖：创建（邀请码/房主默认准备）、加入（座位分配/错误码）、
 * 准备/开始（权限/人数/全员准备）、离开（房主转移/房间关闭）、
 * 邀请码碰撞检测、reconnectToken 生成。
 */

import { INVITE_CHARSET } from '@xiyou/server/rooms/room-manager'
import { RoomState } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { createHarness } from './helpers'

describe('EP-06-02 房间管理', () => {
  describe('createRoom', () => {
    it('创建房间：房主座位 0、默认准备、生成 6 位邀请码', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('齐天大圣', 8, 'conn-0')

      expect(room.roomId).toBeTruthy()
      expect(room.roomState).toBe(RoomState.WAITING)
      expect(room.hostSeat).toBe(0)
      expect(room.minPlayers).toBe(2)
      expect(room.maxPlayers).toBe(8)
      expect(room.currentGameId).toBeNull()
      expect(room.players).toHaveLength(1)
      expect(room.players[0]).toMatchObject({
        seatIndex: 0,
        displayName: '齐天大圣',
        isReady: true,
        isHost: true,
        isOnline: true,
        connectionId: 'conn-0',
      })
    })

    it('邀请码：6 位且字符集为 30 字符（去 0/O/1/I/L）', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'conn-0')

      expect(room.inviteCode).toHaveLength(6)
      for (const ch of room.inviteCode) {
        expect(INVITE_CHARSET).toContain(ch)
      }
    })

    it('maxPlayers 越界时钳制到 [2, 12]', () => {
      const { rooms } = createHarness()
      expect(rooms.createRoom('H', 1, 'c0').maxPlayers).toBe(2)
      expect(rooms.createRoom('H', 99, 'c1').maxPlayers).toBe(12)
      expect(rooms.createRoom('H', 6, 'c2').maxPlayers).toBe(6)
    })

    it('邀请码碰撞：重复时重新生成', () => {
      // 脚本化 RNG：前 6 次产生 AAAAAA，之后产生 BBBBBB（rng 返回 [0,1) 分数）
      const seq = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]
      let idx = 0
      const { rooms } = createHarness({
        rng: () => (seq[idx++] ?? 2) / 30,
      })

      const room1 = rooms.createRoom('H1', 8, 'c0')
      const room2 = rooms.createRoom('H2', 8, 'c1')

      expect(room1.inviteCode).toBe('AAAAAA')
      expect(room2.inviteCode).toBe('BBBBBB')
      expect(room1.inviteCode).not.toBe(room2.inviteCode)
    })
  })

  describe('joinRoom', () => {
    it('有效邀请码加入：分配座位号、生成 token', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'conn-0')

      const result = rooms.joinRoom(room.inviteCode, '猪八戒', 'conn-1')

      expect(result.success).toBe(true)
      expect(result.seatIndex).toBe(1)
      expect(result.room?.players).toHaveLength(2)
      expect(result.room?.players[1]).toMatchObject({
        seatIndex: 1,
        displayName: '猪八戒',
        isReady: false,
        isHost: false,
      })
      expect(rooms.getToken(room.roomId, 1)).toBeTruthy()
    })

    it('不区分大小写邀请码', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'conn-0')
      const result = rooms.joinRoom(room.inviteCode.toLowerCase(), 'P', 'conn-1')
      expect(result.success).toBe(true)
    })

    it('无效邀请码 → ROOM_NOT_FOUND', () => {
      const { rooms } = createHarness()
      rooms.createRoom('H', 8, 'conn-0')
      const result = rooms.joinRoom('ZZZZZZ', 'P', 'conn-1')
      expect(result.success).toBe(false)
      expect(result.error).toBe('ROOM_NOT_FOUND')
    })

    it('房间满员 → ROOM_FULL', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 4, 'conn-0')
      rooms.joinRoom(room.inviteCode, 'P1', 'conn-1')
      rooms.joinRoom(room.inviteCode, 'P2', 'conn-2')
      rooms.joinRoom(room.inviteCode, 'P3', 'conn-3') // 第 4 人，刚好满
      expect(room.players).toHaveLength(4)

      const result = rooms.joinRoom(room.inviteCode, 'P4', 'conn-4')
      expect(result.success).toBe(false)
      expect(result.error).toBe('ROOM_FULL')
    })

    it('游戏进行中加入 → GAME_IN_PROGRESS', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])
      for (let i = 1; i < 4; i++) rooms.setReady(room.roomId, i, true)
      rooms.startGame(room.roomId, ids[0])

      const result = rooms.joinRoom(room.inviteCode, 'P4', 'conn-4')
      expect(result.success).toBe(false)
      expect(result.error).toBe('GAME_IN_PROGRESS')
    })
  })

  describe('setReady / startGame', () => {
    it('非房主可准备/取消准备', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'conn-0')
      rooms.joinRoom(room.inviteCode, 'P1', 'conn-1')

      expect(rooms.setReady(room.roomId, 1, true).ok).toBe(true)
      expect(room.players[1].isReady).toBe(true)
      expect(rooms.setReady(room.roomId, 1, false).ok).toBe(true)
      expect(room.players[1].isReady).toBe(false)
    })

    it('房主不能取消准备', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'conn-0')
      const result = rooms.setReady(room.roomId, 0, false)
      expect(result.ok).toBe(false)
      expect(result.error).toBe('HOST_CANNOT_UNREADY')
    })

    it('非房主请求开始 → NOT_HOST', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])

      const result = rooms.startGame(room.roomId, ids[1])
      expect(result.success).toBe(false)
      expect(result.error).toBe('NOT_HOST')
    })

    it('人数不足 → NOT_ENOUGH_PLAYERS', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'c0')
      const result = rooms.startGame(room.roomId, 'c0')
      expect(result.success).toBe(false)
      expect(result.error).toBe('NOT_ENOUGH_PLAYERS')
    })

    it('未全员准备 → NOT_ALL_READY', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])
      // P3 未准备
      rooms.setReady(room.roomId, 1, true)
      rooms.setReady(room.roomId, 2, true)

      const result = rooms.startGame(room.roomId, ids[0])
      expect(result.success).toBe(false)
      expect(result.error).toBe('NOT_ALL_READY')
    })

    it('开始成功：IN_GAME、创建会话、重置准备状态', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])
      rooms.setReady(room.roomId, 1, true)
      rooms.setReady(room.roomId, 2, true)
      rooms.setReady(room.roomId, 3, true)

      const result = rooms.startGame(room.roomId, ids[0])

      expect(result.success).toBe(true)
      expect(result.gameId).toBeTruthy()
      expect(room.roomState).toBe(RoomState.IN_GAME)
      expect(room.currentGameId).toBe(result.gameId)
      expect(rooms.getSession(room.roomId)).toBeDefined()
      expect(room.players.every((p) => !p.isReady)).toBe(true)

      // 游戏进行中不能再次开始
      const again = rooms.startGame(room.roomId, ids[0])
      expect(again.success).toBe(false)
      expect(again.error).toBe('GAME_IN_PROGRESS')
    })
  })

  describe('leaveRoom', () => {
    it('普通玩家离开：座位重排、广播结果返回', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])

      const result = rooms.leaveRoom(room.roomId, 1)

      expect(result.ok).toBe(true)
      expect(result.roomClosed).toBeUndefined()
      expect(room.players).toHaveLength(2)
      expect(room.players.map((p) => p.seatIndex)).toEqual([0, 1])
      expect(room.players[1].displayName).toBe('P2')
    })

    it('房主离开：权限转移给最早加入的在线玩家', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])

      // P1 掉线，房主离开时权限应转移给 P2（第一个在线玩家）
      rooms.markOffline(room.roomId, 1, ids[1])

      const result = rooms.leaveRoom(room.roomId, 0)

      expect(result.ok).toBe(true)
      // 房主离开后座位重排：P1→0、P2→1、P3→2；P1 离线，P2 成为新房主
      expect(room.hostSeat).toBe(1)
      expect(room.players[1].displayName).toBe('P2')
      expect(room.players[1].isHost).toBe(true)
      expect(room.players[1].isReady).toBe(true)
    })

    it('最后一人离开：关闭房间', () => {
      const { rooms } = createHarness()
      const room = rooms.createRoom('H', 8, 'c0')

      const result = rooms.leaveRoom(room.roomId, 0)

      expect(result.ok).toBe(true)
      expect(result.roomClosed).toBe(true)
      expect(rooms.getRoom(room.roomId)).toBeUndefined()
    })

    it('游戏中不能离开', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2', 'c3']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])
      rooms.joinRoom(room.inviteCode, 'P3', ids[3])
      for (let i = 1; i < 4; i++) rooms.setReady(room.roomId, i, true)
      rooms.startGame(room.roomId, ids[0])

      const result = rooms.leaveRoom(room.roomId, 1)
      expect(result.ok).toBe(false)
      expect(result.error).toBe('GAME_IN_PROGRESS')
    })
  })

  describe('掉线座位保留', () => {
    it('大厅掉线：标记离线、保留座位；重连恢复在线', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])

      const marked = rooms.markOffline(room.roomId, 1, ids[1])
      expect(marked).toBe(true)
      expect(room.players[1].isOnline).toBe(false)
      expect(room.players[1].connectionId).toBe('')

      const restored = rooms.markOnline(room.roomId, 1, 'new-conn-1')
      expect(restored).toBe(true)
      expect(room.players[1].isOnline).toBe(true)
      expect(room.players[1].connectionId).toBe('new-conn-1')
    })

    it('旧连接掉线不会误伤已重连的新连接', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1', 'c2']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])
      rooms.joinRoom(room.inviteCode, 'P2', ids[2])

      rooms.markOnline(room.roomId, 1, 'new-conn-1')
      const marked = rooms.markOffline(room.roomId, 1, ids[1]) // 旧连接掉线
      expect(marked).toBe(false)
      expect(room.players[1].isOnline).toBe(true)
    })
  })

  describe('getRoomByConnectionId / getSeatByConnectionId', () => {
    it('通过连接 ID 定位房间与座位', () => {
      const { rooms } = createHarness()
      const ids = ['c0', 'c1']
      const room = rooms.createRoom('H', 8, ids[0])
      rooms.joinRoom(room.inviteCode, 'P1', ids[1])

      expect(rooms.getRoomByConnectionId(ids[0])?.roomId).toBe(room.roomId)
      expect(rooms.getSeatByConnectionId(ids[1])).toMatchObject({
        seatIndex: 1,
      })
    })
  })
})
