# 主架构文档 — 西游记在线联机扑克桌游《西游斗牌》

> 文档编号：ARCH-001
> 主笔：程基岩（engineering-lead）
> 阶段：Phase 3 · 技术架构
> 评审强度：Full 完整评审
> 状态：待评审
> 最后更新：2026-08-17
> 依赖文档：game-concept.md、art-bible.md、GDD-1~6 全部系统设计文档

---

## 目录

1. [系统架构总览](#1-系统架构总览)
2. [技术栈选型总览](#2-技术栈选型总览)
3. [前端架构](#3-前端架构)
4. [后端架构](#4-后端架构)
5. [共享层架构](#5-共享层架构)
6. [数据流设计](#6-数据流设计)
7. [部署架构](#7-部署架构)
8. [性能目标与预算](#8-性能目标与预算)
9. [安全架构](#9-安全架构)
10. [可测试性设计](#10-可测试性设计)
11. [GDD 系统映射矩阵](#11-gdd-系统映射矩阵)

---

## 1. 系统架构总览

### 1.1 架构原则

本架构遵循三条核心原则，均直接源自 GDD 设计约束：

| 原则 | 来源 | 架构体现 |
|------|------|----------|
| **服务端权威** | GDD-5 §1.4 | 所有游戏逻辑（GDD-1~4）在服务端执行，客户端仅展示与输入 |
| **分区状态同步** | GDD-5 §3 | 公共状态广播 + 私有状态（手牌）定向同步，脱身玩家数据隔离 |
| **类型同源** | GDD 全系列 TS 接口 | 客户端与服务端共享同一套 TypeScript 类型定义包 |

### 1.2 系统架构总览图

```
┌─────────────────────────────────────────────────────────────────────┐
│                          客户端（浏览器）                              │
│                                                                     │
│  ┌─────────────────┐  ┌──────────────────┐  ┌───────────────────┐  │
│  │  UI Shell 层     │  │  Game Render 层   │  │  Audio 层          │  │
│  │  (React + DOM)   │  │  (Canvas 2D)     │  │  (Web Audio API)  │  │
│  │                  │  │                  │  │                   │  │
│  │  · 主菜单/房间    │  │  · 牌桌渲染       │  │  · 出牌音效        │  │
│  │  · HUD 覆盖层    │  │  · 卡牌绘制       │  │  · 弃牌音效        │  │
│  │  · 模态弹窗       │  │  · 粒子/水墨动效  │  │  · 胜利音效        │  │
│  │  · 克制提示卡     │  │  · 出牌动画       │  │                   │  │
│  └────────┬────────┘  └────────┬─────────┘  └─────────┬─────────┘  │
│           │                    │                      │            │
│           └──────────┬─────────┴──────────────────────┘            │
│                      ↓                                              │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                  State Store 层（Zustand）                      │  │
│  │                                                               │  │
│  │   · gameStore   — 服务端状态的本地镜像（只读）                   │  │
│  │   · uiStore     — 纯客户端 UI 状态（选牌、面板开关）              │  │
│  │   · netStore    — 连接状态、重连进度                             │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              ↓                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │              Network 层（WebSocket Client）                     │  │
│  │                                                               │  │
│  │   · 消息收发（20 种 MessageType）                              │  │
│  │   · 序列号校验 + 乱序重排                                       │  │
│  │   · 心跳（30s）+ 自动重连（指数退避）                            │  │
│  │   · 全量快照请求（状态不一致时）                                  │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              │ WSS                                   │
└──────────────────────────────┼───────────────────────────────────────┘
                               │
                    ┌──────────┴──────────┐
                    │   WebSocket 传输层   │
                    │   (WSS + TLS 1.3)   │
                    └──────────┬──────────┘
                               │
┌──────────────────────────────┼───────────────────────────────────────┐
│                              ↓        服务端（Node.js）                 │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │              Network 层（WebSocket Server · ws）                │  │
│  │                                                               │  │
│  │   · 连接管理 + 心跳检测（60s 超时判定掉线）                       │  │
│  │   · 消息反序列化 + 序列号分配                                    │  │
│  │   · 并发请求串行化（单线程事件循环，GDD-5 §8.1）                  │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              ↓                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │            Room Management 层（房间管理）                        │  │
│  │                                                               │  │
│  │   · 房间生命周期（创建/加入/准备/开始/关闭）                      │  │
│  │   · 6 位邀请码生成（30 字符集）                                  │  │
│  │   · 4-12 人弹性座位分配                                         │  │
│  │   · 房主权限与转移                                               │  │
│  │   · 掉线/重连调度（ADR-005）                                     │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              ↓                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │          Game Logic 层（权威游戏逻辑 · GDD-1~4）                 │  │
│  │                                                               │  │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────┐ ┌───────────┐ │  │
│  │  │ CardDeck    │ │ Scoring     │ │ Play      │ │ TurnFlow  │ │  │
│  │  │ (GDD-1)     │ │ (GDD-2)     │ │ (GDD-3)   │ │ (GDD-4)   │ │  │
│  │  │             │ │             │ │           │ │           │ │  │
│  │  │ · 牌堆生成  │ │ · 弃牌惩罚  │ │ · 出牌校验 │ │ · 状态机  │ │  │
│  │  │ · 发牌      │ │ · 脱身追踪  │ │ · 克制引擎 │ │ · 方向管理│ │  │
│  │  │ · 洗牌      │ │ · 终局判定  │ │ · 技能效果 │ │ · 弃牌编排│ │  │
│  │  │ · 万能牌    │ │ · 排名计算  │ │ · 万能化身 │ │ · 终局流程│ │  │
│  │  └─────────────┘ └─────────────┘ └───────────┘ └───────────┘ │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              ↓                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │          State Sync 层（状态同步引擎）                          │  │
│  │                                                               │  │
│  │   · 公共状态广播（broadcastPublicState）                        │  │
│  │   · 私有状态定向同步（syncPrivateState · 手牌仅发本人）           │  │
│  │   · 全量快照生成（重连用 STATE_SNAPSHOT）                        │  │
│  │   · 增量更新（仅传变更字段）                                    │  │
│  │   · 方向变更有序同步（DIRECTION_CHANGED 序列号保证）              │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
│                              ↓                                       │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │          Anti-Cheat 层（防作弊校验 · GDD-5 §6）                  │  │
│  │                                                               │  │
│  │   · 牌归属校验（validateCardOwnership）                         │  │
│  │   · 回合校验（validateTurn）                                    │  │
│  │   · 出牌合法性校验（validatePlayLegality）                      │  │
│  │   · 万能牌化身校验（validateWildTransform）                     │  │
│  │   · 弃牌校验（validatePass）                                    │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
        │
        ↓
┌───────────────────┐
│  持久化层（可选）    │
│  · 内存（默认）     │  ← Phase 1 无账号系统，房间状态全部在内存
│  · Redis（扩展）    │  ← Phase 2 多实例横向扩展时引入
└───────────────────┘
```

### 1.3 分层职责边界

| 层级 | 职责 | 不做 |
|------|------|------|
| UI Shell 层 | 渲染菜单/HUD/弹窗，捕获用户输入 | 不做任何规则判定 |
| Game Render 层 | Canvas 绘制牌桌/卡牌/动效 | 不持有游戏状态，从 Store 读取 |
| State Store 层 | 镜像服务端状态，管理纯 UI 状态 | 不修改服务端状态，不判定规则 |
| Network 层 | 消息收发、重连、序列号管理 | 不解析游戏逻辑 |
| Room Management 层 | 房间生命周期管理 | 不执行游戏规则判定 |
| Game Logic 层 | 权威执行 GDD-1~4 全部规则 | 不直接发网络消息（通过 State Sync 层） |
| State Sync 层 | 状态分区同步、广播 | 不执行游戏逻辑 |
| Anti-Cheat 层 | 校验请求合法性 | 不执行游戏状态变更 |

---

## 2. 技术栈选型总览

| 维度 | 选型 | 版本 | 理由摘要 | 详见 ADR |
|------|------|------|----------|----------|
| 前端框架 | React | 18.x | 生态成熟、TypeScript 支持完善、团队熟悉度高 | ADR-001 |
| 前端语言 | TypeScript | 5.x | 与 GDD 类型定义同源、类型安全 | — |
| 构建工具 | Vite | 5.x | 极速 HMR、ESM 原生、生产构建优化 | — |
| 状态管理 | Zustand | 4.x | 轻量、无样板代码、适合高频更新游戏状态 | ADR-004 |
| 渲染方案 | DOM/CSS + Canvas 2D | 原生 | UI 用 DOM，牌桌用 Canvas 2D，性能足够且复杂度低 | ADR-003 |
| 后端运行时 | Node.js | 20 LTS | 与前端同语言共享类型、单线程事件循环契合 GDD-5 设计 | ADR-002 |
| WebSocket 库 | ws | 8.x | 底层可控、低开销、不与自定义协议冲突 | ADR-002 |
| 包管理 | pnpm | 9.x | workspace monorepo、硬链接节省磁盘 | — |
| 单元测试 | Vitest | 1.x | 与 Vite 同构、速度快、Watch 模式优秀 | — |
| E2E 测试 | Playwright | 1.x | 跨浏览器、真实环境验证联机场景 | — |
| 代码规范 | ESLint + Prettier | 最新 | 统一代码风格 | — |
| 容器化 | Docker | — | 环境一致性、部署简化 | — |
| 反向代理 | Nginx | — | 静态资源托管 + WSS 反向代理 + 负载均衡 | — |

### 2.1 Monorepo 结构

采用 pnpm workspaces 管理 monorepo，确保客户端与服务端共享类型定义：

```
xiyou-poker/
├── packages/
│   ├── shared/              # 共享层：类型定义、消息协议、常量
│   │   ├── src/
│   │   │   ├── types/       # GDD 全部 TS 接口（Card, ScoreBoard, Room...）
│   │   │   ├── protocol/    # 20 种 MessageType + 消息序列化
│   │   │   ├── constants/   # RESTRAINT_TABLE, FACE_TO_TYPE 等数据表
│   │   │   └── enums/       # CardType, CardFace, Suit, GamePhase...
│   │   └── package.json
│   ├── client/              # 前端
│   │   ├── src/
│   │   │   ├── components/  # React 组件（UI Shell）
│   │   │   ├── canvas/      # Canvas 渲染引擎（Game Render）
│   │   │   ├── stores/      # Zustand stores
│   │   │   ├── network/     # WebSocket 客户端
│   │   │   ├── hooks/       # React hooks
│   │   │   └── assets/      # 静态资源（字体、图片、音频）
│   │   └── package.json
│   ├── server/              # 后端
│   │   ├── src/
│   │   │   ├── network/     # WebSocket 服务端
│   │   │   ├── rooms/       # 房间管理
│   │   │   ├── game/        # 游戏逻辑（GDD-1~4 实现）
│   │   │   │   ├── card-deck/   # GDD-1
│   │   │   │   ├── scoring/     # GDD-2
│   │   │   │   ├── play/        # GDD-3
│   │   │   │   └── turn-flow/   # GDD-4
│   │   │   ├── sync/       # 状态同步引擎
│   │   │   ├── anti-cheat/  # 防作弊校验
│   │   │   └── config/      # 服务器配置
│   │   └── package.json
│   └── game-core/           # 纯逻辑核心（无 IO 依赖，可独立测试）
│       ├── src/             # GDD-1~4 的纯函数实现
│       └── package.json     # client 与 server 均可引用
├── tests/                   # 跨包集成测试 + E2E 测试
├── docs/                    # 架构文档
├── design/                  # 设计文档（GDD 等）
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.base.json
```

> **关键设计**：`game-core` 包含 GDD-1~4 的纯函数游戏逻辑（牌堆生成、克制判定、计分、状态机），不依赖任何 IO（无 WebSocket、无 React）。这使其可被 `server`（权威执行）和 `tests`（单元测试）同时引用，且验证驱动开发（VDD）可直接针对纯函数编写测试。

---

## 3. 前端架构

### 3.1 组件分层

前端采用 **双轨渲染** 架构：DOM/CSS 负责 UI 外壳，Canvas 2D 负责牌桌游戏画面。

```
┌─────────────────────────────────────────────────────────┐
│                    App Root (React)                      │
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │              Screen Router                        │    │
│  │  (主菜单 / 创建房间 / 加入房间 / 房间大厅 /        │    │
│  │   牌桌 / 结算 / 观战)                              │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │                                 │
│  ┌────────────────────┴────────────────────────────┐    │
│  │           UI Shell Components (DOM/CSS)           │    │
│  │                                                   │    │
│  │  · MainMenu / CreateRoom / JoinRoom              │    │
│  │  · RoomLobby（玩家列表、邀请码、准备按钮）          │    │
│  │  · GameHUD（顶栏：回合/方向/底牌；底栏：操作按钮）  │    │
│  │  · RestraintHintCard（克制提示卡弹窗）             │    │
│  │  · WildTransformPanel（万能牌化身选择面板）        │    │
│  │  · PassConfirmDialog（弃牌确认弹窗 + 分数预估）     │    │
│  │  · ScoreBoard（计分板侧栏）                        │    │
│  │  · GameOverPanel（结算页排名）                     │    │
│  │  · TutorialOverlay（新手引导覆盖层）               │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │                                 │
│  ┌────────────────────┴────────────────────────────┐    │
│  │           Game Canvas (Canvas 2D)                 │    │
│  │                                                   │    │
│  │  · TableRenderer（牌桌背景、座位布局）              │    │
│  │  · CardRenderer（卡牌绘制、@2x 缩放）              │    │
│  │  · HandLayout（扇形手牌排列、悬停/选中）           │    │
│  │  · PlayAreaRenderer（中央出牌区、topCard）          │    │
│  │  · ParticleSystem（水墨粒子、克制光效，≤200 粒子） │    │
│  │  · AnimationDirector（出牌飞行动画、翻转动画）     │    │
│  │  · DirectionIndicator（方向指示器）                │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

### 3.2 状态管理方案（详见 ADR-004）

采用 Zustand，按职责拆分为三个独立 Store：

```typescript
// gameStore.ts — 服务端状态的本地只读镜像
interface GameStore {
  // 公共状态（镜像服务端 PublicGameState，GDD-5 §3.2）
  phase: GamePhase;
  currentPlayerSeat: number;
  direction: PlayDirection;
  isFirstPlayOfRound: boolean;
  tableCards: Card[];
  topCard: Card | null;
  players: PublicPlayerInfo[];
  roundCount: number;

  // 私有状态（仅自己的手牌）
  myHand: Card[];
  mySeat: number;

  // 可出牌列表（服务端 TURN_NOTIFICATION 附带）
  playableCardIds: string[];

  // 是否轮到自己
  isMyTurn: boolean;

  // Actions：仅接收服务端推送写入，不主动修改
  applyPublicState: (state: PublicGameState) => void;
  applyPrivateState: (hand: Card[], seat: number) => void;
  applyTurnNotification: (payload: TurnNotificationPayload) => void;
}

// uiStore.ts — 纯客户端 UI 状态
interface UIStore {
  selectedCardIds: string[];        // 当前选中的牌
  wildTransforms: WildTransform[];  // 万能牌化身声明（待确认）
  showRestraintCard: boolean;       // 克制提示卡开关
  showWildPanel: boolean;           // 万能牌化身面板开关
  showPassConfirm: boolean;         // 弃牌确认弹窗
  tutorialState: TutorialState;     // 新手引导状态（localStorage 持久化）
  settings: { soundEnabled: boolean; animationsEnabled: boolean };
}

// netStore.ts — 网络连接状态
interface NetStore {
  connectionStatus: 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';
  room: Room | null;
  inviteCode: string | null;
  lastSequenceNumber: number;
  reconnectAttempts: number;
}
```

> **设计约束**：`gameStore` 是服务端权威状态的镜像，**只读**——客户端任何代码都不得直接修改 `gameStore` 中的游戏状态，只能通过接收服务端消息更新。这从架构层面杜绝了客户端作弊可能。

### 3.3 渲染方案选型（详见 ADR-003）

**决策：DOM/CSS（UI 外壳） + Canvas 2D（牌桌画面）混合渲染。**

| 渲染对象 | 技术 | 理由 |
|----------|------|------|
| 菜单、房间、弹窗、HUD 文字 | DOM + CSS | 文本布局、表单交互、无障碍（ARIA）天然适合 DOM |
| 牌桌背景、座位、卡牌 | Canvas 2D | drawImage 高效绘制位图，@2x 适配 Retina，动画流畅 |
| 出牌飞行动画、水墨拖尾 | Canvas 2D | 抛物线运动、粒子系统需逐帧绘制 |
| 克制光效、业障印记 | Canvas 2D | radialGradient、混合模式 |
| 方向翻转全屏动画 | CSS transform | GPU 加速 rotateY，无需 Canvas |
| 卡牌悬停/选中微交互 | CSS transform | DOM 事件 + CSS transition 足够（手牌用 DOM 叠加层） |

> **手牌区特殊处理**：手牌采用 DOM 元素渲染（便于点击/悬停交互 + CSS 过渡），但飞出动画时切换到 Canvas 层绘制（脱离 DOM 流，逐帧绘制飞行轨迹）。落地后回归 Canvas 静态绘制。此"DOM↔Canvas 切换"由 `AnimationDirector` 统一编排。

### 3.4 Canvas 渲染引擎设计

```
┌─────────────────────────────────────────┐
│          CanvasRenderEngine              │
│                                         │
│  · requestAnimationFrame 循环（60fps）   │
│  · devicePixelRatio 适配（Retina @2x）   │
│  · 分层渲染（脏区域优化）                │
│  · 动画队列（时间轴驱动）                │
└──────────────┬──────────────────────────┘
               │
    ┌──────────┼──────────┐
    ↓          ↓          ↓
┌────────┐ ┌────────┐ ┌──────────────┐
│ Static │ │ Dynamic│ │  Particles   │
│ Layer  │ │ Layer  │ │  Layer       │
│        │ │        │ │              │
│牌桌背景│ │卡牌移动│ │水墨/光效粒子 │
│座位    │ │飞行动画│ │≤200 粒子     │
│(低频)  │ │(高频)  │ │(高频)        │
└────────┘ └────────┘ └──────────────┘
```

**性能优化策略**：
- **脏区域渲染**：仅重绘变化的区域（如出牌区），静态层（牌桌背景）缓存为离屏 Canvas。
- **对象池**：粒子对象复用，避免 GC 抖动。
- **降帧策略**：检测到帧率低于 30fps 时，自动降低粒子数量（200→100）并简化光效。

---

## 4. 后端架构

### 4.1 服务器架构

后端采用单进程 Node.js + ws WebSocket 服务器，游戏逻辑运行在单线程事件循环中（契合 GDD-5 §8.1 并发处理设计）。

```
┌─────────────────────────────────────────────────────────┐
│                   GameServer (Node.js)                   │
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │              WebSocket Server (ws)               │    │
│  │  · 连接接入 / 断开监听                             │    │
│  │  · 心跳检测（30s 发送 / 60s 超时）                 │    │
│  │  · 消息反序列化（JSON → 消息对象）                  │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │                                 │
│  ┌────────────────────┴────────────────────────────┐    │
│  │           Message Dispatcher（消息分发器）         │    │
│  │  · 按 MessageType 路由到对应处理器                  │    │
│  │  · 序列号校验（丢弃过期/重复消息）                  │    │
│  │  · 并发串行化（同一房间请求排队）                   │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │                                 │
│  ┌─────────┬──────────┴───────────┬──────────────┐     │
│  ↓         ↓                      ↓              ↓      │
│ ┌──────┐ ┌──────────┐  ┌────────────────┐ ┌─────────┐  │
│ │Room  │ │Action    │  │  State Sync    │ │System   │  │
│ │Mgr   │ │Handler   │  │  Engine        │ │(心跳等) │  │
│ │      │ │          │  │                │ │         │  │
│ │创建  │ │出牌ACTION│  │广播公共状态    │ │         │  │
│ │加入  │ │弃牌ACTION│  │定向私有同步    │ │         │  │
│ │准备  │ │化身ACTION│  │全量快照        │ │         │  │
│ │开始  │ │          │  │增量更新        │ │         │  │
│ └──────┘ └────┬─────┘  └───────┬────────┘ └─────────┘  │
│               │                │                        │
│  ┌────────────┴────────────────┴────────────────────┐  │
│  │         Game Logic Core（game-core 包）            │  │
│  │                                                   │  │
│  │  ┌──────────┐ ┌──────────┐ ┌────────┐ ┌────────┐│  │
│  │  │CardDeck  │ │Scoring   │ │Play    │ │TurnFlow││  │
│  │  │Engine    │ │Engine    │ │Engine  │ │Engine  ││  │
│  │  │(GDD-1)   │ │(GDD-2)   │ │(GDD-3) │ │(GDD-4) ││  │
│  │  └──────────┘ └──────────┘ └────────┘ └────────┘│  │
│  │                                                   │  │
│  │  ┌─────────────────────────────────────────────┐ │  │
│  │  │       Anti-Cheat Validator（防作弊校验器）     │ │  │
│  │  │  · 牌归属 · 回合 · 出牌合法 · 化身 · 弃牌     │ │  │
│  │  └─────────────────────────────────────────────┘ │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │              GameSession（单局会话）               │    │
│  │  · 持有该局完整状态（牌堆/手牌/计分/回合）         │    │
│  │  · 绑定到一个 Room                                │    │
│  │  · 局结束后销毁，Room 保留                         │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

### 4.2 房间管理

房间管理实现 GDD-5 §2 全部需求：

```typescript
class RoomManager {
  private rooms: Map<string, Room>;           // roomId → Room
  private inviteIndex: Map<string, string>;   // inviteCode → roomId
  private connectionIndex: Map<string, string>; // connectionId → roomId

  // 房间生命周期
  createRoom(hostName: string, maxPlayers: number): Room;
  joinRoom(inviteCode: string, playerName: string): JoinResult;
  leaveRoom(roomId: string, seatIndex: number): void;
  setReady(roomId: string, seatIndex: number, isReady: boolean): void;
  startGame(roomId: string): GameStartResult;
  kickPlayer(roomId: string, targetSeat: number): void;
  closeRoom(roomId: string): void;

  // 掉线处理（ADR-005）
  handleDisconnect(connectionId: string): void;
  handleReconnect(connectionId: string, roomId: string, seatIndex: number): ReconnectResult;
}
```

**房间状态机**：

```
WAITING ──(所有人准备+≥4人+房主点开始)──→ IN_GAME ──(终局结束)──→ GAME_OVER
   ↑                                                                    │
   └──────────────────(再来一局，GDD-5 §8.6)───────────────────────────┘
```

### 4.3 游戏会话（GameSession）

每局游戏创建一个 `GameSession`，聚合 GDD-1~4 全部状态：

```typescript
class GameSession {
  // 牌堆系统状态（GDD-1）
  deck: Card[];
  drawPile: Card[];
  hands: Map<number, Card[]>;   // seatIndex → 手牌

  // 计分系统状态（GDD-2）
  scoreBoard: ScoreBoard;

  // 出牌系统状态（GDD-3）
  tableState: PlayTableState;   // tableCards, topCard, isFirstPlayOfRound

  // 回合流程状态（GDD-4）
  turnFlow: TurnFlowState;      // currentPhase, direction, currentPlayerSeat...

  // 元数据
  gameId: string;
  playerCount: number;
  startingPlayerIndex: number;
  turnTimer: NodeJS.Timeout | null;  // 出牌计时器（GDD-5 §8.5）
  sequenceCounter: number;           // 消息序列号

  // 核心方法
  handlePlayAction(seat: number, action: ActionPlayMessage): PlayResultEvent;
  handlePassAction(seat: number): PassResultEvent;
  getPlayableCards(seat: number): string[];
  getPublicState(): PublicGameState;
  getPrivateState(seat: number): PrivateGameState;
  getFullSnapshot(): GameStateSnapshot;
}
```

### 4.4 状态同步引擎

实现 GDD-5 §3 分区状态同步模型：

```typescript
class StateSyncEngine {
  // 公共状态广播（GDD-5 §3.4）—— 发给房间所有在线玩家（含脱身玩家）
  broadcastPublicState(room: Room, session: GameSession): void {
    const publicState = session.getPublicState();
    const message = this.buildMessage('STATE_PUBLIC', 'BROADCAST', publicState);
    this.sendToAllOnline(room, message);
  }

  // 私有状态定向同步（GDD-5 §3.3）—— 手牌仅发给本人
  syncPrivateState(room: Room, seat: number, session: GameSession): void {
    const privateState = session.getPrivateState(seat);
    const message = this.buildMessage('STATE_PRIVATE', getPlayerId(room, seat), privateState);
    this.sendToPlayer(room, seat, message);
  }

  // 方向变更有序同步（GDD-3 §8.2 交付需求）
  syncDirectionChange(room: Room, newDirection: PlayDirection,
                      triggeredBy: number, nextPlayerSeat: number): void {
    // 方向变更消息必须在下一位玩家出牌权消息之前发送
    const dirMsg = this.buildMessage('DIRECTION_CHANGED', 'BROADCAST', {
      newDirection, triggeredBy, nextPlayerSeat
    });
    this.sendToAllOnline(room, dirMsg);
    // 序列号保证客户端按序处理
  }

  // 全量快照（重连用，GDD-5 §3.1）
  sendFullSnapshot(room: Room, seat: number, session: GameSession): void {
    const snapshot: GameStateSnapshot = {
      public: session.getPublicState(),
      private: session.getPrivateState(seat),
    };
    const message = this.buildMessage('STATE_SNAPSHOT', getPlayerId(room, seat), snapshot);
    this.sendToPlayer(room, seat, message);
  }
}
```

---

## 5. 共享层架构

### 5.1 shared 包（类型与协议同源）

`packages/shared` 是客户端与服务端的**唯一类型真相来源**（single source of truth）。GDD 中定义的全部 TypeScript 接口、枚举、数据表都在此包中实现：

| 来源 GDD | shared 包内容 |
|----------|---------------|
| GDD-1 | `CardType`, `CardFace`, `Suit` 枚举；`Card`, `WildTransform`, `TransformedCard` 接口；`FACE_TO_TYPE`, `FACE_TO_SORT_RANK`, `FACE_TO_DISPLAY`, `SUIT_RANK` 数据表 |
| GDD-2 | `PlayerScoreState`, `ScoreBoard` 接口；`PassEvent`, `EndgameEvent`, `EscapeEvent` 事件类型 |
| GDD-3 | `PlayTableState`, `PlayAction`, `PlayResultEvent`, `PassChainEvent` 接口；`RESTRAINT_TABLE` 数据表；`PlayRejectReason` 枚举 |
| GDD-4 | `GamePhase` 枚举；`TurnFlowState` 接口；`TransitionTrigger` 类型 |
| GDD-5 | `MessageType` 枚举（20 种）；`WebSocketMessage`, `Room`, `RoomPlayer` 接口；`PublicGameState`, `PrivateGameState`, `GameStateSnapshot` 接口；全部消息 payload 类型 |
| GDD-6 | `TutorialState` 接口 |

> **架构约束**：GDD 中标注 `→ 交付 Phase 3` 的接口（如 GDD-3 §8.2 方向同步、GDD-5 §4 掉线框架）在此包中落为具体类型，不再标注 TBD。

### 5.2 game-core 包（纯逻辑核心）

`packages/game-core` 实现 GDD-1~4 的**纯函数游戏逻辑**，零 IO 依赖：

```
game-core/src/
├── card-deck/
│   ├── deck-builder.ts      # createDeck, createSingleDeck, shuffleDeck (GDD-1 §3)
│   ├── dealer.ts            # dealCards, drawFromPile (GDD-1 §4)
│   ├── card-compare.ts      # compareSameType, sortHandForDisplay (GDD-1 §5)
│   └── wild-transform.ts    # applyWildTransform, validateWildTransform (GDD-1 §6)
├── scoring/
│   ├── penalty.ts           # calculatePassPenalty, applyPass (GDD-2 §3)
│   ├── escape.ts            # checkEscape, applyEscape (GDD-2 §6)
│   ├── endgame.ts           # checkEndgameTrigger, resolveEndgame (GDD-2 §4)
│   └── ranking.ts           # calculateFinalRanking, getWinner (GDD-2 §5)
├── play/
│   ├── validator.ts         # validatePlay, validateFirstPlay, validateWildPlay (GDD-3 §2,5,7)
│   ├── restraint-engine.ts  # canBeat, RESTRAINT_TABLE (GDD-3 §3)
│   ├── skill-effects.ts     # executeSkillEffect (A跳过/2翻转) (GDD-3 §6)
│   └── pass-orchestrator.ts # PassChain 5步编排信号 (GDD-3 §8.4)
├── turn-flow/
│   ├── state-machine.ts     # transitionPhase, GamePhase 流转 (GDD-4 §2)
│   ├── direction.ts         # getNextPlayer, reverseDirection (GDD-4 §3)
│   └── endgame-flow.ts      # resolveEndgameTurn (GDD-4 §6)
└── playable-cards.ts        # getPlayableCards (GDD-6 §4.2，服务端高亮用)
```

> **验证驱动开发（VDD）**：`game-core` 的每个函数都有对应的单元测试（`tests/game-core/`），先写测试再实现。这确保规则正确性可独立于网络层验证。

---

## 6. 数据流设计

### 6.1 核心数据流：客户端动作 → 服务端校验 → 状态更新 → 广播推送

```
                        客户端                                    服务端
 ┌──────────────────────────────────────┐         ┌─────────────────────────────────────┐
 │                                      │         │                                     │
 │  1. 玩家选牌+点击"出牌"                │         │                                     │
 │     ↓                                │         │                                     │
 │  2. uiStore 记录选中牌                │         │                                     │
 │     ↓                                │         │                                     │
 │  3. network.send(ACTION_PLAY, {      │         │                                     │
 │       cards: [cardIds],              │ ──WSS──→ │  4. Message Dispatcher 接收          │
 │       wildTransforms: [...]          │         │     ↓                               │
 │     })                               │         │  5. Anti-Cheat 校验：                │
 │                                      │         │     · validateTurn (是否轮到你)      │
 │                                      │         │     · validateCardOwnership (牌在你手)│
 │                                      │         │     · validatePlayLegality (能否出)  │
 │                                      │         │     · validateWildTransform (化身合法)│
 │                                      │         │     ↓                               │
 │                                      │         │  6. Game Logic 执行：                │
 │                                      │         │     · validatePlay (GDD-3 §2)       │
 │                                      │         │     · canBeat / 技能效果 / 万能化身  │
 │                                      │         │     · 更新 tableState / topCard     │
 │                                      │         │     · 检查脱身 (GDD-2 §6)           │
 │                                      │         │     · 更新 scoreBoard               │
 │                                      │         │     · transitionPhase (GDD-4 §2)    │
 │                                      │         │     ↓                               │
 │                                      │         │  7. State Sync Engine：              │
 │                                      │         │     · broadcast PLAY_RESULT         │
 │                                      │         │     · broadcast STATE_PUBLIC        │
 │                                      │         │     · sync STATE_PRIVATE (出牌者新手牌)│
 │                                      │         │     · send TURN_NOTIFICATION (下一位)│
 │                                      │         │     · 如触发方向变更: DIRECTION_CHANGED│
 │                                      │ ←─WSS── │     · 如触发脱身: ESCAPE_NOTIFICATION │
 │  8. network.onMessage 接收            │         │                                     │
 │     ↓                                │         │                                     │
 │  9. 序列号校验 + 按序处理              │         │                                     │
 │     ↓                                │         │                                     │
 │ 10. gameStore.applyPublicState()     │         │                                     │
 │     gameStore.applyPrivateState()    │         │                                     │
 │     ↓                                │         │                                     │
 │ 11. Canvas Render 更新画面            │         │                                     │
 │     · 出牌飞行动画 (300ms)            │         │                                     │
 │     · 克制光效 (200ms)               │         │                                     │
 │     · topCard 更新                    │         │                                     │
 │     ↓                                │         │                                     │
 │ 12. UI Shell 更新 HUD                 │         │                                     │
 │     · 分数跳动 · 回合切换 · 方向指示   │         │                                     │
 │                                      │         │                                     │
 └──────────────────────────────────────┘         └─────────────────────────────────────┘
```

### 6.2 消息时序：技能牌 2 翻转方向

此场景验证 GDD-3 §8.2 的方向同步需求——方向变更消息必须先于出牌权消息：

```
客户端[A]                    服务端                      客户端[上一位B]      全体客户端
    │                          │                            │                    │
    │ ACTION_PLAY(cardId=2)    │                            │                    │
    │─────────────────────────→│                            │                    │
    │                          │                            │                    │
    │                          │ 校验 + 执行翻转逻辑          │                    │
    │                          │ direction = 反向            │                    │
    │                          │ nextPlayer = findPrevious  │                    │
    │                          │                            │                    │
    │                          │ DIRECTION_CHANGED (seq=N)  │                    │
    │←─────────────────────────│───────────────────────────→│───────────────────→│
    │                          │                            │                    │
    │                          │ PLAY_RESULT (skillEffect=REVERSE, seq=N+1)       │
    │←─────────────────────────│───────────────────────────→│───────────────────→│
    │                          │                            │                    │
    │                          │ STATE_PUBLIC (seq=N+2)     │                    │
    │←─────────────────────────│───────────────────────────→│───────────────────→│
    │                          │                            │                    │
    │                          │ STATE_PRIVATE (A的新手牌)   │                    │
    │←─────────────────────────│                            │                    │
    │                          │                            │                    │
    │                          │ TURN_NOTIFICATION (seq=N+3, 仅发给B)              │
    │                          │───────────────────────────→│                    │
    │                          │                            │                    │
    │                          │                            │ B 收到方向变更后    │
    │                          │                            │ 再处理出牌权通知    │
    │                          │                            │ (序列号保证顺序)    │
```

### 6.3 消息时序：弃牌 5 步编排

此场景验证 GDD-3 §8.4 的弃牌流程编排：

```
客户端[A]                    服务端                      全体客户端
    │                          │                            │
    │ ACTION_PASS              │                            │
    │─────────────────────────→│                            │
    │                          │                            │
    │                          │ ┌─ PassChain 5 步编排 ─┐    │
    │                          │ │ 1. SCORING            │    │
    │                          │ │    A.penaltyScore +=  │    │
    │                          │ │    tableCards.length  │    │
    │                          │ │ 2. CLEAR_TABLE        │    │
    │                          │ │    tableCards=[]      │    │
    │                          │ │    topCard=null       │    │
    │                          │ │ 3. DRAW_ALL           │    │
    │                          │ │    各活跃玩家摸1张     │    │
    │                          │ │    (底牌不足则跳过)    │    │
    │                          │ │ 4. NEW_ROUND          │    │
    │                          │ │    A为起始玩家         │    │
    │                          │ │    isFirstPlay=true   │    │
    │                          │ │ 5. DIRECTION_CONTINUE │    │
    │                          │ │    方向不变           │    │
    │                          │ └───────────────────────┘    │
    │                          │                            │
    │                          │ PASS_RESULT (penalty, cleared)│
    │←─────────────────────────│───────────────────────────→│
    │                          │                            │
    │                          │ STATE_PUBLIC (清场后状态)    │
    │←─────────────────────────│───────────────────────────→│
    │                          │                            │
    │                          │ STATE_PRIVATE (各玩家摸到的新牌，逐一定向发送) │
    │←─────────────────────────│                            │
    │                          │───────────────────────────→│ (其他活跃玩家)
    │                          │                            │
    │                          │ TURN_NOTIFICATION (A开始新回合)│
    │←─────────────────────────│                            │
```

---

## 7. 部署架构

### 7.1 开发环境

```
开发者本机
├── pnpm install（安装 monorepo 依赖）
├── pnpm dev
│   ├── client: Vite dev server (http://localhost:5173)
│   │   · HMR 热更新
│   │   · 代理 /ws → localhost:3000
│   └── server: tsx watch (ws://localhost:3000)
│       · 文件变更自动重启
│       · 热重载游戏逻辑
└── pnpm test
    ├── vitest（单元测试，game-core）
    └── playwright（E2E，多浏览器实例模拟联机）
```

### 7.2 生产环境

```
                        ┌─────────────┐
                        │   用户浏览器  │
                        │  (4-12 人)   │
                        └──────┬──────┘
                               │ HTTPS / WSS
                               ↓
                    ┌─────────────────────┐
                    │   Nginx 反向代理     │
                    │   (TLS 1.3 终止)    │
                    │                     │
                    │  · / → 静态资源      │
                    │    (client build)   │
                    │  · /ws → Node.js   │
                    │    (WebSocket 升级) │
                    └──────────┬──────────┘
                               │
                    ┌──────────┴──────────┐
                    │   Node.js 游戏服务器  │
                    │   (单实例 Phase 1)   │
                    │                     │
                    │  · WebSocket Server │
                    │  · 房间管理 (内存)    │
                    │  · 游戏逻辑 (内存)    │
                    │  · 状态同步          │
                    └─────────────────────┘
```

**Phase 1（MVP~核心）**：单实例部署，房间与游戏状态全部在内存。无账号、无持久化需求，单机可支撑约 50-100 个并发房间（详见 §8 性能目标）。

**Phase 2（扩展）**：引入 Redis 做房间状态共享 + 多实例水平扩展 + Nginx 负载均衡（WebSocket sticky session）。此为架构预留，Phase 1 不实现。

### 7.3 Docker 部署

```dockerfile
# 多阶段构建
FROM node:20-alpine AS builder
WORKDIR /app
RUN npm i -g pnpm
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/ packages/
RUN pnpm install --frozen-lockfile
RUN pnpm --filter server build
RUN pnpm --filter client build

FROM node:20-alpine AS runner
WORKDIR /app
COPY --from=builder /app/packages/server/dist ./dist
COPY --from=builder /app/packages/server/node_modules ./node_modules
COPY --from=builder /app/packages/client/dist ./public
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

---

## 8. 性能目标与预算

### 8.1 性能目标

| 维度 | 指标 | 目标值 | 依据 |
|------|------|--------|------|
| **网络延迟** | 动作请求→状态推送往返 | ≤ 100ms（同区域） | 牌桌回合制，非实时动作游戏，100ms 无感知 |
| **消息体积** | 单条公共状态广播 | ≤ 4KB（12 人场景） | GDD-5 §5.5 优化策略：仅传 cardId + 增量 |
| **并发房间** | 单实例支撑 | ≥ 50 个活跃房间 | 每房间 4-12 连接，单实例约 200-600 连接 |
| **帧率** | Canvas 渲染 | 60fps（目标）/ 30fps（下限） | 美术圣经 §8.3 性能预算 |
| **内存** | 单房间游戏会话 | ≤ 2MB | 165 张牌 + 12 人状态 + 历史记录 |
| **首屏加载** | 客户端初始加载 | ≤ 3s（含字体子集） | 霞鹜文楷子集 ≈ 1.5MB WOFF2 |
| **重连时间** | 掉线→恢复游戏 | ≤ 5s（全量快照） | GDD-5 §3.1 STATE_SNAPSHOT |

### 8.2 性能预算（对齐美术圣经 §8.3）

| 动效类型 | 实现方式 | 预算 | 验证方法 |
|----------|----------|------|----------|
| 卡牌移动 | Canvas drawImage | ≤ 16ms/帧 | Chrome DevTools Performance |
| 粒子效果 | Canvas 2D（≤200 粒子） | ≤ 4ms/帧 | 帧时间线检测 |
| 全屏翻转 | CSS transform: rotateY | ≤ 8ms/帧（GPU 加速） | 帧时间线检测 |
| 渐变动画 | Canvas gradient | ≤ 2ms/帧 | 帧时间线检测 |
| 光效脉冲 | Canvas radialGradient | ≤ 2ms/帧 | 帧时间线检测 |

### 8.3 大桌（12 人）优化

12 人场景是性能压力上限，专项优化：

| 优化项 | 策略 |
|--------|------|
| 消息体积 | 牌数据仅传 cardId，客户端维护 cardId→Card 映射（GDD-5 §5.5） |
| 增量更新 | STATE_PUBLIC 仅传变更字段（如仅传变化的玩家分数），非全量 |
| 公共状态精简 | PublicPlayerInfo 仅含 7 个必要字段，不含手牌内容 |
| 序列化格式 | Phase 1 用 JSON（可调试）；Phase 2 评估 MessagePack（体积减 30-50%） |
| Canvas 粒子 | 12 人时粒子上限从 200 降至 150，保证帧率 |

---

## 9. 安全架构

### 9.1 服务端权威防线（GDD-5 §6 完整实现）

```
客户端请求
    │
    ↓
┌─────────────────────────────────────────┐
│         防作弊校验层（5 道校验）          │
│                                         │
│  ① validateTurn                         │
│     请求者是否 == currentPlayerSeat？    │
│                                         │
│  ② validateCardOwnership                │
│     请求出的 cardId 是否在该玩家手牌中？  │
│                                         │
│  ③ validatePlayLegality                 │
│     出牌是否满足 GDD-3 §2 规则链？       │
│     (canBeat / 技能牌 / 万能牌化身)      │
│                                         │
│  ④ validateWildTransform                │
│     万能牌化身声明是否合法？(GDD-1 §6.5) │
│                                         │
│  ⑤ validatePass                         │
│     弃牌时是否确实无法出牌？(可选防恶意)  │
└────────────────────┬────────────────────┘
                     │ 全部通过
                     ↓
              Game Logic 执行
```

### 9.2 传输安全

| 威胁 | 防护 |
|------|------|
| 中间人窃取手牌 | 生产环境强制 WSS（TLS 1.3），私有消息定向发送 |
| 重放攻击 | 消息序列号 + 时间戳 + 当前回合校验（GDD-5 §6.4） |
| 篡改客户端手牌 | 服务端权威：手牌从服务端下发，出牌时校验 cardId 归属 |
| 伪造出牌请求 | 服务端校验出牌合法性，客户端判定结果不可信 |
| 恶意断线获利 | ADR-005 掉线处理：超时自动弃牌，不给予断线优势 |

### 9.3 输入校验

所有客户端消息在反序列化后进行 schema 校验（使用 Zod），拒绝格式异常的消息：

```typescript
// 示例：出牌请求校验
const ActionPlaySchema = z.object({
  type: z.literal('ACTION_PLAY'),
  payload: z.object({
    cards: z.array(z.string()).min(1),
    wildTransforms: z.array(WildTransformSchema).optional(),
  }),
});
// 不符合 schema 的消息直接拒绝，记录日志
```

---

## 10. 可测试性设计

### 10.1 验证驱动开发（VDD）

本架构将 VDD 作为核心开发实践，三层测试金字塔：

```
            ┌─────────────┐
            │  E2E 测试    │  ← Playwright：多浏览器实例模拟 4 人完整对局
            │  (少而精)    │
            └──────┬──────┘
                   │
        ┌──────────┴──────────┐
        │  集成测试             │  ← 房间管理 + 游戏逻辑 + 状态同步联调
        │  (WebSocket 模拟)    │
        └──────────┬──────────┘
                   │
    ┌──────────────┴──────────────┐
    │  单元测试（最多）             │  ← game-core 纯函数：克制判定、计分、状态机
    │  (Vitest，先写测试再实现)     │
    └─────────────────────────────┘
```

### 10.2 game-core 可测试性

`game-core` 包零 IO 依赖，是测试的核心靶标：

| 测试目标 | 测试文件 | 覆盖的 GDD 规则 |
|----------|----------|-----------------|
| 克制判定矩阵 | `restraint-engine.test.ts` | GDD-3 §3.4 全部 attacker×defender 组合 |
| 技能牌 A 跳过 | `skill-effects.test.ts` | GDD-3 §6.2、GDD-4 §8.1 终局 A |
| 技能牌 2 翻转 | `skill-effects.test.ts` | GDD-3 §6.3、GDD-4 §8.2 终局 2、§8.5 首牌打 2 |
| 万能牌化身 | `wild-transform.test.ts` | GDD-1 §6、GDD-3 §7、§8.1 化身后被克制 |
| 弃牌 5 步编排 | `pass-orchestrator.test.ts` | GDD-3 §8.4 全部 5 步 |
| 状态机流转 | `state-machine.test.ts` | GDD-4 §2.2 全部 7 状态转换 |
| 终局判定 | `endgame.test.ts` | GDD-2 §4、GDD-4 §6 终局流程 |
| 排名计算 | `ranking.test.ts` | GDD-2 §5 并列排名（7.1 修正后） |
| 可出牌列表 | `playable-cards.test.ts` | GDD-6 §4.2 高亮逻辑 |
| 底牌耗尽 | `deck-builder.test.ts` | GDD-1 §8.2 底牌空处理 |
| 多副牌同名牌 | `deck-builder.test.ts` | GDD-1 §8.1 cardId 唯一性 |

### 10.3 测试证据路径

每个 Story 实现完成后，测试证据存放于：

```
tests/
├── unit/              # game-core 单元测试
├── integration/       # 房间+游戏逻辑集成测试
├── e2e/               # Playwright 多人联机 E2E
└── evidence/          # 测试证据（截图、覆盖率报告）
    ├── coverage/      # 覆盖率报告（目标：game-core ≥ 90%）
    └── screenshots/   # E2E 关键场景截图
```

---

## 11. GDD 系统映射矩阵

本矩阵确保每个 GDD 需求都有明确的架构落点，可追溯。

| GDD 系统 | 核心需求 | 架构落点 | 验证方式 |
|----------|----------|----------|----------|
| GDD-1 牌堆 | 6类/16面值/5花色枚举 + Card 接口 | `shared/types` + `game-core/card-deck` | 单元测试 |
| GDD-1 牌堆 | 副数=⌈N/4⌉，55张/副，Fisher-Yates | `game-core/card-deck/deck-builder.ts` | 单元测试 |
| GDD-1 牌堆 | 洗牌在服务端执行（防作弊） | `server/game` 调用 game-core | 集成测试 |
| GDD-1 牌堆 | 万能牌 WildTransform 逐张化身 | `game-core/card-deck/wild-transform.ts` | 单元测试 |
| GDD-2 计分 | 弃牌惩罚=场上牌数 | `game-core/scoring/penalty.ts` | 单元测试 |
| GDD-2 计分 | 并列排名（7.1修正，不看脱身顺序） | `game-core/scoring/ranking.ts` | 单元测试 |
| GDD-3 出牌 | topCard规则 + RESTRAINT_TABLE | `game-core/play/restraint-engine.ts` | 单元测试 |
| GDD-3 出牌 | A跳过/2翻转 + 方向同步 | `game-core/play/skill-effects.ts` + `server/sync` | 单元+集成 |
| GDD-3 出牌 | 万能牌化身校验 + 化身后克制 | `game-core/play/validator.ts` | 单元测试 |
| GDD-3 出牌 | 弃牌5步编排信号 | `game-core/play/pass-orchestrator.ts` | 单元测试 |
| GDD-4 回合 | 7状态状态机 | `game-core/turn-flow/state-machine.ts` | 单元测试 |
| GDD-4 回合 | 出牌方向管理（技能牌2切换） | `game-core/turn-flow/direction.ts` | 单元测试 |
| GDD-4 回合 | 脱身跳过 + 终局2人 | `game-core/turn-flow/endgame-flow.ts` | 单元测试 |
| GDD-5 联机 | 服务端权威 + 5项防作弊 | `server/anti-cheat` | 集成测试 |
| GDD-5 联机 | 分区同步（公共广播+私有同步） | `server/sync` | 集成测试 |
| GDD-5 联机 | 20种 MessageType 协议 | `shared/protocol` | 类型检查 |
| GDD-5 联机 | 4-12人弹性房间 | `server/rooms` | 集成测试 |
| GDD-5 联机 | 掉线处理（ADR-005确认） | `server/rooms/disconnect-handler.ts` | 集成测试 |
| GDD-5 联机 | 方向变更有序同步 | `server/sync` + 序列号机制 | 集成测试 |
| GDD-5 联机 | 出牌超时自动弃牌（60s） | `server/game/turn-timer.ts` | 集成测试 |
| GDD-6 UX | 8屏幕线框 | `client/components` (React) | E2E 测试 |
| GDD-6 UX | 克制提示卡 | `client/components/RestraintHintCard` | E2E 测试 |
| GDD-6 UX | 可出牌高亮（playableCardIds） | 服务端 `getPlayableCards` + 客户端高亮 | 集成+E2E |
| GDD-6 UX | 业障/功德视觉反馈 | `client/canvas` + `client/components` | E2E 截图 |
| GDD-6 UX | 新手引导10步 | `client/components/TutorialOverlay` | E2E 测试 |
| 美术圣经 | 暗色主题独占（#1A1A2E） | `client/assets/styles` (CSS 变量) | 视觉审查 |
| 美术圣经 | 6类牌色彩编码 | `shared/constants` + Canvas 绘制 | 视觉审查 |
| 美术圣经 | @2x 资产 + devicePixelRatio | `client/canvas` 渲染引擎 | 视觉审查 |
| 美术圣经 | 动效性能预算 | `client/canvas` + 降帧策略 | 性能剖析 |

---

> **文档结束** — 主架构文档。配套 ADR-001~005、架构评审、控制清单分别见同目录下对应文件。
