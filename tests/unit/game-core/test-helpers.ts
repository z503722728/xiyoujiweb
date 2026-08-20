/**
 * EP-04 / EP-05 测试辅助工厂
 *
 * 构造 Card / PlayTableState / ScoreBoard 等测试数据，
 * 面值→类型/权重映射直接复用 shared 常量，确保与生产数据一致。
 */
import {
  FACE_TO_DISPLAY,
  FACE_TO_SORT_RANK,
  FACE_TO_TYPE,
} from '@xiyou/shared'
import { CardFace, CardType, Suit } from '@xiyou/shared'

import type {
  Card,
  PlayerScoreState,
  PlayTableState,
  ScoreBoard,
} from '@xiyou/shared'

let idSeq = 0

/** 构造一张常规牌（类型/权重由面值映射推导） */
export function makeCard(face: CardFace, suit: Suit = Suit.NONE): Card {
  return {
    cardId: `t0_${FACE_TO_DISPLAY[face]}_${suit}_${idSeq++}`,
    deckIndex: 0,
    type: FACE_TO_TYPE[face],
    face,
    suit,
    sortRank: FACE_TO_SORT_RANK[face],
    displayName: FACE_TO_DISPLAY[face],
    isWild: false,
  }
}

/** 构造一张万能牌（听用） */
export function makeWildCard(deckIndex = 0): Card {
  return {
    cardId: `d${deckIndex}_99_NONE_${idSeq++}`,
    deckIndex,
    type: CardType.WILD,
    face: CardFace.WILD,
    suit: Suit.NONE,
    sortRank: 0,
    displayName: '听用',
    characterName: '道法自然',
    isWild: true,
  }
}

/** 构造空的出牌桌面状态 */
export function makeTableState(
  overrides: Partial<PlayTableState> = {},
): PlayTableState {
  return {
    tableCards: [],
    topCard: null,
    isFirstPlayOfRound: true,
    playedThisRound: [],
    ...overrides,
  }
}

/** 构造单个玩家计分状态 */
export function makePlayerState(seatIndex: number): PlayerScoreState {
  return {
    seatIndex,
    displayName: `P${seatIndex}`,
    penaltyScore: 0,
    passCount: 0,
    isEscaped: false,
    escapeOrder: null,
    escapedAt: null,
    handCardCount: 5,
    isActive: true,
    finalRank: null,
  }
}

/**
 * 构造计分板
 * @param playerCount 玩家数
 * @param escapedSeats 已脱身的座位
 */
export function makeScoreBoard(
  playerCount: number,
  escapedSeats: number[] = [],
): ScoreBoard {
  const escaped = new Set(escapedSeats)
  const players = Array.from({ length: playerCount }, (_, seat) =>
    makePlayerState(seat),
  ).map((p) =>
    escaped.has(p.seatIndex)
      ? {
          ...p,
          isEscaped: true,
          isActive: false,
          handCardCount: 0,
        }
      : p,
  )
  const activeCount = players.filter((p) => p.isActive).length
  return {
    players,
    activePlayerCount: activeCount,
    cardsOnTable: 0,
    isEndgame: activeCount === 2,
    isGameOver: false,
    escapeCounter: escapedSeats.length,
  }
}
