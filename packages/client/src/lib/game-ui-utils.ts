/**
 * EP-07-06~09：UI 纯函数工具
 *
 * 与渲染无关的派生逻辑集中于此，便于单元测试：
 *   - 屏幕推导 deriveScreen（App 状态机）
 *   - 弃牌预估 / 底牌剩余数
 *   - 万能牌化身构造
 *   - 手牌排序显示
 */
import {
  CardFace,
  CardType,
  GamePhase,
  Suit,
  type Card,
  type PlayerScoreState,
  type PublicPlayerInfo,
  type Room,
  type WildTransform,
} from '@xiyou/shared'

/** 单副牌张数：52 正牌 + 大王 + 小王 + 听用（GDD-1 §3.2） */
const SINGLE_DECK_SIZE = 55

// ===== 屏幕推导 =====

export type Screen =
  | 'MENU'
  | 'CREATE'
  | 'JOIN'
  | 'LOBBY'
  | 'GAME'
  | 'SPECTATE'
  | 'GAME_OVER'

export interface ScreenContext {
  /** 当前房间（null = 不在房间） */
  room: Room | null
  /** 游戏阶段镜像 */
  phase: GamePhase
  /** 终局排名（GAME_OVER 后非 null） */
  finalRanking: PlayerScoreState[] | null
  /** 自己是否已脱身（观战判定） */
  isEscaped: boolean
}

/**
 * 屏幕状态机推导（服务端状态驱动）：
 *   1. 终局排名存在且阶段为 GAME_OVER → 结算页
 *   2. 有房间且游戏进行中 → 自己已脱身则观战，否则牌桌
 *   3. 有房间（等待）→ 房间大厅
 *   4. 无房间 → 主菜单（CREATE/JOIN 由本地菜单状态决定）
 */
export function deriveScreen(ctx: ScreenContext): Screen {
  if (ctx.phase === GamePhase.GAME_OVER && ctx.finalRanking !== null) {
    return 'GAME_OVER'
  }
  if (ctx.room && ctx.phase !== GamePhase.WAITING) {
    return ctx.isEscaped ? 'SPECTATE' : 'GAME'
  }
  if (ctx.room) {
    return 'LOBBY'
  }
  return 'MENU'
}

// ===== 计数 =====

/**
 * 底牌剩余数估算：
 * 总牌数 - 全场手牌数 - 场上牌数（发牌时手牌 + 底牌 = 总牌数）
 */
export function computeDrawPileCount(
  players: PublicPlayerInfo[],
  tableCards: Card[],
  playerCount: number,
): number {
  const deckCount = Math.max(1, Math.ceil(playerCount / 4))
  const total = deckCount * SINGLE_DECK_SIZE
  const inHands = players.reduce((sum, p) => sum + p.handCardCount, 0)
  return Math.max(0, total - inHands - tableCards.length)
}

/** 弃牌预估业障 = 场上牌数（GDD-6 §5.4） */
export function computePassPenalty(tableCards: Card[]): number {
  return tableCards.length
}

// ===== 万能牌化身 =====

export interface TransformSelection {
  /** 化身目标类型（不可为 WILD） */
  targetType: CardType
  /** 化身后花色（仅妖怪牌有效） */
  targetSuit: Suit
  /** 化身后面值（妖怪牌统一 K、技能牌 A/2 二选一） */
  targetFace: CardFace
}

/** 类型 → 默认化身面值（妖怪牌取最大 K，技能牌由玩家二选一） */
export const DEFAULT_FACE_FOR_TYPE: Record<CardType, CardFace> = {
  [CardType.DIVINE]: CardFace.FIVE,
  [CardType.MONSTER]: CardFace.KING,
  [CardType.MASTER]: CardFace.TEN,
  [CardType.SKILL]: CardFace.ACE,
  [CardType.SPECIAL]: CardFace.BIG_JOKER,
  [CardType.WILD]: CardFace.WILD,
}

/** 构造万能牌化身声明 */
export function buildWildTransform(
  wildCard: Card,
  selection: TransformSelection,
): WildTransform {
  return {
    wildCard,
    transformToType: selection.targetType,
    transformToFace: selection.targetFace,
    transformToSuit: selection.targetSuit,
  }
}

/** 校验化身选择完整性（妖怪需花色、技能需 A/2） */
export function isTransformSelectionComplete(selection: TransformSelection): boolean {
  if (selection.targetType === CardType.MONSTER && selection.targetSuit === Suit.NONE) {
    return false
  }
  if (selection.targetType === CardType.SKILL) {
    return (
      selection.targetFace === CardFace.ACE || selection.targetFace === CardFace.TWO
    )
  }
  return selection.targetFace !== undefined && selection.targetFace !== CardFace.WILD
}

// ===== 手牌 =====

/** 手牌显示排序：类型权重 → sortRank 降序（妖怪牌花色参与 sortRank，K♠ 最大） */
export function sortHandForUi(cards: Card[]): Card[] {
  const typeOrder: Record<CardType, number> = {
    [CardType.SPECIAL]: 0,
    [CardType.SKILL]: 1,
    [CardType.DIVINE]: 2,
    [CardType.MASTER]: 3,
    [CardType.MONSTER]: 4,
    [CardType.WILD]: 5,
  }
  return [...cards].sort((a, b) => {
    const ta = typeOrder[a.type]
    const tb = typeOrder[b.type]
    if (ta !== tb) return ta - tb
    return b.sortRank - a.sortRank
  })
}

/** 玩家是否已脱身（观战判定） */
export function isPlayerEscaped(
  players: PublicPlayerInfo[],
  mySeat: number,
): boolean {
  const me = players.find((p) => p.seatIndex === mySeat)
  return me?.isEscaped ?? false
}
