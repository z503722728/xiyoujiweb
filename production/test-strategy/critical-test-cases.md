# 关键测试用例清单 — 对照 GDD 边缘情况

> 文档编号：PROD-TEST-003
> 用途：对照 GDD 全部边缘情况，确保关键测试用例无遗漏

---

## GDD-1 牌堆系统

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-01 | GDD-1 §8.1 | 多副牌（8人=2副/12人=3副）同名牌 | 每张牌 cardId 全局唯一（含 copyIdx） | deck-builder.test.ts |
| TC-02 | GDD-1 §8.2 | 底牌耗尽时摸牌 | 返回空数组，不报错 | dealer.test.ts |
| TC-03 | GDD-1 §3 | 4人=1副(55张)、8人=2副(110张)、12人=3副(165张) | 副数 = ⌈N/4⌉ | deck-builder.test.ts |
| TC-04 | GDD-1 §6.2 | 万能牌连续化身（同一万能牌多次出牌每次化身不同） | 每次独立化身，互不影响 | wild-transform.test.ts |
| TC-05 | GDD-1 §6.3 | 化身后参与花色判定 | TransformedCard.suit 为化身花色 | wild-transform.test.ts |
| TC-06 | GDD-1 §6.4 | 化身为技能牌 | isSkillTransformed = true，触发技能效果 | wild-transform.test.ts |

## GDD-2 计分系统

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-07 | GDD-2 §5 | 并列排名（分数相同） | 并列排名，不看脱身顺序（7.1修正） | ranking.test.ts |
| TC-08 | GDD-2 §5 | 3人并列分数 [3,3,3,8] | 排名 [1,1,1,4] | ranking.test.ts |
| TC-09 | GDD-2 §3 | 首手弃牌（tableCards为空） | 惩罚 = 0 | penalty.test.ts |
| TC-10 | GDD-2 §6 | 已脱身玩家重复触发 | 不重复标记，isActive 已为 false | escape.test.ts |
| TC-11 | GDD-2 §4 | 3人→2人终局触发 | checkEndgameTrigger = true | endgame.test.ts |

## GDD-3 出牌系统

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-12 | GDD-3 §3.4 | 全部 attacker×defendant 克制组合 | RESTRAINT_TABLE 覆盖全部 6×6 组合 | restraint-engine.test.ts |
| TC-13 | GDD-3 §3.1 | 三角循环：神仙克妖怪、妖怪克师傅、师傅克神仙 | canBeat 返回正确 | restraint-engine.test.ts |
| TC-14 | GDD-3 §3.2 | 覆盖型：大王/小王互克 | canBeat 返回正确 | restraint-engine.test.ts |
| TC-15 | GDD-3 §6.2 | 技能牌 A 跳过下一位 | SKIP_NEXT_PLAYER 效果 | skill-effects.test.ts |
| TC-16 | GDD-3 §6.3 | 技能牌 2 翻转方向 | REVERSE_DIRECTION 效果 | skill-effects.test.ts |
| TC-17 | GDD-4 §8.5 | 首牌打 2 | 翻转方向 + 方向同步 | skill-effects.test.ts |
| TC-18 | GDD-3 §7 | 万能牌化身后被克制 | 化身类型参与克制判定 | wild-transform.test.ts |
| TC-19 | GDD-3 §8.4 | 弃牌 5 步全部执行 | SCORING→CLEAR_TABLE→DRAW_ALL→NEW_ROUND→DIRECTION_CONTINUE | pass-orchestrator.test.ts |
| TC-20 | GDD-3 §2.1 | 技能牌打出后 topCard 不变 | topCard 保持上一张常规牌 | play-result.test.ts |
| TC-21 | GDD-3 §2.1 | 万能牌化身为常规牌 → 成为 topCard | topCard 更新为 TransformedCard | play-result.test.ts |
| TC-22 | GDD-3 §5.2 | 妖怪牌首手多张同点数出牌 | 校验通过 | validator.test.ts |
| TC-23 | GDD-3 §6 | 技能牌任何时候可出（确认决策7.3） | 非首手也可出 A/2 | validator.test.ts |

## GDD-4 回合流程系统

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-24 | GDD-4 §2.2 | 全部 7 状态合法转换 | transitionPhase 返回正确状态 | state-machine.test.ts |
| TC-25 | GDD-4 §2.2 | 非法转换（如 WAITING→GAME_OVER） | 返回当前状态不变 + 错误标记 | state-machine.test.ts |
| TC-26 | GDD-4 §5 | 出牌权传递跳过脱身玩家 | getNextPlayer 跳过 escapedSeats | direction.test.ts |
| TC-27 | GDD-4 §6 | 终局 2 人阶段技能牌效果 | A/2 在终局阶段效果 | endgame-flow.test.ts |
| TC-28 | GDD-4 §6.4 | 终局结束 → GAME_OVER | transitionPhase(ENDGAME, ENDGAME_END) → GAME_OVER | endgame-flow.test.ts |

## GDD-5 联机系统

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-29 | GDD-5 §3.5 | 消息序列号跳跃 | 客户端检测跳跃，请求 STATE_SNAPSHOT | ws-server.test.ts |
| TC-30 | GDD-5 §6 | 5 道防作弊各道失败 | 各道校验独立拒绝 + 返回 PlayRejectReason | anti-cheat.test.ts |
| TC-31 | GDD-5 §8.5 | 60s 出牌超时自动弃牌 | FORCE_PASS 触发 | turn-timer.test.ts |
| TC-32 | ADR-005 | 掉线重连全量快照恢复 | 状态完全一致（手牌/topCard/分数） | reconnect.test.ts |
| TC-33 | ADR-005 | 重连令牌验证失败 | 返回 SEAT_MISMATCH | reconnect.test.ts |
| TC-34 | GDD-5 §3.4 | 方向变更消息先于出牌权消息 | DIRECTION_CHANGED seq < TURN_NOTIFICATION seq | state-sync.test.ts |
| TC-35 | GDD-5 §8.2 | 公共状态哈希不一致 | 客户端请求 STATE_SNAPSHOT | state-sync.test.ts |
| TC-36 | GDD-5 §2.2 | 邀请码碰撞 | 重新生成不冲突的邀请码 | room-manager.test.ts |
| TC-37 | GDD-5 §8.4 | 房主掉线转移权限 | 权限转移给下一位 | room-manager.test.ts |
| TC-38 | GDD-5 §5.5 | 12人场景单条广播 ≤ 4KB | 消息体积达标 | state-sync.test.ts |

## GDD-6 UX 规格

| 编号 | GDD 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|----------|----------|----------|----------|
| TC-39 | GDD-6 §4.2 | 首手出牌全部可出 | getPlayableCards 返回全部常规+技能牌 | playable-cards.test.ts |
| TC-40 | GDD-6 §4.2 | 非首手仅可压制牌+技能牌+万能牌 | getPlayableCards 过滤正确 | playable-cards.test.ts |
| TC-41 | GDD-6 §3 | 克制提示卡随时可查 | HUD 按钮/快捷键 H 可打开 | restraint-hint-card.spec.ts |
| TC-42 | GDD-6 §6 | 新手引导 10 步首局触发 | currentStep = 0 自动触发 | tutorial-10-steps.spec.ts |

## 可访问性

| 编号 | 来源 | 边缘情况 | 期望行为 | 测试文件 |
|------|------|----------|----------|----------|
| TC-43 | 可访问性 §1.2 | 颜色不作唯一信息传达 | 6 类牌有非色觉标识 | a11y-colorblind.spec.ts |
| TC-44 | 可访问性 §1.2 | 键盘可访问全部交互 | Tab + Enter/Space 覆盖 | a11y-keyboard.spec.ts |
| TC-45 | 可访问性 §1.3 | prefers-reduced-motion 响应 | 动画关闭 | a11y-reduced-motion.spec.ts |
| TC-46 | 可访问性 §4 | 文字对比度 ≥ 4.5:1 | axe-core 0 violations | a11y-contrast.spec.ts |
