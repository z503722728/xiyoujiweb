# Sprint 1 计划 — 项目脚手架 + 类型同源

> 文档编号：PROD-SPRINT-001
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 阶段：Phase 4 · 预制作 · Sprint 1
> 里程碑: M1 — Monorepo 骨架 + 类型同源验证
> 时长: 1 周

---

## 1. 冲刺目标

**完成 EP-01（项目脚手架）全部 6 个 Story，达成里程碑 M1**——建立 pnpm monorepo 骨架，配置 TypeScript 严格模式 + ESLint/Prettier + Vite/Vitest/Playwright 工具链，实现 shared 包 GDD-1~6 全部类型定义，验证类型同源可行。

**完成标志**：
- `pnpm install` 成功
- `pnpm typecheck` 4 包 0 error
- `pnpm lint` 0 error 0 warning
- `pnpm dev` 同时启动 client（:5173）+ server（:3000）
- `pnpm test` 示例测试通过
- shared 包导出 GDD-1~6 全部类型
- control-checklist M1 全部勾选项通过

---

## 2. 包含的 Story 列表

| Story ID | 标题 | 故事点 | 依赖 | 负责域 |
|----------|------|--------|------|--------|
| EP-01-01 | 初始化 pnpm monorepo 骨架 | 2 | 无 | DevOps/全栈 |
| EP-01-02 | 配置 ESLint + Prettier 代码规范 | 2 | EP-01-01 | DevOps |
| EP-01-03 | shared 包 — GDD-1~6 全部 TS 类型定义 | 5 | EP-01-01 | 全栈 |
| EP-01-04 | game-core 包脚手架 + 示例纯函数 | 2 | EP-01-03 | 后端 |
| EP-01-05 | client 包脚手架（Vite + React 18 + Zustand） | 1 | EP-01-03 | 前端 |
| EP-01-06 | server 包脚手架（Node.js + ws + tsx） | 1 | EP-01-03 | 后端 |

**合计：6 个 Story，13 故事点**

---

## 3. 依赖与执行顺序

```
EP-01-01（monorepo 骨架）
    │
    ├──→ EP-01-02（ESLint + Prettier）
    │
    └──→ EP-01-03（shared 类型定义）  ← 关键路径，故事点最大
              │
              ├──→ EP-01-04（game-core 脚手架）
              ├──→ EP-01-05（client 脚手架）
              └──→ EP-01-06（server 脚手架）
```

### 3.1 并行执行机会

- EP-01-02 与 EP-01-03 可并行（ESLint 配置不依赖类型定义）
- EP-01-04 / EP-01-05 / EP-01-06 可并行（三者均仅依赖 EP-01-03 的 shared 包）

### 3.2 建议执行序列

```
Day 1: EP-01-01（monorepo 骨架）→ EP-01-02（ESLint）并行启动
Day 2-3: EP-01-03（shared 类型定义，最大 Story，需对照 GDD 逐项核对）
Day 4: EP-01-04 + EP-01-05 + EP-01-06 并行
Day 5: 集成验证 + M1 质量门检查
```

---

## 4. 详细 Story 验收标准

### EP-01-01：初始化 pnpm monorepo 骨架

**交付物**：
- `pnpm-workspace.yaml`（声明 packages/* workspace）
- 根 `package.json`（含 dev/build/test/lint/typecheck 脚本）
- `tsconfig.base.json`（strict: true、target ES2022、moduleResolution bundler）
- `packages/{shared,game-core,client,server}` 目录 + 各自 `package.json`
- `.gitignore`、`.editorconfig`、`.nvmrc`（Node 20）

**验收**：
- [ ] `pnpm install` 无错误
- [ ] `pnpm-workspace.yaml` 正确声明 workspace
- [ ] 4 个包目录与 package.json 存在
- [ ] tsconfig.base.json 含 strict: true

### EP-01-02：配置 ESLint + Prettier 代码规范

**交付物**：
- `eslint.config.js`（flat config，TS + React 规则，禁止 any）
- `.prettierrc`（单引号、无分号、100 字符宽）
- 各包可继承根配置

**验收**：
- [ ] `pnpm lint` 对空项目 0 error
- [ ] `pnpm format` 可格式化全部文件
- [ ] 禁止 any 规则为 error 级别

### EP-01-03：shared 包 — GDD-1~6 全部 TS 类型定义

**交付物**：
- `packages/shared/src/enums/`：CardType、CardFace、Suit、GamePhase、MessageType、PlayDirection 等
- `packages/shared/src/types/`：Card、TransformedCard、WildTransform、PlayerScoreState、ScoreBoard、PlayTableState、PlayAction、PlayResultEvent、PassChainEvent、PlayRejectReason、TurnFlowState、Room、RoomPlayer、PublicGameState、PrivateGameState、GameStateSnapshot、WebSocketMessage、TutorialState
- `packages/shared/src/constants/`：RESTRAINT_TABLE、FACE_TO_TYPE、FACE_TO_SORT_RANK、FACE_TO_DISPLAY、SUIT_RANK
- `packages/shared/src/protocol/`：20 种 MessageType payload 类型
- `packages/shared/src/index.ts`：统一导出
- `tests/unit/shared/type-validation.test.ts`：关键类型实例化验证

**验收**：
- [ ] `pnpm --filter shared build` 成功（tsup）
- [ ] `pnpm --filter shared typecheck` 0 error
- [ ] 类型与 GDD-1~6 逐项核对（代码审查）
- [ ] 测试文件通过

### EP-01-04：game-core 包脚手架 + 示例纯函数

**交付物**：
- `packages/game-core/src/card-deck/deck-builder.ts`：calculateDeckCount(playerCount)
- `packages/game-core/src/{scoring,play,turn-flow}/`：占位目录
- `packages/game-core/src/index.ts`：导出
- `tests/unit/game-core/deck-builder.test.ts`：示例测试

**验收**：
- [ ] `pnpm --filter game-core build` 成功
- [ ] `pnpm test:unit` 示例测试通过
- [ ] game-core 零 IO 依赖
- [ ] calculateDeckCount(4) = 1、calculateDeckCount(8) = 2、calculateDeckCount(12) = 3

### EP-01-05：client 包脚手架

**交付物**：
- `packages/client/vite.config.ts`（React 插件、代理 /ws → :3000、端口 5173）
- `packages/client/src/App.tsx`：基础组件，引用 shared 类型
- `packages/client/src/stores/`：目录占位
- Zustand 安装

**验收**：
- [ ] `pnpm --filter client dev` 启动 Vite HMR（:5173）
- [ ] `pnpm --filter client build` 成功
- [ ] `pnpm --filter client typecheck` 0 error
- [ ] App.tsx 可 import shared 类型

### EP-01-06：server 包脚手架

**交付物**：
- `packages/server/src/index.ts`：ws WebSocketServer 监听 :3000，echo 回显
- `packages/server/package.json`：tsx watch + tsup build 脚本
- `packages/server/tsup.config.ts`：生产构建配置

**验收**：
- [ ] `pnpm --filter server dev` 启动（:3000）
- [ ] `pnpm --filter server build` 成功
- [ ] `pnpm --filter server typecheck` 0 error
- [ ] client（:5173）可通过 Vite 代理连接 server（:3000）WebSocket echo

---

## 5. M1 质量门检查（冲刺结束时执行）

| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `pnpm typecheck` | 4 包 0 error |
| Lint | `pnpm lint` | 0 error, 0 warning |
| 单元测试 | `pnpm test:unit` | 示例测试通过 |
| 构建验证 | `pnpm --filter shared build` | 成功 |
| 开发环境 | `pnpm dev` | client(:5173) + server(:3000) 同时启动 |
| 类型同源 | 代码审查 | client + server 均可 import shared 类型 |
| 示例纯函数 | 代码审查 | game-core calculateDeckCount + 测试通过 |

### M1 控制清单勾选项（对照 control-checklist §4 M1）

- [ ] `packages/shared` 导出 GDD-1~6 全部 TS 类型，`tsc --noEmit` 通过
- [ ] `packages/game-core` 引用 shared 类型，`tsc --noEmit` 通过
- [ ] `packages/client` 与 `packages/server` 均能 import shared 类型
- [ ] 一个示例纯函数（calculateDeckCount）+ 单元测试通过

---

## 6. 冲刺风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| shared 类型定义量大（GDD-1~6 数十类型），耗时超预期 | 中 | 延迟 Day 4 并行 | EP-01-03 故事点设 5（最大），预留 Day 2-3 两天 |
| ws 8.x API 与训练数据有差异（知识缺口） | 低 | server 脚手架 echo 功能受阻 | 查阅 ws 8.18 官方文档确认 API |
| pnpm workspace 跨包类型引用配置问题 | 中 | client/server 无法 import shared | 确认 tsconfig paths + workspace 协议配置 |
| TypeScript strict 模式导致类型定义报错多 | 中 | typecheck 不通过 | 严格按 GDD 接口定义，不省略可选字段 |

---

## 7. 冲刺产出物清单

| 文件/目录 | 说明 |
|-----------|------|
| `pnpm-workspace.yaml` | monorepo workspace 配置 |
| `package.json`（根） | workspace 脚本 |
| `tsconfig.base.json` | 基础 TS 配置 |
| `eslint.config.js` | ESLint flat config |
| `.prettierrc` | Prettier 配置 |
| `packages/shared/src/**` | GDD-1~6 全部类型定义 |
| `packages/game-core/src/card-deck/deck-builder.ts` | 示例纯函数 |
| `packages/client/` | Vite + React 脚手架 |
| `packages/server/` | Node.js + ws 脚手架 |
| `tests/unit/shared/type-validation.test.ts` | 类型验证测试 |
| `tests/unit/game-core/deck-builder.test.ts` | 示例纯函数测试 |

---

## 8. 下一冲刺预告（Sprint 2）

Sprint 1 完成后，Sprint 2 将进入 **M2 — game-core 核心规则 + 单元测试**，开始实现 EP-02（牌堆系统）和 EP-03（计分系统）的纯函数 + VDD 测试。

```
Sprint 2 规划（预告）:
  EP-02-01 牌堆生成（deck-builder）
  EP-02-02 发牌（dealer）
  EP-02-03 牌排序比较（card-compare）
  EP-02-04 万能牌化身（wild-transform）
  EP-03-01 弃牌惩罚（penalty）
  EP-03-02 脱身追踪（escape）
  EP-03-03 终局判定（endgame）
  EP-03-04 最终排名（ranking）
```

---

> **Sprint 1 结束标志**：control-checklist M1 全部验收标准通过，monorepo 骨架就绪，类型同源验证成功，可进入 Sprint 2 的 game-core 核心规则实现。
