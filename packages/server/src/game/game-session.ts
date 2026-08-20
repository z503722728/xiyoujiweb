/**
 * EP-06-03：GameSession —— 权威游戏会话
 *
 * 聚合 GDD-1~4 全部状态并调用 game-core 纯函数执行规则：
 *   - deck / drawPile / hands / scoreBoard / tableState / turnFlow / turnTimer
 *   - initGame：建牌（crypto.randomBytes 作 RNG）→ 洗牌 → 发牌 → 选起始玩家
 *   - handlePlayAction：防作弊校验 → game-core 纯函数 → 更新状态 → 触发同步
 *   - handlePassAction：orchestratePass → executePassChain
 *   - 出牌/弃牌后检查脱身、终局、游戏结束
 *   - 出牌超时计时器（60s，频繁掉线缩短 30s）
 *
 * 服务端权威：客户端仅发送动作请求，本类为唯一状态变更入口。
 */
import { randomBytes } from 'node:crypto'

import {
  applyEscape,
  applyPlay,
  applyWildTransform,
  buildPlayResultEvent,
  calculateDeckCount,
  calculateFinalRanking,
  checkEndgameTrigger,
  checkEscape,
  createDeck,
  dealCards,
  executeSkillEffect,
  executePassChain,
  getPlayableCards as getCorePlayableCards,
  getWinner,
  isSkillCard,
  orchestratePass,
  resolveEndgameTurn,
  selectFirstStarter,
  shuffleDeck,
  skipEscapedPlayers,
  transitionPhase,
} from '@xiyou/game-core'
import {
  GamePhase,
  MessageType,
  PlayDirection,
  RoomState,
  SkillEffect,
  TransitionTrigger,
} from '@xiyou/shared'

import { TurnTimer } from './turn-timer'

import type { AntiCheatValidator } from '../anti-cheat/validator'
import type { StateSyncEngine } from '../sync/state-sync-engine'
import type {
  Card,
  GameStateSnapshot,
  PlayAction,
  PlayResultEvent,
  PlayTableState,
  PlayerScoreState,
  PrivateGameState,
  PublicGameState,
  PublicPlayerInfo,
  Room,
  ScoreBoard,
  SkillEffectResult,
  WildTransform,
} from '@xiyou/shared'



export interface GameSessionConfig {
  turnTimeoutMs: number
  frequentDisconnectTimeoutMs: number
  frequentDisconnectThreshold: number
  /** 关闭出牌超时倒计时（开发阶段 DISABLE_TURN_TIMER），TurnTimer 变为 no-op */
  disableTurnTimer?: boolean
}

export interface PlayActionResult {
  ok: boolean
  /** 拒绝错误码（ok=false 时） */
  errorCode?: string
  message?: string
  result?: PlayResultEvent
}

/** crypto.randomBytes 作为真随机 RNG（[0,1)） */
function cryptoRandomFloat(): number {
  return randomBytes(4).readUInt32BE(0) / 0xffffffff
}

export class GameSession {
  readonly gameId: string

  private room: Room
  private sync: StateSyncEngine
  private antiCheat: AntiCheatValidator
  private config: GameSessionConfig

  private hands: Card[][] = []
  private drawPile: Card[] = []
  private tableState: PlayTableState = {
    tableCards: [],
    topCard: null,
    isFirstPlayOfRound: true,
    playedThisRound: [],
  }
  private scoreBoard: ScoreBoard = {
    players: [],
    activePlayerCount: 0,
    cardsOnTable: 0,
    isEndgame: false,
    isGameOver: false,
    escapeCounter: 0,
  }
  private phase: GamePhase = GamePhase.WAITING
  private direction: PlayDirection = PlayDirection.CLOCKWISE
  private currentPlayerSeat = 0
  private roundCount = 1
  private playerCount = 0
  private turnTimer: TurnTimer | null = null
  private disconnectCounts = new Map<number, number>()
  private gameOverFlag = false

  constructor(opts: {
    room: Room
    gameId: string
    sync: StateSyncEngine
    antiCheat: AntiCheatValidator
    config: GameSessionConfig
  }) {
    this.room = opts.room
    this.gameId = opts.gameId
    this.sync = opts.sync
    this.antiCheat = opts.antiCheat
    this.config = opts.config
  }

  // ===== 生命周期 =====

  /** 释放资源：清除回合计时器（服务停机/房间关闭时调用） */
  dispose(): void {
    this.clearTurnTimer()
  }

  // ===== 初始化 =====

  /**
   * GDD-5 §2.5 / GDD-1 §4：初始化一局游戏
   * 建牌（按人数算副数）→ crypto RNG 洗牌 → 发牌 → 随机起始玩家。
   */
  initGame(): void {
    this.playerCount = this.room.players.length
    const deck = createDeck(this.playerCount)
    const shuffled = shuffleDeck(deck, cryptoRandomFloat)
    const starter = selectFirstStarter(this.playerCount, cryptoRandomFloat)
    const dealt = dealCards(shuffled, this.playerCount, starter)

    this.hands = dealt.hands
    this.drawPile = dealt.drawPile
    this.tableState = {
      tableCards: [],
      topCard: null,
      isFirstPlayOfRound: true,
      playedThisRound: [],
    }
    this.scoreBoard = this.buildScoreBoard()
    this.direction = PlayDirection.CLOCKWISE
    this.currentPlayerSeat = starter
    this.roundCount = 1
    this.gameOverFlag = false
    this.disconnectCounts.clear()

    this.phase = GamePhase.DEALING
    const afterDeal = transitionPhase(GamePhase.DEALING, TransitionTrigger.DEAL_COMPLETE)
    if (typeof afterDeal === 'string') this.phase = afterDeal

    // 1. GAME_STARTING 广播
    this.sync.sendToRoom(this.room, {
      type: MessageType.GAME_STARTING,
      targetPlayer: 'BROADCAST',
      payload: {
        gameId: this.gameId,
        playerCount: this.playerCount,
        deckCount: calculateDeckCount(this.playerCount),
      },
    })

    // 2. 每位在线玩家全量快照（含私有手牌）
    for (const player of this.room.players) {
      if (player.isOnline && player.connectionId !== '') {
        this.sync.sendFullSnapshot(player.connectionId, this.getFullSnapshot(player.seatIndex))
      }
    }

    // 3. 公共状态广播
    this.sync.broadcastPublicState(this.room, this.getPublicState())

    // 4. 起始玩家回合
    this.startTurn(starter)
  }

  // ===== 出牌 =====

  /**
   * GDD-3 §5 / §6：处理出牌请求
   * 流程：防作弊①~④ → game-core validatePlay → applyPlay → 脱身/技能/终局 → 同步
   */
  handlePlayAction(
    seatIndex: number,
    cardIds: string[],
    wildTransforms?: WildTransform[],
  ): PlayActionResult {
    if (this.gameOverFlag) return reject('GAME_OVER', '游戏已结束')
    if (this.phase === GamePhase.WAITING) return reject('GAME_NOT_STARTED', '游戏尚未开始')

    // 防作弊①：回合校验
    if (!this.antiCheat.validateTurn(seatIndex, this.currentPlayerSeat)) {
      return reject('NOT_YOUR_TURN', '当前不是你的回合')
    }
    // 防作弊②：手牌归属校验
    if (!this.antiCheat.validateCardOwnership(seatIndex, cardIds, this.hands)) {
      return reject('INVALID_CARDS', '包含不在你手中的牌')
    }

    const hand = this.hands[seatIndex]
    const cards = cardIds.map((id) => hand.find((c) => c.cardId === id) as Card)

    // 服务端权威重建 WildTransform：牌实体一律以服务端手牌为准，客户端声明仅含化身字段
    const transforms = this.rebuildTransforms(cards, wildTransforms)

    const playAction: PlayAction = {
      type: 'PLAY',
      playerSeat: seatIndex,
      cards,
      wildTransforms: transforms,
    }

    // 防作弊③：出牌合法性（game-core validatePlay）
    const legality = this.antiCheat.validatePlayLegality(playAction, this.tableState)
    if (!legality.valid) {
      return reject(String(legality.reason), `出牌不合法: ${legality.reason}`)
    }
    // 防作弊④：万能牌化身声明
    const wildCards = cards.filter((c) => c.isWild)
    if (wildCards.length > 0) {
      if (!transforms || !this.antiCheat.validateWildTransform(wildCards, transforms)) {
        return reject('INVALID_WILD_TRANSFORM', '万能牌化身声明不合法')
      }
    }

    if (this.phase === GamePhase.ENDGAME) {
      return this.handleEndgamePlay(seatIndex, playAction, cards)
    }
    return this.handleNormalPlay(seatIndex, playAction, cards)
  }

  /**
   * GDD-3 §8.4：处理弃牌请求
   * 防作弊① + ⑤ → orchestratePass → executePassChain → 新回合
   */
  handlePassAction(seatIndex: number): PlayActionResult {
    if (this.gameOverFlag) return reject('GAME_OVER', '游戏已结束')
    if (this.phase === GamePhase.WAITING) return reject('GAME_NOT_STARTED', '游戏尚未开始')

    // 防作弊①：回合校验
    if (!this.antiCheat.validateTurn(seatIndex, this.currentPlayerSeat)) {
      return reject('NOT_YOUR_TURN', '当前不是你的回合')
    }
    // 防作弊⑤：弃牌结构化校验
    if (!this.antiCheat.validatePass(seatIndex, this.hands[seatIndex], this.tableState)) {
      return reject('INVALID_PASS', '无法弃牌：手牌为空或座位无效')
    }

    if (this.phase === GamePhase.ENDGAME) {
      return this.handleEndgamePass(seatIndex)
    }

    // PLAYING → PASS_RESOLVING；回合首牌阶段（ROUND_START）弃牌同样进入 PASS_RESOLVING
    if (this.phase === GamePhase.ROUND_START) {
      this.phase = GamePhase.PASS_RESOLVING
    } else {
      const toResolving = transitionPhase(this.phase, TransitionTrigger.PASS)
      // 字符串为合法目标阶段；对象为 { error: true } 非法转换
      if (typeof toResolving === 'object') {
        return reject('INVALID_PHASE', `当前阶段不能弃牌: ${this.phase}`)
      }
      this.phase = toResolving
    }

    // GDD-3 §8.4：5 步编排
    const event = orchestratePass(
      seatIndex,
      this.tableState,
      this.scoreBoard,
      this.drawPile,
      this.hands,
    )

    // GDD-4 §7.2：5 步执行
    const result = executePassChain(event, {
      tableState: this.tableState,
      scoreBoard: this.scoreBoard,
      drawPile: this.drawPile,
      hands: this.hands,
      direction: this.direction,
    })

    this.tableState = result.tableState
    this.scoreBoard = result.scoreBoard
    this.drawPile = result.drawPile
    this.hands = result.hands
    this.direction = result.direction
    this.roundCount += 1

    // PASS_RESOLVED → ROUND_START 或 ENDGAME（活跃 ≤ 2）
    const afterResolve = transitionPhase(
      GamePhase.PASS_RESOLVING,
      TransitionTrigger.PASS_RESOLVED,
      this.scoreBoard.activePlayerCount,
    )
    if (typeof afterResolve === 'string') this.phase = afterResolve

    this.currentPlayerSeat = result.newRoundStarterSeat
    this.clearTurnTimer()

    // —— 消息推送 ——
    // PASS_RESULT（广播）
    this.sync.sendToRoom(this.room, {
      type: MessageType.PASS_RESULT,
      targetPlayer: 'BROADCAST',
      payload: {
        passingPlayer: seatIndex,
        penaltyScore: event.penaltyScore,
        cardsCleared: event.penaltyScore,
      },
    })

    // STATE_PRIVATE：各活跃玩家（含弃牌者）摸到新牌
    for (const player of this.room.players) {
      const score = this.scoreBoard.players[player.seatIndex]
      if (player.isOnline && score && !score.isEscaped) {
        this.sync.syncPrivateState(this.room, player.seatIndex, this.hands[player.seatIndex])
      }
    }

    // STATE_PUBLIC
    this.sync.broadcastPublicState(this.room, this.getPublicState())

    // TURN_NOTIFICATION
    this.startTurn(this.currentPlayerSeat)

    return {
      ok: true,
      result: {
        type: 'PASS',
        playerSeat: seatIndex,
        newTopCard: null,
        triggersEscape: false,
        passChain: event,
      },
    }
  }

  // ===== 常规阶段出牌 =====

  private handleNormalPlay(
    seatIndex: number,
    playAction: PlayAction,
    cards: Card[],
  ): PlayActionResult {
    const escapedSeats = this.getEscapedSeats()
    const playedCard = cards.length === 1 ? cards[0] : null

    // 技能牌效果预计算（A 跳过 / 2 翻转）
    // 万能牌化身为技能牌时，以化身后的虚拟牌判定技能效果（GDD-1 §6.4 / 7.2）
    let skillResult: SkillEffectResult | null = null
    if (playedCard) {
      const skillCard =
        playedCard.isWild && playAction.wildTransforms && playAction.wildTransforms.length > 0
          ? applyWildTransform(playedCard, playAction.wildTransforms[0])
          : playedCard
      if (isSkillCard(skillCard)) {
        skillResult = executeSkillEffect(skillCard, {
          playerSeat: seatIndex,
          tableState: this.tableState,
          direction: this.direction,
          playerCount: this.playerCount,
          escapedSeats,
        })
      }
    }

    // GDD-3 §5.3：落桌
    const newTableState = applyPlay(this.tableState, playAction)

    // 从手牌移除打出的牌
    const removedIds = new Set(cards.map((c) => c.cardId))
    this.hands[seatIndex] = this.hands[seatIndex].filter((c) => !removedIds.has(c.cardId))
    const handAfter = this.hands[seatIndex].length

    // 更新计分板手牌数
    this.scoreBoard = {
      ...this.scoreBoard,
      players: this.scoreBoard.players.map((p, i) =>
        i === seatIndex ? { ...p, handCardCount: handAfter } : p,
      ),
    }

    this.tableState = newTableState

    // 方向变更（技能牌 2）
    let directionChanged = false
    if (skillResult?.skillEffect === SkillEffect.REVERSE) {
      this.direction = skillResult.newDirection as PlayDirection
      directionChanged = true
    }

    // 阶段流转 + 脱身检查
    let escapeOrder: number | null = null
    let endgameTriggered = false
    const triggersEscape = checkEscape(this.hands[seatIndex])

    if (triggersEscape) {
      const order = this.scoreBoard.escapeCounter + 1
      escapeOrder = order
      this.scoreBoard = {
        ...this.scoreBoard,
        players: this.scoreBoard.players.map((p, i) =>
          i === seatIndex ? applyEscape(p, order) : p,
        ),
        escapeCounter: order,
        activePlayerCount: this.scoreBoard.activePlayerCount - 1,
      }
      endgameTriggered = checkEndgameTrigger(this.scoreBoard.activePlayerCount)
      if (endgameTriggered) {
        const next = transitionPhase(
          GamePhase.PLAYING,
          TransitionTrigger.ESCAPE_TRIGGERED,
          this.scoreBoard.activePlayerCount,
        )
        if (typeof next === 'string') this.phase = next
      }
    }

    // 回合首牌 → PLAYING
    if (this.phase === GamePhase.ROUND_START) {
      const next = transitionPhase(GamePhase.ROUND_START, TransitionTrigger.FIRST_PLAY_MADE)
      if (typeof next === 'string') this.phase = next
    }

    const event = buildPlayResultEvent(
      playAction,
      newTableState,
      handAfter,
      skillResult?.skillEffect,
    )

    // 确定下一位出牌者
    let nextSeat: number
    if (skillResult) {
      nextSeat = skillResult.nextPlayerSeat
    } else if (endgameTriggered) {
      // 终局：出牌权传给另一位活跃玩家
      const other = this.scoreBoard.players.find((p) => p.isActive && p.seatIndex !== seatIndex)
      nextSeat = other ? other.seatIndex : seatIndex
    } else {
      nextSeat = skipEscapedPlayers(seatIndex, this.direction, this.playerCount, escapedSeats)
    }

    this.clearTurnTimer()
    this.currentPlayerSeat = nextSeat

    // —— 消息推送（GDD-5 §6.2 顺序）——
    // 1. DIRECTION_CHANGED 先于一切出牌权消息
    if (directionChanged) {
      this.sync.syncDirectionChange(this.room, this.direction, seatIndex, nextSeat)
    }
    // 2. PLAY_RESULT（广播）
    this.sync.sendToRoom(this.room, {
      type: MessageType.PLAY_RESULT,
      targetPlayer: 'BROADCAST',
      payload: {
        playerSeat: seatIndex,
        cardsPlayed: cards,
        newTopCard: newTableState.topCard,
        skillEffect: skillResult?.skillEffect,
        triggersEscape,
        escapedPlayer: triggersEscape ? seatIndex : undefined,
      },
    })
    // 3. ESCAPE_NOTIFICATION
    if (triggersEscape && escapeOrder !== null) {
      this.sync.sendToRoom(this.room, {
        type: MessageType.ESCAPE_NOTIFICATION,
        targetPlayer: 'BROADCAST',
        payload: {
          escapedPlayer: seatIndex,
          escapeOrder,
          activePlayerCount: this.scoreBoard.activePlayerCount,
          triggersEndgame: endgameTriggered,
        },
      })
    }
    // 4. STATE_PUBLIC
    this.sync.broadcastPublicState(this.room, this.getPublicState())
    // 5. STATE_PRIVATE（出牌者新手牌）
    this.sync.syncPrivateState(this.room, seatIndex, this.hands[seatIndex])
    // 6. TURN_NOTIFICATION（下一位）
    this.startTurn(nextSeat)

    return { ok: true, result: event }
  }

  // ===== 终局阶段 =====

  private handleEndgamePlay(
    seatIndex: number,
    playAction: PlayAction,
    cards: Card[],
  ): PlayActionResult {
    const handCounts = this.hands.map((h) => h.length)
    const outcome = resolveEndgameTurn({
      action: playAction,
      tableState: this.tableState,
      scoreBoard: this.scoreBoard,
      handCardCounts: handCounts,
    })

    this.tableState = outcome.tableState
    this.scoreBoard = outcome.scoreBoard
    this.hands[seatIndex] = this.hands[seatIndex].filter(
      (c) => !new Set(cards.map((x) => x.cardId)).has(c.cardId),
    )

    // 终局技能牌 2：方向状态翻转（GDD-4 §8.2，由调用方落实）
    let skillResult: SkillEffectResult | null = null
    if (cards.length === 1) {
      const played = cards[0]
      const skillCard =
        played.isWild && playAction.wildTransforms && playAction.wildTransforms.length > 0
          ? applyWildTransform(played, playAction.wildTransforms[0])
          : played
      if (isSkillCard(skillCard)) {
        skillResult = executeSkillEffect(skillCard, {
          playerSeat: seatIndex,
          tableState: this.tableState,
          direction: this.direction,
          playerCount: this.playerCount,
          escapedSeats: this.getEscapedSeats(),
        })
      }
      if (skillResult?.skillEffect === SkillEffect.REVERSE) {
        this.direction = skillResult.newDirection as PlayDirection
        this.sync.syncDirectionChange(
          this.room,
          this.direction,
          seatIndex,
          outcome.result.nextPlayer ?? seatIndex,
        )
      }
    }

    const result = outcome.result
    if (result.isGameOver) {
      this.finishGame(result.reason === 'ENDGAME_PASS' ? '终局弃牌受罚' : '终局脱身')
      return {
        ok: true,
        result: {
          type: 'PASS',
          playerSeat: seatIndex,
          newTopCard: this.tableState.topCard,
          triggersEscape: result.reason === 'ENDGAME_ESCAPE',
        },
      }
    }

    this.currentPlayerSeat = result.nextPlayer ?? seatIndex
    this.clearTurnTimer()

    const event = buildPlayResultEvent(
      playAction,
      this.tableState,
      this.hands[seatIndex].length,
      skillResult?.skillEffect,
    )
    this.sync.sendToRoom(this.room, {
      type: MessageType.PLAY_RESULT,
      targetPlayer: 'BROADCAST',
      payload: {
        playerSeat: seatIndex,
        cardsPlayed: cards,
        newTopCard: this.tableState.topCard,
        skillEffect: skillResult?.skillEffect,
        triggersEscape: false,
      },
    })
    this.sync.syncPrivateState(this.room, seatIndex, this.hands[seatIndex])
    this.sync.broadcastPublicState(this.room, this.getPublicState())
    this.startTurn(this.currentPlayerSeat)

    return { ok: true, result: event }
  }

  private handleEndgamePass(seatIndex: number): PlayActionResult {
    const passAction: PlayAction = { type: 'PASS', playerSeat: seatIndex, cards: [] }
    const outcome = resolveEndgameTurn({
      action: passAction,
      tableState: this.tableState,
      scoreBoard: this.scoreBoard,
      handCardCounts: this.hands.map((h) => h.length),
    })
    this.scoreBoard = outcome.scoreBoard

    this.finishGame('终局弃牌受罚')
    return {
      ok: true,
      result: {
        type: 'PASS',
        playerSeat: seatIndex,
        newTopCard: this.tableState.topCard,
        triggersEscape: false,
      },
    }
  }

  // ===== 游戏结束 =====

  /** 终局结算：排名 → GAME_OVER 广播 → 房间回 WAITING（GDD-5 §8.6） */
  private finishGame(reason: string): void {
    this.gameOverFlag = true
    this.phase = GamePhase.GAME_OVER
    this.clearTurnTimer()

    const ranked = calculateFinalRanking(this.scoreBoard)
    const winner = getWinner(ranked)
    this.scoreBoard = { ...this.scoreBoard, players: ranked, isGameOver: true }

    this.sync.sendToRoom(this.room, {
      type: MessageType.GAME_OVER,
      targetPlayer: 'BROADCAST',
      payload: {
        finalRanking: ranked,
        winner: winner.seatIndex,
        reason,
      },
    })

    // 房间回 WAITING，供"再来一局"（保留玩家列表与配置）
    this.room.roomState = RoomState.WAITING
    this.room.currentGameId = null
    for (const p of this.room.players) {
      p.isReady = false
      p.isOnline = true // 游戏结束视为恢复在线（若已重连）
    }
  }

  // ===== 回合调度 =====

  /** 启动新一轮回合：发送 TURN_NOTIFICATION + 启动出牌计时器 */
  private startTurn(seatIndex: number): void {
    this.currentPlayerSeat = seatIndex
    this.clearTurnTimer()

    const timeoutMs = this.getTurnTimeoutMs(seatIndex)
    this.turnTimer = new TurnTimer(
      timeoutMs,
      () => {
        if (this.gameOverFlag) return
        // 超时自动弃牌 FORCE_PASS（GDD-5 §8.5 / ADR-005）
        this.handlePassAction(seatIndex)
      },
      { disabled: this.config.disableTurnTimer ?? false },
    )
    this.turnTimer.start()

    const player = this.room.players[seatIndex]
    if (player && player.isOnline && player.connectionId !== '') {
      this.sync.sendTurnNotification(player.connectionId, {
        yourSeat: seatIndex,
        topCard: this.tableState.topCard,
        isFirstPlayOfRound: this.tableState.isFirstPlayOfRound,
        playableCardIds: this.getPlayableCards(seatIndex),
      })
    }
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) {
      this.turnTimer.clear()
      this.turnTimer = null
    }
  }

  /** 出牌超时：频繁掉线（≥阈值）缩短至 30s，否则 60s */
  private getTurnTimeoutMs(seatIndex: number): number {
    const count = this.disconnectCounts.get(seatIndex) ?? 0
    if (count >= this.config.frequentDisconnectThreshold) {
      return this.config.frequentDisconnectTimeoutMs
    }
    return this.config.turnTimeoutMs
  }

  // ===== 掉线 / 重连 =====

  /** 记录一次掉线（一局内计数，用于缩短超时） */
  notifyDisconnect(seatIndex: number): void {
    this.disconnectCounts.set(seatIndex, (this.disconnectCounts.get(seatIndex) ?? 0) + 1)
  }

  getDisconnectCount(seatIndex: number): number {
    return this.disconnectCounts.get(seatIndex) ?? 0
  }

  /** 当前回合剩余时间（该玩家有出牌权且有计时器运行时返回） */
  getTurnRemainingMs(seatIndex: number): number | null {
    if (this.gameOverFlag) return null
    if (this.currentPlayerSeat !== seatIndex || !this.turnTimer) return null
    return this.turnTimer.getRemainingMs()
  }

  /** 出牌计时器是否在运行（重连恢复剩余时间判定） */
  isTurnTimerRunning(seatIndex: number): boolean {
    return (
      !this.gameOverFlag &&
      this.currentPlayerSeat === seatIndex &&
      this.turnTimer !== null &&
      this.turnTimer.isRunning()
    )
  }

  // ===== 状态查询 =====

  getPhase(): GamePhase {
    return this.phase
  }

  getCurrentPlayerSeat(): number {
    return this.currentPlayerSeat
  }

  getDirection(): PlayDirection {
    return this.direction
  }

  getPlayerCount(): number {
    return this.playerCount
  }

  isGameOver(): boolean {
    return this.gameOverFlag
  }

  getTableState(): PlayTableState {
    return this.tableState
  }

  /** 可出牌列表（客户端高亮，判定权仍在服务端） */
  getPlayableCards(seatIndex: number): string[] {
    return getCorePlayableCards(this.hands[seatIndex] ?? [], this.tableState)
  }

  /** 按 cardId 查询某玩家手牌中的牌（服务端权威，供化身声明校验） */
  getHandCard(seatIndex: number, cardId: string): Card | undefined {
    return this.hands[seatIndex]?.find((c) => c.cardId === cardId)
  }

  /**
   * GDD-5 §3.2：公共状态（广播给所有人，含脱身玩家）
   * 不含任何手牌内容。
   */
  getPublicState(): PublicGameState {
    const players: PublicPlayerInfo[] = this.room.players.map((player, idx) => {
      const score = this.scoreBoard.players[idx]
      return {
        seatIndex: idx,
        displayName: player.displayName,
        handCardCount: score?.handCardCount ?? this.hands[idx]?.length ?? 0,
        penaltyScore: score?.penaltyScore ?? 0,
        isEscaped: score?.isEscaped ?? false,
        escapeOrder: score?.escapeOrder ?? null,
        isOnline: player.isOnline,
      }
    })
    return {
      phase: this.phase,
      currentPlayerSeat: this.currentPlayerSeat,
      direction: this.direction,
      isFirstPlayOfRound: this.tableState.isFirstPlayOfRound,
      tableCards: this.tableState.tableCards,
      topCard: this.tableState.topCard,
      players,
      roundCount: this.roundCount,
    }
  }

  /** GDD-5 §3.2：私有状态（手牌，仅发对应玩家） */
  getPrivateState(seatIndex: number): PrivateGameState {
    return {
      myHand: this.hands[seatIndex] ?? [],
      mySeat: seatIndex,
    }
  }

  /** GDD-5 §3.1：全量快照（重连用） */
  getFullSnapshot(seatIndex: number): GameStateSnapshot {
    return {
      public: this.getPublicState(),
      private: this.getPrivateState(seatIndex),
    }
  }

  // ===== 内部 =====

  private buildScoreBoard(): ScoreBoard {
    const players: PlayerScoreState[] = this.room.players.map((player, i) => ({
      seatIndex: i,
      displayName: player.displayName,
      penaltyScore: 0,
      passCount: 0,
      isEscaped: false,
      escapeOrder: null,
      escapedAt: null,
      handCardCount: this.hands[i].length,
      isActive: true,
      finalRank: null,
    }))
    return {
      players,
      activePlayerCount: players.length,
      cardsOnTable: 0,
      isEndgame: false,
      isGameOver: false,
      escapeCounter: 0,
    }
  }

  private getEscapedSeats(): number[] {
    return this.scoreBoard.players
      .filter((p) => p.isEscaped)
      .map((p) => p.seatIndex)
  }

  /** 服务端权威重建化身声明：牌实体用服务端手牌中的万能牌，化身字段用客户端声明 */
  private rebuildTransforms(
    cards: Card[],
    clientTransforms?: WildTransform[],
  ): WildTransform[] | undefined {
    if (!clientTransforms || clientTransforms.length === 0) return undefined
    const result: WildTransform[] = []
    let cursor = 0
    for (const card of cards) {
      if (!card.isWild) continue
      const tf = clientTransforms[cursor++]
      if (!tf) return undefined
      result.push({
        wildCard: card,
        transformToType: tf.transformToType,
        transformToFace: tf.transformToFace,
        transformToSuit: tf.transformToSuit,
      })
    }
    return result.length > 0 ? result : undefined
  }
}

function reject(errorCode: string, message: string): PlayActionResult {
  return { ok: false, errorCode, message }
}
