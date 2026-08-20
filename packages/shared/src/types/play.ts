import { PlayRejectReason } from '../enums/play-reject-reason'
import { SkillEffect } from '../enums/transition-trigger'

import type { Card } from './card'
import type { WildTransform } from './wild-transform'

/**
 * GDD-3 §2.1：场上出牌状态
 * 出牌系统维护的关键状态
 */
export interface PlayTableState {
  /** 场上所有已打出的牌（含技能牌、万能牌化身牌），用于弃牌时计分 */
  tableCards: Card[]

  /** 当前"需被压制"的顶牌——最后一张打出的常规牌 */
  topCard: Card | null

  /** 当前是否处于某回合的首次出牌阶段 */
  isFirstPlayOfRound: boolean

  /** 当前回合已出牌的玩家序列 */
  playedThisRound: number[]
}

/**
 * GDD-3 §2.3：出牌验证结果
 */
export interface PlayValidationResult {
  /** 是否合法 */
  valid: boolean
  /** 拒绝原因或通过原因 */
  reason: PlayRejectReason | string
}

/**
 * GDD-3 §2.4：出牌动作定义
 * 玩家发起的出牌请求
 */
export interface PlayAction {
  /** 动作类型：出牌 / 弃牌 */
  type: 'PLAY' | 'PASS'
  /** 玩家座位号 */
  playerSeat: number
  /** 打出的牌（PASS 时为空数组） */
  cards: Card[]
  /** 万能牌化身声明（仅含万能牌时使用） */
  wildTransforms?: WildTransform[]
}

/**
 * GDD-3 §2.4：执行出牌后的结果事件
 */
export interface PlayResultEvent {
  /** 结果类型：出牌成功 / 技能触发 / 弃牌 */
  type: 'PLAY_SUCCESS' | 'PLAY_SKILL_TRIGGERED' | 'PASS'
  /** 玩家座位号 */
  playerSeat: number
  /** 新的 topCard（技能牌出牌后可能不变） */
  newTopCard: Card | null
  /** 触发的技能效果（仅技能牌） */
  skillEffect?: SkillEffect
  /** 是否触发脱身 */
  triggersEscape: boolean
  /** 弃牌触发的事件链（仅 PASS） */
  passChain?: PassChainEvent
}

/**
 * GDD-3 §8.4：弃牌处理流程事件链
 * 弃牌后的完整编排步骤
 */
export interface PassChainEvent {
  /** 事件类型 */
  type: 'PASS_CHAIN'
  /** 弃牌玩家座位号 */
  passingPlayer: number
  /** 弃牌惩罚分数 */
  penaltyScore: number
  /** 后续编排步骤 */
  steps: PassChainStep[]
}

/**
 * GDD-3 §8.4：弃牌流程单步骤
 */
export interface PassChainStep {
  /** 步骤类型 */
  step: 'SCORING' | 'CLEAR_TABLE' | 'DRAW_ALL' | 'NEW_ROUND' | 'DIRECTION_CONTINUE'
  /** 步骤状态 */
  status: 'PENDING' | 'DONE'
  /** 步骤附加数据 */
  data?: unknown
}

/**
 * GDD-3 §6.2：技能牌 A 跳过效果
 */
export interface SkillSkipEffect {
  /** 效果类型 */
  type: 'SKIP'
  /** 触发玩家座位号 */
  playerSeat: number
  /** 跳过后下一位出牌的玩家座位号 */
  nextPlayerSeat: number
  /** topCard 是否变化：否 */
  topCardChanged: false
  /** 出牌方向是否变化：否 */
  directionChanged: false
}

/**
 * GDD-3 §6.3：技能牌 2 翻转效果
 */
export interface SkillReverseEffect {
  /** 效果类型 */
  type: 'REVERSE'
  /** 触发玩家座位号 */
  playerSeat: number
  /** 翻转后的出牌方向 */
  newDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE'
  /** 翻转后下一位出牌的玩家座位号（即上一位出牌的玩家） */
  nextPlayerSeat: number
  /** topCard 是否变化：否 */
  topCardChanged: false
  /** 出牌方向是否变化：是 */
  directionChanged: true
}

/**
 * GDD-3 §6：技能牌效果执行结果
 */
export interface SkillEffectResult {
  /** 触发的技能效果 */
  skillEffect: SkillEffect
  /** 新的 topCard（技能牌不变） */
  newTopCard: Card | null
  /** 新的出牌方向 */
  newDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE'
  /** 下一位出牌的玩家座位号 */
  nextPlayerSeat: number
}
