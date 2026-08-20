# EP-07：前端 UI 与渲染

> Epic ID: EP-07
> 优先级: P1
> 架构层: 玩法层（client）
> GDD: GDD-6 UX规格系统 + 美术圣经
> 里程碑: M4（React+Canvas 协作原型）/ M7（MVP 端到端可玩）
> Story 数: 9
> 预估故事点: 29

---

## Epic 描述

在 `packages/client/src/` 下实现 GDD-6 定义的全部前端 UI：8 个屏幕的 React 组件、Canvas 2D 渲染引擎（牌桌/卡牌/动画/粒子）、Zustand 三 Store（game/ui/net）、WebSocket 客户端（消息收发/序列号/重连）、出牌交互流程、计分板、克制提示卡、万能牌化身面板、结算页。

**关联文档**：
- GDD-6 §2 屏幕线框、§3 克制提示卡、§4 交互流程、§5 视觉反馈
- 美术圣经（暗色主题、色彩编码、@2x、动效预算）
- architecture.md §3 前端架构
- ADR-001（React）、ADR-003（DOM+Canvas）、ADR-004（Zustand）
- control-checklist.md §4 里程碑 M4/M7

**验收标准（Epic 级）**：
- [ ] 8 个屏幕 React 组件全部实现
- [ ] Canvas 渲染引擎 60fps（原型 V1 验证）
- [ ] 三 Store 架构：gameStore 只读、uiStore 可写、netStore 连接管理
- [ ] DOM↔Canvas 切换无闪烁（原型 V1 验证）
- [ ] Playwright E2E 4 人完整对局通过

---

## Story 列表

### EP-07-01：Zustand 三 Store — stores/

**故事点**: 3
**描述**: 实现 Zustand 三个 Store：gameStore（服务端状态镜像，只读）、uiStore（纯客户端 UI 状态）、netStore（网络连接状态）。

**接受条件**:
- [ ] `gameStore.ts` — 镜像 PublicGameState + PrivateGameState（myHand），applyPublicState/applyPrivateState/applyTurnNotification 方法（ADR-004）
- [ ] gameStore 只读：仅 network 层可调用 apply* 方法（ESLint 规则 + code review 把关）
- [ ] `uiStore.ts` — selectedCardIds/wildTransforms/showRestraintCard/showWildPanel/showPassConfirm/tutorialState/settings
- [ ] `netStore.ts` — connectionStatus/room/inviteCode/lastSequenceNumber/reconnectAttempts
- [ ] 选择器订阅：组件按字段订阅（useGameStore(s => s.topCard)）
- [ ] 使用 useShallow 优化数组/对象订阅（ADR-004 验证点）
- [ ] 类型与 shared 包一致

**依赖**: EP-01-03、EP-01-05
**关联**: architecture.md §3.2、ADR-004
**ADR**: ADR-004
**测试证据**: `tests/unit/client/stores.test.ts`

---

### EP-07-02：WebSocket 客户端 — network/ws-client

**故事点**: 4
**描述**: 实现 WebSocket 客户端。消息收发（20 种 MessageType）、序列号校验 + 乱序重排、心跳（30s）、指数退避自动重连（1s→2s→4s→8s，上限 30s）、全量快照请求（状态不一致时）。

**接受条件**:
- [ ] `connect(url)` — 建立 WebSocket 连接
- [ ] `send(type, payload)` — 序列化消息并发送（含 seq）
- [ ] `onMessage(handler)` — 消息分发，按 type 路由
- [ ] 序列号校验：检测跳跃时请求 STATE_SNAPSHOT（GDD-5 §3.5）
- [ ] 乱序重排：缓存乱序消息，等待缺失消息
- [ ] 心跳：30s 发送 PING，超时触发重连
- [ ] 指数退避重连：1s→2s→4s→8s，上限 30s（ADR-005）
- [ ] 重连携带 reconnectToken（sessionStorage，ADR-005）
- [ ] 公共状态哈希比对不一致时请求快照（GDD-5 §8.2）
- [ ] 连接状态写入 netStore

**依赖**: EP-07-01
**关联**: GDD-5 §3.5、§8.2、ADR-005
**ADR**: ADR-002、ADR-005
**测试证据**: `tests/integration/ws-client.test.ts`

---

### EP-07-03：Canvas 渲染引擎 — canvas/render-engine

**故事点**: 5
**描述**: 实现 Canvas 2D 渲染引擎。requestAnimationFrame 60fps 循环、devicePixelRatio 适配（@2x）、分层渲染（静态/动态/粒子三层）、脏区域优化、对象池、降帧策略。

**接受条件**:
- [ ] `CanvasRenderEngine` 类：rAF 循环、DPR 适配（GDD-6 + 美术圣经 §8.3）
- [ ] 三层渲染：StaticLayer（牌桌背景/座位，低频）、DynamicLayer（卡牌移动/飞行，高频）、ParticleLayer（水墨/光效，高频）
- [ ] 脏区域渲染：仅重绘变化区域（architecture.md §3.4）
- [ ] 离屏 Canvas 缓存静态层
- [ ] 粒子对象池：复用粒子对象，避免 GC（≤200 粒子，12 人时 ≤150）
- [ ] 降帧策略：帧率 < 30fps 时降低粒子数 + 简化光效（ADR-003）
- [ ] 从 gameStore 订阅状态驱动重绘（不持有游戏状态）
- [ ] Zustand 订阅→标记脏区域→下一帧重绘，延迟 < 16ms（原型 V1 验证）

**依赖**: EP-07-01
**关联**: architecture.md §3.4、ADR-003、美术圣经 §8.3
**ADR**: ADR-003
**测试证据**: `production/prototypes/v1-react-canvas.md`（原型 V1 验证）

---

### EP-07-04：牌桌画面渲染 — canvas/table-renderer

**故事点**: 3
**描述**: 实现牌桌画面 Canvas 渲染。牌桌背景、座位布局（4-12 人弹性）、卡牌绘制（@2x WebP）、手牌扇形排列、出牌区、方向指示器。

**接受条件**:
- [ ] `TableRenderer` — 牌桌背景（暗色主题 #1A1A2E，美术圣经）
- [ ] 座位布局：4-12 人弹性环形/八边形排列
- [ | `CardRenderer` — drawImage 绘制 @2x 卡牌，6 类牌色彩编码（美术圣经）
- [ ] `HandLayout` — 扇形手牌排列，悬停/选中微交互
- [ ] `PlayAreaRenderer` — 中央出牌区，topCard 显示
- [ ] `DirectionIndicator` — 方向指示器（顺时针/逆时针箭头）
- [ ] 12 人座位布局不重叠、信息可读

**依赖**: EP-07-03
**关联**: GDD-6 §2.5、美术圣经 §5~8
**测试证据**: `tests/e2e/table-render.spec.ts`（视觉审查截图）

---

### EP-07-05：出牌动画 — canvas/animation-director

**故事点**: 3
**描述**: 实现出牌飞行动画 + DOM↔Canvas 切换编排。选牌→飞行动画→落地全流程，DOM 手牌切到 Canvas 飞行再回归。

**接受条件**:
- [ ] `AnimationDirector` — 统一编排 DOM↔Canvas 切换（ADR-003）
- [ ] 选牌→飞行动画：从 DOM 手牌位置获取坐标，Canvas 同位置开始绘制飞行
- [ ] 飞行时 DOM 节点隐藏，Canvas 逐帧绘制抛物线轨迹
- [ ] 落地后回归 Canvas 静态绘制（出牌区）
- [ ] 切换无闪烁/跳变（原型 V1 验证）
- [ ] 动画 60fps（Chrome DevTools Performance 验证）
- [ ] 克制光效（200ms radialGradient）、水墨拖尾粒子

**依赖**: EP-07-03、EP-07-04
**关联**: architecture.md §3.3、ADR-003、美术圣经 §8.3
**ADR**: ADR-003
**测试证据**: `production/prototypes/v1-react-canvas.md`（原型 V1 验证）

---

### EP-07-06：屏幕组件 — components/screens（S1~S4）

**故事点**: 3
**描述**: 实现 GDD-6 §2 前 4 个屏幕的 React 组件：主菜单（S1）、创建房间（S2）、加入房间（S3）、房间大厅（S4）。

**接受条件**:
- [ ] S1 主菜单：标题《西游斗牌》（霞鹜文楷鎏金大标题）、创建/加入房间按钮（GDD-6 §2.2）
- [ ] S2 创建房间：玩家名输入、最大人数选择（4-12）、创建按钮
- [ ] S3 加入房间：玩家名输入、邀请码输入、加入按钮
- [ ] S4 房间大厅：玩家列表、邀请码显示/复制、准备按钮、房主开始按钮
- [ ] 暗色主题独占 #1A1A2E（美术圣经）
- [ ] DOM + CSS 实现（文本布局/表单/ARIA）
- [ ] 不持有游戏状态（从 store 读）

**依赖**: EP-07-01
**关联**: GDD-6 §2.1~2.4、美术圣经
**测试证据**: `tests/e2e/screens-s1-s4.spec.ts`

---

### EP-07-07：牌桌 HUD 组件 — components/game-hud（S5）

**故事点**: 4
**描述**: 实现牌桌 HUD 组件（S5 核心屏幕）。顶栏（回合/方向/底牌数）、底栏（出牌/弃牌按钮）、计分板侧栏、克制提示卡弹窗、万能牌化身面板、弃牌确认弹窗。

**接受条件**:
- [ ] GameHUD 顶栏：当前回合玩家、出牌方向、底牌剩余数
- [ ] GameHUD 底栏：出牌按钮、弃牌按钮（含分数预估）
- [ ] ScoreBoard 侧栏：各玩家分数/手牌数/脱身状态（业障/功德视觉，GDD-6 §5）
- [ ] RestraintHintCard — 克制关系提示卡弹窗（GDD-6 §3，缓解认知过载）
- [ ] WildTransformPanel — 万能牌化身选择面板（GDD-6 §4.3）
- [ ] PassConfirmDialog — 弃牌确认弹窗 + 分数预估（GDD-6 §4.4）
- [ ] 可出牌高亮：playableCardIds 驱动手牌高亮（GDD-6 §4.2）
- [ ] 暂停菜单（S6）：设置（音效/动画开关）、退出房间

**依赖**: EP-07-01、EP-07-04、EP-07-05
**关联**: GDD-6 §2.5~2.6、§3~5
**测试证据**: `tests/e2e/game-hud.spec.ts`

---

### EP-07-08：结算页 + 观战视角 — components/endgame（S7~S8）

**故事点**: 2
**描述**: 实现结算页（S7）与观战视角（S8）。

**接受条件**:
- [ ] S7 结算页：最终排名显示（GDD-6 §2.7）、分数明细、再来一局按钮
- [ ] S8 观战视角：脱身玩家观战模式（GDD-6 §2.8、确认决策 7.4）
- [ ] 观战不可看其他玩家手牌（数据隔离，GDD-5 §3）
- [ ] 观战可看公共状态（场上牌、分数、方向）
- [ ] 业障/功德视觉反馈（脱身玩家显示功德，高分玩家显示业障）

**依赖**: EP-07-07
**关联**: GDD-6 §2.7~2.8、§5、确认决策 7.4
**测试证据**: `tests/e2e/endgame-spectate.spec.ts`

---

### EP-07-09：E2E 4 人完整对局 — e2e/full-game

**故事点**: 2
**描述**: 实现 Playwright E2E 4 人完整对局测试。从创建房间到游戏结束的端到端流程。

**接受条件**:
- [ ] Playwright 开 4 个浏览器实例模拟 4 人对局
- [ ] 完整流程：创建→邀请码加入→准备→开始→发牌→出牌（含克制判定）→弃牌（5步编排）→摸牌→脱身→终局→计分排名
- [ ] 服务端权威校验生效（伪造出牌请求被拒绝）
- [ ] 对应 control-checklist M7 验收标准

**依赖**: EP-06 全部、EP-07-01~08
**关联**: control-checklist M7
**测试证据**: `tests/e2e/full-game-4p.spec.ts`

---

> **Epic 完成标志**：control-checklist M4（原型 V1）与 M7（MVP 可玩）全部验收标准通过。
