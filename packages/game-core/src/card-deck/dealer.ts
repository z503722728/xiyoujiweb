import type { Card, DealResult } from '@xiyou/shared'

/**
 * GDD-1 §4.1：发牌
 *
 * 流程：
 *   1. 每人发 5 张
 *   2. 起始玩家额外摸 1 张（共 6 张）
 *   3. 剩余牌作为底牌（摸牌堆）
 *
 * 纯函数：不修改输入 deck，返回新的数据结构。
 *
 * @param deck 已洗好的完整牌堆
 * @param playerCount 玩家数量
 * @param startingPlayerIndex 第一回合起始玩家座位号
 * @returns 各玩家手牌、底牌、起始玩家索引
 */
export function dealCards(
  deck: Card[],
  playerCount: number,
  startingPlayerIndex: number,
): DealResult {
  if (!Number.isInteger(playerCount) || playerCount <= 0) {
    throw new Error(`playerCount 必须为正整数，收到: ${playerCount}`)
  }
  if (
    !Number.isInteger(startingPlayerIndex) ||
    startingPlayerIndex < 0 ||
    startingPlayerIndex >= playerCount
  ) {
    throw new Error(
      `startingPlayerIndex 必须在 [0, ${playerCount}) 范围内，收到: ${startingPlayerIndex}`,
    )
  }

  // 5N+1 张牌用于发牌
  const requiredCards = playerCount * 5 + 1
  if (deck.length < requiredCards) {
    throw new Error(
      `牌堆不足：需要 ${requiredCards} 张，实际 ${deck.length} 张`,
    )
  }

  // 复制一份以避免外部引用变更，发牌过程基于复制数组游标读取
  const source = [...deck]
  const hands: Card[][] = Array.from({ length: playerCount }, () => [])
  let cursor = 0

  // 步骤 1：每人 5 张，按座位轮发
  for (let round = 0; round < 5; round++) {
    for (let p = 0; p < playerCount; p++) {
      hands[p].push(source[cursor++])
    }
  }

  // 步骤 2：起始玩家额外 1 张
  hands[startingPlayerIndex].push(source[cursor++])

  // 步骤 3：剩余为底牌
  const drawPile = source.slice(cursor)

  return { hands, drawPile, startingPlayerIndex }
}

/**
 * GDD-1 §4.4：从底牌摸 count 张
 *
 * - 底牌不足：返回剩余全部
 * - 底牌为空：返回 { drawn: [], remaining: [] }
 *
 * 纯函数：不修改原 drawPile。
 *
 * @param drawPile 底牌堆
 * @param count 期望摸牌数
 * @returns 摸到的牌与剩余底牌
 */
export function drawFromPile(
  drawPile: Card[],
  count: number,
): { drawn: Card[]; remaining: Card[] } {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`count 必须为非负整数，收到: ${count}`)
  }

  if (drawPile.length === 0 || count === 0) {
    return { drawn: [], remaining: [...drawPile] }
  }

  const actualCount = Math.min(count, drawPile.length)
  const drawn = drawPile.slice(0, actualCount)
  const remaining = drawPile.slice(actualCount)
  return { drawn, remaining }
}
