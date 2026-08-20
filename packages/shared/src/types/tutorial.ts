/**
 * GDD-6 §7.3：新手引导状态
 * 持久化存储在 localStorage（无账号系统）
 */
export interface TutorialState {
  /** 是否已完成新手引导 */
  hasCompletedTutorial: boolean
  /** 各步骤的完成状态（步骤号 → 是否完成） */
  stepCompleted: Record<number, boolean>
  /** 是否关闭了自动引导 */
  autoGuideDisabled: boolean
  /** 当前引导步骤（-1 = 未在引导中） */
  currentStep: number
}

/**
 * GDD-6 §7.2：首局引导步骤枚举
 * 共 10 个步骤，渐进式揭示规则
 */
export enum TutorialStep {
  /** 首次进入牌桌 - 欢迎与克制提示卡介绍 */
  WELCOME = 1,
  /** 回合首牌 - 多张妖怪牌出牌介绍 */
  FIRST_PLAY = 2,
  /** 首次面对 topCard - 可出牌高亮介绍 */
  FIRST_TOP_CARD = 3,
  /** 首次遇到克制关系 - 克制提示气泡 */
  FIRST_RESTRAINT = 4,
  /** 首次弃牌 - 业障分数介绍 */
  FIRST_PASS = 5,
  /** 首次遇到技能牌 - A/2 效果介绍 */
  FIRST_SKILL = 6,
  /** 首次遇到万能牌 - 听用化身介绍 */
  FIRST_WILD = 7,
  /** 首次脱身 - 脱身规则介绍 */
  FIRST_ESCAPE = 8,
  /** 首次终局 - 终局阶段介绍 */
  FIRST_ENDGAME = 9,
  /** 首局结束 - 排名与功德圆满介绍 */
  FIRST_GAME_OVER = 10,
}

/**
 * GDD-6 §7.4：玩家经验阶段
 * 根据游戏局数决定克制提示展示策略
 */
export enum ExperienceStage {
  /** 新手（首 3 局） */
  BEGINNER = 'BEGINNER',
  /** 进阶（4-10 局） */
  INTERMEDIATE = 'INTERMEDIATE',
  /** 老手（10+ 局） */
  ADVANCED = 'ADVANCED',
}
