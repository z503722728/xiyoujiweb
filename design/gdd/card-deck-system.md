# GDD-1：牌堆系统

> 文档编号：GDD-SYS-001  
> 系统：牌堆系统（Card Deck System）  
> 策划：文策渊（design-strategist）  
> 依赖：无（第一梯队，基础系统）  
> 被依赖：GDD-3 出牌系统、GDD-4 回合流程系统、GDD-5 联机系统、GDD-6 UX规格系统  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 1. 系统概述与职责

### 1.1 职责定义

牌堆系统是整个游戏的**数据基座**。它负责：

1. **定义牌的数据结构**——每张牌的类型、面值、花色、排序权重等属性。
2. **生成牌堆**——根据玩家数计算所需副数，构建完整牌堆。
3. **发牌**——向每位玩家分发初始手牌，构建底牌（摸牌堆）。
4. **提供排序与比较工具**——供出牌系统（GDD-3）调用，判定牌的大小关系。
5. **定义万能牌（听用）的数据结构与化身规则**——供出牌系统调用。

### 1.2 系统边界

牌堆系统**只管数据定义与基础工具**，不管游戏流程逻辑。具体而言：

| 职责范围内 | 职责范围外 |
|------------|------------|
| 牌的数据结构定义 | 出牌条件判定（→ GDD-3） |
| 牌堆生成与洗牌 | 克制关系判定引擎（→ GDD-3） |
| 发牌逻辑 | 技能牌效果执行（→ GDD-3） |
| 牌内排序权重 | 回合状态机（→ GDD-4） |
| 万能牌化身数据结构 | 万能牌化身决策逻辑（→ GDD-3） |
| 基础比较工具函数 | 计分逻辑（→ GDD-2） |

### 1.3 设计对齐

- **支柱 1（循环克制）**：牌的 TYPE 枚举直接映射克制关系，类型间无继承层级。
- **已确认决策 7.2**：万能牌宽松规则——可连续使用、化身参与花色判定、可化身技能牌。
- **叙事映射**：神仙牌 = 取经三徒弟（5→孙悟空、8→猪八戒、3→沙僧），师傅牌 = 唐僧。

---

## 2. 数据结构定义

### 2.1 卡牌类型枚举 TYPE_ENUM

```typescript
enum CardType {
  DIVINE   = 'DIVINE',    // 神仙牌（取经徒弟：5悟空/8八戒/3沙僧）
  MONSTER  = 'MONSTER',    // 妖怪牌（K/Q/J/9/7/6/4）
  MASTER   = 'MASTER',    // 师傅牌（10唐僧）
  SKILL    = 'SKILL',      // 技能牌（A跳过/2翻转）
  SPECIAL  = 'SPECIAL',   // 特殊牌（大王/小王）
  WILD     = 'WILD',       // 万能牌（听用）
}
```

### 2.2 卡牌面值枚举 FACE_ENUM

```typescript
enum CardFace {
  // —— 神仙牌 ——
  THREE   = 3,   // 沙僧（卷帘大将）
  FIVE    = 5,   // 孙悟空（齐天大圣）
  EIGHT   = 8,   // 猪八戒（天蓬元帅）

  // —— 妖怪牌 ——
  FOUR    = 4,
  SIX     = 6,
  SEVEN   = 7,
  NINE    = 9,
  JACK    = 11,  // J
  QUEEN   = 12,  // Q
  KING    = 13,  // K

  // —— 师傅牌 ——
  TEN     = 10,  // 唐僧

  // —— 技能牌 ——
  ACE     = 1,   // A（跳过——筋斗云）
  TWO     = 2,   // 2（翻转——乾坤袋）

  // —— 特殊牌 ——
  BIG_JOKER    = 14,  // 大王（如来佛祖）
  SMALL_JOKER  = 15,  // 小王（观音菩萨）

  // —— 万能牌 ——
  WILD    = 99,  // 听用（道法自然——万化归一）
}
```

> **说明**：面值枚举的数字仅作唯一标识，不代表牌的大小。牌的大小由类型 + 排序权重（sortRank）决定。

### 2.3 花色枚举 SUIT_ENUM

```typescript
enum Suit {
  SPADE   = 'SPADE',     // 黑桃（妖怪牌中最大）
  HEART   = 'HEART',     // 红桃
  CLUB    = 'CLUB',      // 梅花
  DIAMOND = 'DIAMOND',   // 方块（妖怪牌中最小）
  NONE    = 'NONE',      // 无花色（大王、小王、听用）
}
```

**花色适用规则**：

| 牌类 | 是否有花色 | 花色是否影响大小 |
|------|------------|------------------|
| 神仙牌（3/5/8） | 有（♠♥♣♦） | 否——花色仅作物理标识，不影响比较 |
| 妖怪牌（4/6/7/9/J/Q/K） | 有（♠♥♣♦） | **是**——黑桃 > 红桃 > 梅花 > 方块 |
| 师傅牌（10） | 有（♠♥♣♦） | 否——花色仅作物理标识 |
| 技能牌（A/2） | 有（♠♥♣♦） | 否——技能牌不参与大小比较 |
| 特殊牌（大王/小王） | 无（NONE） | — |
| 万能牌（听用） | 无（NONE） | —（化身后继承目标牌花色） |

### 2.4 卡牌实体接口 Card

```typescript
interface Card {
  /** 全局唯一标识，多副牌场景下区分同名牌 */
  cardId: string;

  /** 所属副序号（0=第一副，1=第二副，2=第三副） */
  deckIndex: number;

  /** 卡牌类型 */
  type: CardType;

  /** 面值 */
  face: CardFace;

  /** 花色 */
  suit: Suit;

  /** 类型内排序权重，数值越大越大。详见第 5 节。 */
  sortRank: number;

  /** UI 显示名称 */
  displayName: string;

  /** 叙事角色名（供美术与文案使用） */
  characterName?: string;

  /** 是否万能牌 */
  isWild: boolean;
}
```

### 2.5 面值→类型映射表

```typescript
const FACE_TO_TYPE: Record<CardFace, CardType> = {
  [CardFace.THREE]:       CardType.DIVINE,
  [CardFace.FIVE]:        CardType.DIVINE,
  [CardFace.EIGHT]:       CardType.DIVINE,

  [CardFace.FOUR]:        CardType.MONSTER,
  [CardFace.SIX]:         CardType.MONSTER,
  [CardFace.SEVEN]:       CardType.MONSTER,
  [CardFace.NINE]:        CardType.MONSTER,
  [CardFace.JACK]:        CardType.MONSTER,
  [CardFace.QUEEN]:       CardType.MONSTER,
  [CardFace.KING]:        CardType.MONSTER,

  [CardFace.TEN]:         CardType.MASTER,

  [CardFace.ACE]:         CardType.SKILL,
  [CardFace.TWO]:         CardType.SKILL,

  [CardFace.BIG_JOKER]:   CardType.SPECIAL,
  [CardFace.SMALL_JOKER]: CardType.SPECIAL,

  [CardFace.WILD]:        CardType.WILD,
};
```

### 2.6 面值→排序权重映射表

```typescript
const FACE_TO_SORT_RANK: Record<CardFace, number> = {
  // 神仙牌：5 > 8 > 3
  [CardFace.FIVE]:  3,
  [CardFace.EIGHT]: 2,
  [CardFace.THREE]: 1,

  // 妖怪牌：K > Q > J > 9 > 7 > 6 > 4
  [CardFace.KING]:  7,
  [CardFace.QUEEN]: 6,
  [CardFace.JACK]:  5,
  [CardFace.NINE]:  4,
  [CardFace.SEVEN]: 3,
  [CardFace.SIX]:   2,
  [CardFace.FOUR]:  1,

  // 师傅牌：单一牌
  [CardFace.TEN]:   1,

  // 特殊牌：大王 > 小王
  [CardFace.BIG_JOKER]:   2,
  [CardFace.SMALL_JOKER]: 1,

  // 技能牌：不参与大小比较，权重无意义
  [CardFace.ACE]:  0,
  [CardFace.TWO]:  0,

  // 万能牌：不直接参与比较
  [CardFace.WILD]: 0,
};
```

### 2.7 面值→显示名映射表

```typescript
const FACE_TO_DISPLAY: Record<CardFace, string> = {
  [CardFace.ACE]:         'A',
  [CardFace.TWO]:         '2',
  [CardFace.THREE]:       '3',
  [CardFace.FOUR]:        '4',
  [CardFace.FIVE]:        '5',
  [CardFace.SIX]:         '6',
  [CardFace.SEVEN]:       '7',
  [CardFace.EIGHT]:       '8',
  [CardFace.NINE]:        '9',
  [CardFace.TEN]:         '10',
  [CardFace.JACK]:        'J',
  [CardFace.QUEEN]:       'Q',
  [CardFace.KING]:        'K',
  [CardFace.BIG_JOKER]:   '大王',
  [CardFace.SMALL_JOKER]: '小王',
  [CardFace.WILD]:        '听用',
};
```

### 2.8 面值→叙事角色名映射表

```typescript
const FACE_TO_CHARACTER: Partial<Record<CardFace, string>> = {
  [CardFace.FIVE]:        '孙悟空（齐天大圣）',
  [CardFace.EIGHT]:       '猪八戒（天蓬元帅）',
  [CardFace.THREE]:       '沙僧（卷帘大将）',
  [CardFace.TEN]:         '唐僧（唐三藏）',
  [CardFace.ACE]:         '筋斗云',
  [CardFace.TWO]:         '乾坤袋',
  [CardFace.BIG_JOKER]:   '如来佛祖',
  [CardFace.SMALL_JOKER]: '观音菩萨',
  [CardFace.WILD]:        '道法自然',
  // 妖怪牌角色名由美术圣经（Art Bible）定义，此处不硬编码
};
```

---

## 3. 牌堆生成逻辑

### 3.1 副数计算

```typescript
function calculateDeckCount(playerCount: number): number {
  return Math.ceil(playerCount / 4);
}
```

| 玩家数 | 计算式 | 牌堆副数 | 单副张数 | 总牌数 |
|--------|--------|----------|----------|--------|
| 4 人 | ⌈4/4⌉ = 1 | 1 副 | 55 | 55 |
| 5-8 人 | ⌈5~8/4⌉ = 2 | 2 副 | 55 | 110 |
| 9-12 人 | ⌈9~12/4⌉ = 3 | 3 副 | 55 | 165 |

### 3.2 单副牌构成（55 张）

```typescript
function createSingleDeck(deckIndex: number): Card[] {
  const cards: Card[] = [];
  const suits: Suit[] = [Suit.SPADE, Suit.HEART, Suit.CLUB, Suit.DIAMOND];
  const suitedFaces: CardFace[] = [
    CardFace.ACE, CardFace.TWO, CardFace.THREE, CardFace.FOUR,
    CardFace.FIVE, CardFace.SIX, CardFace.SEVEN, CardFace.EIGHT,
    CardFace.NINE, CardFace.TEN, CardFace.JACK, CardFace.QUEEN, CardFace.KING,
  ];
  // 52 张正牌：4 花色 × 13 面值
  for (const suit of suits) {
    for (const face of suitedFaces) {
      cards.push(createCard(deckIndex, face, suit));
    }
  }
  // 2 张副牌：大王、小王
  cards.push(createCard(deckIndex, CardFace.BIG_JOKER, Suit.NONE));
  cards.push(createCard(deckIndex, CardFace.SMALL_JOKER, Suit.NONE));
  // 1 张万能牌：听用
  cards.push(createCard(deckIndex, CardFace.WILD, Suit.NONE));
  // 合计 55 张
  return cards;
}
```

### 3.3 完整牌堆构建

```typescript
function createDeck(playerCount: number): Card[] {
  const deckCount = calculateDeckCount(playerCount);
  const allCards: Card[] = [];
  for (let i = 0; i < deckCount; i++) {
    allCards.push(...createSingleDeck(i));
  }
  return shuffleDeck(allCards);
}
```

### 3.4 洗牌

```typescript
function shuffleDeck(cards: Card[]): Card[] {
  // Fisher-Yates 洗牌算法
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
```

> **安全要求**：洗牌必须在服务端执行（防作弊，见 GDD-5 第 6 节）。客户端仅接收已洗好的手牌。

---

## 4. 发牌逻辑

### 4.1 发牌流程

```typescript
interface DealResult {
  /** 各玩家初始手牌，索引 = 玩家座位号 */
  hands: Card[][];
  /** 底牌（摸牌堆），已洗好 */
  drawPile: Card[];
  /** 第一回合起始玩家的座位号 */
  startingPlayerIndex: number;
}

function dealCards(
  deck: Card[],
  playerCount: number,
  startingPlayerIndex: number
): DealResult {
  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  let cardCursor = 0;

  // 步骤 1：每人发 5 张
  for (let round = 0; round < 5; round++) {
    for (let p = 0; p < playerCount; p++) {
      hands[p].push(deck[cardCursor++]);
    }
  }

  // 步骤 2：起始玩家额外摸 1 张（共 6 张）
  hands[startingPlayerIndex].push(deck[cardCursor++]);

  // 步骤 3：剩余牌作为底牌（摸牌堆）
  const drawPile = deck.slice(cardCursor);

  return { hands, drawPile, startingPlayerIndex };
}
```

### 4.2 发牌数量汇总

| 玩家数 | 牌堆总数 | 发牌总数（5N+1） | 底牌数量 |
|--------|----------|-------------------|----------|
| 4 人 | 55 | 21 | 34 |
| 5 人 | 110 | 26 | 84 |
| 8 人 | 110 | 41 | 69 |
| 9 人 | 165 | 46 | 119 |
| 12 人 | 165 | 61 | 104 |

### 4.3 起始玩家选择

```typescript
function selectStartingPlayer(playerCount: number): number {
  return Math.floor(Math.random() * playerCount);
}
```

起始玩家随机选定后，其获得额外摸牌（第 6 张），并在第一回合首先出牌。

> **设计澄清**：「起始玩家出牌前多摸一张牌」仅适用于**游戏第一回合**的起始玩家。后续由弃牌触发的新回合，弃牌者作为新回合起始玩家，不再额外摸牌（弃牌时已通过「所有玩家各摸一张牌」获得补偿）。

### 4.4 摸牌操作

```typescript
interface DrawResult {
  /** 摸到的牌，若底牌已空则为 null */
  card: Card | null;
  /** 剩余底牌 */
  remainingPile: Card[];
}

function drawFromPile(drawPile: Card[]): DrawResult {
  if (drawPile.length === 0) {
    return { card: null, remainingPile: [] };
  }
  const [card, ...remaining] = drawPile;
  return { card, remainingPile: remaining };
}
```

---

## 5. 牌内排序规则

### 5.1 类型内排序

每类牌在其类型内有独立的排序权重（sortRank），已在第 2.6 节定义。排序原则：**sortRank 数值越大，牌越大**。

| 牌类 | 排序（大到小） | 说明 |
|------|----------------|------|
| 神仙牌 | 5 > 8 > 3 | 5=悟空（齐天大圣，战力最强）> 8=八戒 > 3=沙僧 |
| 妖怪牌 | K > Q > J > 9 > 7 > 6 > 4 | 点数越大越大 |
| 师傅牌 | 10 | 单一牌，无内部排序 |
| 特殊牌 | 大王 > 小王 | 如来 > 观音 |
| 技能牌 | — | 不参与大小比较，任何时候可出（7.3 已确认） |
| 万能牌 | — | 不直接参与比较，化身后继承目标牌的排序权重 |

### 5.2 妖怪牌花色排序

当两张妖怪牌的 sortRank 相同（即面值相同）时，按花色排序：

```typescript
const SUIT_RANK: Record<Suit, number> = {
  [Suit.SPADE]:   4,  // 黑桃最大
  [Suit.HEART]:   3,  // 红桃
  [Suit.CLUB]:    2,  // 梅花
  [Suit.DIAMOND]: 1,  // 方块最小
  [Suit.NONE]:    0,  // 不适用
};
```

### 5.3 同类牌比较函数

```typescript
function compareSameType(cardA: Card, cardB: Card): number {
  // 先比排序权重
  if (cardA.sortRank !== cardB.sortRank) {
    return cardA.sortRank - cardB.sortRank; // 正数 = A 更大
  }
  // 权重相同：仅妖怪牌比花色
  if (cardA.type === CardType.MONSTER) {
    return SUIT_RANK[cardA.suit] - SUIT_RANK[cardB.suit];
  }
  // 非妖怪牌权重相同视为相等
  return 0;
}
```

> **注意**：此函数仅比较同一类型内的牌。跨类型比较（克制关系）由出牌系统 GDD-3 的克制关系判定引擎处理。

### 5.4 手牌排序（UI 展示用）

```typescript
function sortHandForDisplay(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    // 先按类型分组（展示顺序：神仙→妖怪→师傅→技能→特殊→万能）
    const typeOrder = [
      CardType.DIVINE, CardType.MONSTER, CardType.MASTER,
      CardType.SKILL, CardType.SPECIAL, CardType.WILD,
    ];
    const typeDiff = typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type);
    if (typeDiff !== 0) return typeDiff;
    // 同类型内按 sortRank 降序
    return b.sortRank - a.sortRank;
  });
}
```

---

## 6. 万能牌（听用）数据结构与化身规则

### 6.1 万能牌基础属性

万能牌（听用，face = WILD）的基础属性：
- `type = CardType.WILD`
- `suit = Suit.NONE`
- `sortRank = 0`（无直接比较意义）
- `isWild = true`

### 6.2 化身数据结构

万能牌在出牌时需要声明化身目标。化身声明由出牌系统（GDD-3）决策，牌堆系统提供数据结构支持：

```typescript
interface WildTransform {
  /** 万能牌实体 */
  wildCard: Card;
  /** 化身后的类型 */
  transformToType: CardType;
  /** 化身后的面值 */
  transformToFace: CardFace;
  /** 化身后的花色（仅化身妖怪牌时有意义，其他类型可设为原花色或 NONE） */
  transformToSuit: Suit;
}

/** 化身后的虚拟牌——用于比较与判定 */
interface TransformedCard extends Card {
  /** 原始牌（万能牌） */
  originalCard: Card;
  /** 化身声明 */
  transform: WildTransform;
}
```

### 6.3 化身规则（7.2 已确认：宽松规则）

| 规则项 | 确认决策 | 说明 |
|--------|----------|------|
| 可连续使用多张 | ✅ 是 | 同一回合可打出多张万能牌，每张独立声明化身 |
| 化身后参与克制 | ✅ 是 | 化身为某类型后，完全按该类型的克制关系参与判定 |
| 化身妖怪牌参与花色 | ✅ 是 | 化身妖怪牌时需声明花色（♠♥♣♦），参与花色大小比较 |
| 可化身技能牌 | ✅ 是 | 化身技能牌后，技能效果（A 跳过 / 2 翻转）正常触发 |
| 逐张独立化身 | ✅ 是 | 多张万能牌同时出时，每张独立声明化身目标，可各不相同 |

### 6.4 化身执行函数

```typescript
function applyWildTransform(wildCard: Card, transform: WildTransform): TransformedCard {
  return {
    ...wildCard,
    type: transform.transformToType,
    face: transform.transformToFace,
    suit: transform.transformToSuit,
    sortRank: FACE_TO_SORT_RANK[transform.transformToFace],
    displayName: FACE_TO_DISPLAY[transform.transformToFace],
    isWild: true, // 保留 isWild 标记，UI 可显示"化身"特效
    originalCard: wildCard,
    transform,
  };
}
```

### 6.5 化身合法性校验

化身目标必须合法：

```typescript
function validateWildTransform(transform: WildTransform): boolean {
  const targetFace = transform.transformToFace;
  const targetType = transform.transformToType;

  // 类型与面值必须匹配
  if (FACE_TO_TYPE[targetFace] !== targetType) {
    return false;
  }

  // 花色校验：仅妖怪牌可指定花色，其他类型的花色不影响比较但需合法
  if (transform.transformToSuit !== Suit.NONE) {
    const validSuits = [Suit.SPADE, Suit.HEART, Suit.CLUB, Suit.DIAMOND];
    if (!validSuits.includes(transform.transformToSuit)) {
      return false;
    }
  }

  // 不能化身回万能牌自身
  if (targetType === CardType.WILD) {
    return false;
  }

  return true;
}
```

---

## 7. 数据接口定义

牌堆系统向其他系统暴露以下接口：

### 7.1 牌堆生命周期接口

```typescript
interface CardDeckAPI {
  /** 根据玩家数创建并洗好完整牌堆 */
  createDeck(playerCount: number): Card[];

  /** 发牌，返回各玩家手牌、底牌、起始玩家 */
  dealCards(deck: Card[], playerCount: number, startingPlayerIndex: number): DealResult;

  /** 从底牌堆摸一张牌 */
  drawFromPile(drawPile: Card[]): DrawResult;
}
```

### 7.2 牌属性查询接口

```typescript
interface CardQueryAPI {
  /** 根据面值获取类型 */
  getCardType(face: CardFace): CardType;

  /** 根据面值获取排序权重 */
  getSortRank(face: CardFace): number;

  /** 根据面值获取显示名 */
  getDisplayName(face: CardFace): string;

  /** 根据面值获取叙事角色名 */
  getCharacterName(face: CardFace): string | undefined;

  /** 判断是否为万能牌 */
  isWildCard(card: Card): boolean;

  /** 判断是否为技能牌 */
  isSkillCard(card: Card): boolean;
}
```

### 7.3 比较工具接口

```typescript
interface CardCompareAPI {
  /** 同类型牌比较：正数=A更大，负数=B更大，0=相等 */
  compareSameType(cardA: Card, cardB: Card): number;

  /** 手牌排序（UI 展示用） */
  sortHandForDisplay(hand: Card[]): Card[];

  /** 获取花色排序值 */
  getSuitRank(suit: Suit): number;
}
```

### 7.4 万能牌接口

```typescript
interface WildCardAPI {
  /** 执行万能牌化身，返回化身后的虚拟牌 */
  applyWildTransform(wildCard: Card, transform: WildTransform): TransformedCard;

  /** 校验化身声明是否合法 */
  validateWildTransform(transform: WildTransform): boolean;
}
```

---

## 8. 边缘情况

### 8.1 多副牌叠加时同名牌处理

**场景**：2-3 副牌时，存在完全相同面值+花色的牌（如 2 张黑桃 K、3 张红桃 5）。

**处理方案**：
- 每张牌拥有全局唯一 `cardId`（格式：`d{deckIndex}_{face}_{suit}`，如 `d1_K_SPADE` 表示第二副的黑桃 K）。
- 同名牌在数据上是不同实体，在比较时视为等值（sortRank 与花色均相同，`compareSameType` 返回 0）。
- 妖怪牌首手多张出牌规则中，不同副的同面值同花色牌可一起打出（如 2 副牌时可打出 2 张黑桃 K）。

**数据示例**：
```
cardId: d0_K_SPADE  → 第 1 副黑桃 K
cardId: d1_K_SPADE  → 第 2 副黑桃 K（与上张等值但不同实体）
```

### 8.2 底牌耗尽处理

**场景**：底牌堆被摸空，但游戏仍在进行（如弃牌触发「所有玩家各摸一张牌」时底牌不足）。

**处理方案**：
- `drawFromPile` 在底牌为空时返回 `{ card: null, remainingPile: [] }`。
- 触发全场摸牌时，逐位玩家摸牌。若底牌耗尽，剩余未摸牌玩家不摸牌（不补发、不惩罚）。
- 底牌耗尽后，弃牌不再触发全场摸牌的摸牌部分，但计分、清场、新回合等流程照常执行。
- **风险评估**：在 4 人单副牌场景下，底牌 34 张，游戏正常进行中可能耗尽。这不是 bug 而是正常游戏状态，出牌系统需兼容此状态。

### 8.3 多张万能牌同时存在

**场景**：2-3 副牌时牌堆中有 2-3 张听用牌，可能同时出现在同一位玩家手中。

**处理方案**：
- 每张听用牌有独立 `cardId`，互不干扰。
- 玩家可在一手出牌中连续使用多张万能牌（7.2 已确认）。
- 每张万能牌独立声明化身目标，可各不相同（逐张化身，7.2 已确认）。

### 8.4 技能牌的花色存在但不生效

**场景**：技能牌 A 和 2 在标准扑克中有花色（♠A、♥A、♣A、♦A），但规则规定技能牌不参与大小比较。

**处理方案**：
- 技能牌保留花色属性（物理牌一致性），但 `FACE_TO_SORT_RANK` 中权重为 0，不参与 `compareSameType`。
- 万能牌化身技能牌时，化身后的花色可设为 `Suit.NONE`（花色对技能牌无意义）。
- UI 展示技能牌时可不显示花色角标，或以小字显示但不影响逻辑。

### 8.5 发牌时起始玩家手牌为 6 张的 UI 适配

**场景**：起始玩家持有 6 张牌，其他玩家 5 张。UI 需适配不同手牌数量。

**处理方案**：
- 手牌区布局为弹性布局，自动适配 5-6 张（后续摸牌可能更多）。
- 起始玩家可在 UI 上显示「先手」标识，提示其多摸了一张牌。
- 此为 UX 规格（GDD-6）的输入约束，此处仅声明数据层支持。

### 8.6 万能牌化身技能牌后的效果触发顺序

**场景**：万能牌化身为技能牌 A 或 2 并打出，技能效果何时触发？

**处理方案**：
- 万能牌化身后，完全按目标技能牌的规则执行（7.2 已确认）。
- 化身 A → 立即触发跳过效果（跳过当前玩家回合，下一位出牌）。
- 化身 2 → 立即触发翻转效果（上一位玩家继续出牌，调换出牌方向）。
- 技能效果的触发时机与原生技能牌完全一致，详见 GDD-3 第 6 节。

---

> **文档结束** — GDD-1 牌堆系统，待主理人评审。
