/**
 * EP-07-01 测试证据：三 Store 状态管理
 *
 * 覆盖：
 *   - gameStore：applyPublicState（含增量 patch / 显式 null）/ applyPrivateState /
 *     applyTurnNotification / applySnapshot / applyDirectionChanged，只读约束
 *   - uiStore：选牌切换、万能牌化身声明、面板开关、引导状态持久化、设置
 *   - netStore：连接状态、房间、序列号、重连计数
 *
 * 运行：pnpm test:unit
 */

import { useGameStore, initialGameState } from '@xiyou/client/stores/game-store'
import { useNetStore, initialNetState } from '@xiyou/client/stores/net-store'
import {
  useUiStore,
  defaultTutorialState,
  defaultSettings,
} from '@xiyou/client/stores/ui-store'
import {
  CardFace,
  CardType,
  GamePhase,
  PlayDirection,
  RoomState,
  Suit,
  type Card,
  type GameStateSnapshot,
  type PrivateGameState,
  type PublicGameState,
  type PublicPlayerInfo,
  type TurnNotificationPayload,
  type WildTransform,
} from '@xiyou/shared'
import { beforeEach, describe, expect, it } from 'vitest'

// ===== 测试数据工厂 =====

let seq = 0
function makeCard(face: CardFace, suit: Suit = Suit.NONE): Card {
  const type =
    face === CardFace.FIVE
      ? CardType.DIVINE
      : face === CardFace.KING
        ? CardType.MONSTER
        : face === CardFace.TEN
          ? CardType.MASTER
          : CardType.MONSTER
  return {
    cardId: `test_${face}_${suit}_${seq++}`,
    deckIndex: 0,
    type,
    face,
    suit,
    sortRank: Number(face),
    displayName: String(face),
    characterName: undefined,
    isWild: face === CardFace.WILD,
  }
}

function makePlayer(
  seatIndex: number,
  handCardCount = 5,
  penaltyScore = 0,
): PublicPlayerInfo {
  return {
    seatIndex,
    displayName: `玩家${seatIndex}`,
    handCardCount,
    penaltyScore,
    isEscaped: false,
    escapeOrder: null,
    isOnline: true,
  }
}

function makePublicState(): PublicGameState {
  return {
    phase: GamePhase.PLAYING,
    currentPlayerSeat: 2,
    direction: PlayDirection.CLOCKWISE,
    isFirstPlayOfRound: false,
    tableCards: [makeCard(CardFace.FIVE)],
    topCard: makeCard(CardFace.KING, Suit.SPADE),
    players: [makePlayer(0), makePlayer(1), makePlayer(2)],
    roundCount: 3,
  }
}

function makeSnapshot(): GameStateSnapshot {
  return {
    public: makePublicState(),
    private: { myHand: [makeCard(CardFace.FIVE)], mySeat: 1 },
  }
}

function resetAllStores(): void {
  useGameStore.getState().resetGame()
  useNetStore.getState().resetNet()
  useUiStore.setState({
    selectedCardIds: [],
    wildTransforms: [],
    showRestraintCard: false,
    showWildPanel: false,
    showPassConfirm: false,
    tutorialState: { ...defaultTutorialState },
    settings: { ...defaultSettings },
  })
}

beforeEach(() => {
  resetAllStores()
})

// ===== gameStore =====

describe('gameStore — 服务端状态只读镜像', () => {
  it('applyPublicState 写入全量公共状态并展开顶层字段', () => {
    const pub = makePublicState()
    useGameStore.getState().applyPublicState(pub)

    const s = useGameStore.getState()
    expect(s.phase).toBe(GamePhase.PLAYING)
    expect(s.currentPlayerSeat).toBe(2)
    expect(s.direction).toBe(PlayDirection.CLOCKWISE)
    expect(s.isFirstPlayOfRound).toBe(false)
    expect(s.tableCards).toHaveLength(1)
    expect(s.topCard?.cardId).toBe(pub.topCard?.cardId)
    expect(s.players).toHaveLength(3)
    expect(s.roundCount).toBe(3)
    expect(s.publicState).toEqual(pub)
  })

  it('applyPublicState 支持增量 patch（服务端 diff 合并）', () => {
    useGameStore.getState().applyPublicState(makePublicState())
    // 增量：仅变更 topCard 与 direction
    const newTop = makeCard(CardFace.FIVE)
    useGameStore.getState().applyPublicState({
      topCard: newTop,
      direction: PlayDirection.COUNTERCLOCKWISE,
    })

    const s = useGameStore.getState()
    expect(s.topCard?.cardId).toBe(newTop.cardId)
    expect(s.direction).toBe(PlayDirection.COUNTERCLOCKWISE)
    expect(s.phase).toBe(GamePhase.PLAYING) // 未变更字段保留
    expect(s.roundCount).toBe(3)
    expect(s.publicState?.topCard?.cardId).toBe(newTop.cardId)
  })

  it('applyPublicState 正确处理显式 null（清场后 topCard = null）', () => {
    useGameStore.getState().applyPublicState(makePublicState())
    useGameStore.getState().applyPublicState({ topCard: null })

    expect(useGameStore.getState().topCard).toBeNull()
  })

  it('applyPrivateState 写入 myHand 与 mySeat', () => {
    const hand = [makeCard(CardFace.FIVE), makeCard(CardFace.KING)]
    useGameStore.getState().applyPrivateState(hand, 3)

    const s = useGameStore.getState()
    expect(s.myHand).toHaveLength(2)
    expect(s.mySeat).toBe(3)
    expect(s.privateState).toEqual({ myHand: hand, mySeat: 3 } satisfies PrivateGameState)
  })

  it('applyTurnNotification 设置可出牌高亮与回合归属', () => {
    const payload: TurnNotificationPayload = {
      yourSeat: 1,
      topCard: makeCard(CardFace.TEN),
      isFirstPlayOfRound: true,
      playableCardIds: ['c1', 'c2'],
    }
    useGameStore.getState().applyTurnNotification(payload)

    const s = useGameStore.getState()
    expect(s.isMyTurn).toBe(true)
    expect(s.currentPlayerSeat).toBe(1)
    expect(s.playableCardIds).toEqual(['c1', 'c2'])
    expect(s.topCard?.face).toBe(CardFace.TEN)
  })

  it('applySnapshot 全量恢复公共 + 私有状态', () => {
    const snap = makeSnapshot()
    useGameStore.getState().applySnapshot(snap)

    const s = useGameStore.getState()
    expect(s.phase).toBe(GamePhase.PLAYING)
    expect(s.myHand).toHaveLength(1)
    expect(s.mySeat).toBe(1)
    expect(s.publicState).toEqual(snap.public)
    expect(s.privateState).toEqual(snap.private)
  })

  it('applyDirectionChanged 更新方向与下一位座位', () => {
    useGameStore.getState().applyPublicState(makePublicState())
    useGameStore
      .getState()
      .applyDirectionChanged(PlayDirection.COUNTERCLOCKWISE, 1)

    const s = useGameStore.getState()
    expect(s.direction).toBe(PlayDirection.COUNTERCLOCKWISE)
    expect(s.currentPlayerSeat).toBe(1)
  })

  it('resetGame 恢复初始状态', () => {
    useGameStore.getState().applySnapshot(makeSnapshot())
    useGameStore.getState().resetGame()
    expect(useGameStore.getState()).toMatchObject(initialGameState)
  })

  it('只读约束：不暴露任何直接的 setter 动作', () => {
    const s = useGameStore.getState()
    // 服务端状态只能通过 apply* 方法更新
    expect(s).not.toHaveProperty('setPhase')
    expect(s).not.toHaveProperty('setPublicState')
    expect(s).not.toHaveProperty('setTopCard')
    expect(s).not.toHaveProperty('selectCard')
    expect(s).not.toHaveProperty('clearSelection')
  })
})

// ===== uiStore =====

describe('uiStore — 纯客户端 UI 状态', () => {
  it('toggleCard 切换选中', () => {
    useUiStore.getState().toggleCard('c1')
    useUiStore.getState().toggleCard('c2')
    expect(useUiStore.getState().selectedCardIds).toEqual(['c1', 'c2'])

    useUiStore.getState().toggleCard('c1')
    expect(useUiStore.getState().selectedCardIds).toEqual(['c2'])
  })

  it('clearSelection 清空选中与化身声明并关闭面板', () => {
    useUiStore.getState().setSelectedCardIds(['c1', 'c2'])
    useUiStore.getState().setWildTransforms([])
    useUiStore.getState().setShowWildPanel(true)
    useUiStore.getState().clearSelection()

    const s = useUiStore.getState()
    expect(s.selectedCardIds).toEqual([])
    expect(s.wildTransforms).toEqual([])
    expect(s.showWildPanel).toBe(false)
  })

  it('万能牌化身声明可设置并随出牌确认保留', () => {
    const wildCard = makeCard(CardFace.WILD)
    const transform: WildTransform = {
      wildCard,
      transformToType: CardType.DIVINE,
      transformToFace: CardFace.FIVE,
      transformToSuit: Suit.NONE,
    }
    useUiStore.getState().setWildTransforms([transform])
    expect(useUiStore.getState().wildTransforms).toEqual([transform])
  })

  it('面板开关独立控制', () => {
    const ui = useUiStore.getState()
    ui.setShowRestraintCard(true)
    ui.setShowPassConfirm(true)
    const s = useUiStore.getState()
    expect(s.showRestraintCard).toBe(true)
    expect(s.showPassConfirm).toBe(true)
    expect(s.showWildPanel).toBe(false)
  })

  it('tutorialState 合并更新并持久化', () => {
    useUiStore.getState().setTutorialState({ currentStep: 3 })
    useUiStore.getState().setTutorialState({ stepCompleted: { 1: true } })

    const s = useUiStore.getState()
    expect(s.tutorialState.currentStep).toBe(3)
    expect(s.tutorialState.stepCompleted).toEqual({ 1: true })
    expect(s.tutorialState.hasCompletedTutorial).toBe(false)
  })

  it('settings 合并更新', () => {
    useUiStore.getState().setSettings({ animationsEnabled: false })
    const s = useUiStore.getState()
    expect(s.settings.animationsEnabled).toBe(false)
    expect(s.settings.soundEnabled).toBe(true)
  })
})

// ===== netStore =====

describe('netStore — 网络连接状态', () => {
  it('connectionStatus 状态机切换', () => {
    const net = useNetStore.getState()
    net.setConnectionStatus('CONNECTING')
    expect(useNetStore.getState().connectionStatus).toBe('CONNECTING')
    net.setConnectionStatus('CONNECTED')
    expect(useNetStore.getState().connectionStatus).toBe('CONNECTED')
    net.setConnectionStatus('RECONNECTING')
    expect(useNetStore.getState().connectionStatus).toBe('RECONNECTING')
    net.setConnectionStatus('DISCONNECTED')
    expect(useNetStore.getState().connectionStatus).toBe('DISCONNECTED')
  })

  it('setRoom 同步写入邀请码与 roomId', () => {
    useNetStore.getState().setRoom({
      roomId: 'room-1',
      inviteCode: 'ABC123',
      hostSeat: 0,
      roomState: RoomState.WAITING,
      players: [],
      maxPlayers: 8,
      minPlayers: 4,
      createdAt: Date.now(),
      currentGameId: null,
    })

    const s = useNetStore.getState()
    expect(s.room?.roomId).toBe('room-1')
    expect(s.inviteCode).toBe('ABC123')
    expect(s.roomId).toBe('room-1')
  })

  it('setRoom(null) 清空邀请码与 roomId', () => {
    useNetStore.getState().setRoom({
      roomId: 'room-1',
      inviteCode: 'ABC123',
      hostSeat: 0,
      roomState: RoomState.WAITING,
      players: [],
      maxPlayers: 8,
      minPlayers: 4,
      createdAt: Date.now(),
      currentGameId: null,
    })
    useNetStore.getState().setRoom(null)
    expect(useNetStore.getState().room).toBeNull()
    expect(useNetStore.getState().inviteCode).toBeNull()
    expect(useNetStore.getState().roomId).toBeNull()
  })

  it('序列号与重连计数单调管理', () => {
    useNetStore.getState().setLastSequenceNumber(42)
    useNetStore.getState().setReconnectAttempts(3)
    const s = useNetStore.getState()
    expect(s.lastSequenceNumber).toBe(42)
    expect(s.reconnectAttempts).toBe(3)

    // 序列号不接受负值
    useNetStore.getState().setLastSequenceNumber(-5)
    expect(useNetStore.getState().lastSequenceNumber).toBe(0)
  })

  it('resetNet 恢复初始状态', () => {
    useNetStore.getState().setConnectionStatus('CONNECTED')
    useNetStore.getState().setRoom({
      roomId: 'room-1',
      inviteCode: 'ABC123',
      hostSeat: 0,
      roomState: RoomState.WAITING,
      players: [],
      maxPlayers: 8,
      minPlayers: 4,
      createdAt: Date.now(),
      currentGameId: null,
    })
    useNetStore.getState().resetNet()
    expect(useNetStore.getState()).toMatchObject(initialNetState)
  })
})
