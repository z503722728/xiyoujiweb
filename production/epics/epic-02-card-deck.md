# EP-02：牌堆系统

> Epic ID: EP-02
> 优先级: P0
> 架构层: 核心层（game-core 纯函数）
> GDD: GDD-1 牌堆系统
> 里程碑: M2 — game-core 核心规则 + 单元测试
> Story 数: 5
> 预估故事点: 13

---

## Epic 描述

在 `packages/game-core/src/card-deck/` 下实现 GDD-1 定义的牌堆系统全部纯函数逻辑：牌堆生成（副数计算 + 多副拼合 + Fisher-Yates 洗牌）、发牌、牌排序与比较工具、万能牌化身校验。全部为纯函数，零 IO 依赖，验证驱动开发（先写测试）。

**关联文档**：
- GDD-1 §2 数据结构、§3 牌堆生成、§4 发牌、§5 排序比较、§6 万能牌化身、§8 边缘情况
- architecture.md §5.2 game-core 包
- control-checklist.md §4 里程碑 M2

**验收标准（Epic 级）**：
- [ ] `card-deck/` 下 4 个模块文件全部实现
- [ ] 单元测试覆盖率 ≥ 90%
- [ ] 全部测试先于实现编写（VDD）
- [ ] 纯函数零副作用（代码审查）
- [ ] GDD-1 §8 边缘情况全覆盖（底牌耗尽、多副同名牌 cardId 唯一性）

---

## Story 列表

### EP-02-01：牌堆生成 — deck-builder.ts

**故事点**: 3
**描述**: 实现牌堆生成纯函数：`createSingleDeck()` 生成一副 55 张牌，`createDeck(playerCount)` 根据玩家数计算副数（⌈N/4⌉）并拼合多副牌，`shuffleDeck(deck)` 使用 Fisher-Yates 算法洗牌。每张牌含唯一 cardId（`{suit}-{face}-{deckIndex}-{copyIdx}`）。

**接受条件**:
- [ ] `createSingleDeck(): Card[]` — 生成 55 张牌（6 类 16 面值 5 花色，GDD-1 §2~3）
- [ ] `calculateDeckCount(playerCount: number): number` — 副数 = ⌈N/4⌉（4人=1副, 8人=2副, 12人=3副）
- [ ] `createDeck(playerCount: number): Card[]` — 拼合多副，每张牌 cardId 唯一（GDD-1 §8.1）
- [ ] `shuffleDeck(deck: Card[]): Card[]` — Fisher-Yates 洗牌，返回新数组（不修改原数组）
- [ ] 4 人牌堆 = 55 张，8 人 = 110 张，12 人 = 165 张
- [ ] cardId 在多副场景下全局唯一
- [ ] 纯函数：同输入同输出（shuffle 需传入随机种子或接受 RNG 函数参数以便测试）

**依赖**: EP-01-04（game-core 脚手架）、EP-01-03（shared 类型）
**关联**: GDD-1 §2~3、§8.1
**测试证据**: `tests/unit/game-core/deck-builder.test.ts` — 含底牌耗尽（GDD-1 §8.2）、多副同名牌 cardId 唯一性、副数计算边界（4/8/12人）

---

### EP-02-02：发牌 — dealer.ts

**故事点**: 2
**描述**: 实现发牌纯函数：`dealCards(deck, playerCount)` 向每位玩家分发初始手牌，构建底牌（摸牌堆）。`drawFromPile(drawPile, count)` 从底牌摸指定数量牌。

**接受条件**:
- [ ] `dealCards(deck: Card[], playerCount: number): { hands: Card[][], drawPile: Card[] }` — 均分初始手牌（GDD-1 §4），剩余为底牌
- [ ] `drawFromPile(drawPile: Card[], count: number): { drawn: Card[], remaining: Card[] }` — 从底牌顶部摸牌
- [ ] 底牌不足时返回剩余全部牌（不报错，GDD-1 §8.2）
- [ ] 底牌空时返回空数组
- [ ] 纯函数，不修改输入数组

**依赖**: EP-02-01（deck-builder）
**关联**: GDD-1 §4、§8.2
**测试证据**: `tests/unit/game-core/dealer.test.ts`

---

### EP-02-03：牌排序与比较 — card-compare.ts

**故事点**: 3
**描述**: 实现牌的排序权重与比较工具纯函数，供出牌系统（GDD-3）调用。包括同类型牌大小比较、手牌排序（花色+面值）、面值排序权重映射。

**接受条件**:
- [ ] `compareSameType(a: Card, b: Card): number` — 同类型牌按面值排序权重比较（GDD-1 §5）
- [ ] `sortHandForDisplay(hand: Card[]): Card[]` — 按类型分组→花色→面值排序（显示用）
- [ ] `FACE_TO_SORT_RANK` 映射正确（GDD-1 §2.3 排序权重表）
- [ ] `SUIT_RANK` 映射正确（花色排序权重，GDD-1 §2.4）
- [ ] 万能牌排序置于末尾
- [ ] 纯函数

**依赖**: EP-01-03（shared 常量）、EP-02-01
**关联**: GDD-1 §5、§2.3~2.4
**测试证据**: `tests/unit/game-core/card-compare.test.ts`

---

### EP-02-04：万能牌化身 — wild-transform.ts

**故事点**: 4
**描述**: 实现万能牌化身校验与应用纯函数。万能牌（Wild）可声明化身（Transform）为任意类型+面值+花色，逐张独立化身，化身后参与克制与花色判定，可化身技能牌。

**接受条件**:
- [ ] `validateWildTransform(wildCard: Card, transform: WildTransform): boolean` — 校验化身声明合法（GDD-1 §6.5）
- [ ] `applyWildTransform(wildCard: Card, transform: WildTransform): TransformedCard` — 应用化身，返回 TransformedCard（保留原始 wildCardId 引用）
- [ ] `applyMultiWildTransforms(wildCards: Card[], transforms: WildTransform[]): TransformedCard[]` — 逐张独立化身（GDD-1 §6.2）
- [ ] 化身后 TransformedCard 的 type/face/suit 为化身值，originalType 标记为 WILD
- [ ] 化身为技能牌时 isSkillTransformed = true（GDD-1 §6.4）
- [ ] 化身参与花色判定（GDD-1 §6.3，确认决策 7.2）
- [ ] 纯函数

**依赖**: EP-01-03（shared 类型）、EP-02-01
**关联**: GDD-1 §6（全部小节）、GDD-3 §7（化身校验由出牌系统调用）、确认决策 7.2
**测试证据**: `tests/unit/game-core/wild-transform.test.ts` — 含化身校验、化身后克制、化身技能牌、连续化身（GDD-1 §6、GDD-3 §7、§8.1）

---

### EP-02-05：服务端调用层 — card-deck 集成到 GameSession

**故事点**: 1
**描述**: 在 `packages/server/src/game/card-deck/` 创建服务端调用层，包装 game-core 纯函数为有状态的方法（持有 deck/drawPile/hands），供 GameSession 调用。洗牌在服务端执行（防作弊）。

**接受条件**:
- [ ] `ServerCardDeck` 类持有 deck/drawPile/hands 状态
- [ ] `initDeck(playerCount)` 调用 game-core createDeck + shuffleDeck
- [ ] `deal()` 调用 game-core dealCards
- [ ] `draw(seat, count)` 调用 game-core drawFromPile 并更新 hands
- [ ] 洗牌使用 crypto.randomBytes 作为 RNG（防预测）
- [ ] 不在客户端执行洗牌（防作弊）

**依赖**: EP-02-01、EP-02-02
**关联**: GDD-1 §3.3（洗牌在服务端）、GDD-5 §1.4（服务端权威）
**测试证据**: `tests/integration/server-card-deck.test.ts`

---

> **Epic 完成标志**：game-core/card-deck 全部纯函数 + 测试通过，覆盖率 ≥ 90%，control-checklist M2 牌堆相关项通过。
