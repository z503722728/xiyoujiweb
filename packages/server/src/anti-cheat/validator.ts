/**
 * EP-06-05：防作弊校验层
 *
 * 服务端权威（GDD-5 §6）：所有规则判定在服务端，客户端不可信。
 * 五道校验，任一失败即拒绝请求并记录日志：
 *   ① validateTurn            —— 是否轮到该玩家
 *   ② validateCardOwnership   —— 出的牌是否在玩家手中
 *   ③ validatePlayLegality    —— 出牌是否合法（调用 game-core validatePlay）
 *   ④ validateWildTransform   —— 万能牌化身声明是否合法（调用 game-core validateWildTransform）
 *   ⑤ validatePass            —— 弃牌请求结构化校验（持有手牌、未脱身）
 *
 * 说明：游戏规则允许玩家随时弃牌并承受惩罚（GDD-2），因此 validatePass
 * 不校验"是否真的无牌可出"，仅做结构校验；"有牌却弃牌"属策略行为，
 * 由惩罚分数自然约束。
 */
import {
  validatePlay,
  validateWildTransform,
} from '@xiyou/game-core'

import type {
  Card,
  PlayAction,
  PlayTableState,
  PlayValidationResult,
  WildTransform,
} from '@xiyou/shared'

export interface AntiCheatViolation {
  /** 校验编号 ①~⑤ */
  check: 'TURN' | 'OWNERSHIP' | 'LEGALITY' | 'WILD_TRANSFORM' | 'PASS'
  reason: string
}

export class AntiCheatValidator {
  /** ① 回合校验 */
  validateTurn(seatIndex: number, currentPlayerSeat: number): boolean {
    return seatIndex === currentPlayerSeat
  }

  /** ② 手牌归属校验 */
  validateCardOwnership(seatIndex: number, cardIds: string[], hands: Card[][]): boolean {
    const hand = hands[seatIndex]
    if (!hand) return false
    if (cardIds.length === 0) return false
    const owned = new Set(hand.map((c) => c.cardId))
    return cardIds.every((id) => owned.has(id))
  }

  /** ③ 出牌合法性校验（委托 game-core validatePlay） */
  validatePlayLegality(
    playAction: PlayAction,
    tableState: PlayTableState,
  ): PlayValidationResult {
    return validatePlay(playAction, tableState)
  }

  /** ④ 万能牌化身声明校验（委托 game-core validateWildTransform，逐张校验） */
  validateWildTransform(wildCards: Card[], transforms: WildTransform[]): boolean {
    if (wildCards.length !== transforms.length) return false
    return wildCards.every((wild, i) =>
      validateWildTransform(wild, transforms[i]),
    )
  }

  /**
   * ⑤ 弃牌结构化校验
   * 失败场景：座位号非法 / 手牌为空（已脱身，无牌可弃）
   */
  validatePass(_seatIndex: number, hand: Card[], _tableState: PlayTableState): boolean {
    if (_seatIndex < 0) return false
    if (!hand) return false
    if (hand.length === 0) return false
    return true
  }

  /** 完整出牌校验：返回首个违规项（无违规返回 null） */
  validatePlayAction(
    seatIndex: number,
    currentPlayerSeat: number,
    cardIds: string[],
    hands: Card[][],
    playAction: PlayAction,
    tableState: PlayTableState,
  ): AntiCheatViolation | null {
    if (!this.validateTurn(seatIndex, currentPlayerSeat)) {
      return { check: 'TURN', reason: 'NOT_YOUR_TURN' }
    }
    if (!this.validateCardOwnership(seatIndex, cardIds, hands)) {
      return { check: 'OWNERSHIP', reason: 'INVALID_CARDS' }
    }
    const legality = this.validatePlayLegality(playAction, tableState)
    if (!legality.valid) {
      return { check: 'LEGALITY', reason: String(legality.reason) }
    }
    const wildCards = playAction.cards.filter((c) => c.isWild)
    const transforms = playAction.wildTransforms ?? []
    if (wildCards.length > 0 && !this.validateWildTransform(wildCards, transforms)) {
      return { check: 'WILD_TRANSFORM', reason: 'INVALID_WILD_TRANSFORM' }
    }
    return null
  }
}
