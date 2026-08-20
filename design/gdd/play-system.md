# GDD-3：出牌系统

> 文档编号：GDD-SYS-003  
> 系统：出牌系统（Play System）— **核心系统，最复杂**  
> 策划：文策渊（design-strategist）  
> 依赖：GDD-1 牌堆系统（牌数据结构、排序、万能牌化身）  
> 被依赖：GDD-4 回合流程系统、GDD-5 联机系统、GDD-6 UX规格系统  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 1. 系统概述与职责

### 1.1 职责定义

出牌系统是游戏的**机制核心**。它负责：

1. **出牌条件判定**——判断玩家选定的牌是否可以打出。
2. **克制关系判定**——双层架构（三角循环 + 覆盖型）的跨类型大小比较引擎。
3. **花色大小判定**——妖怪牌的花色排序比较。
4. **多张出牌规则**——妖怪牌首手多张同点数出牌的校验。
5. **技能牌效果执行**——A（跳过）与 2（翻转）的效果触发与状态变更。
6. **万能牌化身逻辑**——化身声明、化身后的克制参与、花色参与、技能触发。
7. **弃牌处理编排**——弃牌时协调计分、清场、摸牌、新回合的流程编排信号。

### 1.2 系统边界

| 职责范围内 | 职责范围外 |
|------------|------------|
| 出牌合法性校验 | 回合状态机管理（→ GDD-4） |
| 克制关系判定 | 起始玩家选择（→ GDD-4） |
| 技能牌效果执行 | 出牌方向全局同步（→ GDD-5） |
| 万能牌化身决策支持 | 牌堆数据结构（→ GDD-1） |
| 弃牌流程编排信号 | 计分数据存储（→ GDD-2） |
| 场上牌（tableCards）状态维护 | UI 展示（→ GDD-6） |

### 1.3 设计对齐

- **支柱 1（循环克制）**：克制引擎严格按三角循环 + 覆盖型双层架构实现。
- **已确认决策 7.2**：万能牌宽松规则——化身参与克制与花色判定、可化身技能牌、逐张独立化身。
- **已确认决策 7.3**：技能牌 A 与 2 任何时候都可出，不参与大小比较，可打断压制链。

---

## 2. 出牌条件判定引擎

### 2.1 核心概念定义

出牌系统维护两个关键状态：

```typescript
interface PlayTableState {
  /** 场上所有已打出的牌（含技能牌、万能牌化身牌），用于弃牌时计分 */
  tableCards: Card[];

  /** 当前"需被压制"的顶牌——最后一张打出的常规牌（DIVINE/MONSTER/MASTER/SPECIAL） */
  topCard: Card | null;

  /** 当前是否处于某回合的首次出牌阶段 */
  isFirstPlayOfRound: boolean;

  /** 当前回合已出牌的玩家序列 */
  playedThisRound: number[];
}
```

**topCard 规则**：
- 常规牌（神仙/妖怪/师傅/特殊牌）打出后，成为新的 topCard。
- 技能牌（A/2）打出后，**不成为** topCard——它们是功能牌，只触发效果并加入 tableCards（计分用），topCard 保持不变。
- 万能牌化身为常规牌后，成为新的 topCard；化身为技能牌后，不成为 topCard（同技能牌规则）。

### 2.2 出牌合法性校验

```typescript
function validatePlay(
  playAction: PlayAction,
  tableState: PlayTableState
): PlayValidationResult {
  const { topCard, isFirstPlayOfRound } = tableState;

  // —— 规则 1：回合首次出牌无限制 ——
  if (isFirstPlayOfRound && topCard === null) {
    return validateFirstPlay(playAction, tableState);
  }

  // —— 规则 2：技能牌任何时候可出（7.3 已确认）——
  if (playAction.card.type === CardType.SKILL) {
    return { valid: true, reason: 'SKILL_ANYTIME' };
  }

  // —— 规则 3：万能牌可化身（需声明化身目标）——
  if (playAction.card.isWild) {
    return validateWildPlay(playAction, tableState);
  }

  // —— 规则 4：常规牌必须能压制 topCard ——
  if (topCard === null) {
    // 无 topCard（如技能牌清场后但回合未结束），任何常规牌可出
    return { valid: true, reason: 'NO_TOP_CARD' };
  }

  if (canBeat(playAction.card, topCard)) {
    return { valid: true, reason: 'BEATS_TOP_CARD' };
  }

  return { valid: false, reason: 'CANNOT_BEAT_TOP_CARD' };
}
```

### 2.3 出牌验证结果

```typescript
interface PlayValidationResult {
  valid: boolean;
  reason: PlayRejectReason | string;
}

enum PlayRejectReason {
  SKILL_ANYTIME      = 'SKILL_ANYTIME',       // 技能牌随时可出
  BEATS_TOP_CARD     = 'BEATS_TOP_CARD',       // 成功压制顶牌
  NO_TOP_CARD        = 'NO_TOP_CARD',          // 无顶牌需压制
  FIRST_PLAY         = 'FIRST_PLAY',           // 回合首牌无限制
  CANNOT_BEAT_TOP_CARD = 'CANNOT_BEAT_TOP_CARD', // 无法压制顶牌
  INVALID_MULTI_PLAY = 'INVALID_MULTI_PLAY',   // 多张出牌不合法
  INVALID_WILD_TRANSFORM = 'INVALID_WILD_TRANSFORM', // 万能牌化身不合法
  NOT_YOUR_TURN      = 'NOT_YOUR_TURN',        // 非你的回合
}
```

### 2.4 出牌动作定义

```typescript
interface PlayAction {
  type: 'PLAY' | 'PASS';
  playerSeat: number;
  /** 打出的牌（PASS 时为空数组） */
  cards: Card[];
  /** 万能牌化身声明（仅含万能牌时使用） */
  wildTransforms?: WildTransform[];
}

/** 执行出牌后的结果事件 */
interface PlayResultEvent {
  type: 'PLAY_SUCCESS' | 'PLAY_SKILL_TRIGGERED' | 'PASS';
  playerSeat: number;
  /** 新的 topCard（技能牌出牌后可能不变） */
  newTopCard: Card | null;
  /** 触发的技能效果（仅技能牌） */
  skillEffect?: 'SKIP' | 'REVERSE';
  /** 是否触发脱身 */
  triggersEscape: boolean;
  /** 弃牌触发的事件链（仅 PASS） */
  passChain?: PassChainEvent;
}
```

---

## 3. 克制关系判定引擎

### 3.1 克制关系数据表

```typescript
/**
 * 跨类型克制关系表。
 * KEY 的类型克制 VALUE 数组中的所有类型。
 * 同类型克制不在此表，由 compareSameType 处理。
 */
const RESTRAINT_TABLE: Record<CardType, CardType[]> = {
  // —— 第一层：三角循环克制 ——
  DIVINE:  [CardType.MONSTER],   // 神仙（徒弟）> 妖怪：徒弟降妖除魔
  MONSTER: [CardType.MASTER],    // 妖怪 > 师傅：妖怪劫掠师傅
  MASTER:  [CardType.DIVINE],    // 师傅 > 神仙：师傅管教徒弟

  // —— 第二层：覆盖型克制 ——
  SKILL:   [CardType.SPECIAL],   // 技能牌 > 特殊牌
  SPECIAL: [CardType.DIVINE, CardType.MONSTER, CardType.MASTER], // 特殊牌 > 三类核心牌

  // 万能牌不直接克制，通过化身参与
  WILD:    [],
};
```

### 3.2 完整克制关系图

```
 ┌─────────────────────────────────────────────┐
 │              第二层：覆盖型克制               │
 │  技能牌(A/2) ──→ 特殊牌(大王/小王)            │
 │                       │                      │
 │                       ↓                      │
 └─────────────────────────────────────────────┘
                         ↓
 ┌─────────────────────────────────────────────┐
 │           第一层：三角循环克制               │
 │           神仙牌(徒弟)                       │
 │          ↗          ↖                       │
 │     师傅牌  ←──  妖怪牌                      │
 └─────────────────────────────────────────────┘
                         ↑
                  万能牌(听用)
               可化身任何牌参与克制
```

### 3.3 核心判定函数 canBeat

```typescript
/**
 * 判断 attacker 牌是否能压制 defender 牌。
 * @returns true = attacker 能压制 defender
 */
function canBeat(attacker: Card, defender: Card): boolean {
  // 情况 1：同类型比较——按 sortRank（妖怪牌含花色）
  if (attacker.type === defender.type) {
    return compareSameType(attacker, defender) > 0; // GDD-1 §5.3
  }

  // 情况 2：跨类型克制——查克制表
  const restrainedTypes = RESTRAINT_TABLE[attacker.type] ?? [];
  return restrainedTypes.includes(defender.type);
}
```

### 3.4 克制关系速查表

以下为完整的「attacker 能否压制 defender」矩阵（✓=能压制，✗=不能）：

| defender → | DIVINE | MONSTER | MASTER | SKILL | SPECIAL | WILD* |
|------------|--------|---------|--------|-------|---------|-------|
| **DIVINE** | 同类比rank | ✗ | ✓ | — | ✗ | — |
| **MONSTER** | ✓ | 同类比rank+花色 | ✗ | — | ✗ | — |
| **MASTER** | ✗ | ✓ | 同类(唯一) | — | ✗ | — |
| **SKILL** | — | — | — | 不参与比较 | ✓ | — |
| **SPECIAL** | ✓ | ✓ | ✓ | ✗ | 同类比rank | — |
| **WILD*** | 化身后判定 | 化身后判定 | 化身后判定 | 化身后判定 | 化身后判定 | — |

> **标注说明**：
> - `—` = 不适用（技能牌任何时候可出，不需通过 canBeat 判定）
> - `WILD*` = 万能牌通过化身后按目标类型判定，不直接参与比较
> - 同类比较时，sortRank 相同且非妖怪牌视为不能压制（相等不构成"更大"）

### 3.5 克制判定示例

**示例 1：神仙压制妖怪**
```
场上顶牌：妖怪 K（黑桃，sortRank=7，最强妖怪）
出牌尝试：神仙 3（沙僧，sortRank=1，最弱神仙）
判定：DIVINE 克制 MONSTER → ✓ 可压制
说明：最弱神仙仍能压制最强妖怪——类型克制无视 rank
```

**示例 2：同类妖怪花色比较**
```
场上顶牌：妖怪 9（红桃，sortRank=4）
出牌尝试：妖怪 9（黑桃，sortRank=4）
判定：同类 sortRank 相同 → 比花色：黑桃(4) > 红桃(3) → ✓ 可压制
```

**示例 3：特殊牌压制三类**
```
场上顶牌：神仙 5（悟空，sortRank=3，最强神仙）
出牌尝试：小王（观音，SPECIAL，sortRank=1）
判定：SPECIAL 克制 DIVINE → ✓ 可压制
```

**示例 4：技能牌压制特殊牌**
```
场上顶牌：大王（如来，SPECIAL，sortRank=2）
出牌尝试：A（技能牌）
判定：技能牌任何时候可出（7.3）→ ✓ 且 SKILL 克制 SPECIAL
说明：A 先触发跳过效果，同时成为...不，A 不成为 topCard
```

---

## 4. 花色大小判定

### 4.1 花色排序

仅妖怪牌使用花色进行大小比较，排序规则（GDD-1 §5.2 已定义）：

```
黑桃(SPADE, rank=4) > 红桃(HEART, rank=3) > 梅花(CLUB, rank=2) > 方块(DIAMOND, rank=1)
```

### 4.2 花色判定触发条件

花色判定**仅在以下条件同时满足时触发**：

1. 两张牌均为妖怪牌（type === MONSTER）
2. 两张牌的 sortRank 相同（即面值相同，如都是 K）

```typescript
function needsSuitComparison(cardA: Card, cardB: Card): boolean {
  return cardA.type === CardType.MONSTER
      && cardB.type === CardType.MONSTER
      && cardA.sortRank === cardB.sortRank;
}
```

### 4.3 花色与万能牌的交互

当万能牌化身为妖怪牌时（7.2 已确认），化身后的花色参与花色判定：

```typescript
// 万能牌化身为妖怪牌 K（黑桃）
const wildTransform: WildTransform = {
  wildCard: wildCard,
  transformToType: CardType.MONSTER,
  transformToFace: CardFace.KING,
  transformToSuit: Suit.SPADE, // 声明花色为黑桃
};
const transformedCard = applyWildTransform(wildCard, wildTransform);
// transformedCard 现在是一张"黑桃 K"，参与花色判定
```

### 4.4 非妖怪牌的花色处理

神仙牌、师傅牌、技能牌虽有物理花色（♠♥♣♦），但**花色不影响大小比较**：

```typescript
// 神仙牌 5 的两种花色比较
const spadeFive: Card = { ..., face: FIVE, suit: SPADE, sortRank: 3 };
const heartFive: Card  = { ..., face: FIVE, suit: HEART, sortRank: 3 };
compareSameType(spadeFive, heartFive); // → 0（相等，花色不影响）
```

---

## 5. 妖怪牌首手多张出牌规则

### 5.1 规则定义

**仅在某回合的首次出牌时**，打出妖怪牌可将**多张相同点数**的牌一次打出。后续玩家只能一张一张打出。

```typescript
function validateFirstPlay(
  playAction: PlayAction,
  tableState: PlayTableState
): PlayValidationResult {
  const cards = playAction.cards;

  // 单张出牌——任何类型均可
  if (cards.length === 1) {
    return { valid: true, reason: 'FIRST_PLAY' };
  }

  // 多张出牌——必须全部为妖怪牌且点数相同
  if (cards.length > 1) {
    const allMonsters = cards.every(c => c.type === CardType.MONSTER);
    if (!allMonsters) {
      return { valid: false, reason: 'INVALID_MULTI_PLAY' };
    }

    const sameFace = cards.every(c => c.face === cards[0].face);
    if (!sameFace) {
      return { valid: false, reason: 'INVALID_MULTI_PLAY' };
    }

    return { valid: true, reason: 'FIRST_PLAY_MULTI_MONSTER' };
  }

  return { valid: false, reason: 'INVALID_MULTI_PLAY' };
}
```

### 5.2 多张出牌的合法性条件

| 条件 | 要求 |
|------|------|
| 出牌时机 | 仅回合首次出牌（isFirstPlayOfRound === true） |
| 牌的类型 | 必须全部为妖怪牌（MONSTER） |
| 牌的点数 | 必须全部相同（如全为 K，全为 7） |
| 牌的花色 | 无限制（可包含同花色，但多副牌时才可能有多张同花色同点数） |
| 牌的数量 | ≥ 2 张（1 张走单张逻辑） |

### 5.3 多张出牌后的 topCard 处理

当多张妖怪牌一起打出时：
- 全部加入 `tableCards`（计分时计入总数）。
- `topCard` 设为这组牌中**sortRank 最高的那张**（同点数则花色最高的）。
- 后续玩家出牌需压制此 topCard。

```typescript
function setTopCardAfterMultiPlay(cards: Card[]): Card {
  // 多张妖怪牌同点数，取花色最高的作为 topCard
  return cards.reduce((highest, card) =>
    compareSameType(card, highest) > 0 ? card : highest
  );
}
```

### 5.4 后续玩家单张限制

回合首次出牌后（isFirstPlayOfRound 变为 false），所有后续玩家只能单张出牌：

```typescript
function validateSubsequentPlay(playAction: PlayAction): PlayValidationResult {
  if (playAction.cards.length !== 1) {
    return { valid: false, reason: 'INVALID_MULTI_PLAY' };
  }
  // 后续单张出牌的合法性由 validatePlay 主流程处理
  return { valid: true, reason: 'SINGLE_PLAY' };
}
```

---

## 6. 技能牌效果执行

### 6.1 技能牌总则（7.3 已确认）

| 属性 | 规则 |
|------|------|
| 出牌时机 | 任何时候都可出，不参与大小比较 |
| 是否成为 topCard | 否——技能牌是功能牌，打出后加入 tableCards 但不改变 topCard |
| 是否加入 tableCards | 是——计入弃牌惩罚的牌数 |
| 可否打断压制链 | 是——技能牌可在任何时机打断当前出牌序列 |
| 万能牌化身技能牌 | 可以（7.2 已确认），化身后的技能效果正常触发 |

### 6.2 技能牌 A：跳过（筋斗云）

**效果**：跳过自己出牌的回合，让下一位玩家出牌。

```typescript
interface SkillSkipEffect {
  type: 'SKIP';
  /** 触发玩家 */
  playerSeat: number;
  /** 跳过后下一位出牌的玩家座位号 */
  nextPlayerSeat: number;
  /** topCard 是否变化：否 */
  topCardChanged: false;
  /** 出牌方向是否变化：否 */
  directionChanged: false;
}
```

**执行逻辑**：
1. A 牌加入 `tableCards`。
2. `topCard` 保持不变（A 不成为 topCard）。
3. 当前玩家回合结束。
4. 下一位玩家（按当前出牌方向）获得出牌权。
5. 下一位玩家面对的 `topCard` 与 A 打出前相同——即 A 是一种"无压制效果的过牌"，但不同于弃牌（不触发惩罚，不清场）。

> **设计说明**：A 的本质是"用一张牌换取跳过当前不利局面"。玩家在手中没有能压制 topCard 的牌、又不想弃牌受罚时，可以用 A 跳过。A 牌本身会留在场上计入后续弃牌惩罚，因此使用 A 也是一种代价。

### 6.3 技能牌 2：翻转（乾坤袋）

**效果**：翻转回合，让上一位出牌的玩家继续出牌，并调换顺逆时针出牌顺序。

```typescript
interface SkillReverseEffect {
  type: 'REVERSE';
  /** 触发玩家 */
  playerSeat: number;
  /** 翻转后的出牌方向 */
  newDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE';
  /** 翻转后下一位出牌的玩家座位号（即上一位出牌的玩家） */
  nextPlayerSeat: number;
  /** topCard 是否变化：否 */
  topCardChanged: false;
  /** 出牌方向是否变化：是 */
  directionChanged: true;
}
```

**执行逻辑**：
1. 2 牌加入 `tableCards`。
2. `topCard` 保持不变。
3. 出牌方向切换：顺时针 ↔ 逆时针。
4. 当前玩家回合结束。
5. **上一位出牌的玩家**（翻转方向后的下一位）获得出牌权。

**"上一位出牌的玩家"定义**：
- 不是"上一个轮到的玩家"，而是"上一个实际打出了牌（非弃牌）的玩家"。
- 若上一位玩家弃牌了，则追溯到更上一位实际出牌的玩家。
- 若当前是回合首次出牌后紧接着打 2，则上一位出牌者就是回合首次出牌的玩家。

```typescript
function findPreviousPlayer(
  playedThisRound: number[],
  currentPlayerSeat: number
): number {
  // playedThisRound 按出牌时间顺序排列
  // 找到当前玩家在序列中的位置，取前一个
  const currentIdx = playedThisRound.lastIndexOf(currentPlayerSeat);
  if (currentIdx > 0) {
    return playedThisRound[currentIdx - 1];
  }
  // 如果当前玩家是第一个出牌的，翻转后回到最后一位活跃玩家
  // 此情况见边缘情况 8.5
  return getLastActivePlayer();
}
```

### 6.4 技能牌效果执行器

```typescript
function executeSkillEffect(
  card: Card,
  playerSeat: number,
  tableState: PlayTableState,
  direction: PlayDirection,
  playerSeats: number[]
): SkillEffectResult {
  // 将技能牌加入场上牌（计分用）
  tableState.tableCards.push(card);

  // topCard 不变
  // 根据 skill 类型执行效果
  if (card.face === CardFace.ACE) {
    // A：跳过，下一位玩家出牌
    const nextSeat = getNextPlayer(playerSeat, direction, playerSeats, tableState);
    return {
      skillEffect: 'SKIP',
      newTopCard: tableState.topCard, // 不变
      newDirection: direction,        // 不变
      nextPlayerSeat: nextSeat,
    };
  }

  if (card.face === CardFace.TWO) {
    // 2：翻转方向，上一位玩家继续出牌
    const newDirection = direction === 'CLOCKWISE' ? 'COUNTERCLOCKWISE' : 'CLOCKWISE';
    const prevSeat = findPreviousPlayer(tableState.playedThisRound, playerSeat);
    return {
      skillEffect: 'REVERSE',
      newTopCard: tableState.topCard, // 不变
      newDirection: newDirection,
      nextPlayerSeat: prevSeat,
    };
  }

  // 万能牌化身的技能牌——效果相同
  if (card.isWild && card.transform) {
    if (card.transform.transformToFace === CardFace.ACE) {
      // 同 A 逻辑
    }
    if (card.transform.transformToFace === CardFace.TWO) {
      // 同 2 逻辑
    }
  }
}
```

---

## 7. 万能牌化身逻辑

### 7.1 化身决策与校验

万能牌的化身由出牌系统决策，化身数据结构由 GDD-1 §6 定义。出牌系统负责：

1. **校验化身合法性**——化身目标类型与面值匹配，不能化身回万能牌。
2. **校验化身后的出牌合法性**——化身为常规牌时，化身后的牌必须能压制 topCard；化身为技能牌时，任何时候可出。
3. **执行化身**——生成 TransformedCard，加入 tableCards，根据化身类型决定是否成为 topCard。

```typescript
function validateWildPlay(
  playAction: PlayAction,
  tableState: PlayTableState
): PlayValidationResult {
  const wildCard = playAction.cards[0];
  const transform = playAction.wildTransforms?.[0];

  if (!transform) {
    return { valid: false, reason: 'INVALID_WILD_TRANSFORM' };
  }

  // 校验化身合法性（GDD-1 §6.5）
  if (!validateWildTransform(transform)) {
    return { valid: false, reason: 'INVALID_WILD_TRANSFORM' };
  }

  // 执行化身
  const transformedCard = applyWildTransform(wildCard, transform);

  // 化身为技能牌 → 任何时候可出（7.3 + 7.2）
  if (transformedCard.type === CardType.SKILL) {
    return { valid: true, reason: 'WILD_AS_SKILL_ANYTIME' };
  }

  // 化身为常规牌 → 需压制 topCard（或无 topCard 时随意）
  if (tableState.topCard === null) {
    return { valid: true, reason: 'NO_TOP_CARD' };
  }

  if (canBeat(transformedCard, tableState.topCard)) {
    return { valid: true, reason: 'WILD_TRANSFORM_BEATS_TOP' };
  }

  return { valid: false, reason: 'CANNOT_BEAT_TOP_CARD' };
}
```

### 7.2 化身后的克制参与

万能牌化身后，**完全按化身后的类型**参与克制关系判定（7.2 已确认）：

| 化身类型 | 化身后行为 |
|----------|------------|
| 化身神仙牌 | 成为神仙牌，参与三角循环克制（被师傅牌克制、克制妖怪牌） |
| 化身妖怪牌 | 成为妖怪牌，参与花色判定（7.2 已确认），被神仙牌克制、克制师傅牌 |
| 化身师傅牌 | 成为师傅牌，克制神仙牌、被妖怪牌克制 |
| 化身特殊牌 | 成为特殊牌，克制三类核心牌、被技能牌克制 |
| 化身技能牌 | 成为技能牌，任何时候可出（7.3），触发对应技能效果 |

### 7.3 化身后是否成为 topCard

```typescript
function shouldBecomeTopCard(transformedCard: TransformedCard): boolean {
  // 化身为常规牌 → 成为 topCard
  if (transformedCard.type !== CardType.SKILL) {
    return true;
  }
  // 化身为技能牌 → 不成为 topCard（同原生技能牌规则）
  return false;
}
```

### 7.4 多张万能牌连续使用（7.2 已确认：逐张独立化身）

当玩家在一手出牌中使用多张万能牌时：

```typescript
function validateMultiWildPlay(
  cards: Card[],
  transforms: WildTransform[],
  tableState: PlayTableState
): PlayValidationResult {
  // 仅回合首次出牌可多张出牌，且后续验证为多张妖怪牌
  // 但万能牌多张使用不受"妖怪牌首手多张"规则限制——万能牌每次只出一张
  // 多张万能牌是"连续多次出牌"，每次一张

  // 逐张校验
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const transform = transforms[i];

    if (!card.isWild || !transform) {
      return { valid: false, reason: 'INVALID_WILD_TRANSFORM' };
    }

    const transformedCard = applyWildTransform(card, transform);

    // 第一张万能牌：需压制 topCard（或无 topCard）
    // 后续万能牌：需压制上一张万能牌化身后的 topCard
    if (i === 0) {
      if (tableState.topCard !== null && !canBeat(transformedCard, tableState.topCard)
          && transformedCard.type !== CardType.SKILL) {
        return { valid: false, reason: 'CANNOT_BEAT_TOP_CARD' };
      }
    } else {
      // 比较当前化身牌与上一张化身牌
      // 上一张万能牌化身后的 topCard
      // ... 逐张连锁判定
    }
  }

  return { valid: true, reason: 'MULTI_WILD_SUCCESS' };
}
```

> **重要说明**：多张万能牌的"连续使用"是指在**一个出牌动作中**打出多张万能牌，每张独立声明化身。这不同于"妖怪牌首手多张出牌"（那要求同点数同类型）。万能牌多张使用时，每张化身目标可以不同。

---

## 8. 边缘情况

### 8.1 万能牌化身妖怪牌后被神仙牌克制

**场景**：玩家 A 打出万能牌，化身为妖怪牌 K（黑桃）。后续玩家 B 打出神仙牌 3（沙僧，最弱神仙）。

**确认判定**：按化身后类型判定——万能牌化身后完全成为妖怪牌 K，神仙牌 3 通过类型克制（DIVINE > MONSTER）压制它。

```typescript
// 玩家 A 出万能牌化身妖怪 K
const wildAsMonsterK = applyWildTransform(wildCard, {
  wildCard, transformToType: CardType.MONSTER,
  transformToFace: CardFace.KING, transformToSuit: Suit.SPADE,
});
// topCard = wildAsMonsterK（妖怪牌 K 黑桃）

// 玩家 B 出神仙 3
canBeat(divineThree, wildAsMonsterK);
// → DIVINE 克制 MONSTER → true ✓
// 神仙 3（最弱神仙）压制妖怪 K（最强妖怪）——类型克制无视 rank
```

**设计依据**：7.2 已确认"万能牌化身后参与对应克制关系"。化身后的牌在所有判定中与原生牌无差异。

### 8.2 技能牌 2 翻转后的出牌方向状态需全局同步

**场景**：玩家 A 打出技能牌 2，出牌方向从顺时针切换为逆时针。所有客户端需同步此状态变更。

**处理方案**：

出牌方向是全局共享状态，由回合系统（GDD-4）维护，联机系统（GDD-5）负责同步：

```typescript
interface DirectionState {
  /** 当前出牌方向 */
  currentDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE';
  /** 方向变更历史（用于审计与回放） */
  directionHistory: {
    changedBy: number;       // 触发翻转的玩家
    previousDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE';
    newDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE';
    timestamp: number;
  }[];
}
```

**同步要求**（交付 GDD-5 联机系统）：
- 方向变更必须通过服务端权威判定，客户端不能本地修改方向。
- 服务端在处理技能牌 2 的出牌请求时，原子性地更新方向状态并广播给所有客户端。
- 方向变更消息必须在下一位玩家的出牌权消息之前发送，确保客户端不会用旧方向计算下一位玩家。

### 8.3 多张万能牌连续使用：每张独立化身

**场景**：玩家手中有多张万能牌（2-3 副牌时可能出现 2-3 张听用），在一手出牌中连续使用。

**确认判定**：每张万能牌独立声明化身目标，可各不相同（7.2 已确认逐张化身）。

**示例**：
```
玩家手牌中有 2 张万能牌（听用），场上顶牌为妖怪 K（黑桃）。

出牌动作：
  万能牌 1 → 化身为神仙 5（孙悟空）→ 压制妖怪 K → 成为新 topCard
  万能牌 2 → 化身为技能牌 A（筋斗云）→ 任何时候可出 → 触发跳过效果

结果：
  - 两张万能牌均加入 tableCards
  - topCard = 神仙 5（万能牌 1 化身）
  - 技能 A 效果触发：跳过当前玩家，下一位出牌
  - 下一位玩家面对的 topCard = 神仙 5
```

**处理流程**：
1. 第一张万能牌化身并校验——需压制当前 topCard（或无 topCard 时随意）。
2. 第一张化身成功后，化身牌成为新 topCard。
3. 第二张万能牌化身并校验——需压制第一张化身后成为的 topCard（或化身为技能牌时随意出）。
4. 依此类推，逐张处理。

**特殊情况**：若第一张万能牌化身为技能牌，它不成为 topCard。第二张万能牌仍面对原始 topCard 进行判定。

### 8.4 弃牌处理流程

**场景**：玩家选择不出牌（弃牌），触发完整的后续流程。

**确认流程**（计分+清场+全场摸牌+新回合起始+顺序延续）：

```typescript
interface PassChainEvent {
  type: 'PASS_CHAIN';
  /** 弃牌玩家 */
  passingPlayer: number;
  /** 弃牌惩罚分数 */
  penaltyScore: number;
  /** 后续编排步骤 */
  steps: PassChainStep[];
}

interface PassChainStep {
  step: 'SCORING' | 'CLEAR_TABLE' | 'DRAW_ALL' | 'NEW_ROUND' | 'DIRECTION_CONTINUE';
  status: 'PENDING' | 'DONE';
  data?: any;
}
```

**完整流程**：

```
1. [SCORING]     弃牌玩家 penaltyScore += tableCards.length
                  → 交付 GDD-2 计分系统 applyPass()
                  
2. [CLEAR_TABLE]  清空 tableCards，topCard = null
                  → 出牌系统负责清空场上牌状态
                  
3. [DRAW_ALL]     所有活跃玩家各摸一张牌（脱身玩家不摸）
                  → 交付 GDD-1 drawFromPile()，逐位玩家摸牌
                  → 底牌不足时未摸玩家不罚（GDD-1 §8.2）
                  
4. [NEW_ROUND]    从弃牌玩家开始新一回合
                  → isFirstPlayOfRound = true
                  → 弃牌玩家成为新回合起始玩家
                  → 起始玩家不再额外摸牌（仅第一回合起始玩家有此待遇）
                  → 交付 GDD-4 回合流程系统
                  
5. [DIRECTION_CONTINUE] 出牌顺序延续上一回合方向
                  → 方向不因弃牌而改变（仅技能牌 2 可改变方向）
                  → 交付 GDD-4 回合流程系统
```

**编排责任**：出牌系统发出 PassChainEvent 信号，由回合系统（GDD-4）编排步骤执行顺序。计分系统（GDD-2）和牌堆系统（GDD-1）提供具体实现。

### 8.5 技能牌 2 在回合首次出牌时使用

**场景**：回合首次出牌的玩家打出技能牌 2。此时 `playedThisRound` 中只有该玩家，"上一位出牌的玩家"不存在。

**处理方案**：
- 回合首次出牌打 2 时，"上一位出牌的玩家"按翻转后的方向定义为最后一位活跃玩家（即反方向的第一个活跃玩家）。
- 方向切换后，从该玩家开始出牌。
- topCard 为 null（回合刚开始，无顶牌），该玩家可以自由出牌（等同于新回合首牌）。

```typescript
function findPreviousPlayerOnFirstPlay(
  currentPlayerSeat: number,
  newDirection: 'CLOCKWISE' | 'COUNTERCLOCKWISE',
  activePlayers: number[]
): number {
  // 在新方向下，找到 currentPlayer 的"上一位"活跃玩家
  // 即新方向的反方向的第一个活跃玩家
  return getNextPlayer(currentPlayerSeat, newDirection, activePlayers);
  // 注意：翻转方向后，"下一位"就是原来的"上一位"
}
```

### 8.6 技能牌 A 连续使用

**场景**：玩家 A 打出技能牌 A 跳过，下一位玩家 B 也打出技能牌 A 跳过，再下一位玩家 C 出牌。

**处理方案**：
- A 牌与 B 牌均加入 tableCards（计分时计入 2 张）。
- topCard 始终保持不变（技能牌不改变 topCard）。
- 出牌权连续传递：A→B→C。
- C 面对的 topCard 与 A 打出前相同。
- 若 C 也打出 A，继续传递，直到某位玩家出常规牌或弃牌。

**风险评估**：多人连续使用 A 可导致出牌权快速传递。在底牌充足时这不是问题（每个人手牌有限），但若场上累积大量 A 牌，弃牌惩罚会很高。这是设计预期内的博弈——技能牌留在场上增加弃牌代价。

### 8.7 万能牌化身为特殊牌后与技能牌的交互

**场景**：玩家 A 打出万能牌化身为大王（SPECIAL）。后续玩家 B 打出技能牌 A。

**处理方案**：
- 万能牌化身为大王后，成为 topCard（SPECIAL 类型，sortRank=2）。
- 技能牌 A 任何时候可出（7.3），且 SKILL 克制 SPECIAL。
- A 不成为 topCard（技能牌规则），但触发跳过效果。
- A 加入 tableCards。
- topCard 仍为大王的化身牌。
- 下一位玩家面对的 topCard = 大王（万能牌化身）。

---

> **文档结束** — GDD-3 出牌系统，待主理人评审。
