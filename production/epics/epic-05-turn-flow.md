# EP-05：回合流程系统

> Epic ID: EP-05
> 优先级: P0
> 架构层: 核心层（game-core 纯函数）
> GDD: GDD-4 回合流程系统
> 里程碑: M2 — game-core 核心规则 + 单元测试
> Story 数: 6
> 预估故事点: 15

---

## Epic 描述

在 `packages/game-core/src/turn-flow/` 下实现 GDD-4 回合流程系统全部纯函数：7 状态状态机流转、出牌方向管理（顺时针/逆时针切换 + 技能牌 2 翻转）、起始玩家选择、脱身玩家跳过逻辑、终局 2 人阶段流程、弃牌流程编排执行。这是游戏的节奏编排器，协调 GDD-1~3 的执行顺序。

**关联文档**：
- GDD-4 §2 状态机、§3 方向管理、§4 起始玩家、§5 脱身跳过、§6 终局流程
- architecture.md §5.2、§6.3
- control-checklist.md §4 里程碑 M2

**验收标准（Epic 级）**：
- [ ] `turn-flow/` 下 3 个模块文件全部实现
- [ ] 单元测试覆盖率 ≥ 90%
- [ ] GDD-4 §2.2 全部 7 状态转换覆盖
- [ ] 纯函数零副作用

---

## Story 列表

### EP-05-01：回合状态机 — state-machine.ts

**故事点**: 3
**描述**: 实现 7 状态状态机流转纯函数。GamePhase 枚举定义 7 个状态，transitionPhase 函数根据触发条件（TransitionTrigger）执行合法状态转换。

**接受条件**:
- [ ] `GamePhase` 枚举 7 状态：WAITING/DEALING/ROUND_START/PLAYING/PASS_RESOLVING/ENDGAME/GAME_OVER（GDD-4 §2.1）
- [ ] `transitionPhase(current: GamePhase, trigger: TransitionTrigger): GamePhase`（GDD-4 §2.2）
- [ ] 合法转换全部覆盖：
  - WAITING → DEALING（开始游戏）
  - DEALING → ROUND_START（发牌完成）
  - ROUND_START → PLAYING（起始玩家开始出牌）
  - PLAYING → PASS_RESOLVING（玩家弃牌）
  - PASS_RESOLVING → ROUND_START（弃牌处理完成→新回合）
  - PLAYING → ENDGAME（仅剩 2 人）
  - ENDGAME → GAME_OVER（终局结束）
  - GAME_OVER → WAITING（再来一局）
- [ ] 非法转换返回当前状态不变 + 错误标记
- [ ] 纯函数

**依赖**: EP-01-03（shared 类型）
**关联**: GDD-4 §2（全部）
**测试证据**: `tests/unit/game-core/state-machine.test.ts` — GDD-4 §2.2 全部 7 状态转换

---

### EP-05-02：出牌方向管理 — direction.ts

**故事点**: 2
**描述**: 实现出牌方向管理纯函数。方向（顺时针/逆时针）的切换与下一位玩家计算。技能牌 2 触发方向翻转。

**接受条件**:
- [ ] `PlayDirection` 枚举：CLOCKWISE / COUNTER_CLOCKWISE（GDD-4 §3）
- [ ] `getNextPlayer(currentSeat: number, direction: PlayDirection, playerCount: number, escapedSeats: number[]): number`
- [ ] 跳过已脱身玩家（GDD-4 §5）
- [ ] `reverseDirection(direction: PlayDirection): PlayDirection`
- [ ] 技能牌 2 触发 reverseDirection（GDD-3 §6.3、GDD-4 §3.3）
- [ ] 方向变更后下一位玩家 = 反方向查找（GDD-4 §3.4）
- [ ] 纯函数

**依赖**: EP-01-03、EP-03-02（脱身状态）
**关联**: GDD-4 §3（全部）、GDD-3 §6.3
**测试证据**: `tests/unit/game-core/direction.test.ts`

---

### EP-05-03：起始玩家选择 — starter-selection.ts

**故事点**: 2
**描述**: 实现起始玩家选择纯函数。首回合随机选择，后续回合从弃牌者开始。

**接受条件**:
- [ ] `selectFirstStarter(playerCount: number, rng: () => number): number` — 首回合随机（GDD-4 §4.1）
- [ ] `selectRoundStarter(passingSeat: number): number` — 后续回合从弃牌者开始（GDD-4 §4.2）
- [ ] 起始玩家若已脱身，顺方向查找下一位活跃玩家
- [ ] 纯函数（随机通过 rng 参数注入以便测试）

**依赖**: EP-05-02
**关联**: GDD-4 §4
**测试证据**: `tests/unit/game-core/starter-selection.test.ts`

---

### EP-05-04：脱身跳过逻辑 — escape-skip.ts

**故事点**: 2
**描述**: 实现脱身玩家回合跳过纯函数。出牌权传递时自动跳过已脱身玩家。

**接受条件**:
- [ ] `skipEscapedPlayers(seat: number, direction: PlayDirection, playerCount: number, escapedSeats: number[]): number`
- [ ] 跳过所有 isEscaped = true 的玩家座位（GDD-4 §5）
- [ ] 若全部活跃玩家都已出牌（一轮完成），处理新回合触发
- [ ] 终局阶段跳过逻辑正确（仅 2 人时不跳过）
- [ ] 纯函数

**依赖**: EP-05-02、EP-03-02
**关联**: GDD-4 §5
**测试证据**: `tests/unit/game-core/escape-skip.test.ts`

---

### EP-05-05：终局 2 人流程 — endgame-flow.ts

**故事点**: 3
**描述**: 实现终局阶段（仅剩 2 人）的特殊回合流程纯函数。终局触发条件检测、终局阶段出牌规则、终局结算。

**接受条件**:
- [ ] `checkEndgameTrigger(activeCount: number): boolean` — activeCount === 2 触发（GDD-4 §6.1，与 EP-03-03 联动）
- [ ] `resolveEndgameTurn(scoreBoard: ScoreBoard, ...)` — 终局阶段回合处理（GDD-4 §6.2~6.3）
- [ ] 终局阶段技能牌效果（A 跳过 / 2 翻转，GDD-4 §8.1~8.2）
- [ ] 终局结束 → 触发 GAME_OVER 状态（GDD-4 §6.4）
- [ ] 终局结算排名（调用 EP-03-04）
- [ ] 纯函数

**依赖**: EP-05-01、EP-05-02、EP-04-03（skill-effects）、EP-03-03（endgame）、EP-03-04（ranking）
**关联**: GDD-4 §6（全部）、§8.1~8.2
**测试证据**: `tests/unit/game-core/endgame-flow.test.ts` — GDD-2 §4、GDD-4 §6 终局流程

---

### EP-05-06：弃牌流程编排执行 — pass-flow-executor.ts

**故事点**: 3
**描述**: 实现弃牌 5 步编排的执行纯函数。接收出牌系统的 PassChainEvent（EP-04-05），按 5 步顺序执行状态变更，返回每步的结果供服务端广播。

**接受条件**:
- [ ] `executePassChain(event: PassChainEvent, gameState): PassChainResult`（GDD-4 §7）
- [ ] 按 5 步顺序执行：SCORING → CLEAR_TABLE → DRAW_ALL → NEW_ROUND → DIRECTION_CONTINUE
- [ ] 每步返回状态变更 diff（供增量同步）
- [ ] 步骤 3 DRAW_ALL 调用 game-core drawFromPile，返回每位活跃玩家摸到的牌（私有同步用）
- [ ] 步骤 4 NEW_ROUND 设置起始玩家为弃牌者
- [ ] 返回 `PassChainResult`：含全量新状态 + 各步 diff
- [ ] 纯函数

**依赖**: EP-04-05（pass-orchestrator）、EP-05-01~03、EP-03-01
**关联**: GDD-3 §8.4、GDD-4 §7
**测试证据**: `tests/unit/game-core/pass-flow-executor.test.ts`

---

> **Epic 完成标志**：game-core/turn-flow 全部纯函数 + 测试通过，覆盖率 ≥ 90%。control-checklist M2 回合相关全部项通过（state-machine、ranking 测试清单）。
