# EP-04：出牌系统（核心，最复杂）

> Epic ID: EP-04
> 优先级: P0
> 架构层: 核心层（game-core 纯函数）
> GDD: GDD-3 出牌系统 — **核心系统，最复杂**
> 里程碑: M2 — game-core 核心规则 + 单元测试
> Story 数: 8
> 预估故事点: 21

---

## Epic 描述

在 `packages/game-core/src/play/` 下实现 GDD-3 出牌系统全部纯函数：克制关系引擎（双层架构：三角循环 + 覆盖型）、花色大小判定、多张出牌校验、技能牌效果执行（A 跳过 / 2 翻转）、万能牌化身校验、弃牌 5 步编排信号。这是游戏机制核心，复杂度最高，测试用例最多。

**关联文档**：
- GDD-3 §2 出牌条件、§3 克制引擎、§4 花色判定、§5 多张出牌、§6 技能牌效果、§7 万能牌化身、§8 弃牌编排
- architecture.md §5.2、§6.2~6.3 数据流
- control-checklist.md §4 里程碑 M2

**验收标准（Epic 级）**：
- [ ] `play/` 下 4 个模块文件全部实现
- [ ] 单元测试覆盖率 ≥ 90%
- [ ] RESTRAINT_TABLE 全部 attacker×defendant 组合覆盖（GDD-3 §3.4）
- [ ] 技能牌 A/2 效果全部场景覆盖
- [ ] 弃牌 5 步编排全部步骤验证
- [ ] 纯函数零副作用

---

## Story 列表

### EP-04-01：克制关系引擎 — restraint-engine.ts

**故事点**: 5
**描述**: 实现克制关系判定核心引擎——双层架构：三角循环（神仙克妖怪、妖怪克师傅、师傅克神仙）+ 覆盖型（特殊牌大王/小王互克）。RESTRAINT_TABLE 定义全部 attacker×defendant 组合的克制关系。

**接受条件**:
- [ ] `RESTRAINT_TABLE` 常量定义全部 6 类牌的克制矩阵（GDD-3 §3.4）
- [ ] `canBeat(attacker: Card, defendant: Card): boolean` — 判定 attacker 能否压制 defendant
- [ ] 三角循环正确：DIVINE 克 MONSTER、MONSTER 克 MASTER、MASTER 克 DIVINE（GDD-3 §3.1）
- [ ] 覆盖型正确：SPECIAL（大王/小王）互克规则（GDD-3 §3.2）
- [ ] 同类型牌不被克制（靠花色/面值判定，GDD-3 §4）
- [ ] SKILL/WILD 不直接参与克制（技能牌是功能牌，万能牌需化身后才参与）
- [ ] 万能牌化身后按化身类型参与克制（GDD-3 §7）
- [ ] 纯函数，RESTRAINT_TABLE 为常量数据

**依赖**: EP-01-03（shared 常量）、EP-02-03（card-compare）
**关联**: GDD-3 §3（全部小节）、支柱 1（循环克制）
**测试证据**: `tests/unit/game-core/restraint-engine.test.ts` — GDD-3 §3.4 全部 attacker×defendant 克制矩阵

---

### EP-04-02：出牌合法性校验 — validator.ts

**故事点**: 4
**描述**: 实现出牌条件判定纯函数。校验玩家选定的牌是否可以打出，考虑 topCard 规则、克制关系、首手出牌、多张出牌、万能牌化身。

**接受条件**:
- [ ] `validatePlay(playAction: PlayAction, tableState: PlayTableState): PlayValidationResult`（GDD-3 §2.2）
- [ ] 首手出牌（isFirstPlayOfRound = true）：可出任意常规牌，无 topCard 约束（GDD-3 §5）
- [ ] 非首手：需能压制 topCard（canBeat）或为技能牌（A/2 任何时候可出，GDD-3 §6，确认决策 7.3）
- [ ] 多张出牌校验：妖怪牌首手可多张同点数出牌（GDD-3 §5.2）
- [ ] 万能牌出牌需附化身声明（wildTransforms），校验化身合法性（GDD-3 §7）
- [ ] 返回 `PlayValidationResult`：`{ valid: boolean, reason?: PlayRejectReason }`
- [ ] `PlayRejectReason` 枚举覆盖全部拒绝原因（GDD-3 §2.3）
- [ ] 纯函数

**依赖**: EP-04-01（restraint-engine）、EP-02-04（wild-transform）
**关联**: GDD-3 §2、§5、§7、确认决策 7.3
**测试证据**: `tests/unit/game-core/validator.test.ts`

---

### EP-04-03：技能牌效果执行 — skill-effects.ts

**故事点**: 4
**描述**: 实现技能牌 A（跳过）与 2（翻转方向）的效果执行纯函数。技能牌任何时候可出，不参与大小比较，可打断压制链。

**接受条件**:
- [ ] `executeSkillEffect(card: Card): SkillEffectResult`（GDD-3 §6）
- [ ] 技能牌 A → `SKIP_NEXT_PLAYER`（跳过下一位玩家出牌权，GDD-3 §6.2）
- [ ] 技能牌 2 → `REVERSE_DIRECTION`（翻转出牌方向，GDD-3 §6.3）
- [ ] 技能牌不成为 topCard（GDD-3 §2.1 规则）
- [ ] 技能牌加入 tableCards（计分用）
- [ ] 终局阶段技能牌效果（GDD-4 §8.1 终局 A、§8.2 终局 2）
- [ ] 首手打 2 特殊处理（GDD-4 §8.5：首牌打 2 需翻转方向）
- [ ] 万能牌化身为技能牌时触发对应效果（GDD-1 §6.4）
- [ ] 纯函数，返回效果信号（不直接修改状态）

**依赖**: EP-01-03
**关联**: GDD-3 §6（全部）、GDD-4 §8.1~8.2、§8.5、确认决策 7.3
**测试证据**: `tests/unit/game-core/skill-effects.test.ts` — A 跳过、2 翻转、终局 A/2（GDD-3 §6、GDD-4 §8.1-8.2）

---

### EP-04-04：出牌结果事件构建 — play-result.ts

**故事点**: 2
**描述**: 实现出牌成功后的结果事件构建纯函数。出牌成功后更新 PlayTableState，构建 PlayResultEvent 供状态同步层广播。

**接受条件**:
- [ ] `applyPlay(tableState: PlayTableState, playAction: PlayAction): PlayTableState` — 更新 tableCards/topCard/playedThisRound
- [ ] 常规牌打出 → 成为新 topCard（GDD-3 §2.1）
- [ ] 技能牌打出 → topCard 不变（GDD-3 §2.1）
- [ ] 万能牌化身为常规牌 → 化身牌成为 topCard
- [ ] `buildPlayResultEvent(playAction, skillEffect, newTableState): PlayResultEvent`
- [ ] isFirstPlayOfRound 打出后设为 false
- [ ] 纯函数，返回新 tableState（不修改原对象）

**依赖**: EP-04-01、EP-04-02、EP-04-03
**关联**: GDD-3 §2.1
**测试证据**: `tests/unit/game-core/play-result.test.ts`

---

### EP-04-05：弃牌 5 步编排 — pass-orchestrator.ts

**故事点**: 3
**描述**: 实现弃牌时的 5 步编排信号纯函数。弃牌触发：计分→清场→全场摸牌→新回合→方向延续。生成 PassChainEvent 信号供回合流程系统（GDD-4）执行。

**接受条件**:
- [ ] `orchestratePass(passAction, tableState, scoreBoard, drawPile, playerCount): PassChainEvent`（GDD-3 §8.4）
- [ ] 步骤 1 SCORING：penaltyScore += tableCards.length（调用 EP-03-01）
- [ ] 步骤 2 CLEAR_TABLE：tableCards = [], topCard = null
- [ ] 步骤 3 DRAW_ALL：各活跃玩家摸 1 张（底牌不足则跳过）
- [ ] 步骤 4 NEW_ROUND：弃牌者为起始玩家，isFirstPlayOfRound = true
- [ ] 步骤 5 DIRECTION_CONTINUE：方向不变
- [ ] PassChainEvent 含全部 5 步的信号数据
- [ ] 底牌不足时 DRAW_ALL 跳过（GDD-1 §8.2）
- [ ] 纯函数

**依赖**: EP-04-01~04、EP-03-01（penalty）、EP-02-02（drawFromPile）
**关联**: GDD-3 §8.4（全部 5 步）
**测试证据**: `tests/unit/game-core/pass-orchestrator.test.ts` — GDD-3 §8.4 全部 5 步

---

### EP-04-06：可出牌列表 — playable-cards.ts

**故事点**: 1
**描述**: 实现可出牌列表计算纯函数。给定玩家手牌与当前桌面状态，返回当前可出的牌 ID 列表。供服务端 TURN_NOTIFICATION 附带、客户端高亮（GDD-6 §4.2）。

**接受条件**:
- [ ] `getPlayableCards(hand: Card[], tableState: PlayTableState): string[]`（GDD-6 §4.2）
- [ ] 首手出牌（isFirstPlayOfRound）：全部常规牌 + 技能牌可出
- [ ] 非首手：可压制 topCard 的牌 + 技能牌 A/2（任何时候可出）
- [ ] 万能牌始终可出（需附化身声明）
- [ ] 返回 cardId 列表
- [ ] 纯函数

**依赖**: EP-04-01、EP-04-02
**关联**: GDD-6 §4.2（高亮逻辑）、GDD-3 §2~7
**测试证据**: `tests/unit/game-core/playable-cards.test.ts` — GDD-6 §4.2 可出牌列表

---

### EP-04-07：服务端出牌校验集成 — server/play-handler

**故事点**: 1
**描述**: 在 `packages/server/src/game/play/` 创建服务端出牌处理层，编排防作弊校验 → game-core 纯函数执行 → 结果广播的完整链路。

**接受条件**:
- [ ] `handlePlayAction(seat, action)` 编排：校验→执行→构建事件
- [ ] 调用 game-core validatePlay + executeSkillEffect + applyPlay
- [ ] 出牌成功后触发 State Sync 层广播
- [ ] 出牌成功后检查脱身（EP-03-02）
- [ ] 出牌成功后触发方向变更（如技能牌 2）

**依赖**: EP-04-01~05
**关联**: GDD-3 §8（交付需求）、architecture.md §4.3 GameSession、§6.1 数据流
**测试证据**: `tests/integration/play-handler.test.ts`

---

### EP-04-08：服务端弃牌校验集成 — server/pass-handler

**故事点**: 1
**描述**: 在 `packages/server/src/game/play/` 创建服务端弃牌处理层，编排弃牌校验 → 5 步执行 → 广播的完整链路。

**接受条件**:
- [ ] `handlePassAction(seat)` 编排：校验→5步执行→构建事件
- [ ] 调用 game-core orchestratePass
- [ ] 执行 PassChainEvent 的 5 步
- [ ] 各步触发对应 State Sync 广播
- [ ] 弃牌后触发全场摸牌的私有同步

**依赖**: EP-04-05
**关联**: GDD-3 §8.4、architecture.md §6.3 数据流
**测试证据**: `tests/integration/pass-handler.test.ts`

---

> **Epic 完成标志**：game-core/play 全部纯函数 + 测试通过，覆盖率 ≥ 90%。control-checklist M2 出牌相关全部项通过（restraint-engine、skill-effects、wild-transform、pass-orchestrator 测试清单）。
