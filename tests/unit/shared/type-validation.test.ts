/**
 * EP-01-03 测试证据：shared 包类型实例化验证
 *
 * 验证 GDD-1~6 定义的关键 TypeScript 类型可正确实例化
 * 运行：pnpm test:unit
 */
import {
  CardType,
  CardFace,
  Suit,
  GamePhase,
  PlayDirection,
  MessageType,
  PlayRejectReason,
  TransitionTrigger,
  SkillEffect,
  RoomState,
  JoinRoomError,
  FACE_TO_TYPE,
  FACE_TO_SORT_RANK,
  FACE_TO_DISPLAY,
  FACE_TO_CHARACTER,
  SUIT_RANK,
  RESTRAINT_TABLE,
  TutorialStep,
  ExperienceStage,
} from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type {
  Card,
  WildTransform,
  TransformedCard,
  PlayerScoreState,
  ScoreBoard,
  PlayTableState,
  PlayAction,
  TurnFlowState,
  Room,
  RoomPlayer,
  GameStateSnapshot,
  TutorialState,
  WebSocketMessage,
} from '@xiyou/shared'

describe('[GDD-1] 牌堆系统枚举与类型', () => {
  it('CardType 应包含 6 种类型', () => {
    expect(CardType.DIVINE).toBe('DIVINE')
    expect(CardType.MONSTER).toBe('MONSTER')
    expect(CardType.MASTER).toBe('MASTER')
    expect(CardType.SKILL).toBe('SKILL')
    expect(CardType.SPECIAL).toBe('SPECIAL')
    expect(CardType.WILD).toBe('WILD')
  })

  it('CardFace 应正确映射数值', () => {
    expect(CardFace.THREE).toBe(3)
    expect(CardFace.FIVE).toBe(5)
    expect(CardFace.EIGHT).toBe(8)
    expect(CardFace.KING).toBe(13)
    expect(CardFace.ACE).toBe(1)
    expect(CardFace.BIG_JOKER).toBe(14)
    expect(CardFace.WILD).toBe(99)
  })

  it('Suit 应包含 5 种花色', () => {
    expect(Suit.SPADE).toBe('SPADE')
    expect(Suit.HEART).toBe('HEART')
    expect(Suit.CLUB).toBe('CLUB')
    expect(Suit.DIAMOND).toBe('DIAMOND')
    expect(Suit.NONE).toBe('NONE')
  })

  it('FACE_TO_TYPE 应正确映射面值到类型', () => {
    expect(FACE_TO_TYPE[CardFace.THREE]).toBe(CardType.DIVINE)
    expect(FACE_TO_TYPE[CardFace.KING]).toBe(CardType.MONSTER)
    expect(FACE_TO_TYPE[CardFace.TEN]).toBe(CardType.MASTER)
    expect(FACE_TO_TYPE[CardFace.ACE]).toBe(CardType.SKILL)
    expect(FACE_TO_TYPE[CardFace.BIG_JOKER]).toBe(CardType.SPECIAL)
    expect(FACE_TO_TYPE[CardFace.WILD]).toBe(CardType.WILD)
  })

  it('FACE_TO_SORT_RANK 应正确映射排序权重（5 > 8 > 3 神仙牌）', () => {
    expect(FACE_TO_SORT_RANK[CardFace.FIVE]).toBeGreaterThan(FACE_TO_SORT_RANK[CardFace.EIGHT])
    expect(FACE_TO_SORT_RANK[CardFace.EIGHT]).toBeGreaterThan(FACE_TO_SORT_RANK[CardFace.THREE])
  })

  it('FACE_TO_DISPLAY 应包含所有面值的显示名', () => {
    expect(FACE_TO_DISPLAY[CardFace.ACE]).toBe('A')
    expect(FACE_TO_DISPLAY[CardFace.BIG_JOKER]).toBe('大王')
    expect(FACE_TO_DISPLAY[CardFace.WILD]).toBe('听用')
  })

  it('FACE_TO_CHARACTER 应映射叙事角色名', () => {
    expect(FACE_TO_CHARACTER[CardFace.FIVE]).toContain('孙悟空')
    expect(FACE_TO_CHARACTER[CardFace.TEN]).toContain('唐僧')
  })

  it('SUIT_RANK 应正确映射花色排序（黑桃 > 红桃 > 梅花 > 方块）', () => {
    expect(SUIT_RANK[Suit.SPADE]).toBeGreaterThan(SUIT_RANK[Suit.HEART])
    expect(SUIT_RANK[Suit.HEART]).toBeGreaterThan(SUIT_RANK[Suit.CLUB])
    expect(SUIT_RANK[Suit.CLUB]).toBeGreaterThan(SUIT_RANK[Suit.DIAMOND])
  })

  it('Card 接口可正确实例化', () => {
    const card: Card = {
      cardId: 'd0_K_SPADE',
      deckIndex: 0,
      type: CardType.MONSTER,
      face: CardFace.KING,
      suit: Suit.SPADE,
      sortRank: 7,
      displayName: 'K',
      characterName: undefined,
      isWild: false,
    }
    expect(card.cardId).toBe('d0_K_SPADE')
    expect(card.type).toBe(CardType.MONSTER)
  })

  it('WildTransform 与 TransformedCard 接口可正确实例化', () => {
    const wildCard: Card = {
      cardId: 'd0_WILD_NONE',
      deckIndex: 0,
      type: CardType.WILD,
      face: CardFace.WILD,
      suit: Suit.NONE,
      sortRank: 0,
      displayName: '听用',
      isWild: true,
    }
    const transform: WildTransform = {
      wildCard,
      transformToType: CardType.MONSTER,
      transformToFace: CardFace.KING,
      transformToSuit: Suit.SPADE,
    }
    expect(transform.transformToType).toBe(CardType.MONSTER)

    const transformed: TransformedCard = {
      ...wildCard,
      type: CardType.MONSTER,
      face: CardFace.KING,
      suit: Suit.SPADE,
      sortRank: 7,
      displayName: 'K',
      isWild: true,
      originalCard: wildCard,
      transform,
    }
    expect(transformed.originalCard.cardId).toBe('d0_WILD_NONE')
  })
})

describe('[GDD-2] 计分系统类型', () => {
  it('PlayerScoreState 可正确实例化', () => {
    const player: PlayerScoreState = {
      seatIndex: 0,
      displayName: '玩家A',
      penaltyScore: 0,
      passCount: 0,
      isEscaped: false,
      escapeOrder: null,
      escapedAt: null,
      handCardCount: 5,
      isActive: true,
      finalRank: null,
    }
    expect(player.isActive).toBe(true)
  })

  it('ScoreBoard 可正确实例化', () => {
    const board: ScoreBoard = {
      players: [],
      activePlayerCount: 4,
      cardsOnTable: 0,
      isEndgame: false,
      isGameOver: false,
      escapeCounter: 0,
    }
    expect(board.activePlayerCount).toBe(4)
  })
})

describe('[GDD-3] 出牌系统类型', () => {
  it('RESTRAINT_TABLE 三角循环克制关系正确', () => {
    // 神仙克制妖怪
    expect(RESTRAINT_TABLE[CardType.DIVINE]).toContain(CardType.MONSTER)
    // 妖怪克制师傅
    expect(RESTRAINT_TABLE[CardType.MONSTER]).toContain(CardType.MASTER)
    // 师傅克制神仙
    expect(RESTRAINT_TABLE[CardType.MASTER]).toContain(CardType.DIVINE)
  })

  it('RESTRAINT_TABLE 覆盖型克制关系正确', () => {
    // 技能牌克制特殊牌
    expect(RESTRAINT_TABLE[CardType.SKILL]).toContain(CardType.SPECIAL)
    // 特殊牌克制三类核心牌
    expect(RESTRAINT_TABLE[CardType.SPECIAL]).toContain(CardType.DIVINE)
    expect(RESTRAINT_TABLE[CardType.SPECIAL]).toContain(CardType.MONSTER)
    expect(RESTRAINT_TABLE[CardType.SPECIAL]).toContain(CardType.MASTER)
  })

  it('RESTRAINT_TABLE 万能牌不直接克制', () => {
    expect(RESTRAINT_TABLE[CardType.WILD]).toEqual([])
  })

  it('PlayRejectReason 包含所有拒绝原因', () => {
    expect(PlayRejectReason.NOT_YOUR_TURN).toBe('NOT_YOUR_TURN')
    expect(PlayRejectReason.CANNOT_BEAT_TOP_CARD).toBe('CANNOT_BEAT_TOP_CARD')
    expect(PlayRejectReason.INVALID_WILD_TRANSFORM).toBe('INVALID_WILD_TRANSFORM')
  })

  it('PlayTableState 可正确实例化', () => {
    const state: PlayTableState = {
      tableCards: [],
      topCard: null,
      isFirstPlayOfRound: true,
      playedThisRound: [],
    }
    expect(state.topCard).toBeNull()
  })

  it('PlayAction 可正确实例化', () => {
    const action: PlayAction = {
      type: 'PLAY',
      playerSeat: 0,
      cards: [],
    }
    expect(action.type).toBe('PLAY')
  })
})

describe('[GDD-4] 回合流程系统类型', () => {
  it('GamePhase 包含所有游戏阶段', () => {
    expect(GamePhase.WAITING).toBe('WAITING')
    expect(GamePhase.DEALING).toBe('DEALING')
    expect(GamePhase.ROUND_START).toBe('ROUND_START')
    expect(GamePhase.PLAYING).toBe('PLAYING')
    expect(GamePhase.PASS_RESOLVING).toBe('PASS_RESOLVING')
    expect(GamePhase.ENDGAME).toBe('ENDGAME')
    expect(GamePhase.GAME_OVER).toBe('GAME_OVER')
  })

  it('PlayDirection 包含顺时针与逆时针', () => {
    expect(PlayDirection.CLOCKWISE).toBe('CLOCKWISE')
    expect(PlayDirection.COUNTERCLOCKWISE).toBe('COUNTERCLOCKWISE')
  })

  it('TransitionTrigger 包含所有状态转换触发器', () => {
    expect(TransitionTrigger.ALL_READY).toBe('ALL_READY')
    expect(TransitionTrigger.FIRST_PLAY_MADE).toBe('FIRST_PLAY_MADE')
    expect(TransitionTrigger.PASS).toBe('PASS')
    expect(TransitionTrigger.ENDGAME_PASS).toBe('ENDGAME_PASS')
  })

  it('SkillEffect 包含跳过与翻转', () => {
    expect(SkillEffect.SKIP).toBe('SKIP')
    expect(SkillEffect.REVERSE).toBe('REVERSE')
  })

  it('TurnFlowState 可正确实例化', () => {
    const state: TurnFlowState = {
      currentPhase: GamePhase.WAITING,
      direction: PlayDirection.CLOCKWISE,
      currentPlayerSeat: 0,
      playerSeats: [0, 1, 2, 3],
      activePlayerSeats: [0, 1, 2, 3],
      isFirstPlayOfRound: false,
      playedThisRound: [],
      roundCount: 0,
    }
    expect(state.currentPhase).toBe(GamePhase.WAITING)
  })
})

describe('[GDD-5] 联机系统类型', () => {
  it('MessageType 包含 29 种消息类型（GDD-5 §5.1 的 21 种 + EP-06 扩展的 8 种客户端命令/房间事件）', () => {
    const allTypes = Object.values(MessageType)
    expect(allTypes.length).toBe(29)
  })

  it('MessageType 包含客户端命令消息', () => {
    expect(MessageType.CREATE_ROOM).toBe('CREATE_ROOM')
    expect(MessageType.JOIN_ROOM).toBe('JOIN_ROOM')
    expect(MessageType.LEAVE_ROOM).toBe('LEAVE_ROOM')
    expect(MessageType.START_GAME).toBe('START_GAME')
    expect(MessageType.RECONNECT).toBe('RECONNECT')
    expect(MessageType.REQUEST_SNAPSHOT).toBe('REQUEST_SNAPSHOT')
  })

  it('MessageType 包含掉线/重连房间事件', () => {
    expect(MessageType.PLAYER_DISCONNECTED).toBe('PLAYER_DISCONNECTED')
    expect(MessageType.PLAYER_RECONNECTED).toBe('PLAYER_RECONNECTED')
  })

  it('MessageType 包含房间相关消息', () => {
    expect(MessageType.ROOM_CREATED).toBe('ROOM_CREATED')
    expect(MessageType.ROOM_JOINED).toBe('ROOM_JOINED')
    expect(MessageType.PLAYER_READY).toBe('PLAYER_READY')
    expect(MessageType.GAME_STARTING).toBe('GAME_STARTING')
  })

  it('MessageType 包含状态同步消息', () => {
    expect(MessageType.STATE_PRIVATE).toBe('STATE_PRIVATE')
    expect(MessageType.STATE_PUBLIC).toBe('STATE_PUBLIC')
    expect(MessageType.STATE_SNAPSHOT).toBe('STATE_SNAPSHOT')
    expect(MessageType.DIRECTION_CHANGED).toBe('DIRECTION_CHANGED')
  })

  it('MessageType 包含玩家动作消息', () => {
    expect(MessageType.ACTION_PLAY).toBe('ACTION_PLAY')
    expect(MessageType.ACTION_PASS).toBe('ACTION_PASS')
    expect(MessageType.ACTION_WILD_TRANSFORM).toBe('ACTION_WILD_TRANSFORM')
  })

  it('RoomState 包含所有房间状态', () => {
    expect(RoomState.WAITING).toBe('WAITING')
    expect(RoomState.IN_GAME).toBe('IN_GAME')
    expect(RoomState.GAME_OVER).toBe('GAME_OVER')
  })

  it('JoinRoomError 包含所有错误码', () => {
    expect(JoinRoomError.ROOM_NOT_FOUND).toBe('ROOM_NOT_FOUND')
    expect(JoinRoomError.ROOM_FULL).toBe('ROOM_FULL')
    expect(JoinRoomError.GAME_IN_PROGRESS).toBe('GAME_IN_PROGRESS')
  })

  it('Room 与 RoomPlayer 可正确实例化', () => {
    const player: RoomPlayer = {
      seatIndex: 0,
      displayName: '玩家A',
      connectionId: 'conn-001',
      isReady: true,
      isHost: true,
      isOnline: true,
      joinedAt: Date.now(),
    }
    const room: Room = {
      roomId: 'room-001',
      inviteCode: 'X7K2MP',
      hostSeat: 0,
      roomState: RoomState.WAITING,
      players: [player],
      maxPlayers: 8,
      minPlayers: 4,
      createdAt: Date.now(),
      currentGameId: null,
    }
    expect(room.inviteCode).toBe('X7K2MP')
  })

  it('GameStateSnapshot 可正确实例化', () => {
    const snapshot: GameStateSnapshot = {
      public: {
        phase: GamePhase.PLAYING,
        currentPlayerSeat: 0,
        direction: PlayDirection.CLOCKWISE,
        isFirstPlayOfRound: true,
        tableCards: [],
        topCard: null,
        players: [],
        roundCount: 1,
      },
      private: {
        myHand: [],
        mySeat: 0,
      },
    }
    expect(snapshot.public.phase).toBe(GamePhase.PLAYING)
  })

  it('WebSocketMessage 可正确实例化', () => {
    const msg: WebSocketMessage = {
      type: MessageType.PLAYER_READY,
      targetPlayer: 'BROADCAST',
      payload: { isReady: true },
      timestamp: Date.now(),
      sequenceNumber: 1,
    }
    expect(msg.type).toBe(MessageType.PLAYER_READY)
  })
})

describe('[GDD-6] UX规格系统类型', () => {
  it('TutorialStep 包含 10 个引导步骤', () => {
    expect(TutorialStep.WELCOME).toBe(1)
    expect(TutorialStep.FIRST_PLAY).toBe(2)
    expect(TutorialStep.FIRST_GAME_OVER).toBe(10)
  })

  it('ExperienceStage 包含 3 个经验阶段', () => {
    expect(ExperienceStage.BEGINNER).toBe('BEGINNER')
    expect(ExperienceStage.INTERMEDIATE).toBe('INTERMEDIATE')
    expect(ExperienceStage.ADVANCED).toBe('ADVANCED')
  })

  it('TutorialState 可正确实例化', () => {
    const state: TutorialState = {
      hasCompletedTutorial: false,
      stepCompleted: {},
      autoGuideDisabled: false,
      currentStep: -1,
    }
    expect(state.hasCompletedTutorial).toBe(false)
  })
})
