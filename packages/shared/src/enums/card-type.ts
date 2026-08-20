/**
 * GDD-1 §2.1：卡牌类型枚举
 * 牌的类型直接映射克制关系，类型间无继承层级
 */
export enum CardType {
  /** 神仙牌（取经徒弟：5悟空/8八戒/3沙僧） */
  DIVINE = 'DIVINE',
  /** 妖怪牌（K/Q/J/9/7/6/4） */
  MONSTER = 'MONSTER',
  /** 师傅牌（10唐僧） */
  MASTER = 'MASTER',
  /** 技能牌（A跳过/2翻转） */
  SKILL = 'SKILL',
  /** 特殊牌（大王/小王） */
  SPECIAL = 'SPECIAL',
  /** 万能牌（听用） */
  WILD = 'WILD',
}
