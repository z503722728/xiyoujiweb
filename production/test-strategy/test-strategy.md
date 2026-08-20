# 测试策略文档 — 西游记在线联机扑克桌游《西游斗牌》

> 文档编号：PROD-TEST-001
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 阶段：Phase 4 · 预制作
> 依据：architecture.md §10 可测试性设计、control-checklist.md §5 质量门

---

## 1. 测试策略总览

### 1.1 核心理念：验证驱动开发（VDD）

本项目的 game-core 包（GDD-1~4 纯函数逻辑）采用 **验证驱动开发**——先写测试，再实现。game-core 零 IO 依赖，每个纯函数可直接针对输入/输出编写测试，不依赖网络或渲染环境。

```
        ┌─────────────┐
        │  E2E 测试    │  ← Playwright：多浏览器实例模拟 4~12 人完整对局
        │  (少而精)    │     覆盖率目标：关键流程 100%
        └──────┬──────┘
               │
       ┌───────┴───────┐
       │  集成测试      │  ← WebSocket 模拟 + 房间 + 游戏逻辑 + 状态同步联调
       │  (中等)        │     覆盖率目标：≥ 70%
       └───────┬───────┘
               │
   ┌───────────┴───────────┐
   │  单元测试（最多）       │  ← game-core 纯函数：克制、计分、状态机、化身
   │  (Vitest，先写测试)     │     覆盖率目标：game-core ≥ 90%
   └────────────────────────┘
```

### 1.2 覆盖率目标

| 包/层 | 工具 | 覆盖率目标 | 说明 |
|-------|------|-----------|------|
| `packages/game-core` | Vitest | ≥ 90% | 纯函数，规则正确性核心，最高标准 |
| `packages/shared` | Vitest | ≥ 80% | 类型验证、常量正确性 |
| `packages/server` | Vitest + 集成 | ≥ 70% | 房间/同步/防作弊逻辑 |
| `packages/client` | Vitest + E2E | ≥ 70% | Store 逻辑单元 + 组件 E2E |
| E2E 关键流程 | Playwright | 100% | 创建→游戏→结算完整流程必须覆盖 |

### 1.3 测试分层职责

| 层级 | 测试什么 | 不测试什么 |
|------|----------|-----------|
| 单元测试 | game-core 纯函数输入/输出、shared 类型验证、Store 逻辑 | 不测网络、不测 DOM 渲染 |
| 集成测试 | 房间+游戏逻辑+状态同步联调、防作弊校验链、掉线重连 | 不测 UI 视觉 |
| E2E 测试 | 4~12 人完整对局、UI 交互流程、可访问性 | 不测内部实现细节 |

---

## 2. 单元测试策略（game-core VDD）

### 2.1 VDD 工作流

```
1. 读 GDD 章节 → 提取规则
2. 写测试用例（含正常路径 + 边缘情况）→ 测试失败（红）
3. 实现纯函数 → 测试通过（绿）
4. 重构 → 测试仍通过
5. 覆盖率检查 ≥ 90%
```

### 2.2 game-core 测试文件清单

| 测试文件 | 覆盖的 GDD 规则 | 关键测试用例 |
|----------|-----------------|-------------|
| `deck-builder.test.ts` | GDD-1 §3 | 4/8/12 人副数、cardId 唯一性、Fisher-Yates 随机性、底牌耗尽（§8.2） |
| `dealer.test.ts` | GDD-1 §4 | 发牌均分、摸牌、底牌不足处理 |
| `card-compare.test.ts` | GDD-1 §5 | 同类型比较、手牌排序、排序权重映射 |
| `wild-transform.test.ts` | GDD-1 §6、GDD-3 §7 | 化身校验、化身后克制、化身技能牌、连续化身、化身后花色参与 |
| `penalty.test.ts` | GDD-2 §3 | 空场惩罚=0、满场惩罚=牌数、多副牌大数 |
| `escape.test.ts` | GDD-2 §6 | 手牌清空触发、已脱身不重复、isActive 转换 |
| `endgame.test.ts` | GDD-2 §4、GDD-4 §6 | 3→2 人触发、终局结算 |
| `ranking.test.ts` | GDD-2 §5 | 并列排名（7.1 修正）、3人并列、不看脱身顺序 |
| `restraint-engine.test.ts` | GDD-3 §3.4 | 全部 attacker×defendant 克制矩阵、三角循环、覆盖型、同类型不克制 |
| `validator.test.ts` | GDD-3 §2、§5、§7 | 首手出牌、非首手压制、多张出牌、万能牌化身校验、PlayRejectReason |
| `skill-effects.test.ts` | GDD-3 §6、GDD-4 §8 | A 跳过、2 翻转、终局 A/2、首牌打 2、化身技能牌 |
| `play-result.test.ts` | GDD-3 §2.1 | topCard 更新规则（常规/技能/化身）、tableCards 追加 |
| `pass-orchestrator.test.ts` | GDD-3 §8.4 | 5 步全部验证：计分→清场→摸牌→新回合→方向 |
| `state-machine.test.ts` | GDD-4 §2.2 | 全部 7 状态转换、非法转换拒绝 |
| `direction.test.ts` | GDD-4 §3 | 顺/逆时针下一位、跳过脱身、翻转 |
| `starter-selection.test.ts` | GDD-4 §4 | 首回合随机、弃牌者开始 |
| `escape-skip.test.ts` | GDD-4 §5 | 跳过脱身玩家、全活跃一轮完成 |
| `endgame-flow.test.ts` | GDD-4 §6 | 终局触发、终局出牌、终局结算 |
| `pass-flow-executor.test.ts` | GDD-4 §7 | 5 步执行、diff 返回 |
| `playable-cards.test.ts` | GDD-6 §4.2 | 首手全部可出、非首手可压制+技能牌、万能牌始终可出 |

---

## 3. 集成测试策略

### 3.1 集成测试范围

| 测试文件 | 覆盖范围 | 关键场景 |
|----------|----------|----------|
| `ws-server.test.ts` | WebSocket 服务端 | 连接/断开/重连、心跳、消息分发、串行化 |
| `room-manager.test.ts` | 房间管理 | 创建→加入→准备→开始、邀请码、4-12人弹性、房主转移 |
| `game-session.test.ts` | GameSession | 发牌→出牌→弃牌→终局完整流程、状态获取 |
| `state-sync.test.ts` | 状态同步 | 公共广播、私有同步、全量快照、增量更新、方向有序 |
| `anti-cheat.test.ts` | 5 道校验 | 5 道全过 + 各道失败拒绝 |
| `disconnect-handler.test.ts` | 掉线处理 | 标记离线、超时弃牌、座位保留 |
| `reconnect.test.ts` | 重连机制 | token 验证、快照恢复、剩余时间恢复 |
| `turn-timer.test.ts` | 出牌超时 | 60s 超时弃牌、重连恢复、频繁掉线缩短 |
| `play-handler.test.ts` | 出牌处理 | 校验→执行→广播链路 |
| `pass-handler.test.ts` | 弃牌处理 | 5 步执行→广播链路 |
| `rematch.test.ts` | 再来一局 | GAME_OVER→WAITING、Session 重建 |

### 3.2 集成测试环境

- 使用内存 WebSocket（不监听真实端口）模拟客户端连接
- Mock 客户端发送 GDD-5 §5 定义的全部 20 种 MessageType
- 验证服务端状态变更与广播消息

---

## 4. E2E 测试策略（Playwright）

### 4.1 E2E 测试范围

| 测试文件 | 场景 | 浏览器实例数 |
|----------|------|-------------|
| `full-game-4p.spec.ts` | 4 人完整对局（M7 验收） | 4 |
| `full-game-12p.spec.ts` | 12 人满桌对局（M6 验收） | 12（模拟） |
| `reconnect-scenario.spec.ts` | 掉线重连（M5 验收，原型 V2） | 2 |
| `screens-s1-s4.spec.ts` | 主菜单/创建/加入/大厅屏幕 | 1 |
| `game-hud.spec.ts` | 牌桌 HUD + 出牌/弃牌交互 | 4 |
| `endgame-spectate.spec.ts` | 结算页 + 观战视角 | 4 |
| `a11y-keyboard.spec.ts` | 键盘导航 + 快捷键 | 1 |
| `a11y-colorblind.spec.ts` | 色盲友好验证 | 1 |
| `a11y-reduced-motion.spec.ts` | 动画减弱模式 | 1 |
| `a11y-screen-reader.spec.ts` | ARIA + 屏幕阅读器 | 1 |
| `a11y-contrast.spec.ts` | 对比度验证 | 1 |
| `tutorial-10-steps.spec.ts` | 新手引导 10 步 | 1 |
| `restraint-hint-card.spec.ts` | 克制提示卡查询 | 1 |
| `table-render.spec.ts` | 牌桌渲染视觉审查 | 1 |

### 4.2 E2E 测试环境

- Playwright 启动真实浏览器（Chromium）
- 同时启动 client（Vite）与 server（tsx）开发服务器
- 多浏览器实例通过 `browser.newContext()` 隔离
- 12 人场景使用模拟客户端（非真实浏览器）+ 1 个真实浏览器验证渲染

### 4.3 axe-core 自动化可访问性扫描

每个 E2E 测试附加 axe-core 扫描：
```typescript
import AxeBuilder from '@axe-core/playwright';
// 每个页面加载后自动扫描 WCAG 2.1 AA violations
const results = await new AxeBuilder({ page }).analyze();
expect(results.violations).toEqual([]);
```

---

## 5. 关键测试用例清单（对照 GDD 边缘情况）

详见 `critical-test-cases.md`，此处为摘要：

| 编号 | GDD 来源 | 边缘情况 | 测试文件 |
|------|----------|----------|----------|
| TC-01 | GDD-1 §8.1 | 多副牌同名牌 cardId 唯一性 | deck-builder.test.ts |
| TC-02 | GDD-1 §8.2 | 底牌耗尽时摸牌返回空 | dealer.test.ts |
| TC-03 | GDD-2 §5 | 并列排名不看脱身顺序（7.1修正） | ranking.test.ts |
| TC-04 | GDD-3 §3.4 | 全部克制矩阵组合 | restraint-engine.test.ts |
| TC-05 | GDD-3 §6.3 | 技能牌 2 翻转方向 + 方向同步 | skill-effects.test.ts |
| TC-06 | GDD-3 §7 | 万能牌化身后被克制 | wild-transform.test.ts |
| TC-07 | GDD-3 §8.4 | 弃牌 5 步编排完整 | pass-orchestrator.test.ts |
| TC-08 | GDD-4 §2.2 | 7 状态全部合法/非法转换 | state-machine.test.ts |
| TC-09 | GDD-4 §6 | 3→2 人终局触发 | endgame-flow.test.ts |
| TC-10 | GDD-5 §3.5 | 消息序列号跳跃检测 | ws-server.test.ts |
| TC-11 | GDD-5 §6 | 5 道防作弊校验各道失败 | anti-cheat.test.ts |
| TC-12 | GDD-5 §8.5 | 60s 超时自动弃牌 | turn-timer.test.ts |
| TC-13 | ADR-005 | 掉线重连全量快照恢复 | reconnect.test.ts |
| TC-14 | GDD-5 §3.4 | 方向变更消息先于出牌权消息 | state-sync.test.ts |

---

## 6. 质量门检查清单

每个 Story 完成时须通过以下质量门（对应 control-checklist §5）：

| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `pnpm typecheck` | 0 error |
| Lint | `pnpm lint` | 0 error, 0 warning |
| 单元测试 | `pnpm test:unit` | 全部通过，game-core 覆盖率 ≥ 90% |
| 集成测试 | `pnpm test:integration` | 全部通过 |
| E2E 测试 | `pnpm test:e2e` | 全部通过（适用时） |
| GDD 可追溯 | 代码注释 | 每个 public 函数标注 GDD 章节 |
| 防作弊校验 | 代码审查 | 服务端 5 道校验全实现，客户端无规则判定 |
| 服务端权威 | 代码审查 | client/gameStore 只读 |

---

## 7. 测试命令配置

根 `package.json` scripts：
```json
{
  "scripts": {
    "test": "pnpm test:unit && pnpm test:integration && pnpm test:e2e",
    "test:unit": "vitest run",
    "test:unit:watch": "vitest",
    "test:integration": "vitest run --config vitest.integration.config.ts",
    "test:e2e": "playwright test",
    "test:coverage": "vitest run --coverage"
  }
}
```

---

## 8. 测试证据存放

```
tests/
├── unit/              # game-core + shared + client/store 单元测试
├── integration/       # server 集成测试
├── e2e/               # Playwright E2E
├── benchmarks/        # 性能压测（V3）
└── evidence/          # 测试证据
    ├── coverage/      # 覆盖率报告（Istanbul/c8）
    └── screenshots/   # E2E 关键场景截图
```

> 每个里程碑完成后，覆盖率报告与 E2E 截图归档至 `tests/evidence/`。
