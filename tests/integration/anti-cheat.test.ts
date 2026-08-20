/**
 * EP-06-05 集成测试：防作弊校验层（5 道校验）
 *
 * ① 回合校验 ② 手牌归属 ③ 出牌合法性 ④ 万能牌化身 ⑤ 弃牌结构化校验
 */

import { AntiCheatValidator } from '@xiyou/server/anti-cheat/validator'
import {
  CardFace,
  CardType,
  PlayRejectReason,
  PlayDirection,
  Suit,
} from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import type { Card, PlayTableState, WildTransform } from '@xiyou/shared'

const validator = new AntiCheatValidator()

/** 构造一张测试牌 */
function makeCard(
  cardId: string,
  face: CardFace,
  type: CardType,
  opts: Partial<Pick<Card, 'suit' | 'isWild'>> = {},
): Card {
  return {
    cardId,
    deckIndex: 0,
    type,
    face,
    suit: opts.suit ?? Suit.NONE,
    sortRank: face,
    displayName: String(face),
    isWild: opts.isWild ?? false,
  }
}

const divine5 = makeCard('d0_5_SPADE', CardFace.FIVE, CardType.DIVINE, { suit: Suit.SPADE })
const monsterK = makeCard('d0_K_HEART', CardFace.KING, CardType.MONSTER, { suit: Suit.HEART })
const skillA = makeCard('d0_A_NONE', CardFace.ACE, CardType.SKILL)
const wild = makeCard('d0_WILD_NONE', CardFace.WILD, CardType.WILD, { isWild: true })

function table(topCard: Card | null): PlayTableState {
  return {
    tableCards: topCard ? [topCard] : [],
    topCard,
    isFirstPlayOfRound: topCard === null,
    playedThisRound: topCard ? [0] : [],
  }
}

describe('EP-06-05 防作弊校验', () => {
  describe('① validateTurn 回合校验', () => {
    it('轮到该玩家 → true', () => {
      expect(validator.validateTurn(3, 3)).toBe(true)
    })
    it('未轮到 → false', () => {
      expect(validator.validateTurn(2, 3)).toBe(false)
    })
  })

  describe('② validateCardOwnership 手牌归属校验', () => {
    const hands = [[divine5, wild], [monsterK], []]
    it('牌都在手 → true', () => {
      expect(validator.validateCardOwnership(0, [divine5.cardId, wild.cardId], hands)).toBe(true)
    })
    it('包含不在手中的牌 → false', () => {
      expect(validator.validateCardOwnership(0, [divine5.cardId, monsterK.cardId], hands)).toBe(false)
    })
    it('空列表 → false', () => {
      expect(validator.validateCardOwnership(0, [], hands)).toBe(false)
    })
    it('座位不存在 → false', () => {
      expect(validator.validateCardOwnership(5, [divine5.cardId], hands)).toBe(false)
    })
  })

  describe('③ validatePlayLegality 出牌合法性', () => {
    it('常规牌压制 topCard → valid（神仙克妖怪）', () => {
      const action = { type: 'PLAY' as const, playerSeat: 0, cards: [divine5] }
      const result = validator.validatePlayLegality(action, table(monsterK))
      expect(result.valid).toBe(true)
      expect(result.reason).toBe(PlayRejectReason.BEATS_TOP_CARD)
    })

    it('无法压制 → invalid（妖怪不胜神仙）', () => {
      const action = { type: 'PLAY' as const, playerSeat: 0, cards: [monsterK] }
      const result = validator.validatePlayLegality(action, table(divine5))
      expect(result.valid).toBe(false)
      expect(result.reason).toBe(PlayRejectReason.CANNOT_BEAT_TOP_CARD)
    })

    it('回合首牌任意单张 → valid', () => {
      const action = { type: 'PLAY' as const, playerSeat: 0, cards: [divine5] }
      const result = validator.validatePlayLegality(action, table(null))
      expect(result.valid).toBe(true)
    })

    it('技能牌任何时候可出 → valid', () => {
      const action = { type: 'PLAY' as const, playerSeat: 0, cards: [skillA] }
      const result = validator.validatePlayLegality(action, table(monsterK))
      expect(result.valid).toBe(true)
    })

    it('首牌后多张出牌 → invalid', () => {
      const action = { type: 'PLAY' as const, playerSeat: 0, cards: [divine5, monsterK] }
      const result = validator.validatePlayLegality(action, table(monsterK))
      expect(result.valid).toBe(false)
      expect(result.reason).toBe(PlayRejectReason.INVALID_MULTI_PLAY)
    })
  })

  describe('④ validateWildTransform 万能牌化身校验', () => {
    const validTransform: WildTransform = {
      wildCard: wild,
      transformToType: CardType.MONSTER,
      transformToFace: CardFace.KING,
      transformToSuit: Suit.SPADE,
    }

    it('合法化身 → true', () => {
      expect(validator.validateWildTransform([wild], [validTransform])).toBe(true)
    })

    it('长度不匹配 → false', () => {
      expect(validator.validateWildTransform([wild], [])).toBe(false)
    })

    it('化身为万能牌自身 → false', () => {
      const bad: WildTransform = {
        wildCard: wild,
        transformToType: CardType.WILD,
        transformToFace: CardFace.WILD,
        transformToSuit: Suit.NONE,
      }
      expect(validator.validateWildTransform([wild], [bad])).toBe(false)
    })

    it('源牌不是万能牌 → false', () => {
      const bad: WildTransform = {
        wildCard: divine5,
        transformToType: CardType.MONSTER,
        transformToFace: CardFace.KING,
        transformToSuit: Suit.SPADE,
      }
      expect(validator.validateWildTransform([divine5], [bad])).toBe(false)
    })

    it('类型与面值不匹配 → false', () => {
      const bad: WildTransform = {
        wildCard: wild,
        transformToType: CardType.DIVINE,
        transformToFace: CardFace.KING, // K 应为 MONSTER
        transformToSuit: Suit.NONE,
      }
      expect(validator.validateWildTransform([wild], [bad])).toBe(false)
    })
  })

  describe('⑤ validatePass 弃牌结构化校验', () => {
    it('持有手牌 → true', () => {
      expect(validator.validatePass(0, [divine5], table(monsterK))).toBe(true)
    })
    it('手牌为空（已脱身）→ false', () => {
      expect(validator.validatePass(0, [], table(monsterK))).toBe(false)
    })
    it('座位号非法（负数）→ false', () => {
      expect(validator.validatePass(-1, [divine5], table(monsterK))).toBe(false)
    })
  })

  describe('validatePlayAction 组合校验', () => {
    const monsterJ = makeCard('d0_J_CLUB', CardFace.JACK, CardType.MONSTER, { suit: Suit.CLUB })
    const hands = [[divine5, wild], [monsterK], [skillA], [monsterJ]]
    const topCard = divine5
    const ts = { tableCards: [topCard], topCard, isFirstPlayOfRound: false, playedThisRound: [0] }

    it('全部通过 → null（技能牌）', () => {
      const violation = validator.validatePlayAction(
        2, 2, [skillA.cardId], hands,
        { type: 'PLAY', playerSeat: 2, cards: [skillA] },
        ts,
      )
      expect(violation).toBeNull()
    })

    it('未轮到 → 返回 TURN 违规', () => {
      const violation = validator.validatePlayAction(
        1, 2, [monsterK.cardId], hands,
        { type: 'PLAY', playerSeat: 1, cards: [monsterK] },
        ts,
      )
      expect(violation?.check).toBe('TURN')
    })

    it('牌不在手 → 返回 OWNERSHIP 违规', () => {
      const violation = validator.validatePlayAction(
        2, 2, [monsterK.cardId], hands,
        { type: 'PLAY', playerSeat: 2, cards: [monsterK] },
        ts,
      )
      expect(violation?.check).toBe('OWNERSHIP')
    })

    it('无法压制 topCard → 返回 LEGALITY 违规', () => {
      const violation = validator.validatePlayAction(
        3, 3, [monsterJ.cardId], hands,
        { type: 'PLAY', playerSeat: 3, cards: [monsterJ] },
        ts,
      )
      expect(violation?.check).toBe('LEGALITY')
    })

    it('万能牌化身声明数量与万能牌数不符 → 返回 WILD_TRANSFORM 违规', () => {
      // 单个万能牌但声明两个化身：validatePlay 只校验第一个（合法），
      // 显式化身校验检测到长度不匹配
      const validTf: WildTransform = {
        wildCard: wild,
        transformToType: CardType.MONSTER,
        transformToFace: CardFace.KING,
        transformToSuit: Suit.SPADE,
      }
      const extraTf: WildTransform = {
        wildCard: wild,
        transformToType: CardType.DIVINE,
        transformToFace: CardFace.FIVE,
        transformToSuit: Suit.NONE,
      }
      const violation = validator.validatePlayAction(
        0, 0, [wild.cardId], hands,
        { type: 'PLAY', playerSeat: 0, cards: [wild], wildTransforms: [validTf, extraTf] },
        { tableCards: [], topCard: null, isFirstPlayOfRound: true, playedThisRound: [] },
      )
      expect(violation?.check).toBe('WILD_TRANSFORM')
    })
  })

  describe('回归：PlayDirection 枚举在出牌校验中一致', () => {
    it('方向枚举值不变', () => {
      expect(PlayDirection.CLOCKWISE).toBe('CLOCKWISE')
      expect(PlayDirection.COUNTERCLOCKWISE).toBe('COUNTERCLOCKWISE')
    })
  })
})
