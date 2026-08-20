import { applyPass } from '../scoring/penalty'

import type {
  Card,
  PassChainEvent,
  PassChainExecutionState,
  PassChainResult,
  PassChainStep,
  ScoreBoard,
} from '@xiyou/shared'


/**
 * GDD-3 §8.4 / GDD-4 §7.2：弃牌流程执行器
 *
 * 按固定顺序执行 PassChainEvent 的五个步骤，返回全部状态的新版本：
 *
 *   1. SCORING          弃牌者 penaltyScore/passCount 入账（GDD-2 applyPass）
 *   2. CLEAR_TABLE      tableCards 清空、topCard 置 null、cardsOnTable 归零
 *   3. DRAW_ALL         活跃玩家按座位顺序各摸 1 张（脱身不摸；底牌不足部分摸，
 *                       未摸者不罚 GDD-1 §8.2）；同步 handCardCount
 *   4. NEW_ROUND        isFirstPlayOfRound=true、playedThisRound 清空、
 *                       弃牌者成为新回合起始
 *   5. DIRECTION_CONTINUE 方向保持不变（仅技能牌 2 可改变方向）
 *
 * 每步执行后在 steps 中标记 DONE 并以 data 携带该步 diff。
 *
 * 纯函数：返回新对象，不修改任何输入。
 *
 * @param event orchestratePass 构建的弃牌事件链
 * @param gameState 执行前的完整状态
 * @returns 五步全部执行后的新状态与步骤记录
 */
export function executePassChain(
  event: PassChainEvent,
  gameState: PassChainExecutionState,
): PassChainResult {
  const doneSteps: PassChainStep[] = []

  // —— 1. SCORING：弃牌惩罚入账 ——
  const passingSeat = event.passingPlayer
  const scoringPlayers = gameState.scoreBoard.players.map((p, i) =>
    i === passingSeat ? applyPass(p, event.penaltyScore) : p,
  )
  const scoreAfterScoring: ScoreBoard = {
    ...gameState.scoreBoard,
    players: scoringPlayers,
  }
  doneSteps.push({
    step: 'SCORING',
    status: 'DONE',
    data: {
      seat: passingSeat,
      addedPenalty: event.penaltyScore,
      newPenaltyScore: scoreAfterScoring.players[passingSeat].penaltyScore,
    },
  })

  // —— 2. CLEAR_TABLE：清空场上牌 ——
  const cardsCleared = gameState.tableState.tableCards.length
  const scoreAfterClear: ScoreBoard = {
    ...scoreAfterScoring,
    cardsOnTable: 0,
  }
  const tableAfterClear = {
    ...gameState.tableState,
    tableCards: [] as Card[],
    topCard: null,
  }
  doneSteps.push({
    step: 'CLEAR_TABLE',
    status: 'DONE',
    data: { cardsCleared },
  })

  // —— 3. DRAW_ALL：活跃玩家各摸 1 张（按座位顺序，底牌不足部分摸）——
  const hands = gameState.hands.map((hand) => [...hand])
  const drawPile = [...gameState.drawPile]
  const drawnSeats: number[] = []
  const skippedSeats: number[] = []
  const playersAfterDraw = scoreAfterClear.players.map((p) => ({ ...p }))

  for (const player of playersAfterDraw) {
    if (!player.isActive) continue
    if (drawPile.length === 0) {
      skippedSeats.push(player.seatIndex) // 底牌不足，不罚
      continue
    }
    const card = drawPile.shift() as Card
    hands[player.seatIndex] = [...hands[player.seatIndex], card]
    player.handCardCount += 1
    drawnSeats.push(player.seatIndex)
  }
  doneSteps.push({
    step: 'DRAW_ALL',
    status: 'DONE',
    data: {
      drawnSeats,
      skippedSeats,
      remainingPile: drawPile.length,
    },
  })

  // —— 4. NEW_ROUND：弃牌者为新回合起始 ——
  const newRoundStarterSeat = passingSeat
  const tableAfterNewRound = {
    ...tableAfterClear,
    isFirstPlayOfRound: true,
    playedThisRound: [] as number[],
  }
  doneSteps.push({
    step: 'NEW_ROUND',
    status: 'DONE',
    data: { starterSeat: newRoundStarterSeat },
  })

  // —— 5. DIRECTION_CONTINUE：方向不变 ——
  doneSteps.push({
    step: 'DIRECTION_CONTINUE',
    status: 'DONE',
    data: { direction: gameState.direction },
  })

  return {
    tableState: tableAfterNewRound,
    scoreBoard: { ...scoreAfterClear, players: playersAfterDraw },
    drawPile,
    hands,
    direction: gameState.direction,
    newRoundStarterSeat,
    steps: doneSteps,
  }
}
