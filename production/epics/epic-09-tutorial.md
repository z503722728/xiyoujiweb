# EP-09：新手引导

> Epic ID: EP-09
> 优先级: P2
> 架构层: 玩法层（client）
> GDD: GDD-6 §6 新手引导
> 里程碑: M7（MVP 体验增强）
> Story 数: 4
> 预估故事点: 10

---

## Epic 描述

实现 GDD-6 §6 定义的新手引导流程。10 步渐进式教程，首局自动触发，逐步揭示规则（克制关系、出牌、弃牌、技能牌、万能牌、终局），不一次性灌输。进度持久化到 localStorage，已完成引导的玩家不再触发。

**关联文档**：
- GDD-6 §6 新手引导、§1.4 渐进式披露原则
- architecture.md §3.1 TutorialOverlay 组件
- control-checklist.md §4 里程碑 M7

**验收标准（Epic 级）**：
- [ ] 10 步教程全部实现
- [ ] 首局自动触发
- [ ] 进度持久化 localStorage
- [ ] 可手动重新触发（设置面板）
- [ ] 引导不阻塞游戏（可跳过）

---

## Story 列表

### EP-09-01：新手引导状态管理 — stores/tutorial

**故事点**: 1
**描述**: 实现新手引导状态管理。TutorialState 接口定义引导进度，持久化到 localStorage。

**接受条件**:
- [ ] `TutorialState` 接口：`{ currentStep: number, completed: boolean, skipped: boolean, seenSteps: number[] }`（GDD-6 §6）
- [ ] 存入 uiStore.tutorialState
- [ ] localStorage 持久化（key: `xiyou-tutorial`）
- [ ] 首次进入游戏 currentStep = 0、completed = false
- [ ] 完成 10 步后 completed = true
- [ ] 设置面板可重置引导（completed = false）

**依赖**: EP-07-01
**关联**: GDD-6 §6
**测试证据**: `tests/unit/client/tutorial-state.test.ts`

---

### EP-09-02：TutorialOverlay 组件 — components/tutorial-overlay

**故事点**: 3
**描述**: 实现新手引导覆盖层组件。半透明遮罩 + 气泡定位 + 步骤导航。

**接受条件**:
- [ ] `TutorialOverlay` React 组件（DOM + CSS，architecture.md §3.1）
- [ ] 半透明遮罩聚焦当前引导目标
- [ ] 气泡定位：指向当前引导的 UI 元素（手牌区/出牌区/计分板/提示卡等）
- [ ] 步骤导航：上一步/下一步/跳过按钮
- [ ] 暗色主题适配（#1A1A2E + 鎏金高亮）
- [ ] ARIA：aria-live 朗读引导文字（可访问性）
- [ ] 不阻塞游戏逻辑（仅 UI 覆盖层）

**依赖**: EP-09-01、EP-07-07
**关联**: GDD-6 §6、§1.4 渐进式披露
**测试证据**: `tests/e2e/tutorial-overlay.spec.ts`

---

### EP-09-03：10 步引导内容 — tutorial/steps

**故事点**: 3
**描述**: 实现 10 步引导内容。逐步揭示规则，每步聚焦一个核心概念。

**接受条件**:
- [ ] 10 步内容（GDD-6 §6.2）：
  1. 欢迎 + 游戏目标（低分致胜，支柱 3）
  2. 认识手牌（6 类牌色彩编码）
  3. 克制关系（三角循环，打开克制提示卡）
  4. 出牌（选牌→确认→飞行）
  5. 可出牌高亮（playableCardIds）
  6. 弃牌（弃牌=受罚，分数预估）
  7. 技能牌 A（跳过）
  8. 技能牌 2（翻转方向）
  9. 万能牌化身（化身选择面板）
  10. 脱身与终局（脱身=自由，终局=决战，支柱 4）
- [ ] 每步含：标题、说明文字、高亮目标元素
- [ ] 实际游戏行为触发步骤推进（如"出一张牌"后推进第 4 步）
- [ ] 可随时跳过

**依赖**: EP-09-02
**关联**: GDD-6 §6.2、支柱 1/3/4
**测试证据**: `tests/e2e/tutorial-10-steps.spec.ts`

---

### EP-09-04：克制提示卡持久化查询 — components/restraint-hint

**故事点**: 3
**描述**: 实现克制关系提示卡的随时查询功能。非新手玩家也可随时打开提示卡查看克制矩阵。

**接受条件**:
- [ ] RestraintHintCard 可通过 HUD 按钮或快捷键（H）随时打开（GDD-6 §3）
- [ ] 显示完整 RESTRAINT_TABLE 克制矩阵（三角循环 + 覆盖型）
- [ ] 图形化展示（非纯文字，含色彩编码 + 图标）
- [ ] 暗色主题适配
- [ ] 移动端可滚动查看
- [ ] 新手引导第 3 步与此组件联动

**依赖**: EP-07-07、EP-09-03
**关联**: GDD-6 §3（克制提示卡）
**测试证据**: `tests/e2e/restraint-hint-card.spec.ts`

---

> **Epic 完成标志**：10 步新手引导全部实现，首局自动触发，克制提示卡随时可查。control-checklist M7 新手引导相关项通过。
