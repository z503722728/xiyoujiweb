import { CardType } from '@xiyou/shared'
import { SkillEffect } from '@xiyou/shared'


import { compareSameType } from '../card-deck/card-compare'
import { applyWildTransform } from '../card-deck/wild-transform'

import type {
  Card,
  PassChainEvent,
  PlayAction,
  PlayResultEvent,
  PlayTableState,
  TransformedCard,
} from '@xiyou/shared'

/**
 * GDD-3 §5.3：多张妖怪牌出牌后的 topCard 选择
 *
 * 同点数取花色最高者（黑桃 > 红桃 > 梅花 > 方块）。
 */
function selectTopCardAfterMultiPlay(cards: Card[]): Card {
  return cards.reduce((highest, card) =>
    compareSameType(card, highest) > 0 ? card : highest,
  )
}

/**
 * GDD-3 §2.1 / §7.3：出牌落桌状态应用
 *
 * topCard 规则：
 *   - 常规牌（神仙/妖怪/师傅/特殊）→ 成为新 topCard
 *   - 技能牌（A/2）→ 不改变 topCard，仅加入 tableCards
 *   - 万能牌化身为常规牌 → 化身牌成为新 topCard
 *   - 万能牌化身为技能牌 → 不改变 topCard
 *   - 多张妖怪牌首手 → 花色最高者为 topCard
 *
 * 状态更新：tableCards 追加、playedThisRound 追加出牌者、
 * isFirstPlayOfRound 置 false。
 *
 * 纯函数：返回新对象，不修改原 tableState。
 *
 * @param tableState 出牌前的场上状态
 * @param playAction 出牌动作（假定已通过 validatePlay 校验）
 * @returns 出牌后的新场上状态
 */
export function applyPlay(
  tableState: PlayTableState,
  playAction: PlayAction,
): PlayTableState {
  const cards = playAction.cards
  const newTableCards = [...tableState.tableCards]
  let newTopCard = tableState.topCard

  if (cards.length === 1) {
    const card = cards[0]

    if (card.isWild && playAction.wildTransforms && playAction.wildTransforms.length > 0) {
      // 万能牌：按化身声明生成虚拟牌，按化身类型决定 topCard
      const transformed: TransformedCard = applyWildTransform(
        card,
        playAction.wildTransforms[0],
      )
      newTableCards.push(transformed)
      if (transformed.type !== CardType.SKILL) {
        newTopCard = transformed
      }
    } else if (card.type === CardType.SKILL) {
      // 技能牌：加入 tableCards（计分用），不改变 topCard
      newTableCards.push(card)
    } else {
      // 常规牌：成为新 topCard
      newTableCards.push(card)
      newTopCard = card
    }
  } else {
    // 多张妖怪牌首手（validatePlay 已保证全为同点数妖怪牌）
    newTableCards.push(...cards)
    newTopCard = selectTopCardAfterMultiPlay(cards)
  }

  return {
    tableCards: newTableCards,
    topCard: newTopCard,
    isFirstPlayOfRound: false,
    playedThisRound: [...tableState.playedThisRound, playAction.playerSeat],
  }
}

/**
 * GDD-3 §2.4：出牌结果事件构建
 *
 * 纯函数：不修改任何输入。
 *
 * @param playAction 出牌动作
 * @param newTableState applyPlay 产生的新场上状态（提供 newTopCard）
 * @param handCardCountAfter 出牌后该玩家剩余手牌数（为 0 → triggersEscape）
 * @param skillEffect 若为技能牌出牌，传入触发的效果
 * @param passChain 若为 PASS 动作，传入弃牌事件链
 * @returns 出牌结果事件
 */
export function buildPlayResultEvent(
  playAction: PlayAction,
  newTableState: PlayTableState,
  handCardCountAfter: number,
  skillEffect?: SkillEffect,
  passChain?: PassChainEvent,
): PlayResultEvent {
  if (playAction.type === 'PASS') {
    return {
      type: 'PASS',
      playerSeat: playAction.playerSeat,
      newTopCard: newTableState.topCard,
      triggersEscape: false,
      passChain,
    }
  }

  return {
    type: skillEffect ? 'PLAY_SKILL_TRIGGERED' : 'PLAY_SUCCESS',
    playerSeat: playAction.playerSeat,
    newTopCard: newTableState.topCard,
    skillEffect,
    triggersEscape: handCardCountAfter === 0,
    passChain,
  }
}
