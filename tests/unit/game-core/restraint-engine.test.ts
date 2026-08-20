/**
 * EP-04 测试证据：restraint-engine 克制关系引擎
 *
 * 验证 GDD-3 §3 克制关系判定：
 *   - 三角循环：DIVINE→MONSTER→MASTER→DIVINE
 *   - 覆盖型：SKILL→SPECIAL→三类核心牌
 *   - 同类型比较（妖怪牌花色参与）
 *   - 反向不被克制
 */
import { canBeat } from '@xiyou/game-core'
import { CardFace, Suit } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

import { makeCard } from './test-helpers'

describe('[EP-04] canBeat — GDD-3 §3.1 三角循环克制', () => {
  it('DIVINE 克制 MONSTER：最弱神仙3压制最强妖怪K', () => {
    const divine3 = makeCard(CardFace.THREE, Suit.SPADE)
    const monsterK = makeCard(CardFace.KING, Suit.SPADE)
    expect(canBeat(divine3, monsterK)).toBe(true)
  })

  it('MONSTER 克制 MASTER：妖怪4压制师傅10', () => {
    const monster4 = makeCard(CardFace.FOUR, Suit.DIAMOND)
    const master10 = makeCard(CardFace.TEN)
    expect(canBeat(monster4, master10)).toBe(true)
  })

  it('MASTER 克制 DIVINE：师傅10压制神仙5', () => {
    const master10 = makeCard(CardFace.TEN)
    const divine5 = makeCard(CardFace.FIVE, Suit.SPADE)
    expect(canBeat(master10, divine5)).toBe(true)
  })

  it('反向不被克制：MONSTER 不能压 DIVINE', () => {
    const monsterK = makeCard(CardFace.KING, Suit.SPADE)
    const divine3 = makeCard(CardFace.THREE, Suit.DIAMOND)
    expect(canBeat(monsterK, divine3)).toBe(false)
  })

  it('反向不被克制：DIVINE 不能压 MASTER', () => {
    const divine5 = makeCard(CardFace.FIVE, Suit.SPADE)
    const master10 = makeCard(CardFace.TEN)
    expect(canBeat(divine5, master10)).toBe(false)
  })

  it('反向不被克制：MASTER 不能压 MONSTER', () => {
    const master10 = makeCard(CardFace.TEN)
    const monster4 = makeCard(CardFace.FOUR, Suit.DIAMOND)
    expect(canBeat(master10, monster4)).toBe(false)
  })
})

describe('[EP-04] canBeat — GDD-3 §3.1 覆盖型克制', () => {
  it('SPECIAL 克制 DIVINE', () => {
    const smallJoker = makeCard(CardFace.SMALL_JOKER)
    const divine5 = makeCard(CardFace.FIVE, Suit.SPADE)
    expect(canBeat(smallJoker, divine5)).toBe(true)
  })

  it('SPECIAL 克制 MONSTER', () => {
    const smallJoker = makeCard(CardFace.SMALL_JOKER)
    const monsterK = makeCard(CardFace.KING, Suit.SPADE)
    expect(canBeat(smallJoker, monsterK)).toBe(true)
  })

  it('SPECIAL 克制 MASTER', () => {
    const smallJoker = makeCard(CardFace.SMALL_JOKER)
    const master10 = makeCard(CardFace.TEN)
    expect(canBeat(smallJoker, master10)).toBe(true)
  })

  it('SKILL 克制 SPECIAL（克制表关系，虽不参与大小比较）', () => {
    const ace = makeCard(CardFace.ACE)
    const bigJoker = makeCard(CardFace.BIG_JOKER)
    expect(canBeat(ace, bigJoker)).toBe(true)
  })

  it('SPECIAL 不能压 SKILL（反向不克制）', () => {
    const bigJoker = makeCard(CardFace.BIG_JOKER)
    const ace = makeCard(CardFace.ACE)
    expect(canBeat(bigJoker, ace)).toBe(false)
  })

  it('SKILL 不克制三类核心牌（表无此关系）', () => {
    const ace = makeCard(CardFace.ACE)
    expect(canBeat(ace, makeCard(CardFace.FIVE, Suit.SPADE))).toBe(false)
    expect(canBeat(ace, makeCard(CardFace.KING, Suit.SPADE))).toBe(false)
    expect(canBeat(ace, makeCard(CardFace.TEN))).toBe(false)
  })
})

describe('[EP-04] canBeat — GDD-1 §5.3 同类型比较', () => {
  it('神仙牌 sortRank：5 > 8 > 3', () => {
    const divine5 = makeCard(CardFace.FIVE, Suit.DIAMOND)
    const divine8 = makeCard(CardFace.EIGHT, Suit.SPADE)
    const divine3 = makeCard(CardFace.THREE, Suit.SPADE)
    expect(canBeat(divine5, divine8)).toBe(true)
    expect(canBeat(divine8, divine3)).toBe(true)
    expect(canBeat(divine5, divine3)).toBe(true)
    expect(canBeat(divine3, divine5)).toBe(false)
    expect(canBeat(divine8, divine5)).toBe(false)
  })

  it('妖怪牌 sortRank：K > Q > J > 9 > 7 > 6 > 4', () => {
    const faces = [
      CardFace.KING,
      CardFace.QUEEN,
      CardFace.JACK,
      CardFace.NINE,
      CardFace.SEVEN,
      CardFace.SIX,
      CardFace.FOUR,
    ]
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        const bigger = makeCard(faces[i], Suit.DIAMOND)
        const smaller = makeCard(faces[j], Suit.SPADE)
        expect(canBeat(bigger, smaller)).toBe(true)
        expect(canBeat(smaller, bigger)).toBe(false)
      }
    }
  })

  it('妖怪同点数比花色：黑桃 > 红桃 > 梅花 > 方块', () => {
    const spadeK = makeCard(CardFace.KING, Suit.SPADE)
    const heartK = makeCard(CardFace.KING, Suit.HEART)
    const clubK = makeCard(CardFace.KING, Suit.CLUB)
    const diamondK = makeCard(CardFace.KING, Suit.DIAMOND)
    expect(canBeat(spadeK, heartK)).toBe(true)
    expect(canBeat(heartK, clubK)).toBe(true)
    expect(canBeat(clubK, diamondK)).toBe(true)
    expect(canBeat(diamondK, spadeK)).toBe(false)
  })

  it('特殊牌：大王 > 小王（同类型 sortRank 比较）', () => {
    const bigJoker = makeCard(CardFace.BIG_JOKER)
    const smallJoker = makeCard(CardFace.SMALL_JOKER)
    expect(canBeat(bigJoker, smallJoker)).toBe(true)
    expect(canBeat(smallJoker, bigJoker)).toBe(false)
  })

  it('师傅牌同类唯一：相同 sortRank 不能压制（相等不构成更大）', () => {
    const masterA = makeCard(CardFace.TEN)
    const masterB = makeCard(CardFace.TEN)
    expect(canBeat(masterA, masterB)).toBe(false)
  })

  it('非妖怪牌花色不影响比较：神仙5黑桃 vs 神仙5红桃 相等', () => {
    const spade5 = makeCard(CardFace.FIVE, Suit.SPADE)
    const heart5 = makeCard(CardFace.FIVE, Suit.HEART)
    expect(canBeat(spade5, heart5)).toBe(false)
    expect(canBeat(heart5, spade5)).toBe(false)
  })
})
