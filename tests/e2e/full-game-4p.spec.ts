/**
 * EP-07-09 E2E：4 人完整对局（真实服务端 + 4 个 WebSocket 客户端）
 *
 * 覆盖完整流程：
 *   创建 → 邀请码加入 → 全员准备 → 开始 → 发牌 → 出牌 → 弃牌 →
 *   摸牌 → 脱身 → 终局 → 排名（GAME_OVER）
 *
 * 说明：本环境未安装 Playwright，按任务约束改用
 * "起真实 server + 多 ws 客户端" 的集成测试方式。
 *
 * 运行：pnpm test:unit（vitest 自动收集 tests/e2e/*.spec.ts）
 */
import { createGameServer, type GameServerHandle } from '@xiyou/server/server'
import {
  CardType,
  MessageType,
  type Card,
  type GameOverPayload,
  type PlayerScoreState,
  type TurnNotificationPayload,
} from '@xiyou/shared'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { connect, type TestClient } from '../integration/helpers'

// ===== 对局机器人 =====

interface Bot {
  client: TestClient
  /** 自己的座位号（STATE_PRIVATE / STATE_SNAPSHOT 写入） */
  mySeat: number | null
  /** 自己的手牌镜像 */
  myHand: Card[]
  /** 是否已收到终局消息 */
  gameOver: GameOverPayload | null
  /** 已完成动作计数 */
  moves: number
  /** 已处理过的最新 TURN_NOTIFICATION 序列号（防止历史消息重复命中） */
  lastActedSeq: number
}

function attachBot(client: TestClient): Bot {
  const bot: Bot = {
    client,
    mySeat: null,
    myHand: [],
    gameOver: null,
    moves: 0,
    lastActedSeq: 0,
  }
  const apply = (raw: string): void => {
    const msg = JSON.parse(raw) as { type: string; payload: unknown }
    const p = msg.payload as Record<string, unknown>
    if (msg.type === MessageType.STATE_PRIVATE) {
      bot.myHand = (p.myHand as Card[]) ?? []
      bot.mySeat = (p.mySeat as number) ?? null
    } else if (msg.type === MessageType.STATE_SNAPSHOT) {
      const priv = (p.private as { myHand: Card[]; mySeat: number }) ?? {
        myHand: [],
        mySeat: -1,
      }
      bot.myHand = priv.myHand
      bot.mySeat = priv.mySeat
    } else if (msg.type === MessageType.GAME_OVER) {
      bot.gameOver = p as unknown as GameOverPayload
    }
  }
  // 回放已缓冲的消息（监听器可能在开局快照后才挂载）
  for (const m of client.messages) {
    apply(JSON.stringify(m))
  }
  client.ws.on('message', (data) => {
    apply(data.toString())
  })
  return bot
}

/** 等待"轮到我"或"游戏结束"（任一先到；只匹配比 lastActedSeq 更新的回合） */
function waitMyTurnOrOver(
  bot: Bot,
  timeoutMs = 20000,
): Promise<{ kind: 'turn'; payload: TurnNotificationPayload } | { kind: 'over'; payload: GameOverPayload }> {
  const minSeq = bot.lastActedSeq
  return bot.client
    .waitFor((m) => {
      if (m.type === MessageType.GAME_OVER) return true
      if (m.type === MessageType.TURN_NOTIFICATION) {
        const payload = m.payload as TurnNotificationPayload
        return (
          payload.yourSeat === bot.mySeat &&
          (m.sequenceNumber as number) > minSeq
        )
      }
      return false
    }, timeoutMs)
    .then((m) => {
      if (m.type === MessageType.GAME_OVER) {
        return { kind: 'over', payload: m.payload as GameOverPayload }
      }
      bot.lastActedSeq = m.sequenceNumber as number
      return { kind: 'turn', payload: m.payload as TurnNotificationPayload }
    })
}

/**
 * 回合动作策略（与 helpers.driveOneTurn 一致的简单 AI）：
 * 1. 有可出的非万能牌 → 出第一张
 * 2. 只有万能牌 → 化身为技能牌 A（跳过）打出
 * 3. 无可出 → 弃牌
 */
function actOnTurn(bot: Bot, payload: TurnNotificationPayload): 'PLAY' | 'PASS' {
  const playableIds = payload.playableCardIds
  const nonWild = playableIds.find((id) => {
    const card = bot.myHand.find((c) => c.cardId === id)
    return card !== undefined && !card.isWild
  })
  if (nonWild) {
    bot.client.send({
      type: MessageType.ACTION_PLAY,
      payload: { cardIds: [nonWild] },
    })
    bot.moves += 1
    return 'PLAY'
  }

  const wild = bot.myHand.find((c) => c.isWild)
  if (wild) {
    bot.client.send({
      type: MessageType.ACTION_PLAY,
      payload: {
        cardIds: [wild.cardId],
        wildTransforms: [
          {
            wildCard: wild,
            transformToType: CardType.SKILL,
            transformToFace: 1, // CardFace.ACE
            transformToSuit: 'NONE',
          },
        ],
      },
    })
    bot.moves += 1
    return 'PLAY'
  }

  bot.client.send({ type: MessageType.ACTION_PASS, payload: {} })
  bot.moves += 1
  return 'PASS'
}

/** 单机器人主循环：持续等待自己的回合直到游戏结束 */
async function runBot(bot: Bot, maxMoves = 400): Promise<void> {
  while (bot.gameOver === null && bot.moves < maxMoves) {
    const res = await waitMyTurnOrOver(bot)
    if (res.kind === 'over') {
      bot.gameOver = res.payload
      return
    }
    actOnTurn(bot, res.payload)
  }
  if (bot.gameOver === null) {
    throw new Error(`机器人回合次数超限（${maxMoves}）`)
  }
}

// ===== 测试 =====

describe('EP-07-09 E2E：4 人完整对局', () => {
  let server: GameServerHandle
  let port: number

  beforeAll(async () => {
    // 完整对局（出牌/弃牌/脱身/终局）需要数秒，放宽单测超时
    vi.setConfig({ testTimeout: 60000 })
    server = createGameServer({ port: 0 })
    await server.start()
    port = server.port()
  })

  afterAll(async () => {
    await server.stop()
  })

  it('创建→加入→准备→开始→完整对局→终局排名', async () => {
    const clients: TestClient[] = []
    try {
      // 1. 房主创建房间
      const host = await connect(port)
      clients.push(host)
      host.send({
        type: MessageType.CREATE_ROOM,
        payload: { hostName: '悟空', maxPlayers: 4 },
      })
      const created = await host.waitForType(MessageType.ROOM_CREATED)
      const createdPayload = created.payload as {
        room: { inviteCode: string; roomId: string }
        yourSeat: number
      }
      expect(createdPayload.yourSeat).toBe(0)
      expect(createdPayload.room.inviteCode).toHaveLength(6)
      const inviteCode = createdPayload.room.inviteCode

      // 2. 三人凭邀请码加入
      const names = ['八戒', '沙僧', '白龙马']
      const joiners: TestClient[] = []
      for (let i = 0; i < 3; i++) {
        const c = await connect(port)
        clients.push(c)
        joiners.push(c)
        c.send({
          type: MessageType.JOIN_ROOM,
          payload: { inviteCode, playerName: names[i] },
        })
        const joined = await c.waitForType(MessageType.ROOM_JOINED)
        const joinedPayload = joined.payload as { seatIndex: number }
        expect(joinedPayload.seatIndex).toBe(i + 1)
      }

      // 3. 全员准备（房主默认已准备）
      for (const c of joiners) {
        c.send({ type: MessageType.PLAYER_READY, payload: { isReady: true } })
      }
      // 等待房主看到"4 人全员已准备"的 ROOM_UPDATED
      await host.waitFor((m) => {
        if (m.type !== MessageType.ROOM_UPDATED) return false
        const room = (m.payload as {
          room: { players: Array<{ isReady: boolean }> }
        }).room
        return (
          room.players.length === 4 && room.players.every((p) => p.isReady)
        )
      })

      // 4. 房主开始游戏
      host.send({
        type: MessageType.START_GAME,
        payload: { roomId: createdPayload.room.roomId },
      })
      for (const c of clients) {
        await c.waitForType(MessageType.GAME_STARTING)
      }

      // 5. 挂载机器人并驱动完整对局
      const bots = clients.map((c) => attachBot(c))
      // 等待初始快照写入机器人手牌
      await Promise.all(
        bots.map(async (bot) => {
          await bot.client.waitForType(MessageType.STATE_SNAPSHOT)
          expect(bot.mySeat).not.toBeNull()
        }),
      )

      // 并发驱动 4 个机器人
      await Promise.all(bots.map((bot) => runBot(bot)))

      // 6. 终局断言
      const firstOver = bots[0].gameOver
      expect(firstOver).not.toBeNull()
      const ranking: PlayerScoreState[] = firstOver?.finalRanking ?? []
      expect(ranking).toHaveLength(4)
      expect(firstOver?.winner).toBeGreaterThanOrEqual(0)
      expect(firstOver?.winner).toBeLessThan(4)

      // 所有客户端都收到相同的终局结果
      for (const bot of bots) {
        expect(bot.gameOver?.finalRanking).toHaveLength(4)
      }

      // 排名合法性：按业障升序，finalRank 非降序且含冠军
      const sortedByPenalty = [...ranking].sort(
        (a, b) => a.penaltyScore - b.penaltyScore,
      )
      expect(sortedByPenalty[0].seatIndex).toBe(firstOver.winner)
      for (let i = 1; i < ranking.length; i++) {
        expect(ranking[i].finalRank ?? 99).toBeGreaterThanOrEqual(
          ranking[i - 1].finalRank ?? 99,
        )
      }
      for (const p of ranking) {
        expect(p.finalRank).toBeGreaterThanOrEqual(1)
      }

      // 至少出现一次出牌/弃牌（对局真实推进过）
      const totalMoves = bots.reduce((sum, b) => sum + b.moves, 0)
      expect(totalMoves).toBeGreaterThan(0)
    } finally {
      for (const c of clients) {
        await c.close()
      }
    }
  })

  it('房主可对失败对局重开（房间回 WAITING 后再次开始）', async () => {
    const clients: TestClient[] = []
    try {
      const host = await connect(port)
      clients.push(host)
      host.send({
        type: MessageType.CREATE_ROOM,
        payload: { hostName: '重开测试', maxPlayers: 4 },
      })
      const created = await host.waitForType(MessageType.ROOM_CREATED)
      const createdPayload = created.payload as {
        room: { inviteCode: string; roomId: string }
      }

      for (let i = 1; i < 4; i++) {
        const c = await connect(port)
        clients.push(c)
        c.send({
          type: MessageType.JOIN_ROOM,
          payload: { inviteCode: createdPayload.room.inviteCode, playerName: `P${i}` },
        })
        await c.waitForType(MessageType.ROOM_JOINED)
      }
      for (const c of clients.slice(1)) {
        c.send({ type: MessageType.PLAYER_READY, payload: { isReady: true } })
      }
      host.send({
        type: MessageType.START_GAME,
        payload: { roomId: createdPayload.room.roomId },
      })
      await host.waitForType(MessageType.GAME_STARTING)

      // 驱动一局直至结束
      const bots = clients.map((c) => attachBot(c))
      await Promise.all(
        bots.map(async (bot) => {
          await bot.client.waitForType(MessageType.STATE_SNAPSHOT)
        }),
      )
      await Promise.all(bots.map((bot) => runBot(bot)))
      expect(bots[0].gameOver).not.toBeNull()

      // 终局后服务端把房间回 WAITING 并重置全员准备态。
      // 再次准备 + 开始 → 可重开一局（验证"再来一局"的服务端支撑）
      // 用 GAME_OVER 的序列号作为同步基准，避免匹配到历史 ROOM_UPDATED
      const overMsg = host.messages.find(
        (m) => m.type === MessageType.GAME_OVER,
      ) as { sequenceNumber?: number } | undefined
      const gameOverSeq = overMsg?.sequenceNumber ?? 0
      for (const c of clients.slice(1)) {
        c.send({ type: MessageType.PLAYER_READY, payload: { isReady: true } })
      }
      await host.waitFor(
        (m) =>
          m.type === MessageType.ROOM_UPDATED &&
          (m.sequenceNumber as number) > gameOverSeq,
      )
      host.send({
        type: MessageType.START_GAME,
        payload: { roomId: createdPayload.room.roomId },
      })
      const restart = await host.waitForType(MessageType.GAME_STARTING)
      expect((restart.payload as { gameId: string }).gameId).toBeTruthy()
    } finally {
      for (const c of clients) {
        await c.close()
      }
    }
  })
})
