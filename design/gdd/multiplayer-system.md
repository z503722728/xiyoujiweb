# GDD-5：联机系统

> 文档编号：GDD-SYS-005  
> 系统：联机系统（Multiplayer System）  
> 策划：文策渊（design-strategist）  
> 依赖：GDD-1 牌堆系统、GDD-2 计分系统、GDD-3 出牌系统、GDD-4 回合流程系统  
> 被依赖：GDD-6 UX规格系统  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 1. 系统概述与职责

### 1.1 职责定义

联机系统是游戏的**网络与同步层**。它负责：

1. **房间管理**——创建、邀请码加入、房主权限、准备/开始、4-12 人弹性适配。
2. **状态同步**——手牌私有同步、公共状态广播、出牌方向全局同步。
3. **消息协议**——WebSocket 消息类型定义、格式、时序。
4. **防作弊机制**——服务端权威判定，客户端仅展示。
5. **掉线处理框架**——WAIT_RECONNECT + 超时 FORCE_PASS 方案（7.5 已确认，ADR-005）。

### 1.2 系统边界

| 职责范围内 | 职责范围外 |
|------------|------------|
| WebSocket 连接管理 | 具体网络库选型（→ Phase 3 技术架构） |
| 房间状态管理 | 游戏逻辑判定（→ GDD-1~4） |
| 消息序列化/反序列化 | UI 渲染（→ GDD-6） |
| 状态同步策略 | 掉线重连具体实现（→ Phase 3） |
| 防作弊架构定义 | 服务器部署架构（→ Phase 3） |
| 出牌方向全局同步 | 反序列化安全（→ Phase 3 安全评审） |

### 1.3 设计对齐

- **支柱 5（社交即桌，轻量即玩）**：房间邀请制，无账号系统，输入邀请码即加入。
- **已确认决策 7.4**：脱身玩家可观战不可看牌——需在状态同步中实现数据隔离。
- **已确认决策 7.5**：掉线重连采用 WAIT_RECONNECT + 超时 60s FORCE_PASS 方案，重连使用全量快照恢复 + reconnectToken 验证。

### 1.4 架构原则：服务端权威

```
客户端（浏览器）                    服务端（WebSocket Server）
┌──────────────┐                  ┌──────────────────────┐
│  UI 渲染      │  ← 状态推送 ←   │  游戏逻辑（GDD-1~4）   │
│  用户操作     │  → 动作请求 →   │  权威判定              │
│  本地缓存     │                 │  状态管理              │
│  （仅展示用）  │                 │  防作弊校验            │
└──────────────┘                  └──────────────────────┘
```

**核心原则**：
- **所有游戏逻辑在服务端执行**：发牌、出牌判定、克制关系、计分、终局判定等。
- **客户端仅发送动作请求**：出牌、弃牌、万能牌化身声明、技能牌使用。
- **客户端仅接收状态推送**：手牌（私有）、公共状态（场上牌、分数、方向等）。
- **客户端不做任何规则判定**：不判定能否出牌、不计算分数、不判定胜负。

---

## 2. 房间管理

### 2.1 房间数据结构

```typescript
interface Room {
  /** 房间唯一 ID（服务端生成） */
  roomId: string;
  /** 邀请码（6位字母数字，用户可读） */
  inviteCode: string;
  /** 房主座位号 */
  hostSeat: number;
  /** 房间状态 */
  roomState: 'WAITING' | 'IN_GAME' | 'GAME_OVER';
  /** 当前玩家列表 */
  players: RoomPlayer[];
  /** 最大玩家数（4-12） */
  maxPlayers: number;
  /** 最小玩家数（4） */
  minPlayers: number;
  /** 房间创建时间 */
  createdAt: number;
  /** 当前游戏会话 ID（每局唯一） */
  currentGameId: string | null;
}

interface RoomPlayer {
  seatIndex: number;
  displayName: string;
  /** WebSocket 连接 ID */
  connectionId: string;
  isReady: boolean;
  isHost: boolean;
  isOnline: boolean;
  /** 加入时间 */
  joinedAt: number;
}
```

### 2.2 房间创建

```typescript
function createRoom(hostName: string, maxPlayers: number): Room {
  return {
    roomId: generateUUID(),
    inviteCode: generateInviteCode(), // 6位大写字母+数字，如 "X7K2MP"
    hostSeat: 0,
    roomState: 'WAITING',
    players: [{
      seatIndex: 0,
      displayName: hostName,
      connectionId: getCurrentConnectionId(),
      isReady: true, // 房主默认准备
      isHost: true,
      isOnline: true,
      joinedAt: Date.now(),
    }],
    maxPlayers: clamp(maxPlayers, 4, 12),
    minPlayers: 4,
    createdAt: Date.now(),
    currentGameId: null,
  };
}
```

**邀请码规则**：
- 6 位大写字母 + 数字（去除易混淆字符 0/O/1/I/L）。
- 字符集：`ABCDEFGHJKMNPQRSTUVWXYZ23456789`（30 字符）。
- 组合数：30^6 ≈ 7.29 亿，碰撞率极低，无需查重（碰撞时重新生成）。

### 2.3 邀请码加入

```typescript
function joinRoom(
  inviteCode: string,
  playerName: string
): JoinResult {
  const room = findRoomByInviteCode(inviteCode);

  if (!room) {
    return { success: false, error: 'ROOM_NOT_FOUND' };
  }
  if (room.roomState !== 'WAITING') {
    return { success: false, error: 'GAME_IN_PROGRESS' };
  }
  if (room.players.length >= room.maxPlayers) {
    return { success: false, error: 'ROOM_FULL' };
  }

  // 分配座位号
  const seatIndex = room.players.length;
  room.players.push({
    seatIndex,
    displayName: playerName,
    connectionId: getCurrentConnectionId(),
    isReady: false,
    isHost: false,
    isOnline: true,
    joinedAt: Date.now(),
  });

  return { success: true, room, seatIndex };
}
```

### 2.4 房主权限

```typescript
interface HostPermissions {
  canStartGame: boolean;        // 开始游戏（需所有人准备）
  canKickPlayer: boolean;       // 踢出玩家
  canCloseRoom: boolean;         // 关闭房间
  canSetMaxPlayers: boolean;    // 设置最大玩家数（仅在 WAITING 状态）
  canReconfigureRules: boolean; // 配置规则（扩展版本）
}
```

**开始游戏条件**：
- 所有在线玩家均已准备（`isReady === true`）。
- 玩家数 ≥ 4（`minPlayers`）。
- 房间状态为 `WAITING`。

### 2.5 4-12 人弹性适配

```typescript
function calculateDeckCount(playerCount: number): number {
  return Math.ceil(playerCount / 4); // GDD-1 §3.1
}
```

| 玩家数 | 牌堆副数 | 总牌数 | 底牌数 | 备注 |
|--------|----------|--------|--------|------|
| 4 | 1 | 55 | 34 | 最小配置 |
| 5-8 | 2 | 110 | 84~69 | 中型配置 |
| 9-12 | 3 | 165 | 119~104 | 最大配置 |

**网络适配**：12 人时每回合状态同步的数据量增大（12 个玩家的公共状态），需优化消息体积（见 §5.3 消息压缩）。

---

## 3. 状态同步机制

### 3.1 同步模型

采用**增量状态同步**模型：

- **全量同步**：游戏开始时、重连时，发送完整状态快照。
- **增量同步**：每次状态变更时，仅发送变更部分。
- **私有同步**：每位玩家的手牌仅同步给该玩家自己。
- **公共广播**：公共状态变更广播给所有在线玩家（含脱身玩家）。

### 3.2 状态分区

```typescript
interface GameStateSnapshot {
  // —— 公共状态（广播给所有人，含脱身玩家） ——
  public: PublicGameState;

  // —— 私有状态（仅同步给对应玩家） ——
  private: PrivateGameState;
}

interface PublicGameState {
  /** 当前游戏阶段 */
  phase: GamePhase;
  /** 当前出牌玩家 */
  currentPlayerSeat: number;
  /** 出牌方向 */
  direction: PlayDirection;
  /** 是否回合首牌 */
  isFirstPlayOfRound: boolean;
  /** 场上已打出的牌（公共可见） */
  tableCards: Card[];
  /** 当前 topCard（公共可见） */
  topCard: Card | null;
  /** 各玩家公开信息 */
  players: PublicPlayerInfo[];
  /** 回合计数 */
  roundCount: number;
}

interface PublicPlayerInfo {
  seatIndex: number;
  displayName: string;
  /** 手牌数量（数量可见，内容不可见） */
  handCardCount: number;
  /** 惩罚分数 */
  penaltyScore: number;
  /** 是否已脱身 */
  isEscaped: boolean;
  /** 脱身顺序 */
  escapeOrder: number | null;
  /** 是否在线 */
  isOnline: boolean;
  // 注意：不包含手牌内容
}

interface PrivateGameState {
  /** 该玩家自己的手牌 */
  myHand: Card[];
  /** 该玩家的座位号 */
  mySeat: number;
}
```

### 3.3 手牌私有同步

```typescript
function syncPrivateState(
  playerId: string,
  seatIndex: number,
  hand: Card[]
): WebSocketMessage {
  return {
    type: 'STATE_PRIVATE',
    targetPlayer: playerId, // 仅发送给指定玩家
    payload: {
      myHand: hand.map(c => serializeCard(c)),
      mySeat: seatIndex,
    },
    timestamp: Date.now(),
  };
}
```

**安全要求**：服务端必须确保手牌数据**仅发送给对应玩家**。脱身玩家不接收任何活跃玩家的手牌数据（7.4 已确认）。

### 3.4 公共状态广播

```typescript
function broadcastPublicState(room: Room, gameState: PublicGameState): void {
  const message: WebSocketMessage = {
    type: 'STATE_PUBLIC',
    targetPlayer: 'BROADCAST', // 广播给房间内所有在线玩家
    payload: gameState,
    timestamp: Date.now(),
  };

  for (const player of room.players) {
    if (player.isOnline) {
      sendToPlayer(player.connectionId, message);
    }
  }
}
```

### 3.5 出牌方向全局同步（GDD-3 §8.2 交付需求）

出牌方向的变更是全局共享状态，需特殊同步处理：

```typescript
function syncDirectionChange(
  room: Room,
  newDirection: PlayDirection,
  triggeredBy: number,
  nextPlayerSeat: number
): void {
  // 方向变更消息必须在下一位玩家的出牌权消息之前发送
  const directionMessage: WebSocketMessage = {
    type: 'DIRECTION_CHANGED',
    targetPlayer: 'BROADCAST',
    payload: {
      newDirection,
      triggeredBy,
      nextPlayerSeat,
    },
    timestamp: Date.now(),
    // 序列号确保有序处理
    sequenceNumber: getNextSequenceNumber(),
  };

  broadcastToRoom(room, directionMessage);
}
```

**同步保证**：
- 方向变更消息和出牌权消息共享一个序列号空间，确保客户端按序处理。
- 服务端在发送方向变更后，才发送"轮到你出牌"的消息。
- 客户端在收到方向变更前，不应响应"轮到你出牌"的消息（使用序列号校验）。

---

## 4. 掉线处理框架

> **状态**：7.5 已确认。方案为 WAIT_RECONNECT + 超时 FORCE_PASS，由 ADR-005 确认（程基岩，Phase 3 技术架构阶段）。不采用 AI 托管（AI_BOT）——复杂度高且影响公平。

### 4.1 掉线检测

```typescript
interface DisconnectDetector {
  /** 心跳间隔（秒） */
  heartbeatInterval: 30;
  /** 超时阈值（秒），超过则判定掉线 */
  timeoutThreshold: 60;

  /** 检测玩家掉线 */
  checkPlayerConnection(playerId: string): 'ONLINE' | 'DISCONNECTED';

  /** 掉线回调 */
  onDisconnect: (playerId: string, room: Room) => void;
}
```

### 4.2 掉线处理接口（已确认方案）

```typescript
interface DisconnectHandler {
  /**
   * 玩家掉线时的处理策略（7.5 已确认）
   * 最终方案：WAIT_RECONNECT + 超时 60s FORCE_PASS
   *   - 等待玩家重连，超时后自动弃牌
   *   - 不采用 AI_BOT（复杂度高且影响公平）
   */
  handleDisconnect(playerSeat: number, room: Room): DisconnectAction;

  /**
   * 玩家重连时的处理策略（7.5 已确认）
   * 最终方案：RESTORE_STATE（全量快照恢复）
   *   - 重连后服务端发送完整 GameStateSnapshot
   *   - 客户端恢复手牌与游戏状态
   *   - 使用 reconnectToken 验证身份（存入 sessionStorage，无账号系统适配）
   */
  handleReconnect(playerSeat: number, room: Room, reconnectToken: string): ReconnectAction;
}

interface DisconnectAction {
  /** 最终方案：WAIT_RECONNECT，超时后切换为 FORCE_PASS */
  strategy: 'WAIT_RECONNECT';
  /** 等待重连的超时时间：60 秒（复用 GDD-5 §8.5 出牌超时机制） */
  timeoutMs: 60000;
  /** 超时后的自动处理：FORCE_PASS（自动弃牌） */
  onTimeout: 'FORCE_PASS';
}

interface ReconnectAction {
  /** 最终方案：RESTORE_STATE（全量快照恢复） */
  strategy: 'RESTORE_STATE';
  /** 需要全量状态同步 */
  fullSnapshotRequired: true;
  /** 重连身份验证 token */
  reconnectToken: string;
}
```

**座位保留规则**：
- 游戏中掉线：保留座位至局末，超时 60s 后自动弃牌但不移除座位。
- 大厅阶段掉线：保留座位 5 分钟，超时后移除。
- 重连身份验证：掉线时服务端生成 reconnectToken 并下发客户端存入 sessionStorage；重连时携带 token 验证身份与座位归属。

### 4.3 掉线期间的回合处理（已确认）

```typescript
/**
 * 当掉线玩家轮到出牌时的处理（7.5 已确认）
 * 最终方案：等待超时 60s 后自动弃牌（FORCE_PASS）
 * 复用 GDD-5 §8.5 出牌超时机制
 */
function handleDisconnectedPlayerTurn(
  playerSeat: number,
  turnFlowState: TurnFlowState
): TurnFlowState {
  // 启动 60 秒出牌计时器（同 GDD-5 §8.5）
  // 超时后自动执行 handlePassAction()（弃牌）
  // 若玩家在超时前重连，恢复正常出牌流程
  return turnFlowState;
}
```

---

## 5. 消息协议定义

### 5.1 消息格式

```typescript
interface WebSocketMessage {
  /** 消息类型 */
  type: MessageType;
  /** 目标玩家 ID，'BROADCAST' 表示广播 */
  targetPlayer: string;
  /** 消息内容 */
  payload: any;
  /** 时间戳 */
  timestamp: number;
  /** 消息序列号（用于有序处理） */
  sequenceNumber: number;
}

enum MessageType {
  // —— 房间相关 ——
  ROOM_CREATED       = 'ROOM_CREATED',
  ROOM_JOINED        = 'ROOM_JOINED',
  ROOM_UPDATED       = 'ROOM_UPDATED',
  ROOM_CLOSED        = 'ROOM_CLOSED',
  PLAYER_READY       = 'PLAYER_READY',
  GAME_STARTING      = 'GAME_STARTING',

  // —— 状态同步 ——
  STATE_PRIVATE      = 'STATE_PRIVATE',
  STATE_PUBLIC       = 'STATE_PUBLIC',
  STATE_SNAPSHOT     = 'STATE_SNAPSHOT',    // 全量快照（重连用）
  DIRECTION_CHANGED  = 'DIRECTION_CHANGED',

  // —— 玩家动作 ——
  ACTION_PLAY        = 'ACTION_PLAY',       // 出牌请求
  ACTION_PASS        = 'ACTION_PASS',       // 弃牌请求
  ACTION_WILD_TRANSFORM = 'ACTION_WILD_TRANSFORM', // 万能牌化身声明

  // —— 动作结果 ——
  PLAY_RESULT        = 'PLAY_RESULT',       // 出牌结果（成功/失败）
  TURN_NOTIFICATION  = 'TURN_NOTIFICATION',  // "轮到你出牌"
  ESCAPE_NOTIFICATION = 'ESCAPE_NOTIFICATION', // 某玩家脱身
  PASS_RESULT        = 'PASS_RESULT',       // 弃牌结果
  GAME_OVER          = 'GAME_OVER',          // 游戏结束

  // —— 错误 ——
  ERROR              = 'ERROR',

  // —— 系统心跳 ——
  HEARTBEAT          = 'HEARTBEAT',
  HEARTBEAT_ACK      = 'HEARTBEAT_ACK',
}
```

### 5.2 客户端→服务端消息

```typescript
// 出牌请求
interface ActionPlayMessage {
  type: 'ACTION_PLAY';
  payload: {
    cards: CardRef[];           // 要出的牌的 cardId 列表
    wildTransforms?: WildTransformRef[]; // 万能牌化身声明
  };
}

// 弃牌请求
interface ActionPassMessage {
  type: 'ACTION_PASS';
  payload: {};
}

// 准备
interface PlayerReadyMessage {
  type: 'PLAYER_READY';
  payload: { isReady: boolean };
}
```

### 5.3 服务端→客户端消息

```typescript
// 出牌结果推送（广播）
interface PlayResultMessage {
  type: 'PLAY_RESULT';
  payload: {
    playerSeat: number;
    cardsPlayed: Card[];        // 打出的牌（公共可见）
    newTopCard: Card | null;
    skillEffect?: 'SKIP' | 'REVERSE';
    triggersEscape: boolean;
    escapedPlayer?: number;
  };
}

// 轮到出牌通知（私有）
interface TurnNotificationMessage {
  type: 'TURN_NOTIFICATION';
  targetPlayer: string;         // 仅发送给当前出牌玩家
  payload: {
    yourSeat: number;
    topCard: Card | null;
    isFirstPlayOfRound: boolean;
    /** 可出牌列表（cardId 数组，供客户端高亮，但判定权在服务端） */
    playableCardIds: string[];
  };
}

// 弃牌结果推送（广播）
interface PassResultMessage {
  type: 'PASS_RESULT';
  payload: {
    passingPlayer: number;
    penaltyScore: number;
    cardsCleared: number;
    /** 全场摸牌后的新手牌（仅发送给对应玩家） */
    drawnCards?: DrawNotification[];
  };
}

// 游戏结束（广播）
interface GameOverMessage {
  type: 'GAME_OVER';
  payload: {
    finalRanking: PlayerScoreState[];
    winner: number;
    reason: string;
  };
}
```

### 5.4 消息时序

```
玩家回合开始：
  服务端 → 客户端[A]: TURN_NOTIFICATION (含 playableCardIds)
  服务端 → 全体: STATE_PUBLIC (currentPlayerSeat = A)

玩家出牌：
  客户端[A] → 服务端: ACTION_PLAY (cardIds)
  服务端 → 全体: PLAY_RESULT (cardsPlayed, newTopCard, ...)
  服务端 → 全体: STATE_PUBLIC (更新后的公共状态)
  服务端 → 客户端[A]: STATE_PRIVATE (新手牌)
  服务端 → 客户端[B]: TURN_NOTIFICATION (轮到 B)

技能牌 2 触发：
  客户端[A] → 服务端: ACTION_PLAY (cardId = 2)
  服务端 → 全体: DIRECTION_CHANGED (newDirection, nextPlayerSeat)
  服务端 → 全体: PLAY_RESULT (skillEffect = 'REVERSE')
  服务端 → 客户端[上一位]: TURN_NOTIFICATION

玩家弃牌：
  客户端[A] → 服务端: ACTION_PASS
  服务端 → 全体: PASS_RESULT (penaltyScore, cardsCleared)
  服务端 → 各活跃玩家: STATE_PRIVATE (摸到的新牌)
  服务端 → 全体: STATE_PUBLIC (清空 tableCards, newRound)
  服务端 → 客户端[A]: TURN_NOTIFICATION (新回合起始)
```

### 5.5 消息体积优化

大桌（12 人）时公共状态较大，优化策略：

| 优化项 | 方法 |
|--------|------|
| 牌数据压缩 | 只传 cardId，客户端维护 cardId→Card 映射表 |
| 增量更新 | 仅传变更字段，非全量公共状态 |
| 玩家信息精简 | PublicPlayerInfo 仅含必要字段（不含手牌内容） |
| 序列化格式 | JSON（开发期）→ MessagePack/Protobuf（优化期） |

---

## 6. 防作弊机制

### 6.1 服务端权威原则

**所有游戏逻辑在服务端执行，客户端不可信**：

| 操作 | 服务端负责 | 客户端负责 |
|------|------------|------------|
| 发牌 | ✓ 权威执行 | ✗ 仅接收结果 |
| 洗牌 | ✓ 权威执行 | ✗ 不参与 |
| 出牌合法性 | ✓ 权威判定 | ✗ 仅发送请求 |
| 克制关系 | ✓ 权威判定 | ✗ 仅展示结果 |
| 计分 | ✓ 权威计算 | ✗ 仅展示分数 |
| 终局判定 | ✓ 权威判定 | ✗ 仅展示结果 |
| 方向管理 | ✓ 权威管理 | ✗ 仅展示方向 |
| 万能牌化身 | ✓ 权威校验 | ✗ 仅发送声明 |

### 6.2 客户端可信度

客户端**仅作为展示层和输入层**：

- **可做**：渲染 UI、播放动画、本地排序手牌（仅展示用）、高亮可出牌（提示用，实际判定在服务端）。
- **不可做**：判定能否出牌、计算分数、修改任何游戏状态、访问其他玩家手牌。

### 6.3 防作弊校验点

```typescript
interface AntiCheatChecks {
  /** 出牌时校验：牌是否在玩家手中 */
  validateCardOwnership(playerSeat: number, cardIds: string[]): boolean;

  /** 出牌时校验：是否轮到该玩家 */
  validateTurn(playerSeat: number, currentPlayerSeat: number): boolean;

  /** 出牌时校验：出牌是否合法（canBeat / 技能牌 / 万能牌化身） */
  validatePlayLegality(playAction: PlayAction, tableState: PlayTableState): boolean;

  /** 万能牌化身校验：化身声明是否合法 */
  validateWildTransform(transform: WildTransform): boolean;

  /** 弃牌时校验：是否确实无法出牌（可选，防止恶意弃牌） */
  validatePass(playerSeat: number, hand: Card[], topCard: Card | null): boolean;
}
```

### 6.4 已知攻击面与防护

| 攻击方式 | 描述 | 防护措施 |
|----------|------|----------|
| 篡改客户端手牌 | 修改内存中的手牌数据 | 服务端权威：手牌从服务端下发，出牌时服务端校验 cardId 归属 |
| 伪造出牌请求 | 发送非法出牌请求 | 服务端校验出牌合法性（canBeat、技能牌、万能牌化身） |
| 重放消息 | 重放之前的出牌消息 | 消息序列号 + 时间戳 + 当前回合校验 |
| 中间人窃取手牌 | 窃取其他玩家的私有消息 | 服务端确保私有消息仅发送给目标连接（WSS 加密） |
| 恶意断线获利 | 故意断线影响游戏 | 掉线处理策略：WAIT_RECONNECT + 超时 60s 自动弃牌（7.5 已确认，ADR-005），不采用 AI 托管 |

---

## 7. 数据接口定义

### 7.1 房间管理接口

```typescript
interface RoomManagementAPI {
  createRoom(hostName: string, maxPlayers: number): Room;
  joinRoom(inviteCode: string, playerName: string): JoinResult;
  leaveRoom(roomId: string, seatIndex: number): void;
  setReady(roomId: string, seatIndex: number, isReady: boolean): void;
  startGame(roomId: string): GameStartResult;
  kickPlayer(roomId: string, targetSeat: number): void;
  closeRoom(roomId: string): void;
  getRoomState(roomId: string): Room;
}
```

### 7.2 状态同步接口

```typescript
interface StateSyncAPI {
  /** 发送私有状态给指定玩家 */
  syncPrivateState(playerId: string, seatIndex: number, hand: Card[]): void;

  /** 广播公共状态给房间内所有在线玩家 */
  broadcastPublicState(room: Room, gameState: PublicGameState): void;

  /** 发送全量快照（重连用） */
  sendFullSnapshot(playerId: string, snapshot: GameStateSnapshot): void;

  /** 发送方向变更（有序） */
  syncDirectionChange(room: Room, newDirection: PlayDirection, triggeredBy: number, nextPlayerSeat: number): void;
}
```

### 7.3 动作处理接口

```typescript
interface ActionHandlerAPI {
  /** 处理出牌请求 */
  handlePlayAction(room: Room, playerSeat: number, action: ActionPlayMessage): PlayResultEvent;

  /** 处理弃牌请求 */
  handlePassAction(room: Room, playerSeat: number): PassResultEvent;

  /** 处理万能牌化身声明 */
  handleWildTransform(room: Room, playerSeat: number, transform: WildTransform): PlayValidationResult;
}
```

---

## 8. 边缘情况

### 8.1 并发出牌冲突

**场景**：两位玩家几乎同时发送出牌请求（网络延迟导致）。

**处理方案**：
- 服务端使用**单线程事件循环**处理游戏逻辑，请求按到达顺序串行处理。
- 第一个请求处理完成后，第二个请求会被校验——若当前玩家已不是第二个请求的发送者，返回 `ERROR: NOT_YOUR_TURN`。
- 客户端收到 `NOT_YOUR_TURN` 错误后，刷新本地状态并等待 `TURN_NOTIFICATION`。

```typescript
function handleConcurrentPlay(room: Room, action: ActionPlayMessage): PlayResultEvent | ErrorMessage {
  const currentPlayer = getcurrentPlayerSeat(room);
  const senderSeat = getSeatByConnectionId(action.connectionId);

  if (senderSeat !== currentPlayer) {
    return { type: 'ERROR', payload: { code: 'NOT_YOUR_TURN', message: '当前不是你的回合' } };
  }

  // 串行处理出牌逻辑
  return processPlayAction(room, senderSeat, action);
}
```

### 8.2 状态不一致恢复

**场景**：因网络问题，客户端状态与服务端状态不一致（如丢消息、乱序）。

**处理方案**：
- **消息序列号**：每条消息带递增序列号，客户端检测到序列号跳跃时主动请求全量快照。
- **全量快照请求**：客户端可发送 `REQUEST_SNAPSHOT` 消息，服务端返回完整 `GameStateSnapshot`。
- **心跳校验**：心跳消息附带当前公共状态的哈希值，客户端比对本地哈希，不一致时请求快照。

```typescript
interface HeartbeatMessage {
  type: 'HEARTBEAT';
  payload: {
    /** 公共状态哈希（客户端比对用） */
    publicStateHash: string;
    /** 当前序列号 */
    sequenceNumber: number;
  };
}
```

### 8.3 房间满员

**场景**：玩家尝试加入已满的房间。

**处理方案**：
```typescript
if (room.players.length >= room.maxPlayers) {
  return {
    success: false,
    error: 'ROOM_FULL',
    message: `房间已满（${room.maxPlayers}/${room.maxPlayers}人）`,
  };
}
```

客户端收到 `ROOM_FULL` 错误后，UI 提示"房间已满"并提供返回/重新输入邀请码的选项。

### 8.4 房主掉线

**场景**：房主在 WAITING 阶段掉线。

**处理方案**：
- WAITING 阶段房主掉线：自动将房主权限转移给最早加入的在线玩家。若无其他在线玩家，5 分钟后自动关闭房间。
- IN_GAME 阶段房主掉线：游戏继续进行（房主权限在此阶段无实际作用），房主掉线按普通玩家掉线处理（§4 掉线框架）。
- GAME_OVER 阶段房主掉线：等待房主重连或超时后关闭房间。

### 8.5 玩家在出牌超时未操作

**场景**：轮到某玩家出牌，但该玩家长时间不操作（如离开了电脑）。

**处理方案**：
- 出牌计时器：每位玩家有出牌时限（建议 60 秒，大桌可延长至 90 秒）。
- 超时处理：超时后自动视为弃牌（PASS）。
- 计时器可在 UI 中显示倒计时（GDD-6 实现）。
- 每次轮到出牌时重置计时器。

```typescript
const TURN_TIMEOUT_MS = 60000; // 60 秒

function onTurnTimeout(room: Room, playerSeat: number): void {
  // 超时自动弃牌
  handlePassAction(room, playerSeat);
  // 推送超时通知
  broadcastToRoom(room, {
    type: 'PLAY_RESULT',
    payload: {
      playerSeat,
      timeout: true,
      result: 'AUTO_PASS',
    },
  });
}
```

### 8.6 多局连续游戏的状态重置

**场景**：一局游戏结束后，玩家选择"再来一局"，需要在同一房间内重置游戏状态。

**处理方案**：
- 游戏结束后，房间状态从 `GAME_OVER` 回到 `WAITING`。
- 清除上一局的游戏状态（手牌、计分板、场上牌等）。
- 保留房间配置（最大人数、玩家列表）。
- 需所有在线玩家重新准备后才能开始新局。
- 新局的起始玩家重新随机选择（不延续上一局的顺序）。

---

> **文档结束** — GDD-5 联机系统，待主理人评审。掉线处理框架（§4）已确认方案（7.5，ADR-005）。
