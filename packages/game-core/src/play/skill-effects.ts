import { CardFace } from '@xiyou/shared'
import { CardType } from '@xiyou/shared'
import { PlayDirection } from '@xiyou/shared'
import { SkillEffect } from '@xiyou/shared'

import { getNextPlayer } from '../turn-flow/direction'

import type {
  Card,
  PlayTableState,
  SkillEffectResult,
  TransformedCard,
} from '@xiyou/shared'


/**
 * GDD-3 §6：技能牌效果执行上下文
 */
export interface SkillEffectContext {
  /** 触发技能牌的玩家座位号 */
  playerSeat: number
  /** 场上出牌状态（读取 playedThisRound 以定位上一位出牌者） */
  tableState: PlayTableState
  /** 当前出牌方向 */
  direction: PlayDirection
  /** 玩家总数 */
  playerCount: number
  /** 已脱身的玩家座位号列表 */
  escapedSeats: number[]
}

/**
 * GDD-3 §6.1：判定一张牌是否为生效的技能牌
 *
 * 原生技能牌（type === SKILL）或万能牌化身为技能牌（isSkillTransformed）
 * 均视为生效技能牌——万能牌化身后 type 已是 SKILL，统一判定。
 */
export function isSkillCard(card: Card | TransformedCard): boolean {
  return card.type === CardType.SKILL
}

/**
 * GDD-3 §6.3：定位"上一位实际出牌的玩家"
 *
 * playedThisRound 按出牌时间顺序排列（可含重复出牌者）。
 *   - 当前玩家在序列中且前面还有他人 → 取前一个
 *   - 当前玩家是首位出牌者（或序列为空）→ 按 GDD-3 §8.5：
 *     翻转方向后，取新方向上的第一个活跃玩家（即原方向的"上一位"）
 */
function findPreviousPlayer(context: SkillEffectContext, newDirection: PlayDirection): number {
  const { playerSeat, tableState, playerCount, escapedSeats } = context
  const seq = tableState.playedThisRound
  const currentIdx = seq.lastIndexOf(playerSeat)
  if (currentIdx > 0) {
    return seq[currentIdx - 1]
  }
  // 边缘情况 8.5：翻转方向后"下一位"即原来的"上一位"
  return getNextPlayer(playerSeat, newDirection, playerCount, escapedSeats)
}

/**
 * GDD-3 §6.4：技能牌效果执行器
 *
 * A（ACE / 筋斗云）→ SKIP：跳过当前玩家，出牌权传给同方向下一位活跃玩家
 * 2（TWO / 乾坤袋）→ REVERSE：方向翻转，出牌权传给上一位实际出牌者
 * 万能牌化身为 A/2 时同样触发（isSkillTransformed，7.2 已确认）。
 *
 * 本函数仅返回效果信号，不直接修改任何状态：
 *   - 技能牌不成为 topCard（newTopCard 返回原 topCard）
 *   - 加入 tableCards / 更新方向 / 传递出牌权由调用方（play-result / 服务端）落实
 *
 * 纯函数：不修改输入。
 *
 * @param card 技能牌（原生或万能牌化身，face 必须是 ACE 或 TWO）
 * @param context 执行上下文
 * @returns 技能效果信号
 * @throws 传入非技能牌时抛出错误（调用方编程错误）
 */
export function executeSkillEffect(
  card: Card | TransformedCard,
  context: SkillEffectContext,
): SkillEffectResult {
  if (!isSkillCard(card)) {
    throw new Error(
      `executeSkillEffect 仅接受技能牌（A/2）或化身为技能牌的万能牌，收到：${card.type}/${card.face}`,
    )
  }

  const { playerSeat, tableState, direction, playerCount, escapedSeats } = context

  // A：跳过，同方向下一位活跃玩家出牌
  if (card.face === CardFace.ACE) {
    return {
      skillEffect: SkillEffect.SKIP,
      newTopCard: tableState.topCard, // 不变
      newDirection: direction, // 不变
      nextPlayerSeat: getNextPlayer(playerSeat, direction, playerCount, escapedSeats),
    }
  }

  // 2：翻转方向，上一位实际出牌者继续出牌
  if (card.face === CardFace.TWO) {
    const newDirection: PlayDirection =
      direction === PlayDirection.CLOCKWISE
        ? PlayDirection.COUNTERCLOCKWISE
        : PlayDirection.CLOCKWISE
    return {
      skillEffect: SkillEffect.REVERSE,
      newTopCard: tableState.topCard, // 不变
      newDirection,
      nextPlayerSeat: findPreviousPlayer(context, newDirection),
    }
  }

  throw new Error(
    `未知的技能牌面值：${card.face}（技能牌面值必须是 ACE 或 TWO）`,
  )
}
