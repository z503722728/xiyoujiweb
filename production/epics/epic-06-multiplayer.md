# EP-06：联机系统

> Epic ID: EP-06
> 优先级: P1
> 架构层: 玩法层（server）
> GDD: GDD-5 联机系统
> 里程碑: M3（通信骨架）/ M5（掉线重连）/ M6（性能压测）
> Story 数: 10
> 预估故事点: 34

---

## Epic 描述

在 `packages/server/src/` 下实现 GDD-5 联机系统全部功能：WebSocket 通信层、房间管理（创建/邀请码/座位/准备/开始）、GameSession（聚合 GDD-1~4 状态）、状态同步引擎（公共广播 + 私有同步 + 全量快照 + 增量更新）、防作弊校验（5 道）、掉线重连（ADR-005）、出牌超时计时器。这是后端的核心 Epic。

**关联文档**：
- GDD-5 §2 房间、§3 状态同步、§5 消息协议、§6 防作弊、§8 超时/串行化
- ADR-002（Node.js + ws）、ADR-005（掉线重连）
- architecture.md §4 后端架构、§9 安全架构
- control-checklist.md §4 里程碑 M3/M5/M6

**验收标准（Epic 级）**：
- [ ] 房间管理全流程跑通（创建→加入→准备→开始→游戏→结算→再来一局）
- [ ] 5 道防作弊校验全部实现
- [ ] 掉线重连（ADR-005）实现 + 原型 V2 验证通过
- [ ] 12 人性能压测（原型 V3）达标
- [ ] 消息序列号机制工作正常

---

## Part 1：通信骨架 + 房间管理（M3）

### EP-06-01：WebSocket 通信层 — network/server

**故事点**: 3
**描述**: 实现 WebSocket 服务端通信层。连接管理、消息收发、心跳检测（30s ping / 60s 超时）、消息反序列化 + Zod 校验、序列号分配。

**接受条件**:
- [ ] `WebSocketServer` 基于 ws 8.x，监听 :3000
- [ ] 连接建立时分配 connectionId（UUID）
- [ ] 消息反序列化：JSON → 消息对象（GDD-5 §5 格式）
- [ ] Zod schema 校验：格式异常的消息拒绝 + 记日志（GDD-5 §6.4）
- [ ] 心跳：30s 发送 PING，60s 未响应判定掉线
- [ ] 消息序列号：每条出站消息递增 seq
- [ ] 单线程事件循环串行化（GDD-5 §8.1）：同房间请求排队处理
- [ ] 消息分发器：按 MessageType 路由到处理器

**依赖**: EP-01-06（server 脚手架）、EP-01-03（shared 协议类型）
**关联**: GDD-5 §5（消息协议）、§8.1（串行化）、§8.2（心跳）、ADR-002
**测试证据**: `tests/integration/ws-server.test.ts`
**ADR**: ADR-002

---

### EP-06-02：房间管理 — rooms/room-manager

**故事点**: 4
**描述**: 实现 RoomManager 房间管理。房间生命周期（创建/加入/离开/准备/开始/关闭）、6 位邀请码生成、4-12 人弹性座位分配、房主权限与转移。

**接受条件**:
- [ ] `createRoom(hostName, maxPlayers): Room` — 生成 roomId + 6 位邀请码（30 字符集，GDD-5 §2.2）
- [ ] `joinRoom(inviteCode, playerName): JoinResult` — 邀请码 → roomId 索引查找
- [ ] 座位分配：4-12 人弹性，空位自动填充（GDD-5 §2.3）
- [ ] `setReady(roomId, seat, isReady)` — 准备状态切换
- [ ] `startGame(roomId)` — 校验 ≥4 人 + 全员准备 + 房主权限 → IN_GAME
- [ ] `leaveRoom(roomId, seat)` — 离开，房主离开则转移权限（GDD-5 §2.4、§8.4）
- [ ] `closeRoom(roomId)` — 关闭房间
- [ ] 房间状态机：WAITING → IN_GAME → GAME_OVER → WAITING（再来一局，GDD-5 §8.6）
- [ ] 邀请码碰撞检测 + 重新生成
- [ ] 房主掉线 5 分钟无人则关闭房间（GDD-5 §8.4）

**依赖**: EP-06-01
**关联**: GDD-5 §2（全部）、支柱 5（房间邀请制）
**测试证据**: `tests/integration/room-manager.test.ts`

---

### EP-06-03：GameSession — game/game-session

**故事点**: 4
**描述**: 实现 GameSession 单局会话，聚合 GDD-1~4 全部状态。持有牌堆/手牌/计分/回合状态，提供 handlePlayAction / handlePassAction / getPublicState / getPrivateState / getFullSnapshot 方法。

**接受条件**:
- [ ] GameSession 持有：deck/drawPile/hands/scoreBoard/tableState/turnFlow/turnTimer/sequenceCounter
- [ ] `initGame(room)` — 调用 game-core 初始化牌堆、发牌、选择起始玩家
- [ ] `handlePlayAction(seat, action)` — 调用防作弊校验 → game-core 纯函数 → 更新状态
- [ ] `handlePassAction(seat)` — 调用 game-core orchestratePass → executePassChain
- [ ] `getPlayableCards(seat)` — 调用 game-core getPlayableCards
- [ ] `getPublicState()` — 构建 PublicGameState（GDD-5 §3.2）
- [ ] `getPrivateState(seat)` — 构建 PrivateGameState（手牌，GDD-5 §3.3）
- [ ] `getFullSnapshot()` — 构建 GameStateSnapshot（重连用，GDD-5 §3.1）
- [ ] GameSession 与 Room 绑定，局结束后销毁，Room 保留

**依赖**: EP-02~05 全部 game-core 模块、EP-06-02
**关联**: architecture.md §4.3、GDD-5 §3
**测试证据**: `tests/integration/game-session.test.ts`

---

### EP-06-04：状态同步引擎 — sync/state-sync-engine

**故事点**: 4
**描述**: 实现 StateSyncEngine 状态同步引擎。分区同步：公共状态广播（全体含脱身玩家）+ 私有状态定向同步（手牌仅发本人）+ 全量快照（重连用）+ 增量更新（仅传变更字段）。方向变更有序同步。

**接受条件**:
- [ ] `broadcastPublicState(room, session)` — 公共状态广播全员（GDD-5 §3.4）
- [ ] `syncPrivateState(room, seat, session)` — 手牌私有同步仅发本人（GDD-5 §3.3）
- [ ] `sendFullSnapshot(room, seat, session)` — 全量快照重连用（GDD-5 §3.1）
- [ ] `syncDirectionChange(room, newDirection, triggeredBy, nextSeat)` — 方向变更消息先于出牌权消息（GDD-3 §8.2、GDD-5 §3.5）
- [ ] 增量更新：STATE_PUBLIC 仅传变更字段（GDD-5 §5.5）
- [ ] 牌数据仅传 cardId，客户端维护 cardId→Card 映射（GDD-5 §5.5 优化）
- [ ] 公共状态哈希：心跳附带公共状态哈希，客户端比对不一致请求快照（GDD-5 §8.2）
- [ ] 序列号保证消息有序处理
- [ ] 单条 STATE_PUBLIC ≤ 4KB（12 人场景）

**依赖**: EP-06-03
**关联**: GDD-5 §3（全部）、§5.5（优化）、§8.2（哈希校验）
**测试证据**: `tests/integration/state-sync.test.ts`
**ADR**: ADR-002

---

## Part 2：防作弊与掉线重连（M5）

### EP-06-05：防作弊校验层 — anti-cheat/validator

**故事点**: 4
**描述**: 实现 5 道防作弊校验。所有客户端动作请求经 5 道校验全过才放行，校验失败记日志 + 拒绝。

**接受条件**:
- [ ] ① `validateTurn(seat, currentPlayerSeat)` — 请求者是否 == 当前出牌玩家（GDD-5 §6.1）
- [ ] ② `validateCardOwnership(seat, cardIds, hands)` — 请求的牌是否在该玩家手牌中（GDD-5 §6.2）
- [ ] ③ `validatePlayLegality(playAction, tableState)` — 出牌是否满足 GDD-3 规则（调用 game-core validatePlay）（GDD-5 §6.3）
- [ ] ④ `validateWildTransform(wildCards, transforms)` — 万能牌化身声明是否合法（GDD-5 §6.5、GDD-1 §6.5）
- [ ] ⑤ `validatePass(seat, hand, tableState)` — 弃牌时是否确实无法出牌（可选防恶意，GDD-5 §6.6）
- [ ] 5 道校验编排：任一失败即拒绝，返回 PlayRejectReason
- [ ] 校验失败记日志（含 seat/action/reason/timestamp）
- [ ] 客户端无规则判定代码（代码审查确认）

**依赖**: EP-04-02、EP-02-04、EP-06-03
**关联**: GDD-5 §6（全部）、architecture.md §9.1
**测试证据**: `tests/integration/anti-cheat.test.ts` — 5 道校验全过 + 各道失败场景
**ADR**: ADR-002（服务端权威）

---

### EP-06-06：掉线处理 — rooms/disconnect-handler

**故事点**: 3
**描述**: 实现 ADR-005 掉线处理方案。掉线不暂停游戏，标记离线，等待重连。轮到出牌时 60s 超时自动弃牌（FORCE_PASS）。

**接受条件**:
- [ ] `handleDisconnect(connectionId)` — 标记 isOnline=false，广播 PLAYER_DISCONNECTED（ADR-005）
- [ ] 他人回合掉线：游戏继续，等待重连（无超时）
- [ ] 自己回合掉线：60s 出牌计时器继续，超时自动弃牌（FORCE_PASS，GDD-5 §8.5）
- [ ] 房间大厅掉线：保留座位 5 分钟，超时移除（GDD-5 §8.4）
- [ ] 掉线不暂停游戏（其他玩家正常进行）
- [ ] 座位保留至局末（游戏中不移除）
- [ ] 频繁掉线检测：5 次/局或累计 3 分钟 → 缩短超时至 30s（ADR-005）

**依赖**: EP-06-02、EP-06-03
**关联**: GDD-5 §4、§8.4~8.5、ADR-005
**测试证据**: `tests/integration/disconnect-handler.test.ts`
**ADR**: ADR-005

---

### EP-06-07：重连机制 — rooms/reconnect-handler

**故事点**: 3
**描述**: 实现 ADR-005 重连机制。重连令牌验证 + 全量快照恢复 + 广播重连通知。

**接受条件**:
- [ ] 加入房间时生成 reconnectToken（UUID），通过 STATE_PRIVATE 发给客户端（ADR-005）
- [ ] 客户端存 sessionStorage（ADR-005）
- [ ] `handleReconnect(connectionId, roomId, seatIndex, reconnectToken)` — 校验 token 匹配
- [ ] 重连身份验证失败返回 SEAT_MISMATCH（ADR-005）
- [ ] 重连成功：恢复 isOnline=true，发送全量快照（STATE_SNAPSHOT）
- [ ] 广播 PLAYER_RECONNECTED 通知
- [ ] 若该玩家有出牌权且计时器在运行，恢复剩余时间（不重置）
- [ ] 重连成功率目标 > 95%，恢复时间 < 5s（原型 V2 验证）

**依赖**: EP-06-06、EP-06-04
**关联**: GDD-5 §4、ADR-005
**测试证据**: `tests/integration/reconnect.test.ts` — 原型 V2 验证场景
**ADR**: ADR-005

---

### EP-06-08：出牌超时计时器 — game/turn-timer

**故事点**: 2
**描述**: 实现出牌超时机制。轮到玩家出牌时启动 60s 计时器，超时自动弃牌（FORCE_PASS）。重连时恢复剩余时间。

**接受条件**:
- [ ] TURN_NOTIFICATION 发送时启动 60s 计时器（GDD-5 §8.5）
- [ ] 超时触发 FORCE_PASS（调用 handlePassAction）
- [ ] 玩家主动出牌/弃牌时清除计时器
- [ ] 重连时恢复剩余时间（计算已过时间，剩余时间继续）
- [ ] 计时器与 GameSession 生命周期绑定（局结束清除全部计时器）
- [ ] 频繁掉线玩家缩短至 30s（ADR-005）

**依赖**: EP-06-03、EP-06-06
**关联**: GDD-5 §8.5、ADR-005
**测试证据**: `tests/integration/turn-timer.test.ts`

---

## Part 3：性能验证（M6）

### EP-06-09：12 人性能压测 — benchmarks/stress-test

**故事点**: 4
**描述**: 实现 12 人满桌性能压测方案（原型 V3）。模拟 12 个 WebSocket 客户端连接同一房间，完整对局跑通，测量帧率/消息体积/内存。

**接受条件**:
- [ ] 压测脚本：12 个模拟客户端连接，模拟完整对局流程
- [ ] 测量：Canvas 帧率（目标 60fps，下限 30fps，Intel UHD 集显）
- [ ] 测量：单条 STATE_PUBLIC 消息体积 ≤ 4KB
- [ ] 测量：单房间内存 ≤ 2MB
- [ ] 增量更新优化效果验证（对比全量 vs 增量消息体积）
- [ ] 压测报告：含各项指标实测值与目标值对比

**依赖**: EP-06-01~08
**关联**: control-checklist M6、architecture-review §3 V3
**测试证据**: `production/prototypes/v3-perf-benchmark.md` + `tests/benchmarks/stress-12p.test.ts`

---

### EP-06-10：再来一局流程 — game/rematch

**故事点**: 3
**描述**: 实现游戏结束后的"再来一局"流程。GAME_OVER 状态下房主可发起再来一局，重置 GameSession，保留 Room 与玩家。

**接受条件**:
- [ ] GAME_OVER 状态下房主可发起 REMATCH（GDD-5 §8.6）
- [ ] 销毁旧 GameSession，创建新 GameSession
- [ ] 玩家座位保留，可选择重新准备
- [ ] Room 状态 GAME_OVER → WAITING（等待准备）
- [ ] 不参与的玩家保留观战或离开
- [ ] 计分板可保留历史记录（多局累计，如需）

**依赖**: EP-06-02、EP-06-03
**关联**: GDD-5 §8.6
**测试证据**: `tests/integration/rematch.test.ts`

---

> **Epic 完成标志**：control-checklist M3/M5/M6 全部验收标准通过。原型 V2（重连）与 V3（性能）验证通过。
