# GDD-2：计分系统

> 文档编号：GDD-SYS-002  
> 系统：计分系统（Scoring System）  
> 策划：文策渊（design-strategist）  
> 依赖：无（第一梯队，与 GDD-1 并行）  
> 被依赖：GDD-3 出牌系统、GDD-4 回合流程系统、GDD-6 UX规格系统  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 1. 系统概述与职责

### 1.1 职责定义

计分系统是游戏的**胜负判定核心**。它负责：

1. **维护每位玩家的计分区数据**——累积惩罚分数、脱身状态、排名。
2. **计算弃牌惩罚**——当玩家选择不出牌（弃牌）时，将场上所有已打出牌的数量计入该玩家分数。
3. **追踪脱身状态**——玩家手牌清空即脱身，记录脱身顺序。
4. **判定终局**——仅剩 2 人时的终局触发与最终结算。
5. **计算胜负排名**——分数最低者获胜，分数相同则并列排名（7.1 已修正，不看脱身顺序）。

### 1.2 系统边界

| 职责范围内 | 职责范围外 |
|------------|------------|
| 计分区数据结构定义 | 弃牌触发的回合流程（→ GDD-4） |
| 弃牌惩罚计算 | 摸牌执行（→ GDD-1） |
| 脱身状态追踪 | 脱身后的回合跳过逻辑（→ GDD-4） |
| 终局判定条件检测 | 终局回合流程（→ GDD-4） |
| 胜负排名计算 | UI 展示（→ GDD-6） |
| 平局规则执行 | 手牌数量追踪（→ GDD-1/GDD-4） |

### 1.3 设计对齐

- **支柱 3（低分致胜）**：分数越低越好，弃牌即受罚，鼓励主动出牌。
- **已修正决策 7.1**：平局时积分相同则并列排名，不看脱身顺序（原"先脱身者优先"已推翻）。
- **已确认决策 7.4**：脱身玩家可观战，不可看其他玩家手牌。

---

## 2. 计分区数据结构

### 2.1 玩家计分状态接口

```typescript
interface PlayerScoreState {
  /** 玩家座位号（0 ~ playerCount-1） */
  seatIndex: number;

  /** 玩家显示名 */
  displayName: string;

  /** 累积惩罚分数（越低越好） */
  penaltyScore: number;

  /** 弃牌次数（统计用） */
  passCount: number;

  /** 是否已脱身 */
  isEscaped: boolean;

  /** 脱身顺序（第几个脱身的，未脱身为 null） */
  escapeOrder: number | null;

  /** 脱身时的时间戳（用于平局判定与日志） */
  escapedAt: number | null;

  /** 当前手牌数量（用于 UI 显示与终局判定） */
  handCardCount: number;

  /** 是否仍在游戏中（未脱身且未淘汰） */
  isActive: boolean;

  /** 最终排名（游戏结束后赋值，1 = 冠军） */
  finalRank: number | null;
}
```

### 2.2 计分板接口

```typescript
interface ScoreBoard {
  /** 所有玩家的计分状态 */
  players: PlayerScoreState[];

  /** 当前活跃玩家数（未脱身） */
  activePlayerCount: number;

  /** 当前场上已打出的牌的总数（用于弃牌惩罚计算） */
  cardsOnTable: number;

  /** 是否处于终局阶段（仅剩 2 人） */
  isEndgame: boolean;

  /** 游戏是否已结束 */
  isGameOver: boolean;

  /** 全局脱身计数器（用于 escapeOrder） */
  escapeCounter: number;
}
```

### 2.3 业障/功德概念映射

计分系统的分数概念与美术圣经的「业障值/功德值」视觉设定对齐：

| 状态 | 业障值（penaltyScore） | 视觉表现（GDD-6 实现） |
|------|------------------------|------------------------|
| 功德圆满 | 0 | 金色佛光环绕，清净状态 |
| 轻微业障 | 1-5 | 淡红印记若隐若现 |
| 中度业障 | 6-15 | 红色业障印记浮现 |
| 深重业障 | 16+ | 深红妖气缠绕，视觉警示 |

---

## 3. 弃牌惩罚计算

### 3.1 弃牌触发条件

当一位玩家在自己的出牌回合选择不出牌（pass）时，触发弃牌惩罚。

> **注意**：弃牌的触发与回合流程由 GDD-4 管理。计分系统仅在收到弃牌通知后执行惩罚计算。

### 3.2 惩罚计算逻辑

```typescript
function calculatePassPenalty(scoreBoard: ScoreBoard, playerSeat: number): number {
  // 惩罚分数 = 当前场上所有已打出牌的数量
  return scoreBoard.cardsOnTable;
}
```

**惩罚公式**：

```
弃牌惩罚 = 场上已打出牌的总数
```

**设计意图**：场上牌越多，弃牌代价越高。这鼓励玩家在牌堆累积前主动出牌压制，避免"拖到最后再弃牌"的消极策略。

### 3.3 弃牌处理流程

```typescript
function applyPass(
  scoreBoard: ScoreBoard,
  playerSeat: number,
  cardsOnTable: Card[]
): ScoreBoard {
  const penalty = cardsOnTable.length;

  // 步骤 1：弃牌者分数增加
  scoreBoard.players[playerSeat].penaltyScore += penalty;
  scoreBoard.players[playerSeat].passCount += 1;

  // 步骤 2：清空场上牌（由出牌系统/回合系统负责实际清场）
  scoreBoard.cardsOnTable = 0;

  // 步骤 3：全场摸牌（由 GDD-1 drawFromPile 执行，此处仅声明触发）
  // 步骤 4：从弃牌者开始新回合（由 GDD-4 回合系统处理）

  return scoreBoard;
}
```

> **职责分离**：计分系统负责步骤 1-2 的数据更新。步骤 3（全场摸牌）由 GDD-1 的摸牌接口执行，步骤 4（新回合起始）由 GDD-4 回合流程系统处理。计分系统在弃牌时返回一个事件信号，由回合系统编排后续流程。

### 3.4 弃牌事件信号

```typescript
interface PassEvent {
  type: 'PASS';
  playerSeat: number;
  penaltyApplied: number;
  cardsCleared: number;
  /** 触发后续：全场摸牌 + 新回合 */
  triggers: ['DRAW_ALL', 'NEW_ROUND'];
}
```

---

## 4. 终局判定

### 4.1 终局触发条件

```typescript
function checkEndgameTrigger(scoreBoard: ScoreBoard): boolean {
  const activeCount = scoreBoard.players.filter(p => p.isActive && !p.isEscaped).length;
  return activeCount === 2;
}
```

当活跃玩家数降至 2 人时，游戏进入终局阶段。

### 4.2 终局流程

终局阶段的结束条件：

```
仅剩 2 位活跃玩家 → 终局阶段
  → 其中一位打出最后一张手牌
    → 另一位（最后一位）需能出牌
      → 能出牌：继续终局博弈
      → 不能出牌（弃牌）：
          → 最后一位玩家增加计数区分数（场上牌数）
          → 游戏结束
```

### 4.3 终局结算逻辑

```typescript
function resolveEndgame(
  scoreBoard: ScoreBoard,
  lastPlayerSeat: number,
  cardsOnTable: Card[]
): { isGameOver: boolean; finalScoreBoard: ScoreBoard } {
  // lastPlayerSeat = 打出最后一张手牌的玩家
  // 另一位活跃玩家需出牌，若弃牌则受罚

  // 查找另一位活跃玩家
  const otherPlayer = scoreBoard.players.find(
    p => p.isActive && !p.isEscaped && p.seatIndex !== lastPlayerSeat
  );

  if (!otherPlayer) {
    // 异常状态：不应只有 1 位活跃玩家时触发
    return { isGameOver: true, finalScoreBoard: scoreBoard };
  }

  // 另一位玩家弃牌 → 受罚 → 游戏结束
  scoreBoard.players[otherPlayer.seatIndex].penaltyScore += cardsOnTable.length;
  scoreBoard.isGameOver = true;

  return { isGameOver: true, finalScoreBoard: scoreBoard };
}
```

> **重要**：终局阶段的出牌判定（能否出牌）由 GDD-3 出牌系统负责。计分系统仅在收到「终局弃牌」信号后执行惩罚与结束判定。

### 4.4 终局事件信号

```typescript
interface EndgameEvent {
  type: 'ENDGAME_PASS' | 'ENDGAME_RESOLVED';
  /** 最后受罚的玩家座位号 */
  penalizedPlayer: number;
  penaltyApplied: number;
  isGameOver: boolean;
}
```

---

## 5. 胜负排名

### 5.1 排名计算逻辑

```typescript
function calculateFinalRanking(scoreBoard: ScoreBoard): PlayerScoreState[] {
  const players = [...scoreBoard.players];

  // 排序规则（7.1 已修正）：
  // 1. penaltyScore 升序（分数低的排前）
  // 2. 分数相同 → 并列排名（不看脱身顺序）
  // 3. escapeOrder 仅用于统计/展示，不参与排名判定
  players.sort((a, b) => {
    // 主排序：分数升序（越低越好）
    return a.penaltyScore - b.penaltyScore;
  });

  // 赋予排名——相同分数赋予相同 finalRank（并列）
  let currentRank = 1;
  players.forEach((player, index) => {
    if (index > 0 && player.penaltyScore === players[index - 1].penaltyScore) {
      // 与前一位分数相同，并列排名
      player.finalRank = currentRank;
    } else {
      currentRank = index + 1;
      player.finalRank = currentRank;
    }
  });

  return players;
}
```

### 5.2 平局处理（7.1 已修正）

**规则**：游戏结束时若多位玩家计数区分数相同，则并列排名。胜负判定只看积分（积累的因果/业障），不看脱离顺序。

**排序优先级**：

```
1. penaltyScore 升序（分数低的排前）
2. 分数相同 → 并列排名（赋予相同 finalRank）
```

> **修正说明**：原 7.1 决策"先脱身者优先"已被用户推翻。escapeOrder 字段保留用于统计/展示，不参与排名判定。

### 5.3 胜利条件

```typescript
function getWinner(scoreBoard: ScoreBoard): PlayerScoreState {
  const ranked = calculateFinalRanking(scoreBoard);
  return ranked[0]; // 排名第 1 = 冠军
}
```

胜利者 = 计分区分数最低的玩家。若多人分数相同，则并列冠军（不看脱离顺序，7.1 已修正）。

---

## 6. 脱身状态追踪

### 6.1 脱身触发条件

```typescript
function checkEscape(player: PlayerScoreState, handCardCount: number): boolean {
  // 玩家在某回合将手牌全部打出 → 手牌数为 0 → 脱身
  return handCardCount === 0 && player.isActive;
}
```

### 6.2 脱身处理逻辑

```typescript
function applyEscape(scoreBoard: ScoreBoard, playerSeat: number): ScoreBoard {
  const player = scoreBoard.players[playerSeat];

  // 标记脱身
  player.isEscaped = true;
  player.isActive = false;
  player.escapeOrder = scoreBoard.escapeCounter;
  player.escapedAt = Date.now();

  // 递增全局脱身计数器
  scoreBoard.escapeCounter += 1;

  // 更新活跃玩家数
  scoreBoard.activePlayerCount = scoreBoard.players.filter(p => p.isActive).length;

  // 检查是否触发终局
  if (scoreBoard.activePlayerCount === 2) {
    scoreBoard.isEndgame = true;
  }

  return scoreBoard;
}
```

### 6.3 脱身后状态规则（7.4 已确认）

| 规则 | 状态 |
|------|------|
| 跳过其回合 | ✅ 是——回合系统（GDD-4）跳过脱身玩家 |
| 不需摸牌 | ✅ 是——摸牌系统不向脱身玩家发牌 |
| 可观战（看场上出牌） | ✅ 是——可见公共状态（场上牌、各玩家分数、已脱身玩家） |
| 不可看其他玩家手牌 | ✅ 是——手牌为私有数据，脱身玩家无权查看 |
| 可在聊天频道交流 | ✅ 是——聊天权限不因脱身而关闭 |

### 6.4 脱身事件信号

```typescript
interface EscapeEvent {
  type: 'ESCAPE';
  playerSeat: number;
  escapeOrder: number;
  /** 是否触发终局 */
  triggersEndgame: boolean;
}
```

---

## 7. 数据接口定义

### 7.1 计分操作接口

```typescript
interface ScoringAPI {
  /** 初始化计分板 */
  initScoreBoard(playerCount: number, playerNames: string[]): ScoreBoard;

  /** 执行弃牌惩罚 */
  applyPass(scoreBoard: ScoreBoard, playerSeat: number, cardsOnTable: Card[]): ScoreBoard;

  /** 检查并执行脱身 */
  applyEscape(scoreBoard: ScoreBoard, playerSeat: number, handCardCount: number): { scoreBoard: ScoreBoard; escaped: boolean };

  /** 检查终局触发 */
  checkEndgameTrigger(scoreBoard: ScoreBoard): boolean;

  /** 执行终局结算 */
  resolveEndgame(scoreBoard: ScoreBoard, lastPlayerSeat: number, cardsOnTable: Card[]): { isGameOver: boolean; scoreBoard: ScoreBoard };

  /** 计算最终排名 */
  calculateFinalRanking(scoreBoard: ScoreBoard): PlayerScoreState[];

  /** 获取胜利者 */
  getWinner(scoreBoard: ScoreBoard): PlayerScoreState;
}
```

### 7.2 状态查询接口

```typescript
interface ScoreQueryAPI {
  /** 获取玩家当前分数 */
  getPlayerScore(scoreBoard: ScoreBoard, seatIndex: number): number;

  /** 获取活跃玩家数 */
  getActivePlayerCount(scoreBoard: ScoreBoard): number;

  /** 获取脱身玩家列表（按脱身顺序） */
  getEscapedPlayers(scoreBoard: ScoreBoard): PlayerScoreState[];

  /** 是否处于终局 */
  isEndgame(scoreBoard: ScoreBoard): boolean;

  /** 游戏是否结束 */
  isGameOver(scoreBoard: ScoreBoard): boolean;

  /** 获取当前场上牌数（用于弃牌惩罚预估） */
  getCardsOnTableCount(scoreBoard: ScoreBoard): number;
}
```

---

## 8. 边缘情况

### 8.1 多人同分排名

**场景**：游戏结束时，3 位或更多玩家 penaltyScore 相同。

**处理方案**（7.1 已修正）：
- 分数相同的玩家并列排名，赋予相同的 finalRank。
- 不按脱身顺序排序——escapeOrder 仅用于统计/展示。
- 下一位不同分数的玩家排名按实际位次（如两人并列第1，下一位为第3）。

**示例**：
```
玩家A: 分数=5 → 排名 1（并列）
玩家B: 分数=5 → 排名 1（并列）
玩家C: 分数=5 → 排名 1（并列）
玩家D: 分数=8 → 排名 4
```

### 8.2 脱身后观战权限的数据隔离

**场景**：脱身玩家（7.4 已确认可观战不可看牌）在联机环境中如何实现数据隔离。

**处理方案**：
- **公共状态（脱身玩家可见）**：场上已打出的牌、各玩家 penaltyScore、各玩家手牌数量、已脱身玩家列表、出牌方向。
- **私有状态（脱身玩家不可见）**：其他活跃玩家的手牌内容、底牌堆内容。
- **实现层**：由联机系统（GDD-5）的状态同步机制保证。计分系统提供 `getPublicState()` 接口，返回脱身后可见的公共数据。

```typescript
function getPublicState(scoreBoard: ScoreBoard): PublicScoreState {
  return {
    players: scoreBoard.players.map(p => ({
      seatIndex: p.seatIndex,
      displayName: p.displayName,
      penaltyScore: p.penaltyScore,
      isEscaped: p.isEscaped,
      escapeOrder: p.escapeOrder,
      handCardCount: p.handCardCount, // 数量可见，内容不可见
      // 不包含手牌内容
    })),
    activePlayerCount: scoreBoard.activePlayerCount,
    cardsOnTable: scoreBoard.cardsOnTable,
    isEndgame: scoreBoard.isEndgame,
    isGameOver: scoreBoard.isGameOver,
  };
}
```

### 8.3 终局阶段脱身触发

**场景**：终局阶段（仅剩 2 人），其中一位打出最后一张手牌脱身。此时活跃玩家降至 1 人。

**处理方案**：
- 终局阶段某玩家打出最后一张手牌 → 触发脱身（`applyEscape`）。
- 活跃玩家数降至 1 → 不需要另一位玩家再出牌 → 游戏直接结束。
- 唯一剩余的活跃玩家不受到弃牌惩罚（因为已无人打出最后一张牌需要其回应）。
- 直接进入排名计算：按积分排名（7.1 已修正，不看脱身顺序）。
- **修正说明**：实际上终局规则是"其中一位打出最后一张手牌后，最后一位玩家需能出牌，否则增加计数区分数，然后游戏结束"。若第一位打出最后一张牌后，另一位也打完了最后一张牌（即两人几乎同时脱身），则按积分判定，同分则并列。若第一位脱身后仅剩一人，游戏直接结束，无需终局弃牌判定。

### 8.4 弃牌时场上牌数为零

**场景**：某回合刚开始，场上还没有牌（如新回合起始玩家选择弃牌）。

**处理方案**：
- 新回合起始玩家若直接弃牌，场上牌数为 0，弃牌惩罚 = 0。
- 不增加分数，但仍触发全场摸牌与新回合。
- **设计影响**：这提供了一种"安全过牌"策略——开局直接弃牌不罚分但触发全场摸牌（自己也摸一张）。这可能被用于在手牌不利时重置局面。
- **风险评估**：此行为不会导致无限循环——每次弃牌全场摸牌会消耗底牌，底牌耗尽后无牌可摸，游戏自然推进。

### 8.5 全场摸牌时底牌不足

**场景**：弃牌触发「所有玩家各摸一张牌」，但底牌不足以让所有人摸牌。

**处理方案**：
- 按座位顺序逐位摸牌，底牌耗尽后剩余玩家不摸牌。
- 不补发、不惩罚未摸牌的玩家。
- 底牌耗尽后，后续弃牌仍执行计分与清场，但不执行摸牌。
- 此处理与 GDD-1 第 8.2 节（底牌耗尽处理）一致。

### 8.6 终局阶段两位玩家分数相同

**场景**：终局结算时，两位活跃玩家的 penaltyScore 相同。

**处理方案**（7.1 已修正）：
- 终局弃牌受罚的玩家分数增加，与另一位玩家可能形成同分。
- 分数相同则并列排名，不看脱身顺序。
- escapeOrder 仍记录用于统计，但不作为排名依据。

---

> **文档结束** — GDD-2 计分系统，待主理人评审。
