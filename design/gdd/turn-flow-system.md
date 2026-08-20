# GDD-4：回合流程系统

> 文档编号：GDD-SYS-004  
> 系统：回合流程系统（Turn Flow System）  
> 策划：文策渊（design-strategist）  
> 依赖：GDD-1 牌堆系统、GDD-2 计分系统、GDD-3 出牌系统  
> 被依赖：GDD-5 联机系统、GDD-6 UX规格系统  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 1. 系统概述与职责

### 1.1 职责定义

回合流程系统是游戏的**节奏编排器**。它负责：

1. **回合状态机管理**——维护游戏从开始到结束的状态流转。
2. **出牌方向管理**——顺时针/逆时针的切换与下一位玩家计算。
3. **起始玩家选择**——首回合随机，后续从弃牌者开始。
4. **脱身玩家跳过逻辑**——跳过已脱身玩家的回合。
5. **终局 2 人阶段流程**——终局触发后的特殊回合处理。
6. **弃牌流程编排**——协调出牌系统发出的 PassChainEvent 的步骤执行。

### 1.2 系统边界

| 职责范围内 | 职责范围外 |
|------------|------------|
| 回合状态机定义与流转 | 出牌合法性判定（→ GDD-3） |
| 下一位玩家计算 | 技能牌效果执行（→ GDD-3） |
| 出牌方向切换 | 计分数据存储（→ GDD-2） |
| 脱身跳过逻辑 | 牌堆/摸牌（→ GDD-1） |
| 终局阶段流程编排 | 消息协议与网络同步（→ GDD-5） |
| 弃牌流程步骤编排 | UI 展示（→ GDD-6） |

### 1.3 设计对齐

- **支柱 4（脱身即自由，终局即决战）**：脱身玩家跳过回合，终局 2 人阶段是决战。
- **已确认决策 7.3**：技能牌 A/2 任何时候可出，影响出牌权传递。
- **已确认决策 7.4**：脱身玩家可观战不可看牌。

---

## 2. 回合状态机

### 2.1 状态枚举

```typescript
enum GamePhase {
  WAITING        = 'WAITING',        // 等待玩家准备（房间阶段）
  DEALING        = 'DEALING',        // 发牌中
  ROUND_START    = 'ROUND_START',    // 回合开始（起始玩家准备出牌）
  PLAYING        = 'PLAYING',        // 出牌循环中
  PASS_RESOLVING = 'PASS_RESOLVING', // 弃牌处理中（计分+清场+摸牌）
  ENDGAME        = 'ENDGAME',        // 终局阶段（仅剩 2 人）
  GAME_OVER      = 'GAME_OVER',      // 游戏结束
}
```

### 2.2 状态流转图

```
WAITING → DEALING → ROUND_START → PLAYING
                                  │
                    ┌─────────────┼─────────────┐
                    ↓             ↓             ↓
              出牌成功         技能牌触发       弃牌
                    │             │             │
                    │             │             ↓
                    │             │      PASS_RESOLVING
                    │             │      ┌──────┴──────┐
                    │             │      ↓             ↓
                    │             │  活跃>2人      活跃=2人
                    │             │      │             │
                    │             │      ↓             ↓
                    │             │  ROUND_START    ENDGAME
                    │             │  (新回合)         │
                    │             │                   ↓
                    │             │            终局出牌循环
                    │             │                   │
                    │             │          ┌────────┤
                    │             │          ↓        ↓
                    │             │      出牌/脱身  弃牌→受罚
                    │             │          │        │
                    │             │          ↓        ↓
                    │             │      继续终局   GAME_OVER
                    │             │
                    └─────────────┴──────────┐
                         手牌清空→脱身        │
                              │              │
                    ┌─────────┴────────┐     │
                    ↓                  ↓     │
              活跃>2人            活跃=2人   │
              继续PLAYING          →ENDGAME  │
                                              │
                              全部脱身或终局结束 → GAME_OVER
```

### 2.3 状态流转规则

```typescript
interface TurnFlowState {
  currentPhase: GamePhase;
  /** 当前出牌方向 */
  direction: 'CLOCKWISE' | 'COUNTERCLOCKWISE';
  /** 当前持有出牌权的玩家座位号 */
  currentPlayerSeat: number;
  /** 所有玩家座位列表（按座位号排列） */
  playerSeats: number[];
  /** 活跃玩家列表（未脱身） */
  activePlayerSeats: number[];
  /** 当前回合是否为首次出牌阶段 */
  isFirstPlayOfRound: boolean;
  /** 当前回合已出牌的玩家序列 */
  playedThisRound: number[];
  /** 回合计数器（第几回合） */
  roundCount: number;
}
```

**状态转换函数**：

```typescript
function transitionPhase(
  state: TurnFlowState,
  trigger: TransitionTrigger
): TurnFlowState {
  switch (trigger) {
    case 'ALL_READY':
      // WAITING → DEALING
      state.currentPhase = GamePhase.DEALING;
      break;

    case 'DEAL_COMPLETE':
      // DEALING → ROUND_START
      state.currentPhase = GamePhase.ROUND_START;
      state.direction = 'CLOCKWISE';
      state.currentPlayerSeat = selectStartingPlayer(state.playerSeats.length);
      state.isFirstPlayOfRound = true;
      state.roundCount = 1;
      break;

    case 'FIRST_PLAY_MADE':
      // ROUND_START → PLAYING
      state.currentPhase = GamePhase.PLAYING;
      state.isFirstPlayOfRound = false;
      break;

    case 'PASS':
      // PLAYING → PASS_RESOLVING
      state.currentPhase = GamePhase.PASS_RESOLVING;
      break;

    case 'PASS_RESOLVED':
      // PASS_RESOLVING → ROUND_START 或 ENDGAME
      if (state.activePlayerSeats.length <= 2) {
        state.currentPhase = GamePhase.ENDGAME;
      } else {
        state.currentPhase = GamePhase.ROUND_START;
        state.roundCount += 1;
        state.isFirstPlayOfRound = true;
      }
      break;

    case 'ESCAPE_TRIGGERED':
      // 玩家脱身后检查终局
      if (state.activePlayerSeats.length <= 2) {
        state.currentPhase = GamePhase.ENDGAME;
      }
      break;

    case 'ENDGAME_PASS':
      // ENDGAME → GAME_OVER
      state.currentPhase = GamePhase.GAME_OVER;
      break;

    case 'ENDGAME_ESCAPE':
      // 终局中有人脱身 → 仅剩1人 → GAME_OVER
      state.currentPhase = GamePhase.GAME_OVER;
      break;
  }
  return state;
}
```

---

## 3. 出牌方向管理

### 3.1 方向状态

```typescript
type PlayDirection = 'CLOCKWISE' | 'COUNTERCLOCKWISE';

// 初始方向始终为顺时针
const INITIAL_DIRECTION: PlayDirection = 'CLOCKWISE';
```

### 3.2 下一位玩家计算

```typescript
/**
 * 计算下一位持有出牌权的活跃玩家。
 * 跳过已脱身的玩家。
 */
function getNextPlayer(
  currentSeat: number,
  direction: PlayDirection,
  activePlayerSeats: number[],
  totalSeats: number
): number {
  const step = direction === 'CLOCKWISE' ? 1 : -1;
  let nextSeat = (currentSeat + step + totalSeats) % totalSeats;

  // 跳过非活跃玩家（已脱身）
  while (!activePlayerSeats.includes(nextSeat)) {
    nextSeat = (nextSeat + step + totalSeats) % totalSeats;
  }

  return nextSeat;
}
```

### 3.3 方向切换（技能牌 2 触发）

```typescript
function reverseDirection(
  state: TurnFlowState,
  triggeredBy: number
): TurnFlowState {
  const previousDirection = state.direction;
  state.direction = state.direction === 'CLOCKWISE'
    ? 'COUNTERCLOCKWISE'
    : 'CLOCKWISE';

  // 记录方向变更历史
  // directionHistory.push({ changedBy: triggeredBy, ... });

  return state;
}
```

### 3.4 方向对出牌权的影响

| 事件 | 方向变化 | 出牌权传递 |
|------|----------|------------|
| 常规出牌后 | 不变 | 按当前方向传给下一位活跃玩家 |
| 技能牌 A 后 | 不变 | 按当前方向传给下一位活跃玩家 |
| 技能牌 2 后 | 切换 | 传给**翻转方向后的下一位**（即原来的上一位出牌者） |
| 弃牌后 | 不变 | 弃牌者开始新回合（不出牌传递，弃牌者自己开始） |

---

## 4. 起始玩家选择

### 4.1 第一回合起始玩家

```typescript
function selectStartingPlayer(playerCount: number): number {
  // 随机选一位玩家开始第一回合
  return Math.floor(Math.random() * playerCount);
}
```

第一回合起始玩家获得额外摸牌（共 6 张手牌），并首先出牌。

### 4.2 后续回合起始玩家

后续回合由弃牌触发：弃牌者成为新回合的起始玩家。

```typescript
function getNextRoundStarter(
  passingPlayer: number
): number {
  // 弃牌者开始新回合
  return passingPlayer;
}
```

**设计澄清**（已在 GDD-1 §4.3 声明）：后续回合的起始玩家不再额外摸牌。仅第一回合起始玩家有此待遇。弃牌时已通过"所有玩家各摸一张牌"获得摸牌补偿。

### 4.3 终局阶段起始玩家

终局阶段（仅剩 2 人）的回合起始规则与常规阶段一致：
- 若由弃牌触发进入终局：弃牌者开始终局第一回合。
- 若由脱身触发进入终局：下一位活跃玩家开始（按当前方向）。

---

## 5. 脱身玩家跳过逻辑

### 5.1 脱身判定

脱身由计分系统（GDD-2 §6）检测并标记。回合流程系统负责在出牌权传递时跳过脱身玩家。

```typescript
function isPlayerEscaped(
  playerSeat: number,
  scoreBoard: ScoreBoard
): boolean {
  return scoreBoard.players[playerSeat].isEscaped;
}
```

### 5.2 跳过逻辑

```typescript
function advanceToNextActivePlayer(
  state: TurnFlowState,
  scoreBoard: ScoreBoard
): number {
  return getNextPlayer(
    state.currentPlayerSeat,
    state.direction,
    state.activePlayerSeats,
    state.playerSeats.length
  );
  // getNextPlayer 已内置跳过非活跃玩家的逻辑
}
```

### 5.3 脱身玩家的限制

| 行为 | 脱身玩家 | 说明 |
|------|----------|------|
| 出牌 | ✗ 不可 | 无手牌可出 |
| 摸牌 | ✗ 不可 | 不需摸牌 |
| 被跳过回合 | ✓ 是 | 回合流程自动跳过 |
| 观看场上出牌 | ✓ 可（7.4 已确认） | 公共状态可见 |
| 查看其他玩家手牌 | ✗ 不可（7.4 已确认） | 手牌为私有数据 |
| 聊天交流 | ✓ 可 | 聊天权限保留 |
| 被计入弃牌惩罚的"全场摸牌" | ✗ 不摸 | 全场摸牌仅限活跃玩家 |

### 5.4 脱身时机与回合流转

脱身发生在一个玩家打出最后一张手牌时：

```
玩家出牌 → 手牌清空 → 检测脱身
  → applyEscape()（GDD-2 §6.2）
  → isEscaped = true, isActive = false
  → activePlayerCount 递减
  → 检查终局：activePlayerCount ≤ 2 → ENDGAME
  → 若未终局：出牌权传给下一位活跃玩家
  → 脱身玩家后续被自动跳过
```

---

## 6. 终局 2 人阶段流程

### 6.1 终局触发

```typescript
function checkEndgameEntry(state: TurnFlowState): boolean {
  return state.activePlayerSeats.length === 2;
}
```

终局触发条件：活跃玩家数降至 2 人。触发源可能是：
- 某玩家打出最后一张手牌脱身（最常见）。
- 技能牌 A 跳过后导致某玩家的行为间接导致脱身（实际仍是出牌导致脱身）。

### 6.2 终局出牌循环

```
终局阶段（2 位活跃玩家 A 和 B）：
  → 轮流出牌（A → B → A → B ...）
  → 每位玩家可选择出牌或弃牌
  → 出牌需压制 topCard（或技能牌任何时候可出）
  
  终局结束条件：
    条件 1：某玩家打出最后一张手牌 → 脱身
      → 活跃玩家降至 1 → 游戏直接结束
      → 排名：脱身者靠前，唯一剩余者靠后
    
    条件 2：某玩家打出最后一张手牌后，另一位需出牌但弃牌
      → 弃牌者受罚（场上牌数计入分数）
      → 游戏结束
      → 排名：按分数 + 脱身顺序
```

### 6.3 终局流程详细

```typescript
function resolveEndgameTurn(
  state: TurnFlowState,
  action: PlayAction,
  scoreBoard: ScoreBoard,
  tableState: PlayTableState
): EndgameTurnResult {
  const player = action.playerSeat;

  if (action.type === 'PASS') {
    // 终局弃牌 → 受罚 → 游戏结束
    const penalty = tableState.tableCards.length;
    scoreBoard.players[player].penaltyScore += penalty;
    return {
      isGameOver: true,
      reason: 'ENDGAME_PASS',
      penalizedPlayer: player,
      penaltyApplied: penalty,
    };
  }

  // 出牌成功
  const handAfter = getHandCardCount(player) - action.cards.length;

  if (handAfter === 0) {
    // 打出最后一张 → 脱身
    applyEscape(scoreBoard, player);
    // 活跃玩家降至 1 → 游戏直接结束
    return {
      isGameOver: true,
      reason: 'ENDGAME_ESCAPE',
      escapedPlayer: player,
    };
  }

  // 未脱身，另一位玩家继续出牌
  const otherPlayer = state.activePlayerSeats.find(s => s !== player)!;
  return {
    isGameOver: false,
    nextPlayer: otherPlayer,
  };
}
```

### 6.4 终局特殊规则

| 规则 | 说明 |
|------|------|
| 终局不出牌 | 终局阶段玩家仍可选择弃牌——但终局弃牌直接导致游戏结束（不是开始新回合） |
| 终局技能牌 | 技能牌在终局仍可使用（7.3 任何时候可出） |
| 终局全场摸牌 | 终局弃牌不触发全场摸牌（游戏直接结束），仅执行计分 |
| 终局脱身 | 终局中脱身直接结束游戏，无需另一位玩家回应 |

---

## 7. 数据接口定义

### 7.1 回合流程接口

```typescript
interface TurnFlowAPI {
  /** 初始化回合流程状态 */
  initTurnFlow(playerCount: number): TurnFlowState;

  /** 状态转换 */
  transitionPhase(state: TurnFlowState, trigger: TransitionTrigger): TurnFlowState;

  /** 获取下一位活跃玩家 */
  getNextPlayer(seat: number, direction: PlayDirection, activeSeats: number[], total: number): number;

  /** 切换出牌方向 */
  reverseDirection(state: TurnFlowState, triggeredBy: number): TurnFlowState;

  /** 选择第一回合起始玩家 */
  selectStartingPlayer(playerCount: number): number;

  /** 检查终局触发 */
  checkEndgameEntry(state: TurnFlowState): boolean;

  /** 执行终局回合 */
  resolveEndgameTurn(state: TurnFlowState, action: PlayAction, scoreBoard: ScoreBoard, tableState: PlayTableState): EndgameTurnResult;
}
```

### 7.2 弃牌流程编排接口

```typescript
interface PassOrchestratorAPI {
  /** 编排弃牌后的完整流程 */
  orchestratePass(passingPlayer: number, tableState: PlayTableState, state: TurnFlowState): PassChainResult;

  /** 执行弃牌流程的单个步骤 */
  executePassStep(step: PassChainStep, context: PassContext): PassStepResult;
}

interface PassContext {
  scoreBoard: ScoreBoard;
  drawPile: Card[];
  activePlayerSeats: number[];
  tableState: PlayTableState;
  turnFlowState: TurnFlowState;
}
```

---

## 8. 边缘情况

### 8.1 终局 2 人时技能牌 A 的特殊处理

**场景**：终局阶段仅剩玩家 A 和 B。玩家 A 打出技能牌 A（跳过）。

**问题**：跳过后"下一位玩家"是谁？在 2 人终局中，下一位就是 B。

**处理方案**：
- 终局中技能牌 A 的效果为：跳过当前玩家，出牌权传给另一位玩家。
- 在 2 人场景中，"下一位"就是唯一的另一位活跃玩家。
- A 牌加入 tableCards（增加后续弃牌惩罚），topCard 不变。
- B 获得出牌权，面对的 topCard 与 A 打出前相同。

**策略意义**：终局中使用 A 是一种"拖延"——不改变 topCard，但增加场上牌数（提高对方弃牌的惩罚）。若 B 也无法压制 topCard，B 可以也出 A 或弃牌。若 B 弃牌，惩罚 = 场上所有牌（含所有 A 牌）。

**确认规则**：终局中 A 跳过后，对方（B）获得出牌权，不是"对方连续出牌"。B 正常获得一个出牌回合，可选择出牌或弃牌。

### 8.2 终局 2 人时技能牌 2 的特殊处理

**场景**：终局阶段仅剩玩家 A 和 B。玩家 A 打出技能牌 2（翻转）。

**问题**：2 人时翻转方向是否有意义？翻转后"上一位出牌的玩家"是谁？

**处理方案**：
- 2 人终局中，方向翻转的实际效果：出牌权传回"上一位出牌的玩家"。
- 在 2 人场景中，上一位出牌的就是另一位玩家 B。
- 因此 2 在终局 2 人时的效果等同于 A——出牌权传给对方。
- 但 2 会切换方向状态，若后续有人再打出 2，方向会切回。

**确认规则**：终局 2 人时，技能牌 2 的效果为"出牌权传给对方"（与 A 效果相同），但方向状态会翻转。在纯 2 人场景中方向翻转无实际差异（下一位始终是对方），但 2 牌仍加入 tableCards 增加弃牌惩罚。

**设计说明**：这意味着在终局 2 人时，A 和 2 的效果实质相同（都是传给出牌权给对方），区别仅在于方向状态的切换。这是设计可接受的——2 人终局的核心博弈在于"能否压制 topCard"和"何时弃牌"，不在于方向。

### 8.3 终局中连续技能牌导致无限循环

**场景**：终局 2 人中，玩家 A 和 B 反复交替打出技能牌 A（跳过），都不出常规牌也不弃牌。

**风险评估**：理论上可能无限循环。

**处理方案**：
- **不设硬性回合限制**（设计哲学：信任玩家理性决策）。
- 每次打出 A 都会增加 tableCards 数量，提高后续弃牌惩罚。理性的玩家不会无限使用 A，因为最终必须有人出常规牌或弃牌，而那时惩罚会很高。
- **备选方案（如测试中发现实际无限循环）**：设置终局最大回合数（如 20 回合），超时后强制结算（当前分数最低者获胜）。

**当前决策**：不设硬限制，依赖弃牌惩罚的自然递增作为反制机制。在原型测试阶段验证。

### 8.4 弃牌后新回合的方向延续

**场景**：弃牌后从弃牌者开始新回合。出牌方向是否延续上一回合？

**确认规则**：出牌顺序延续上一回合方向（GDD-3 §8.4 已定义）。弃牌不改变方向，仅技能牌 2 改变方向。

```typescript
// 弃牌流程编排
function orchestratePass(
  passingPlayer: number,
  state: TurnFlowState
): TurnFlowState {
  // 方向不变
  // 弃牌者成为新回合起始玩家
  state.currentPlayerSeat = passingPlayer;
  state.isFirstPlayOfRound = true;
  state.playedThisRound = [];
  // direction 保持不变
  return state;
}
```

### 8.5 所有非脱身玩家同时无法出牌

**场景**：场上 topCard 很强（如大王），所有活跃玩家都没有能压制它的牌，也没有技能牌或万能牌。所有人依次弃牌。

**处理方案**：
- 第一位弃牌者受罚（场上牌数），触发全场摸牌和新回合。
- 新回合从弃牌者开始，topCard 清空（新回合首牌无限制）。
- 全场摸牌后，玩家可能获得新的能压制之前 topCard 的牌，但 topCard 已清空，新回合重新开始。
- 不会出现"所有人连续弃牌"的死锁——第一次弃牌就清场了。

### 8.6 脱身后场上仍有该玩家的牌

**场景**：玩家 A 打出最后一张手牌脱身，这张牌在场上成为 topCard。后续玩家需要压制这张牌。

**处理方案**：
- 脱身玩家的最后一张牌正常加入 tableCards 并成为 topCard（如果是常规牌）。
- 后续玩家仍需压制此 topCard 才能出牌。
- 脱身玩家不再参与出牌，但其打出的牌仍留在场上影响后续博弈。
- 这意味着脱身玩家的最后一张牌可能"锁定"局面——若无人能压制，下一位玩家只能弃牌或使用技能牌/万能牌。

**设计意义**：脱身不是"安全退出"——最后一张牌的出牌选择会影响后续博弈。这增加了脱身策略的深度。

---

> **文档结束** — GDD-4 回合流程系统，待主理人评审。
