# ADR-004：状态管理方案 — Zustand

> 状态：已决策（Proposed）
> 日期：2026-08-17
> 决策者：程基岩（engineering-lead）
> 影响范围：packages/client 状态管理层

---

## 上下文

前端（React 18，ADR-001）需要管理三类状态：

1. **服务端状态镜像（只读）**：`PublicGameState`（场上牌、topCard、各玩家分数/手牌数、方向、回合阶段）+ `PrivateGameState`（自己的手牌）。这些状态由服务端权威推送（GDD-5 §3），客户端仅接收与展示，不可修改。高频更新——每次出牌/弃牌/回合切换都会推送。

2. **纯客户端 UI 状态**：选中的牌、万能牌化身声明（待确认）、面板开关（克制提示卡/化身面板/弃牌确认弹窗）、新手引导进度、设置（音效/动画开关）。

3. **网络连接状态**：连接状态（连接中/已连接/重连中/断开）、当前房间、邀请码、消息序列号、重连尝试次数。

### 关键约束

- **服务端权威**（GDD-5 §6）：客户端游戏状态只读，任何代码不得直接修改。状态管理方案必须从架构上支持"只写入口限定为网络消息处理器"。
- **高频更新**：12 人场景下，一次弃牌触发全场摸牌 + 状态广播，可能短时间内收到多条 STATE_PUBLIC / STATE_PRIVATE 消息。状态更新需高效，避免不必要的 re-render。
- **与 Canvas 协同**：Canvas 渲染引擎需订阅状态变化驱动重绘，状态管理需提供订阅机制。

### 候选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| **Zustand** | 极轻量（~1KB）；无样板代码；细粒度订阅（选择器）；不绑定 React（Canvas 可直接订阅）；API 简洁 | 无内置 devtools（需中间件）；无时间旅行 |
| Redux Toolkit (RTK) | 生态成熟；DevTools 强大（时间旅行）；中间件生态；RTK Query | 样板代码多；全局 store 导致 re-render 需精细优化；对游戏高频更新偏重 |
| Jotai | 原子化状态；细粒度更新；适合派生状态 | 原子粒度设计复杂；全局游戏状态用原子拆分不自然 |
| Valtoro / 自建 | 极简 | 缺乏生态；自行维护成本 |

---

## 决策

**选择 Zustand 4.x。**

### Store 拆分

按职责拆分为三个独立 Store（详见架构文档 §3.2）：

```
gameStore  —— 服务端状态镜像（只读，仅由 network 层写入）
uiStore    —— 纯客户端 UI 状态（组件读写）
netStore   —— 网络连接状态（network 层读写）
```

### 选型理由

1. **服务端权威的架构保障**：Zustand 的 `gameStore` 可限定写入入口——仅 `network` 层的消息处理器调用 `applyPublicState()` / `applyPrivateState()` 等 action，业务组件只能读取（`useGameStore(s => s.topCard)`）。从架构上杜绝了客户端篡改游戏状态的可能，契合 GDD-5 §6 防作弊原则。

2. **细粒度订阅避免 re-render**：Zustand 的选择器机制让组件仅订阅所需字段。例如手牌组件只订阅 `myHand`，分数组件只订阅 `players[mySeat].penaltyScore`。12 人场景下一次状态推送不会触发全屏 re-render。对比 Redux 的全局 state，Zustand 的选择器更天然、更高效。

3. **Canvas 可直接订阅**：Zustand 不绑定 React——Canvas 渲染引擎可通过 `useGameStore.subscribe()` 直接订阅状态变化，无需经过 React 的渲染周期。这对 Canvas 逐帧渲染至关重要：状态变化 → 订阅回调 → 标记脏区域 → 下一帧重绘，无需 React 参与。

4. **极轻量无样板**：Zustand 约 1KB，创建一个 store 只需 `create()` 一行。对比 RTK 的 `createSlice` + `configureStore` + `useSelector` + `useDispatch` 样板，Zustand 显著减少代码量。对于游戏前端（状态频繁变化、快速迭代），轻量是优势。

5. **不强制单一全局 store**：Zustand 天然支持多 store，按职责拆分（game/ui/net）清晰。RTK 倾向单一全局 store，游戏状态混入 UI 状态会变得臃肿。

### 不选 Redux Toolkit 的原因

RTK 生态成熟、DevTools 强大，但：
- **样板代码重**：对于高频更新的游戏状态，action/reducer/dispatch 的流程过于繁琐。
- **全局 store re-render 风险**：RTK 单一 store 下，需用 `useSelector` 精确选择才能避免 re-render，实践中容易出错。Zustand 的选择器更自然。
- **游戏状态不需要时间旅行**：RTK DevTools 的时间旅行调试对游戏状态意义不大（服务端权威，客户端状态是镜像，时间旅行会导致与服务端不一致）。

### 不选 Jotai 的原因

Jotai 的原子化模型适合大量独立派生状态，但本项目的游戏状态是一个整体（PublicGameState 是一棵树），用原子拆分不自然。Zustand 的 store 模型更适合"整体状态 + 选择器订阅"的模式。

### 版本锁定

- zustand: 4.5.x
- 无额外中间件（Phase 1 不需要 devtools/time-travel）

---

## 后果

### 正面

- 极轻量（~1KB），无运行时负担。
- 服务端权威从架构层面保障——gameStore 只读入口限定。
- 细粒度订阅 + Canvas 直接订阅，性能优异。
- 代码量少，迭代快。

### 负面

- 无内置 DevTools 时间旅行。**缓解**：游戏状态是服务端镜像，时间旅行无意义；调试用 React DevTools + console.log + Zustand 的 `subscribe` 中间件即可。
- 无强制状态变更规范（不像 Redux 的 reducer 约束）。**缓解**：通过代码规范约束——gameStore 的 setter 仅在 network 层调用，ESLint 规则 + code review 把关。

### 需关注的验证点

- 12 人场景下高频状态推送的 re-render 性能（选择器是否足够精细）。
- Canvas 订阅 Zustand 的回调频率是否影响帧率（必要时用节流/脏标记优化）。
