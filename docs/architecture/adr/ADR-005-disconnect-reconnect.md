# ADR-005：掉线重连方案 — WAIT_RECONNECT + 超时 FORCE_PASS 混合

> 状态：已决策（Proposed）—— 确认 GDD-CONCEPT 7.5 待确认项
> 日期：2026-08-17
> 决策者：程基岩（engineering-lead）
> 影响范围：packages/server 掉线处理 + packages/client 重连逻辑

---

## 上下文

GDD-CONCEPT §7.5「掉线重连机制」是项目唯一的待确认设计抉择（⏳），推迟到 Phase 3 由技术架构确认。GDD-5 §4 预留了三种方案接口：

| 预留方案 | 描述 |
|----------|------|
| WAIT_RECONNECT | 允许在当前回合内重连（超时则视为弃牌） |
| AI_BOT | 掉线玩家手牌保留，由 AI 托管 |
| FORCE_PASS | 掉线玩家直接弃牌 |

### 设计约束

- **社交牌桌属性**（支柱 5）：房间邀请制、好友组局、轻量社交。掉线惩罚过重会破坏社交体验（朋友断网就被踢/受罚，体验差）。
- **服务端权威**（GDD-5 §6）：掉线处理在服务端执行，客户端不可利用断线获利。
- **游戏流畅性**：不能因一人掉线卡住全场（其他 3-11 人等待）。
- **实现复杂度**：Full 评审强度下，方案需可控可测试。AI 托管需实现 AI 决策逻辑，复杂度高。
- **已有基础设施可复用**：GDD-5 §8.5 已定义出牌超时机制（60 秒超时自动弃牌），§8.4 定义了房主掉线转移逻辑。

### 掉线场景分类

| 场景 | 描述 | 频率 |
|------|------|------|
| **他人回合时掉线** | 玩家 A 在玩家 B 回合时网络中断 | 常见 |
| **自己回合时掉线** | 轮到玩家 A 出牌时网络中断 | 常见 |
| **房间大厅掉线** | WAITING 阶段掉线 | 较少 |
| **反复掉线** | 同一玩家多次断线 | 少见（恶意或网络极差） |

---

## 决策

**采用 WAIT_RECONNECT（主）+ 超时 FORCE_PASS（辅）混合方案。**

**不采用 AI_BOT 托管。**

### 方案详述

#### 核心机制：复用出牌超时计时器

本方案的关键洞察是：**GDD-5 §8.5 的出牌超时机制（60 秒超时自动弃牌）天然处理了"自己回合时掉线"的场景**——无论玩家是主动不操作还是网络断开，60 秒后都会自动弃牌，游戏继续。

因此，掉线处理的核心逻辑简化为：

```
玩家掉线
  │
  ├─ 在他人回合时掉线：
  │    · 标记 isOnline = false
  │    · 广播 PLAYER_DISCONNECTED 通知（其他玩家看到"掉线"标识）
  │    · 游戏继续正常进行
  │    · 等待重连（无超时限制，直到轮到该玩家）
  │    · 轮到该玩家时：
  │        · 发送 TURN_NOTIFICATION（若已重连则正常出牌）
  │        · 若仍掉线 → 启动 60s 出牌计时器
  │        · 60s 超时 → 自动弃牌（FORCE_PASS）
  │
  ├─ 在自己回合时掉线：
  │    · 标记 isOnline = false
  │    · 出牌计时器已在运行（掉线前已发送 TURN_NOTIFICATION）
  │    · 60s 超时 → 自动弃牌（FORCE_PASS）
  │    · 若在 60s 内重连 → 恢复剩余时间继续出牌
  │
  └─ 房间大厅（WAITING）掉线：
       · GDD-5 §8.4 已定义：房主掉线转移权限；5 分钟无人则关闭房间
       · 普通玩家掉线：保留座位，标记离线，等待重连
```

#### 重连机制

```typescript
function handleReconnect(
  connectionId: string,
  roomId: string,
  seatIndex: number
): ReconnectResult {
  const room = findRoom(roomId);
  const player = room.players[seatIndex];

  // 校验：该座位确实属于重连者（通过断线前的 connectionId 旧值匹配）
  if (!validateReconnectIdentity(player, connectionId)) {
    return { success: false, error: 'SEAT_MISMATCH' };
  }

  // 恢复在线状态
  player.isOnline = true;
  player.connectionId = connectionId;

  // 发送全量状态快照（GDD-5 §3.1）
  const snapshot = session.getFullSnapshot();
  sendFullSnapshot(player, snapshot);

  // 广播重连通知
  broadcastToRoom(room, {
    type: 'PLAYER_RECONNECTED',
    payload: { seatIndex, displayName: player.displayName }
  });

  // 若该玩家当前有出牌权且计时器在运行，恢复剩余时间
  if (session.currentPlayerSeat === seatIndex && session.turnTimer) {
    // 计时器继续运行，不重置
    // 客户端收到快照后显示剩余倒计时
  }

  return { success: true, fullSnapshotRequired: true };
}
```

#### 重连身份验证

由于无账号系统（GDD-CONCEPT 支柱 5），重连身份验证采用**断线前颁发重连令牌**机制：

1. 玩家加入房间时，服务端生成 `reconnectToken`（随机 UUID），通过 STATE_PRIVATE 发送给客户端。
2. 客户端将 `reconnectToken` 存入 `sessionStorage`（关闭标签页即清除，避免长期残留）。
3. 掉线后重连时，客户端携带 `{ roomId, seatIndex, reconnectToken }` 发起重连请求。
4. 服务端校验 token 匹配后恢复座位。

> **为何用 sessionStorage 而非 localStorage**：重连令牌仅在当前浏览器会话有效。若用户关闭标签页再打开，需重新输入邀请码加入（此时原座位可能已被释放或游戏已结束）。这避免了长期有效的重连凭证被滥用。

#### 座位保留时长

| 阶段 | 掉线玩家座位保留 | 超时处理 |
|------|------------------|----------|
| WAITING（大厅） | 保留 5 分钟 | 超时移除玩家（GDD-5 §8.4） |
| IN_GAME（游戏中） | 保留至当前局结束 | 游戏中不移除（避免破坏牌局），但轮到出牌时 60s 超时自动弃牌 |
| GAME_OVER（结算） | 保留至"再来一局"或房间关闭 | 不影响 |

#### 反复掉线处理

```typescript
// 防止恶意反复掉线
interface PlayerDisconnectRecord {
  seatIndex: number;
  disconnectCount: number;    // 本局掉线次数
  totalOfflineMs: number;     // 本局累计离线时长
}

// 若一局内掉线超过 5 次或累计离线超过 3 分钟：
// → 标记为"频繁掉线"，下次轮到出牌时缩短超时至 30s
// → 房主可投票踢出（GDD-5 §2.4 房主权限 canKickPlayer）
```

### 不选 AI_BOT 的原因

1. **实现复杂度高**：AI 托管需实现出牌决策 AI——克制判定、万能牌化身策略、终局博弈、弃牌时机判断。这不是简单规则能覆盖的，需大量调参与测试。在 MVP~核心阶段投入产出比极低。

2. **AI 水平影响公平性**：AI 出牌水平若太差，会损害掉线玩家的利益（乱出牌导致高分）；若太好，其他玩家会觉得不公平（AI 帮掉线者打出了最优策略）。无论哪种都破坏社交牌桌体验。

3. **社交属性冲突**：朋友组局中，"AI 替我出牌"远不如"等我重连"可接受。社交牌桌的核心是人与人的博弈，AI 介入破坏了这一体验。

4. **FORCE_PASS 足够**：60 秒超时自动弃牌已能保证游戏不卡住。掉线者受一次弃牌惩罚（分数 +场上牌数）是可接受的代价——这比 AI 乱出牌的后果更可控、更可预测。

### WAIT_RECONNECT 的社交友好性

本方案对社交体验友好：
- 掉线后游戏**不暂停**，其他玩家正常进行。
- 掉线者有充足时间重连（他人回合时不限时，自己回合时有 60s）。
- 重连后**无缝恢复**——全量快照同步，继续游戏。
- 掉线者不会因断线被踢出（座位保留至局末），社交关系不中断。
- 唯一代价是超时弃牌的分数惩罚，这是合理的（不能无限等待）。

---

## 后果

### 正面

- 复用 GDD-5 §8.5 出牌超时机制，**新增代码量极小**（主要新增重连令牌 + 全量快照发送 + 重连身份校验）。
- 社交友好：掉线不踢人、不暂停、可重连、座位保留。
- 游戏流畅：最坏情况 60s 自动弃牌，绝不卡场。
- 无 AI 实现负担，复杂度可控，可测试。
- 服务端权威：掉线处理完全在服务端，客户端无法利用断线获利。

### 负面

- 掉线者可能因超时弃牌受分数惩罚。**缓解**：这是合理代价；60s 足够大多数网络恢复；弃牌惩罚 = 场上牌数，通常可接受。
- 无 AI 托管意味着掉线者完全无法参与出牌决策。**缓解**：社交牌桌中"等我重连"比"AI 替我打"更可接受。
- 重连令牌机制增加少量复杂度。**缓解**：逻辑简单（UUID 生成 + sessionStorage + 校验），约 50 行代码。

### 需关注的验证点

- 重连后全量快照的恢复速度（≤5s 目标），需用 Playwright 模拟断线重连测试。
- 60s 超时自动弃牌在网络波动场景下的用户体验（是否需要"即将超时"警告）。
- sessionStorage 在不同浏览器/隐私模式下的可用性。
- 频繁掉线检测阈值（5 次/局、3 分钟累计）需在原型测试中校准。

### 对 GDD 的回写

本 ADR 确认了 GDD-CONCEPT §7.5 与 GDD-5 §4 的待确认项：
- **掉线策略**：WAIT_RECONNECT（主）+ 超时 FORCE_PASS（辅），不采用 AI_BOT。
- **重连策略**：RESTORE_STATE（全量快照恢复），不采用 SPECTATE_ONLY。
- **座位保留**：游戏中保留至局末，大厅保留 5 分钟。

> 建议 team-lead 据此回写 GDD-CONCEPT §7.5 状态从 ⏳ 改为 ✅。
