# EP-03：计分系统

> Epic ID: EP-03
> 优先级: P0
> 架构层: 核心层（game-core 纯函数）
> GDD: GDD-2 计分系统
> 里程碑: M2 — game-core 核心规则 + 单元测试
> Story 数: 4
> 预估故事点: 8

---

## Epic 描述

在 `packages/game-core/src/scoring/` 下实现 GDD-2 计分系统全部纯函数：弃牌惩罚计算、脱身状态追踪、终局触发判定、最终排名计算。全部纯函数，VDD 驱动。

**关联文档**：
- GDD-2 §2 数据结构、§3 弃牌惩罚、§4 终局、§5 排名、§6 脱身
- architecture.md §5.2、§10.2 可测试性
- control-checklist.md §4 里程碑 M2

**验收标准（Epic 级）**：
- [ ] `scoring/` 下 4 个模块文件全部实现
- [ ] 单元测试覆盖率 ≥ 90%
- [ ] GDD-2 §5 并列排名修正（7.1）正确实现
- [ ] 纯函数零副作用

---

## Story 列表

### EP-03-01：弃牌惩罚 — penalty.ts

**故事点**: 2
**描述**: 实现弃牌惩罚计算纯函数。玩家弃牌时，惩罚分数 = 当前场上所有已打出牌（tableCards）的数量。

**接受条件**:
- [ ] `calculatePassPenalty(tableCards: Card[]): number` — 返回 tableCards.length（GDD-2 §3）
- [ ] `applyPass(scoreState: PlayerScoreState, penalty: number): PlayerScoreState` — 更新 penaltyScore += penalty、passCount += 1
- [ ] tableCards 为空时惩罚 = 0（首手弃牌场景）
- [ ] 返回新对象，不修改原 scoreState（不可变）
- [ ] 纯函数

**依赖**: EP-01-03（shared 类型）
**关联**: GDD-2 §3
**测试证据**: `tests/unit/game-core/penalty.test.ts` — 含空场、满场、多副牌大数场景

---

### EP-03-02：脱身追踪 — escape.ts

**故事点**: 2
**描述**: 实现脱身状态检测与更新纯函数。玩家手牌清空即脱身，记录脱身顺序与时间戳。

**接受条件**:
- [ ] `checkEscape(hand: Card[]): boolean` — hand.length === 0 即脱身（GDD-2 §6）
- [ ] `applyEscape(scoreState: PlayerScoreState, escapeOrder: number): PlayerScoreState` — isEscaped = true、escapeOrder 赋值、escapedAt = Date.now()、isActive = false
- [ ] 已脱身玩家不重复触发
- [ ] 脱身玩家不再参与后续回合（isActive = false）
- [ ] 纯函数

**依赖**: EP-01-03
**关联**: GDD-2 §6、确认决策 7.4（脱身可观战不可看牌）
**测试证据**: `tests/unit/game-core/escape.test.ts`

---

### EP-03-03：终局判定 — endgame.ts

**故事点**: 2
**描述**: 实现终局触发判定纯函数。当仅剩 2 名活跃玩家时触发终局，终局结束后计算最终结算。

**接受条件**:
- [ ] `checkEndgameTrigger(activePlayerCount: number): boolean` — activePlayerCount === 2 即触发（GDD-2 §4、GDD-4 §6）
- [ ] `resolveEndgame(scoreBoard: ScoreBoard): ScoreBoard` — 终局结束后，最后 2 名玩家按 penaltyScore 排名
- [ ] 终局触发时返回 endgameEvent（含触发时剩余玩家列表）
- [ ] 3 人→2 人转换正确触发
- [ ] 纯函数

**依赖**: EP-03-02、EP-01-03
**关联**: GDD-2 §4、GDD-4 §6
**测试证据**: `tests/unit/game-core/endgame.test.ts` — GDD-2 §4、GDD-4 §6 终局流程

---

### EP-03-04：最终排名 — ranking.ts

**故事点**: 2
**描述**: 实现最终排名计算纯函数。分数最低者获胜，分数相同则并列排名（7.1 修正后，不看脱身顺序）。

**接受条件**:
- [ ] `calculateFinalRanking(scoreBoard: ScoreBoard): PlayerScoreState[]` — 按 penaltyScore 升序排列，赋值 finalRank
- [ ] 并列分数 = 并列排名（GDD-2 §5，确认决策 7.1 修正）
- [ ] **不看脱身顺序**——原"先脱身者优先"已推翻（GDD-2 §5 修正说明）
- [ ] 并列排名示例：分数 [3, 5, 5, 8] → 排名 [1, 2, 2, 4]（非 [1, 2, 2, 3]）
- [ ] `getWinner(ranked: PlayerScoreState[]): PlayerScoreState` — 返回 finalRank === 1 的玩家
- [ ] 纯函数

**依赖**: EP-01-03
**关联**: GDD-2 §5、确认决策 7.1 修正
**测试证据**: `tests/unit/game-core/ranking.test.ts` — 并列排名（7.1 修正后，GDD-2 §5），含 3 人并列、全员并列、无并列场景

---

> **Epic 完成标志**：game-core/scoring 全部纯函数 + 测试通过，覆盖率 ≥ 90%，control-checklist M2 计分相关项通过。
