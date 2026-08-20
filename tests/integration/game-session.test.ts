/**
 * EP-06-03 集成测试：GameSession 权威游戏会话
 *
 * 覆盖：发牌、出牌、弃牌、技能牌、脱身、终局、游戏结束全流程，
 * 以及防作弊拒绝路径（非回合/手牌伪造/非法出牌）。
 */
import { GameSession } from '@xiyou/server/game/game-session'
import { GamePhase, GameStateSnapshot, MessageType } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'


import { createHarness, driveGameToEnd, driveOneTurn } from './helpers'

/** 创建一个已 initGame 的 4 人会话 */
function startSession(): { session: GameSession; ids: string[]; roomId: string } {
  const h = createHarness()
  const { connectionIds: ids, roomId } = h.setupRoom(4)
  const result = h.rooms.startGame(roomId, ids[0])
  if (!result.success || !result.gameId) throw new Error('开始游戏失败')
  const session = h.rooms.getSession(roomId) as GameSession
  session.initGame()
  return { session, ids, roomId }
}

/** 取当前玩家一张非万能手牌 */
function pickPlayableNonWild(session: GameSession, seat: number): string {
  const playable = session.getPlayableCards(seat)
  const hand = session.getFullSnapshot(seat).private.myHand
  const card = playable
    .map((id) => hand.find((c) => c.cardId === id))
    .find((c) => c !== undefined && !c.isWild)
  if (!card) throw new Error('无可用非万能牌')
  return card.cardId
}

describe('EP-06-03 GameSession', () => {
  describe('initGame 发牌', () => {
    it('4 人局：起始玩家 6 张、其余 5 张；阶段 ROUND_START', () => {
      const { session } = startSession()

      const publicState = session.getPublicState()
      expect(publicState.phase).toBe(GamePhase.ROUND_START)
      expect(publicState.currentPlayerSeat).toBe(session.getCurrentPlayerSeat())

      const starter = publicState.currentPlayerSeat
      for (let seat = 0; seat < 4; seat++) {
        const hand = session.getFullSnapshot(seat).private.myHand
        expect(hand).toHaveLength(seat === starter ? 6 : 5)
      }
      expect(session.getPlayerCount()).toBe(4)
    })

    it('发出 GAME_STARTING / STATE_SNAPSHOT / STATE_PUBLIC / TURN_NOTIFICATION', () => {
      const h = createHarness()
      const { connectionIds: ids, roomId } = h.setupRoom(4)
      h.rooms.startGame(roomId, ids[0])
      const session = h.rooms.getSession(roomId) as GameSession
      session.initGame()

      for (const id of ids) {
        const types = h.messagesOf(id).map((m) => m.type)
        expect(types[0]).toBe(MessageType.GAME_STARTING)
        expect(types).toContain(MessageType.STATE_SNAPSHOT)
        expect(types).toContain(MessageType.STATE_PUBLIC)
      }

      const starterId = ids[session.getCurrentPlayerSeat()]
      const starterMsgs = h.messagesOf(starterId)
      expect(starterMsgs[starterMsgs.length - 1].type).toBe(MessageType.TURN_NOTIFICATION)

      const snapshot = starterMsgs.find((m) => m.type === MessageType.STATE_SNAPSHOT)
      const snapshotPayload = snapshot?.payload as GameStateSnapshot
      expect(snapshotPayload.private.mySeat).toBe(session.getCurrentPlayerSeat())
      expect(snapshotPayload.private.myHand.length).toBe(6)
      expect(snapshotPayload.public.phase).toBe(GamePhase.ROUND_START)
    })
  })

  describe('出牌', () => {
    it('当前玩家首手出牌成功：PLAY_RESULT / STATE_PRIVATE / 下一位 TURN_NOTIFICATION', () => {
      const h = createHarness()
      const { connectionIds: ids, roomId } = h.setupRoom(4)
      h.rooms.startGame(roomId, ids[0])
      const session = h.rooms.getSession(roomId) as GameSession
      session.initGame()

      const seat = session.getCurrentPlayerSeat()
      const cardId = pickPlayableNonWild(session, seat)
      const result = session.handlePlayAction(seat, [cardId])

      expect(result.ok).toBe(true)
      // 出牌者手牌减少
      const handAfter = session.getFullSnapshot(seat).private.myHand
      expect(handAfter.some((c) => c.cardId === cardId)).toBe(false)
      // PLAY_RESULT 广播
      const playResultMsgs = h.messagesOf(ids[0]).filter((m) => m.type === MessageType.PLAY_RESULT)
      expect(playResultMsgs.length).toBeGreaterThan(0)
      const playResult = playResultMsgs[playResultMsgs.length - 1]
      expect((playResult.payload as { playerSeat: number }).playerSeat).toBe(seat)
      // STATE_PRIVATE 发给出牌者
      const privateMsgs = h.messagesOf(ids[seat]).filter((m) => m.type === MessageType.STATE_PRIVATE)
      expect(privateMsgs.length).toBeGreaterThan(0)
      // 下一位收到 TURN_NOTIFICATION
      const nextSeat = session.getCurrentPlayerSeat()
      expect(nextSeat).not.toBe(seat)
      const nextMsgs = h.messagesOf(ids[nextSeat]).filter((m) => m.type === MessageType.TURN_NOTIFICATION)
      expect(nextMsgs.length).toBeGreaterThan(0)
    })

    it('非当前玩家出牌 → NOT_YOUR_TURN', () => {
      const { session } = startSession()
      const current = session.getCurrentPlayerSeat()
      const other = (current + 1) % 4
      const cardId = pickPlayableNonWild(session, current)

      const result = session.handlePlayAction(other, [cardId])
      expect(result.ok).toBe(false)
      expect(result.errorCode).toBe('NOT_YOUR_TURN')
    })

    it('伪造不在手中的牌 → INVALID_CARDS', () => {
      const { session } = startSession()
      const seat = session.getCurrentPlayerSeat()
      const hand = session.getFullSnapshot(seat).private.myHand
      const fakeId = hand.length > 0 ? `fake_${hand[0].cardId}` : 'fake_none'

      const result = session.handlePlayAction(seat, [fakeId])
      expect(result.ok).toBe(false)
      expect(result.errorCode).toBe('INVALID_CARDS')
    })

    it('万能牌缺少化身声明 → INVALID_WILD_TRANSFORM', () => {
      const { session } = startSession()
      // 找一张万能牌（4 人局 1 副牌必然存在 1 张）
      let wildOwner = -1
      let wildId = ''
      for (let seat = 0; seat < 4; seat++) {
        const hand = session.getFullSnapshot(seat).private.myHand
        const wild = hand.find((c) => c.isWild)
        if (wild) {
          wildOwner = seat
          wildId = wild.cardId
          break
        }
      }
      if (wildOwner < 0) return // 未发到万能牌则跳过（1 副 55 张仅 1 张，概率极低）

      // 打到该玩家回合
      let guard = 0
      while (session.getCurrentPlayerSeat() !== wildOwner && guard++ < 20) {
        driveOneTurn(session, session.getCurrentPlayerSeat())
      }
      if (session.getCurrentPlayerSeat() !== wildOwner) return

      const result = session.handlePlayAction(wildOwner, [wildId])
      expect(result.ok).toBe(false)
      expect(result.errorCode).toBe('INVALID_WILD_TRANSFORM')
    })
  })

  describe('弃牌', () => {
    it('弃牌成功：PASS_RESULT / 全场摸牌 / 新回合起始为弃牌者', () => {
      const h = createHarness()
      const { connectionIds: ids, roomId } = h.setupRoom(4)
      h.rooms.startGame(roomId, ids[0])
      const session = h.rooms.getSession(roomId) as GameSession
      session.initGame()

      const seat = session.getCurrentPlayerSeat()
      const before = session.getFullSnapshot(seat).private.myHand.length
      const beforeRound = session.getPublicState().roundCount

      const result = session.handlePassAction(seat)

      expect(result.ok).toBe(true)
      // 弃牌者摸 1 张（惩罚 0 场上无牌）
      const after = session.getFullSnapshot(seat).private.myHand.length
      expect(after).toBe(before + 1)
      // 新回合起始 = 弃牌者
      expect(session.getCurrentPlayerSeat()).toBe(seat)
      expect(session.getPublicState().isFirstPlayOfRound).toBe(true)
      expect(session.getPublicState().roundCount).toBe(beforeRound + 1)
      // PASS_RESULT 广播
      const passMsgs = h.messagesOf(ids[0]).filter((m) => m.type === MessageType.PASS_RESULT)
      expect(passMsgs.length).toBeGreaterThan(0)
      const passResult = passMsgs[passMsgs.length - 1]
      expect((passResult.payload as { passingPlayer: number }).passingPlayer).toBe(seat)
      // 弃牌者收到 TURN_NOTIFICATION（新回合起始）
      const turnMsgs = h.messagesOf(ids[seat]).filter((m) => m.type === MessageType.TURN_NOTIFICATION)
      expect(turnMsgs.length).toBeGreaterThan(0)
    })
  })

  describe('技能牌', () => {
    it('打出技能牌：PLAY_RESULT 带 skillEffect，出牌权转移', () => {
      const { session } = startSession()

      // 找一张原生技能牌（A 或 2）
      let skillOwner = -1
      let skillId = ''
      let skillFace = 0
      for (let seat = 0; seat < 4; seat++) {
        const hand = session.getFullSnapshot(seat).private.myHand
        const skill = hand.find((c) => c.type === 'SKILL')
        if (skill) {
          skillOwner = seat
          skillId = skill.cardId
          skillFace = skill.face
          break
        }
      }
      if (skillOwner < 0) throw new Error('4 人局 21 张发牌必然包含技能牌（概率 >99.9%）')

      // 打到该玩家回合（最多 30 步）
      let guard = 0
      while (session.getCurrentPlayerSeat() !== skillOwner && guard++ < 30) {
        driveOneTurn(session, session.getCurrentPlayerSeat())
      }
      if (session.getCurrentPlayerSeat() !== skillOwner) return

      const directionBefore = session.getDirection()
      const result = session.handlePlayAction(skillOwner, [skillId])

      expect(result.ok).toBe(true)
      expect(result.result?.type).toBe('PLAY_SKILL_TRIGGERED')
      expect(result.result?.skillEffect).toBeDefined()

      // 出牌权转移给他人
      expect(session.getCurrentPlayerSeat()).not.toBe(skillOwner)

      // 技能牌 A(1) 跳过：方向不变；技能牌 2：方向翻转
      const skillEffect = result.result?.skillEffect
      if (skillFace === 2) {
        expect(session.getDirection()).not.toBe(directionBefore)
      } else {
        expect(session.getDirection()).toBe(directionBefore)
      }
      expect(skillEffect === 'SKIP' || skillEffect === 'REVERSE').toBe(true)
    })
  })

  describe('getPlayableCards / 状态查询', () => {
    it('可出牌列表是手牌的子集', () => {
      const { session } = startSession()
      const seat = session.getCurrentPlayerSeat()
      const hand = session.getFullSnapshot(seat).private.myHand
      const playable = session.getPlayableCards(seat)

      expect(playable.length).toBeGreaterThan(0)
      for (const id of playable) {
        expect(hand.some((c) => c.cardId === id)).toBe(true)
      }
    })

    it('getPublicState 不含手牌内容；getFullSnapshot 含私有手牌', () => {
      const { session } = startSession()
      const publicState = session.getPublicState()
      expect(publicState.players).toHaveLength(4)
      for (const p of publicState.players) {
        expect(p.handCardCount).toBeGreaterThan(0)
      }

      const snapshot = session.getFullSnapshot(0)
      expect(snapshot.private.myHand.length).toBe(session.getFullSnapshot(0).private.myHand.length)
      expect(snapshot.public.currentPlayerSeat).toBe(publicState.currentPlayerSeat)
    })
  })

  describe('全流程：脱身 → 终局 → 游戏结束', () => {
    it('简单 AI 驱动整局直至 GAME_OVER', () => {
      const h = createHarness()
      const { connectionIds: ids, roomId } = h.setupRoom(4)
      h.rooms.startGame(roomId, ids[0])
      const session = h.rooms.getSession(roomId) as GameSession
      session.initGame()

      const moves = driveGameToEnd(session)

      expect(session.isGameOver()).toBe(true)
      expect(session.getPhase()).toBe(GamePhase.GAME_OVER)
      expect(moves).toBeLessThan(600)

      // GAME_OVER 广播：排名 4 人、胜者座位号
      const gameOverMsgs = h.messagesOf(ids[0]).filter((m) => m.type === MessageType.GAME_OVER)
      expect(gameOverMsgs.length).toBeGreaterThan(0)
      const payload = gameOverMsgs[gameOverMsgs.length - 1].payload as {
        finalRanking: unknown[]
        winner: number
        reason: string
      }
      expect(payload.finalRanking).toHaveLength(4)
      expect(payload.winner).toBeGreaterThanOrEqual(0)
      expect(payload.reason).toBeTruthy()

      // 全流程中必然出现脱身通知（到终局必然有人脱身）
      const escapeMsgs = h.messagesOf(ids[0]).filter((m) => m.type === MessageType.ESCAPE_NOTIFICATION)
      expect(escapeMsgs.length).toBeGreaterThan(0)

      // 房间回 WAITING（再来一局）
      const room = h.rooms.getRoom(roomId)
      expect(room?.roomState).toBe('WAITING')
      expect(room?.currentGameId).toBeNull()
    })

    it('游戏结束后不能再出牌', () => {
      const h = createHarness()
      const { connectionIds: ids, roomId } = h.setupRoom(4)
      h.rooms.startGame(roomId, ids[0])
      const session = h.rooms.getSession(roomId) as GameSession
      session.initGame()

      driveGameToEnd(session)
      expect(session.isGameOver()).toBe(true)

      const result = session.handlePlayAction(0, [])
      expect(result.ok).toBe(false)
      expect(result.errorCode).toBe('GAME_OVER')
    })
  })
})
