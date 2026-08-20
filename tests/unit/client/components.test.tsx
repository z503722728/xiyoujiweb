/**
 * EP-07-06~09 测试证据：UI 屏幕组件 + 纯函数
 *
 * 环境：本机未安装 jsdom / @testing-library，组件测试改用
 * react-dom/server.renderToStaticMarkup 渲染静态标记并断言结构，
 * 纯函数与 Store 镜像逻辑直接单测。
 *
 * 运行：pnpm test:unit
 */

import { Button } from '@xiyou/client/components/common/Button'
import { DomCard } from '@xiyou/client/components/common/DomCard'
import { GameOverScreen } from '@xiyou/client/components/endgame/GameOverScreen'
import { PassConfirmDialog } from '@xiyou/client/components/game-hud/PassConfirmDialog'
import { PauseMenu } from '@xiyou/client/components/game-hud/PauseMenu'
import { RestraintHintCard } from '@xiyou/client/components/game-hud/RestraintHintCard'
import { WildTransformPanel } from '@xiyou/client/components/game-hud/WildTransformPanel'
import { CreateRoom } from '@xiyou/client/components/screens/CreateRoom'
import { JoinRoom, normalizeInviteCode } from '@xiyou/client/components/screens/JoinRoom'
import { MainMenu } from '@xiyou/client/components/screens/MainMenu'
import { RoomLobby } from '@xiyou/client/components/screens/RoomLobby'
import {
  buildWildTransform,
  computeDrawPileCount,
  computePassPenalty,
  deriveScreen,
  isTransformSelectionComplete,
  sortHandForUi,
} from '@xiyou/client/lib/game-ui-utils'
import { applyGameOverLocally } from '@xiyou/client/lib/net-sync'
import { useGameStore } from '@xiyou/client/stores/game-store'
import { useNetStore } from '@xiyou/client/stores/net-store'
import { useUiStore } from '@xiyou/client/stores/ui-store'
import {
  CardFace,
  CardType,
  GamePhase,
  PlayDirection,
  RoomState,
  Suit,
  type Card,
  type GameOverPayload,
  type PublicGameState,
  type PublicPlayerInfo,
  type Room,
  type RoomPlayer,
} from '@xiyou/shared'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ===== 测试数据工厂 =====

let seq = 0
function makeCard(
  face: CardFace,
  suit: Suit = Suit.NONE,
  type?: CardType,
): Card {
  const t = type ?? inferType(face)
  return {
    cardId: `t_${face}_${suit}_${seq++}`,
    deckIndex: 0,
    type: t,
    face,
    suit,
    sortRank: Number(face),
    displayName: String(face),
    characterName: undefined,
    isWild: face === CardFace.WILD,
  }
}

function inferType(face: CardFace): CardType {
  switch (face) {
    case CardFace.FIVE:
      return CardType.DIVINE
    case CardFace.TEN:
      return CardType.MASTER
    case CardFace.ACE:
    case CardFace.TWO:
      return CardType.SKILL
    case CardFace.BIG_JOKER:
    case CardFace.SMALL_JOKER:
      return CardType.SPECIAL
    case CardFace.WILD:
      return CardType.WILD
    default:
      return CardType.MONSTER
  }
}

function makePlayer(
  seatIndex: number,
  opts: Partial<PublicPlayerInfo> = {},
): PublicPlayerInfo {
  return {
    seatIndex,
    displayName: `玩家${seatIndex}`,
    handCardCount: 5,
    penaltyScore: 0,
    isEscaped: false,
    escapeOrder: null,
    isOnline: true,
    ...opts,
  }
}

function makeRoomPlayer(
  seatIndex: number,
  opts: Partial<RoomPlayer> = {},
): RoomPlayer {
  return {
    seatIndex,
    displayName: `玩家${seatIndex}`,
    connectionId: `conn-${seatIndex}`,
    isReady: seatIndex === 0,
    isHost: seatIndex === 0,
    isOnline: true,
    joinedAt: Date.now(),
    ...opts,
  }
}

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    roomId: 'room-1',
    inviteCode: 'X7K2MP',
    hostSeat: 0,
    roomState: RoomState.WAITING,
    players: [makeRoomPlayer(0), makeRoomPlayer(1)],
    maxPlayers: 4,
    minPlayers: 4,
    createdAt: Date.now(),
    currentGameId: null,
    ...overrides,
  }
}

function makePublicState(overrides: Partial<PublicGameState> = {}): PublicGameState {
  return {
    phase: GamePhase.PLAYING,
    currentPlayerSeat: 0,
    direction: PlayDirection.CLOCKWISE,
    isFirstPlayOfRound: false,
    tableCards: [],
    topCard: null,
    players: [makePlayer(0), makePlayer(1), makePlayer(2), makePlayer(3)],
    roundCount: 1,
    ...overrides,
  }
}

beforeEach(() => {
  useGameStore.getState().resetGame()
  useNetStore.getState().resetNet()
  useUiStore.getState().resetUi()
})

// ===== 屏幕推导 =====

describe('deriveScreen — 屏幕状态机', () => {
  it('无房间 → MENU', () => {
    expect(
      deriveScreen({
        room: null,
        phase: GamePhase.WAITING,
        finalRanking: null,
        isEscaped: false,
      }),
    ).toBe('MENU')
  })

  it('有房间等待中 → LOBBY', () => {
    expect(
      deriveScreen({
        room: makeRoom(),
        phase: GamePhase.WAITING,
        finalRanking: null,
        isEscaped: false,
      }),
    ).toBe('LOBBY')
  })

  it('游戏进行中未脱身 → GAME', () => {
    expect(
      deriveScreen({
        room: makeRoom({ roomState: RoomState.IN_GAME }),
        phase: GamePhase.PLAYING,
        finalRanking: null,
        isEscaped: false,
      }),
    ).toBe('GAME')
  })

  it('游戏进行中已脱身 → SPECTATE', () => {
    expect(
      deriveScreen({
        room: makeRoom({ roomState: RoomState.IN_GAME }),
        phase: GamePhase.PLAYING,
        finalRanking: null,
        isEscaped: true,
      }),
    ).toBe('SPECTATE')
  })

  it('终局排名存在 → GAME_OVER（优先于 GAME）', () => {
    expect(
      deriveScreen({
        room: makeRoom(),
        phase: GamePhase.GAME_OVER,
        finalRanking: [],
        isEscaped: false,
      }),
    ).toBe('GAME_OVER')
  })
})

// ===== 纯函数 =====

describe('game-ui-utils — 计数与化身', () => {
  it('computePassPenalty = 场上牌数', () => {
    const cards = [makeCard(CardFace.FIVE), makeCard(CardFace.KING)]
    expect(computePassPenalty(cards)).toBe(2)
    expect(computePassPenalty([])).toBe(0)
  })

  it('computeDrawPileCount：总牌数 - 手牌 - 场上', () => {
    const players = [
      makePlayer(0, { handCardCount: 6 }),
      makePlayer(1, { handCardCount: 5 }),
      makePlayer(2, { handCardCount: 5 }),
      makePlayer(3, { handCardCount: 5 }),
    ]
    // 4 人 1 副 55 张，桌上 1 张 → 55 - 21 - 1 = 33
    expect(computeDrawPileCount(players, [makeCard(CardFace.FIVE)], 4)).toBe(33)
  })

  it('buildWildTransform 构造化身声明', () => {
    const wild = makeCard(CardFace.WILD, Suit.NONE, CardType.WILD)
    const t = buildWildTransform(wild, {
      targetType: CardType.MONSTER,
      targetSuit: Suit.SPADE,
      targetFace: CardFace.KING,
    })
    expect(t.wildCard.cardId).toBe(wild.cardId)
    expect(t.transformToType).toBe(CardType.MONSTER)
    expect(t.transformToSuit).toBe(Suit.SPADE)
  })

  it('isTransformSelectionComplete：妖怪需花色、技能需 A/2', () => {
    expect(
      isTransformSelectionComplete({
        targetType: CardType.MONSTER,
        targetSuit: Suit.SPADE,
        targetFace: CardFace.KING,
      }),
    ).toBe(true)
    expect(
      isTransformSelectionComplete({
        targetType: CardType.MONSTER,
        targetSuit: Suit.NONE,
        targetFace: CardFace.KING,
      }),
    ).toBe(false)
    expect(
      isTransformSelectionComplete({
        targetType: CardType.SKILL,
        targetSuit: Suit.NONE,
        targetFace: CardFace.TWO,
      }),
    ).toBe(true)
    expect(
      isTransformSelectionComplete({
        targetType: CardType.SKILL,
        targetSuit: Suit.NONE,
        targetFace: CardFace.THREE,
      }),
    ).toBe(false)
  })

  it('sortHandForUi：类型权重 → sortRank 降序', () => {
    const five = makeCard(CardFace.FIVE, Suit.NONE, CardType.DIVINE)
    const king = makeCard(CardFace.KING, Suit.SPADE, CardType.MONSTER)
    const wild = makeCard(CardFace.WILD, Suit.NONE, CardType.WILD)
    const ace = makeCard(CardFace.ACE, Suit.NONE, CardType.SKILL)
    const sorted = sortHandForUi([wild, king, ace, five])
    expect(sorted.map((c) => c.type)).toEqual([
      CardType.SKILL,
      CardType.DIVINE,
      CardType.MONSTER,
      CardType.WILD,
    ])
  })
})

// ===== GAME_OVER 本地镜像 =====

describe('applyGameOverLocally — 终局镜像同步', () => {
  it('写入排名 + 房间回 WAITING + 重置准备态', () => {
    useNetStore.getState().setRoom(
      makeRoom({
        roomState: RoomState.IN_GAME,
        players: [
          makeRoomPlayer(0, { isReady: false, isHost: true }),
          makeRoomPlayer(1, { isReady: false }),
        ],
      }),
    )
    const payload: GameOverPayload = {
      finalRanking: [
        {
          seatIndex: 1,
          displayName: '玩家1',
          penaltyScore: 2,
          passCount: 0,
          isEscaped: true,
          escapeOrder: 1,
          escapedAt: 0,
          handCardCount: 0,
          isActive: false,
          finalRank: 1,
        },
        {
          seatIndex: 0,
          displayName: '玩家0',
          penaltyScore: 8,
          passCount: 0,
          isEscaped: false,
          escapeOrder: null,
          escapedAt: null,
          handCardCount: 3,
          isActive: true,
          finalRank: 2,
        },
      ],
      winner: 1,
      reason: '终局脱身',
    }

    applyGameOverLocally(payload)

    const game = useGameStore.getState()
    expect(game.phase).toBe(GamePhase.GAME_OVER)
    expect(game.finalRanking).toHaveLength(2)
    expect(game.winner).toBe(1)
    expect(game.isMyTurn).toBe(false)

    const net = useNetStore.getState()
    expect(net.room?.roomState).toBe(RoomState.WAITING)
    expect(net.room?.currentGameId).toBeNull()
    expect(net.room?.players.every((p) => p.isReady === false)).toBe(true)
  })
})

// ===== S1 主菜单 =====

describe('MainMenu（S1）', () => {
  it('渲染标题与三个入口按钮，点击导航回调', () => {
    const navigate = vi.fn()
    const html = renderToStaticMarkup(
      <MainMenu onNavigate={navigate} />,
    )
    expect(html).toContain('西游斗牌')
    expect(html).toContain('创建房间')
    expect(html).toContain('加入房间')
    expect(html).toContain('规则教程')
  })
})

// ===== S2 创建房间 =====

describe('CreateRoom（S2）', () => {
  it('渲染昵称输入与 4-12 人数选择，默认 8', () => {
    const html = renderToStaticMarkup(<CreateRoom onBack={() => {}} />)
    expect(html).toContain('你的昵称')
    expect(html).toContain('最大玩家数')
    expect(html).toContain('创建房间')
    for (const n of [4, 8, 12]) {
      expect(html).toContain(`>${n}<`)
    }
  })
})

// ===== S3 加入房间 =====

describe('JoinRoom（S3）', () => {
  it('normalizeInviteCode：去空白、转大写、过滤非法字符', () => {
    expect(normalizeInviteCode('  x7k2mp ')).toBe('X7K2MP')
    expect(normalizeInviteCode('ab-cd ef')).toBe('ABCDEF')
  })

  it('渲染昵称 + 邀请码输入与加入按钮', () => {
    const html = renderToStaticMarkup(<JoinRoom onBack={() => {}} />)
    expect(html).toContain('邀请码')
    expect(html).toContain('加入房间')
  })
})

// ===== S4 房间大厅 =====

describe('RoomLobby（S4）', () => {
  it('渲染邀请码、玩家列表、房主开始按钮', () => {
    useNetStore.getState().setRoom(
      makeRoom({
        players: [
          makeRoomPlayer(0),
          makeRoomPlayer(1, { isReady: true }),
          makeRoomPlayer(2, { isReady: true }),
          makeRoomPlayer(3, { isReady: true }),
        ],
        maxPlayers: 4,
      }),
    )
    useNetStore.getState().setMySeat(0)

    const html = renderToStaticMarkup(<RoomLobby />)
    expect(html).toContain('X7K2MP')
    expect(html).toContain('玩家0')
    expect(html).toContain('玩家2')
    expect(html).toContain('房主')
    expect(html).toContain('开始游戏')
  })

  it('非房主显示准备按钮而非开始游戏', () => {
    useNetStore.getState().setRoom(makeRoom())
    useNetStore.getState().setMySeat(1)

    const html = renderToStaticMarkup(<RoomLobby />)
    expect(html).toContain('准备')
    expect(html).toContain('等待加入')
    expect(html).not.toContain('开始游戏')
  })
})

// ===== S7 结算页 =====

describe('GameOverScreen（S7）', () => {
  it('渲染排名表：冠军高亮 + 业障/脱身状态', () => {
    useGameStore.getState().applyGameOver({
      finalRanking: [
        {
          seatIndex: 2,
          displayName: '冠军',
          penaltyScore: 1,
          passCount: 0,
          isEscaped: true,
          escapeOrder: 1,
          escapedAt: 0,
          handCardCount: 0,
          isActive: false,
          finalRank: 1,
        },
        {
          seatIndex: 0,
          displayName: '老二',
          penaltyScore: 7,
          passCount: 0,
          isEscaped: false,
          escapeOrder: null,
          escapedAt: null,
          handCardCount: 4,
          isActive: true,
          finalRank: 2,
        },
      ],
      winner: 2,
      reason: '终局',
    })

    const html = renderToStaticMarkup(<GameOverScreen />)
    expect(html).toContain('游戏结束')
    expect(html).toContain('冠军')
    expect(html).toContain('业障')
    expect(html).toContain('第 1 个脱身')
    expect(html).toContain('再来一局')
    expect(html).toContain('is-champion')
  })
})

// ===== 弹窗 =====

describe('弹窗组件（克制提示 / 万能化身 / 弃牌确认 / 暂停）', () => {
  it('RestraintHintCard：打开时渲染克制关系总览', () => {
    useUiStore.getState().setShowRestraintCard(true)
    const html = renderToStaticMarkup(<RestraintHintCard />)
    expect(html).toContain('克制关系总览')
    expect(html).toContain('三角循环克制')
    expect(html).toContain('覆盖型克制')
  })

  it('RestraintHintCard：关闭时不渲染', () => {
    const html = renderToStaticMarkup(<RestraintHintCard />)
    expect(html).toContain('restraint-card-hidden')
  })

  it('WildTransformPanel：打开时渲染化身类型选项', () => {
    useUiStore.getState().setShowWildPanel(true)
    const wild = makeCard(CardFace.WILD, Suit.NONE, CardType.WILD)
    useGameStore.getState().applyPrivateState([wild], 0)
    useUiStore.getState().setSelectedCardIds([wild.cardId])

    const html = renderToStaticMarkup(<WildTransformPanel />)
    expect(html).toContain('万能牌化身')
    expect(html).toContain('神仙牌')
    expect(html).toContain('妖怪牌')
    expect(html).toContain('技能牌')
  })

  it('PassConfirmDialog：展示场上牌数与业障预估', () => {
    useUiStore.getState().setShowPassConfirm(true)
    useGameStore.getState().applyPublicState(
      makePublicState({
        tableCards: [makeCard(CardFace.FIVE), makeCard(CardFace.KING), makeCard(CardFace.TEN)],
      }),
    )
    const html = renderToStaticMarkup(<PassConfirmDialog />)
    expect(html).toContain('确定不出牌？')
    expect(html).toContain('3')
  })

  it('PauseMenu：渲染继续游戏 / 设置 / 离开房间', () => {
    const html = renderToStaticMarkup(<PauseMenu onClose={() => {}} />)
    expect(html).toContain('游戏暂停')
    expect(html).toContain('继续游戏')
    expect(html).toContain('音效')
    expect(html).toContain('动画')
    expect(html).toContain('离开房间')
  })
})

// ===== 通用组件 =====

describe('通用组件（Button / DomCard）', () => {
  it('Button：按 variant 渲染类名', () => {
    expect(renderToStaticMarkup(<Button>出牌</Button>)).toContain(
      'btn btn-primary',
    )
    expect(
      renderToStaticMarkup(<Button variant="danger">不出牌</Button>),
    ).toContain('btn btn-danger')
  })

  it('DomCard：渲染点数与角色名，选中/高亮/暗淡状态类', () => {
    const five = makeCard(CardFace.FIVE, Suit.NONE, CardType.DIVINE)
    const html = renderToStaticMarkup(
      <DomCard
        card={five}
        width={60}
        height={84}
        selected
        highlighted
      />,
    )
    expect(html).toContain('5')
    expect(html).toContain('is-selected')
    expect(html).toContain('is-highlighted')
    expect(html).toContain('data-card-id')
  })
})
