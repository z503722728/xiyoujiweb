/**
 * GDD-3 §2.3：出牌验证拒绝原因
 * 出牌合法性校验结果原因
 */
export enum PlayRejectReason {
  /** 技能牌随时可出 */
  SKILL_ANYTIME = 'SKILL_ANYTIME',
  /** 成功压制顶牌 */
  BEATS_TOP_CARD = 'BEATS_TOP_CARD',
  /** 无顶牌需压制 */
  NO_TOP_CARD = 'NO_TOP_CARD',
  /** 回合首牌无限制 */
  FIRST_PLAY = 'FIRST_PLAY',
  /** 回合首牌多张妖怪牌 */
  FIRST_PLAY_MULTI_MONSTER = 'FIRST_PLAY_MULTI_MONSTER',
  /** 万能牌化身后压制顶牌 */
  WILD_TRANSFORM_BEATS_TOP = 'WILD_TRANSFORM_BEATS_TOP',
  /** 万能牌化身为技能牌（任何时候可出） */
  WILD_AS_SKILL_ANYTIME = 'WILD_AS_SKILL_ANYTIME',
  /** 多张万能牌连续使用成功 */
  MULTI_WILD_SUCCESS = 'MULTI_WILD_SUCCESS',
  /** 无法压制顶牌 */
  CANNOT_BEAT_TOP_CARD = 'CANNOT_BEAT_TOP_CARD',
  /** 多张出牌不合法 */
  INVALID_MULTI_PLAY = 'INVALID_MULTI_PLAY',
  /** 万能牌化身不合法 */
  INVALID_WILD_TRANSFORM = 'INVALID_WILD_TRANSFORM',
  /** 非你的回合 */
  NOT_YOUR_TURN = 'NOT_YOUR_TURN',
}
