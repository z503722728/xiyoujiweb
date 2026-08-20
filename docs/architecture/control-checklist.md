# 架构实施控制清单 — 西游记在线联机扑克桌游

> 文档编号：ARCH-CTRL-001
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 适用阶段：Phase 4（预制作）→ Phase 5（制作）
> 性质：供后续阶段程序员立即可执行的一页规则

---

## 1. 技术栈版本锁定

以下版本为 Phase 4~5 的**强制锁定版本**，未经 team-lead + engineering-lead 双签批准不得变更。

### 1.1 前端

| 技术 | 锁定版本 | 说明 |
|------|----------|------|
| React | 18.3.x | 不使用 19.x 并发特性（待成熟） |
| React DOM | 18.3.x | — |
| TypeScript | 5.4.x | 严格模式 strict: true |
| Vite | 5.2.x | — |
| @vitejs/plugin-react | 4.2.x | — |
| Zustand | 4.5.x | — |
| Canvas 2D API | 浏览器原生 | 无第三方渲染框架 |

### 1.2 后端

| 技术 | 锁定版本 | 说明 |
|------|----------|------|
| Node.js | 20.x LTS | 生产环境使用 LTS |
| ws | 8.18.x | 原生 WebSocket |
| TypeScript | 5.4.x | 与前端一致 |
| tsx | 4.x | 开发热重载 |
| tsup | 8.x | 生产构建 |

### 1.3 工具链

| 技术 | 锁定版本 | 说明 |
|------|----------|------|
| pnpm | 9.x | monorepo workspace |
| Vitest | 1.x | 单元测试 |
| Playwright | 1.x | E2E 测试 |
| ESLint | 9.x | 代码规范 |
| Prettier | 3.x | 代码格式化 |
| Zod | 3.x | 运行时输入校验 |
| Docker | 24+ | 容器化 |
| Nginx | 1.24+ | 反向代理 |

---

## 2. 代码规范与目录结构

### 2.1 目录结构（强制）

```
xiyou-poker/
├── packages/
│   ├── shared/              # 共享类型与协议（client+server 引用）
│   │   └── src/
│   │       ├── types/       # GDD 全部 TS 接口
│   │       ├── protocol/    # 20 种 MessageType
│   │       ├── constants/   # RESTRAINT_TABLE 等数据表
│   │       └── enums/       # CardType/CardFace/Suit/GamePhase
│   ├── game-core/           # 纯函数游戏逻辑（零 IO，可独立测试）
│   │   └── src/
│   │       ├── card-deck/   # GDD-1
│   │       ├── scoring/     # GDD-2
│   │       ├── play/        # GDD-3
│   │       └── turn-flow/   # GDD-4
│   ├── client/              # 前端
│   │   └── src/
│   │       ├── components/  # React UI 组件
│   │       ├── canvas/      # Canvas 渲染引擎
│   │       ├── stores/      # Zustand stores
│   │       ├── network/     # WebSocket 客户端
│   │       ├── hooks/       # React hooks
│   │       └── assets/      # 字体/图片/音频
│   └── server/              # 后端
│       └── src/
│           ├── network/     # WebSocket 服务端
│           ├── rooms/       # 房间管理
│           ├── game/        # GameSession（聚合 GDD-1~4）
│           ├── sync/        # 状态同步引擎
│           └── anti-cheat/  # 防作弊校验
├── tests/
│   ├── unit/                # game-core 单元测试
│   ├── integration/         # 集成测试
│   ├── e2e/                 # Playwright E2E
│   └── evidence/            # 测试证据
├── docs/architecture/       # 本文档所在
├── design/                  # GDD 等设计文档
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```

### 2.2 编码规范

| 规则 | 要求 |
|------|------|
| TypeScript strict 模式 | 全部包开启 `strict: true`，禁止 `any`（确需时用 `unknown` + 类型守卫） |
| 命名 | 接口 PascalCase；函数 camelCase；常量 UPPER_SNAKE；枚举 PascalCase |
| 文件命名 | kebab-case（如 `restraint-engine.ts`） |
| 游戏逻辑纯函数 | `game-core` 全部为纯函数，禁止 IO（无 fetch/WebSocket/console 副作用） |
| 服务端权威 | `client` 的 `gameStore` 只读，仅 `network` 层可写入；禁止在客户端判定游戏规则 |
| 状态同步 | 状态变更必须经 `server/sync` 广播，Game Logic 层不直接发消息 |
| TODO 格式 | `// TODO[GDD-3§8.4]: 描述` —— 标注对应 GDD 章节，可追溯 |
| 注释 | 公共 API 必须 JSDoc 注释；复杂逻辑注释「为什么」而非「做什么」 |

### 2.3 路径作用域编码标准

| 路径 | 编码标准 |
|------|----------|
| `game-core/` | 纯函数、零副作用、可独立测试、无 IO 依赖 |
| `server/game/` | 服务端权威执行、调用 game-core、通过 sync 层广播、防作弊校验前置 |
| `server/sync/` | 分区同步（公共广播+私有定向）、序列号有序、增量优先 |
| `server/anti-cheat/` | 5 道校验全过才放行、校验失败记日志+拒绝 |
| `client/stores/gameStore` | 只读镜像、仅 network 层写入、选择器订阅 |
| `client/canvas/` | 从 store 读取状态、不持有游戏状态、脏区域优化 |
| `client/components/` | 不持有游戏状态（从 store 读）、UI 状态归 uiStore |

---

## 3. 开发环境搭建步骤

### 3.1 前置要求

- Node.js 20.x LTS（使用 nvm/fnm 管理版本）
- pnpm 9.x（`npm i -g pnpm`）
- Git
- VS Code（推荐）+ 扩展：ESLint、Prettier、TypeScript

### 3.2 搭建步骤

```bash
# 1. 克隆仓库
git clone <repo-url> xiyou-poker
cd xiyou-poker

# 2. 安装依赖（monorepo）
pnpm install

# 3. 构建共享包（首次必须）
pnpm --filter shared build
pnpm --filter game-core build

# 4. 启动开发环境（前后端并行）
pnpm dev
# → client: http://localhost:5173 (Vite HMR)
# → server: ws://localhost:3000 (tsx watch)

# 5. 运行测试
pnpm test          # 全部测试
pnpm test:unit     # game-core 单元测试（Watch 模式）
pnpm test:e2e      # Playwright E2E

# 6. 代码检查
pnpm lint          # ESLint
pnpm typecheck     # tsc --noEmit 全包类型检查
```

### 3.3 环境变量

```env
# .env.development
CLIENT_PORT=5173
SERVER_PORT=3000
SERVER_HOST=localhost
LOG_LEVEL=debug

# .env.production
SERVER_PORT=3000
SERVER_HOST=0.0.0.0
LOG_LEVEL=info
MAX_ROOMS=100
TURN_TIMEOUT_MS=60000
HEARTBEAT_INTERVAL_MS=30000
DISCONNECT_TIMEOUT_MS=60000
```

---

## 4. 关键技术验证里程碑

以下里程碑按 Phase 4（预制作）时间线排列，每项须验证通过后方可推进。

### 里程碑 M1：Monorepo 骨架 + 类型同源验证（第 1 周）

**目标**：验证 pnpm workspace + shared/game-core 包共享类型可行。

**验收标准**：
- [ ] `packages/shared` 导出 GDD-1~6 全部 TS 类型，`tsc --noEmit` 通过。
- [ ] `packages/game-core` 引用 shared 类型，`tsc --noEmit` 通过。
- [ ] `packages/client` 与 `packages/server` 均能 import shared 类型。
- [ ] 一个示例纯函数（如 `calculateDeckCount`）+ 单元测试通过。

### 里程碑 M2：game-core 核心规则 + 单元测试（第 2-3 周）

**目标**：实现并测试 GDD-1~4 核心纯函数逻辑（VDD）。

**验收标准**（先写测试再实现）：
- [ ] `restraint-engine.test.ts`：GDD-3 §3.4 全部 attacker×defendant 克制矩阵。
- [ ] `skill-effects.test.ts`：A 跳过、2 翻转、终局 A/2（GDD-3 §6、GDD-4 §8.1-8.2）。
- [ ] `wild-transform.test.ts`：化身校验、化身后克制、化身技能牌（GDD-1 §6、GDD-3 §7）。
- [ ] `pass-orchestrator.test.ts`：弃牌 5 步编排（GDD-3 §8.4）。
- [ ] `state-machine.test.ts`：7 状态全部转换（GDD-4 §2）。
- [ ] `ranking.test.ts`：并列排名（7.1 修正后，GDD-2 §5）。
- [ ] `playable-cards.test.ts`：可出牌列表（GDD-6 §4.2）。
- [ ] game-core 覆盖率 ≥ 90%。

### 里程碑 M3：WebSocket 通信骨架 + 房间管理（第 3-4 周）

**目标**：验证 Node.js + ws 双向通信与房间管理。

**验收标准**：
- [ ] 客户端连接/断开/重连，服务端正确感知。
- [ ] 创建房间→生成 6 位邀请码→加入房间→准备→开始游戏流程跑通。
- [ ] 心跳机制（30s/60s）工作正常。
- [ ] 消息序列号递增，客户端可检测跳跃。
- [ ] 4 人房间可创建并进入 IN_GAME 状态。

### 里程碑 M4：原型验证 V1 — React + Canvas 协作（第 4 周）

**目标**：消解架构评审 R3 风险——验证 React/Canvas 协作与手牌 DOM↔Canvas 切换。

**验收标准**（见架构评审 §3 V1）：
- [ ] 最小牌桌原型：1 玩家位 + 手牌区 + 出牌区。
- [ ] 选牌→飞行动画→落地全流程，DOM↔Canvas 切换无闪烁。
- [ ] 动画 60fps（Chrome DevTools Performance 验证）。
- [ ] Zustand 订阅驱动 Canvas 重绘延迟 < 16ms。

### 里程碑 M5：原型验证 V2 — 掉线重连（第 5 周）

**目标**：消解架构评审 R1 风险——验证 ADR-005 掉线重连方案。

**验收标准**（见架构评审 §3 V2）：
- [ ] Playwright 2 实例对局，模拟网络中断 30s 后恢复。
- [ ] 自动重连成功，全量快照恢复后状态一致（手牌/topCard/分数）。
- [ ] 重连成功率 > 95%，恢复时间 < 5s。
- [ ] 60s 超时自动弃牌正确触发。
- [ ] 重连令牌（sessionStorage）身份验证工作正常。

### 里程碑 M6：原型验证 V3 — 12 人性能压测（第 5-6 周）

**目标**：消解架构评审 R2/R3 风险——验证 12 人满桌性能。

**验收标准**（见架构评审 §3 V3）：
- [ ] 12 个模拟客户端连接同一房间，完整对局跑通。
- [ ] Canvas 帧率 ≥ 30fps（Intel UHD 集显，目标 60fps）。
- [ ] 单条 STATE_PUBLIC 广播 ≤ 4KB。
- [ ] 单房间内存 ≤ 2MB。
- [ ] 增量更新消息体积优化验证通过。

### 里程碑 M7：MVP 端到端可玩（第 6-7 周）

**目标**：4 人基础联机可玩（对应概念文档 §4.1 MVP 范围）。

**验收标准**：
- [ ] 4 人创建房间→邀请码加入→准备→开始。
- [ ] 发牌→出牌（含克制判定）→弃牌（5 步编排）→摸牌→脱身→终局→计分排名完整流程。
- [ ] Playwright E2E 4 人完整对局通过。
- [ ] 服务端权威校验生效（伪造出牌请求被拒绝）。

---

## 5. 质量门检查清单

每个里程碑须通过以下质量门方可标记完成：

| 检查项 | 工具 | 标准 |
|--------|------|------|
| 类型检查 | `pnpm typecheck` | 0 error |
| Lint | `pnpm lint` | 0 error，0 warning |
| 单元测试 | `pnpm test:unit` | 全部通过，game-core 覆盖率 ≥ 90% |
| 集成测试 | `pnpm test:integration` | 全部通过 |
| E2E 测试 | `pnpm test:e2e` | 全部通过（适用时） |
| GDD 可追溯 | 代码注释 | 每个 public 函数标注对应 GDD 章节 |
| 防作弊校验 | 代码审查 | 服务端 5 道校验全实现，客户端无规则判定 |
| 服务端权威 | 代码审查 | client/gameStore 只读，仅 network 层写入 |

---

## 6. 关键决策速查（一页纸）

供程序员快速参考的核心规则：

```
┌─────────────────────────────────────────────────────────────┐
│                    架构核心速查                               │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  技术栈：React 18 + TS + Vite | Node.js 20 + ws | Zustand   │
│  渲染：  DOM/CSS（UI 外壳）+ Canvas 2D（牌桌画面）            │
│  架构：  pnpm monorepo（shared / game-core / client / server）│
│                                                             │
│  ── 三条铁律 ──                                              │
│  1. 服务端权威：游戏逻辑全在 server，client 只展示不判定       │
│  2. 类型同源：全部 TS 类型在 shared 包，client+server 共享     │
│  3. 纯逻辑可测：game-core 零 IO，先写测试再实现               │
│                                                             │
│  ── 掉线处理（ADR-005）──                                     │
│  · 掉线不暂停游戏，标记离线，等待重连                          │
│  · 轮到出牌时 60s 超时 → 自动弃牌（FORCE_PASS）               │
│  · 重连发全量快照恢复，重连令牌存 sessionStorage               │
│  · 不做 AI 托管                                               │
│                                                             │
│  ── 状态同步 ──                                              │
│  · 公共状态广播给全员（含脱身玩家）                            │
│  · 手牌私有同步仅发本人                                       │
│  · 消息带序列号，跳跃时请求全量快照                           │
│  · 方向变更消息须先于出牌权消息                               │
│                                                             │
│  ── 防作弊 5 道校验 ──                                       │
│  ① 回合校验 ② 牌归属 ③ 出牌合法 ④ 化身合法 ⑤ 弃牌校验        │
│                                                             │
│  ── 性能预算 ──                                              │
│  · Canvas 60fps（下限 30fps）                                │
│  · 粒子 ≤200（12 人时 ≤150）                                 │
│  · 单条广播 ≤4KB · 单房间内存 ≤2MB                           │
│  · 动作往返延迟 ≤100ms                                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

> 本控制清单为 Phase 4~5 的执行依据。任何偏离须提 ADR 变更申请，经 team-lead + engineering-lead 审批。
