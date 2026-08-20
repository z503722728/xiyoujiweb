import type {
  Card,
  PassChainEvent,
  PassChainStep,
  PlayTableState,
  ScoreBoard,
} from '@xiyou/shared'

/** DRAW_ALL 步骤的单个摸牌分配 */
export interface DrawAssignment {
  /** 摸牌玩家座位号 */
  seat: number
  /** 分配到的牌 id；底牌不足时为 null（该玩家本轮不摸，不罚） */
  cardId: string | null
}

/** SCORING 步骤数据 */
export interface ScoringStepData {
  passingPlayer: number
  penaltyScore: number
}

/** CLEAR_TABLE 步骤数据 */
export interface ClearTableStepData {
  cardsCleared: number
}

/** DRAW_ALL 步骤数据 */
export interface DrawAllStepData {
  draws: DrawAssignment[]
  /** 底牌是否不足以让所有活跃玩家都摸到 */
  insufficientPile: boolean
}

/** NEW_ROUND 步骤数据 */
export interface NewRoundStepData {
  starterSeat: number
  isFirstPlayOfRound: boolean
}

/** DIRECTION_CONTINUE 步骤数据 */
export interface DirectionContinueStepData {
  direction: 'UNCHANGED'
}

/**
 * GDD-3 §8.4：弃牌 5 步编排
 *
 * 弃牌触发的完整编排事件链（按固定顺序）：
 *   1. SCORING          弃牌者 penaltyScore += tableCards 数量
 *   2. CLEAR_TABLE      清空 tableCards、topCard 置 null
 *   3. DRAW_ALL         各活跃玩家摸 1 张（脱身玩家不摸；底牌不足则部分摸）
 *   4. NEW_ROUND        弃牌者为新回合起始玩家，isFirstPlayOfRound = true
 *   5. DIRECTION_CONTINUE 出牌顺序延续上一回合方向
 *
 * 本函数仅构建事件信号（步骤全部 PENDING），实际状态变更由
 * turn-flow/pass-flow-executor 的 executePassChain 执行。
 *
 * 纯函数：不修改任何输入。
 *
 * @param passingSeat 弃牌玩家座位号
 * @param tableState 当前场上状态
 * @param scoreBoard 计分板（用于确定活跃玩家）
 * @param drawPile 当前底牌（用于预分配摸牌）
 * @param hands 各玩家手牌（签名完整性保留，编排阶段不消费）
 * @returns 弃牌事件链
 */
export function orchestratePass(
  passingSeat: number,
  tableState: PlayTableState,
  scoreBoard: ScoreBoard,
  drawPile: Card[],
  _hands: Card[][],
): PassChainEvent {
  // 1. SCORING：惩罚 = 场上牌数
  const penaltyScore = tableState.tableCards.length

  // 3. DRAW_ALL：按座位顺序为活跃玩家预分配摸牌（底牌顶张优先）
  const activeSeats = scoreBoard.players
    .filter((p) => p.isActive)
    .map((p) => p.seatIndex)
    .sort((a, b) => a - b)

  const draws: DrawAssignment[] = activeSeats.map((seat, index) => ({
    seat,
    cardId: index < drawPile.length ? drawPile[index].cardId : null,
  }))

  const steps: PassChainStep[] = [
    {
      step: 'SCORING',
      status: 'PENDING',
      data: { passingPlayer: passingSeat, penaltyScore } satisfies ScoringStepData,
    },
    {
      step: 'CLEAR_TABLE',
      status: 'PENDING',
      data: { cardsCleared: penaltyScore } satisfies ClearTableStepData,
    },
    {
      step: 'DRAW_ALL',
      status: 'PENDING',
      data: {
        draws,
        insufficientPile: drawPile.length < activeSeats.length,
      } satisfies DrawAllStepData,
    },
    {
      step: 'NEW_ROUND',
      status: 'PENDING',
      data: {
        starterSeat: passingSeat,
        isFirstPlayOfRound: true,
      } satisfies NewRoundStepData,
    },
    {
      step: 'DIRECTION_CONTINUE',
      status: 'PENDING',
      data: { direction: 'UNCHANGED' } satisfies DirectionContinueStepData,
    },
  ]

  return {
    type: 'PASS_CHAIN',
    passingPlayer: passingSeat,
    penaltyScore,
    steps,
  }
}
