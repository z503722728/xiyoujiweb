# EP-01：项目脚手架

> Epic ID: EP-01
> 优先级: P0（最高）
> 架构层: 基础层
> 里程碑: M1 — Monorepo 骨架 + 类型同源验证
> Story 数: 6
> 预估故事点: 13

---

## Epic 描述

搭建 pnpm monorepo 项目骨架，包含 4 个包（shared / game-core / client / server）的基础配置、TypeScript 严格模式、ESLint/Prettier 规范、Vite/Vitest/Playwright 工具链。建立 GDD-1~6 全部 TypeScript 类型定义的共享包，验证类型同源可行。

**关联文档**：
- architecture.md §2.1 Monorepo 结构、§5 共享层架构
- control-checklist.md §1 技术栈版本锁定、§2 代码规范与目录结构、§3 开发环境搭建
- ADR-001（React + TS + Vite）、ADR-002（Node.js + ws）

**验收标准（Epic 级）**：
- [ ] `pnpm install` 成功安装全部 monorepo 依赖
- [ ] `pnpm typecheck` 4 个包 0 error
- [ ] `pnpm lint` 0 error 0 warning
- [ ] `pnpm dev` 同时启动 client（:5173）与 server（:3000）
- [ ] `pnpm test` 运行示例测试通过
- [ ] shared 包导出 GDD-1~6 全部 TS 类型
- [ ] 对应 control-checklist M1 全部勾选项通过

---

## Story 列表

### EP-01-01：初始化 pnpm monorepo 骨架

**故事点**: 2
**描述**: 创建 monorepo 根目录结构，配置 pnpm-workspace.yaml、根 package.json、tsconfig.base.json，建立 packages/ 下 4 个包目录及各自的 package.json。

**接受条件**:
- [ ] `pnpm-workspace.yaml` 声明 `packages/*` workspace
- [ ] 根 `package.json` 含 workspace 脚本（dev/build/test/lint/typecheck）
- [ ] `tsconfig.base.json` 含 `strict: true`、`target: ES2022`、`moduleResolution: bundler`
- [ ] `packages/{shared,game-core,client,server}` 目录及 `package.json` 存在
- [ ] `.gitignore`、`.editorconfig`、`.nvmrc`（Node 20）存在
- [ ] `pnpm install` 无错误

**依赖**: 无（首个 Story）
**关联**: control-checklist §2.1、§3.2
**ADR**: ADR-001、ADR-002

---

### EP-01-02：配置 ESLint + Prettier 代码规范

**故事点**: 2
**描述**: 在 monorepo 根配置 ESLint 9.x（flat config）与 Prettier 3.x，含 TypeScript 规则、React 规则、import 排序、禁止 `any` 规则。

**接受条件**:
- [ ] `eslint.config.js`（flat config 格式）配置完成
- [ ] 规则：禁止 `any`（error）、未使用变量（error）、import 排序（warning）
- [ ] `.prettierrc` 配置（单引号、无分号、100 字符宽）
- [ ] `pnpm lint` 对空项目 0 error
- [ ] `pnpm format` 可格式化全部文件
- [ ] 各包可继承根配置

**依赖**: EP-01-01
**关联**: control-checklist §2.2

---

### EP-01-03：shared 包 — GDD-1~6 全部 TypeScript 类型定义

**故事点**: 5
**描述**: 在 `packages/shared/src/` 下实现 GDD-1~6 定义的全部 TypeScript 枚举、接口、数据表。这是客户端与服务端共享的唯一类型真相来源。

**接受条件**:
- [ ] `enums/` 目录：`CardType`、`CardFace`、`Suit`、`GamePhase`、`MessageType`、`PlayDirection` 等全部枚举（GDD-1 §2、GDD-4 §2、GDD-5 §5）
- [ ] `types/` 目录：`Card`、`TransformedCard`、`WildTransform`（GDD-1）；`PlayerScoreState`、`ScoreBoard`（GDD-2）；`PlayTableState`、`PlayAction`、`PlayResultEvent`、`PassChainEvent`、`PlayRejectReason`（GDD-3）；`TurnFlowState`、`TransitionTrigger`（GDD-4）；`Room`、`RoomPlayer`、`PublicGameState`、`PrivateGameState`、`GameStateSnapshot`、`WebSocketMessage`（GDD-5）；`TutorialState`（GDD-6）
- [ ] `constants/` 目录：`RESTRAINT_TABLE`、`FACE_TO_TYPE`、`FACE_TO_SORT_RANK`、`FACE_TO_DISPLAY`、`SUIT_RANK`（GDD-1 §2、GDD-3 §3.4）
- [ ] `protocol/` 目录：20 种 MessageType 的 payload 类型（GDD-5 §5）
- [ ] `index.ts` 统一导出
- [ ] `pnpm --filter shared build` 成功（tsup 构建）
- [ ] `pnpm --filter shared typecheck` 0 error
- [ ] 类型与 GDD 文档逐项核对（代码审查）

**依赖**: EP-01-01
**关联**: GDD-1 §2、GDD-2 §2、GDD-3 §2~3、GDD-4 §2、GDD-5 §2~5、GDD-6 §6
**ADR**: ADR-001（类型同源）、ADR-002
**测试证据**: `tests/unit/shared/type-validation.test.ts` — 验证关键类型可正确实例化

---

### EP-01-04：game-core 包脚手架 + 示例纯函数

**故事点**: 2
**描述**: 搭建 `packages/game-core` 包目录结构（card-deck/scoring/play/turn-flow 子目录占位），实现一个示例纯函数 `calculateDeckCount(playerCount)` + 单元测试，验证 game-core 可独立测试。

**接受条件**:
- [ ] `packages/game-core/src/` 下 4 个子目录占位（card-deck/scoring/play/turn-flow）
- [ ] `card-deck/deck-builder.ts` 实现 `calculateDeckCount(playerCount: number): number`（副数 = ⌈N/4⌉，GDD-1 §3）
- [ ] `index.ts` 导出
- [ ] `pnpm --filter game-core build` 成功
- [ ] Vitest 配置就绪，`pnpm test:unit` 运行示例测试通过
- [ ] game-core 零 IO 依赖（无 fetch/WebSocket/import node 模块）
- [ ] 代码审查确认纯函数无副作用

**依赖**: EP-01-03（依赖 shared 类型）
**关联**: GDD-1 §3（副数公式）
**测试证据**: `tests/unit/game-core/deck-builder.test.ts`

---

### EP-01-05：client 包脚手架（Vite + React 18 + Zustand）

**故事点**: 1
**描述**: 搭建 `packages/client` 的 Vite + React 18 + TypeScript 脚手架，含 Zustand 安装、基础 App 组件、Vite 开发服务器配置（代理 /ws → :3000）。

**接受条件**:
- [ ] `vite.config.ts` 配置 React 插件、代理、端口 5173
- [ ] `src/App.tsx` 基础组件，引用 shared 包类型
- [ ] Zustand 安装，`stores/` 目录占位
- [ ] `pnpm --filter client dev` 启动 Vite HMR（:5173）
- [ ] `pnpm --filter client build` 成功
- [ ] `pnpm --filter client typecheck` 0 error

**依赖**: EP-01-03（依赖 shared 类型）
**关联**: architecture.md §3 前端架构
**ADR**: ADR-001、ADR-004

---

### EP-01-06：server 包脚手架（Node.js + ws + tsx）

**故事点**: 1
**描述**: 搭建 `packages/server` 的 Node.js + ws + TypeScript 脚手架，含 tsx 热重载配置、基础 WebSocket 服务器（echo 回显）、tsup 生产构建配置。

**接受条件**:
- [ ] `src/index.ts` 创建 ws WebSocketServer，监听 :3000
- [ ] echo 回显功能：客户端连接后发消息原样返回
- [ ] `tsx watch` 热重载配置（package.json scripts）
- [ ] `tsup.config.ts` 生产构建配置
- [ ] `pnpm --filter server dev` 启动（:3000）
- [ ] `pnpm --filter server build` 成功
- [ ] `pnpm --filter server typecheck` 0 error
- [ ] client（:5173）可通过 Vite 代理连接 server（:3000）WebSocket

**依赖**: EP-01-03
**关联**: architecture.md §4 后端架构
**ADR**: ADR-002

---

> **Epic 完成标志**：control-checklist M1 全部验收标准通过。产出可被 Sprint 2 的 game-core 核心规则实现直接引用。
