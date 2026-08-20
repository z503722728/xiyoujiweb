# 原型验证 V2：WebSocket 重连

> 文档编号：PROD-PROTO-V2
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 里程碑: M5 — 掉线重连原型
> 消解风险: R1（WebSocket 连接稳定性，architecture-review §3 V2）
> ADR: ADR-005（WAIT_RECONNECT + 超时 FORCE_PASS）

---

## 1. 验证目标

验证 ADR-005 掉线重连方案在模拟弱网下的表现。重连成功率、恢复时间、状态一致性、超时弃牌流程。

### 通过标准（控制清单 M5）

| 指标 | 目标值 | 验证方法 |
|------|--------|----------|
| 重连成功率 | > 95% | 20 次断线重连测试统计 |
| 恢复时间 | < 5s | 断线→快照恢复完成时间测量 |
| 状态一致性 | 完全一致 | 手牌/topCard/分数比对 |
| 60s 超时弃牌 | 正确触发 | 断线不重连，验证 FORCE_PASS |
| 重连令牌 | 验证生效 | sessionStorage 携带 token 重连 |

---

## 2. 验证方案

### 2.1 测试环境

```
┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│  Playwright   │         │  Client A    │         │  Client B    │
│  测试脚本     │         │  (Browser 1) │         │  (Browser 2) │
│              │         │              │         │              │
│  · 控制 2 个 │ ──WSS──│  玩家 A      │         │  玩家 B      │
│    浏览器实例 │         │              │         │              │
│  · 模拟断网  │         └──────┬───────┘         └──────┬───────┘
│  · 验证状态  │                │                        │
└──────────────┘                └───────────┬────────────┘
                                            │
                                   ┌────────┴────────┐
                                   │  Node.js Server │
                                   │  (ws :3000)     │
                                   │                 │
                                   │  · RoomManager  │
                                   │  · GameSession  │
                                   │  · 重连处理     │
                                   └─────────────────┘
```

### 2.2 测试场景

#### 场景 A：他人回合时掉线 + 30s 后重连

```
1. Playwright 开 2 个浏览器实例（A、B），创建 2 人房间（测试用最小配置）
2. 游戏开始，轮到 B 出牌
3. A 在 B 回合时断网（Playwright context.setOffline(true)）
4. 等待 30s
5. A 恢复网络（context.setOffline(false)）
6. 验证：
   · A 自动重连（指数退避后成功）
   · A 收到全量快照（STATE_SNAPSHOT）
   · A 的手牌/topCard/分数与断线前一致
   · B 的游戏未被中断（B 在 A 断线期间可正常出牌）
   · 广播 PLAYER_RECONNECTED 通知
```

#### 场景 B：自己回合时掉线 + 60s 超时弃牌

```
1. 轮到 A 出牌
2. A 断网（setOffline true）
3. 服务端 60s 计时器继续运行
4. 60s 后 → A 自动弃牌（FORCE_PASS）
5. 验证：
   · PASS_RESULT 广播（penalty = tableCards.length）
   · 5 步编排执行（清场、摸牌、新回合）
   · B 收到 TURN_NOTIFICATION（新回合 A 先出，但 A 离线 → 又一轮 60s）
   · A 的分数正确增加惩罚
```

#### 场景 C：重连令牌验证

```
1. A 加入房间，收到 reconnectToken，存 sessionStorage
2. A 断线
3. A 重连，携带 { roomId, seatIndex, reconnectToken }
4. 验证：
   · token 匹配 → 重连成功
   · 清除 sessionStorage 后重连 → SEAT_MISMATCH
   · 伪造 token → SEAT_MISMATCH
```

#### 场景 D：反复掉线（20 次统计）

```
1. 重复场景 A 20 次
2. 统计重连成功率
3. 验证 > 95%
```

---

## 3. 实现方案

### 3.1 客户端重连逻辑（指数退避）

```typescript
// packages/client/src/network/reconnect.ts
export class ReconnectManager {
  private attempt = 0;
  private maxDelay = 30_000;
  private baseDelay = 1_000;
  private reconnectToken: string | null = null;

  constructor(private netStore: NetStore) {}

  /** 从 sessionStorage 恢复重连令牌 */
  loadToken(): void {
    const stored = sessionStorage.getItem('xiyou-reconnect');
    if (stored) {
      const { token, roomId, seatIndex } = JSON.parse(stored);
      this.reconnectToken = token;
      this.netStore.setState({ room: { roomId }, mySeat: seatIndex } as any);
    }
  }

  /** 触发重连（指数退避） */
  async reconnect(): Promise<void> {
    while (this.attempt < 10) {
      const delay = Math.min(this.baseDelay * 2 ** this.attempt, this.maxDelay);
      this.netStore.setState({
        connectionStatus: 'RECONNECTING',
        reconnectAttempts: this.attempt + 1,
      });
      await sleep(delay);

      try {
        await this.connect();
        return; // 成功
      } catch {
        this.attempt++;
      }
    }
    this.netStore.setState({ connectionStatus: 'DISCONNECTED' });
  }

  private async connect(): Promise<void> {
    const ws = new WebSocket(this.url);
    await waitForOpen(ws);
    // 发送重连请求
    ws.send(JSON.stringify({
      type: 'RECONNECT',
      payload: {
        roomId: this.netStore.getState().room?.roomId,
        seatIndex: this.netStore.getState().mySeat,
        reconnectToken: this.reconnectToken,
      },
    }));
  }
}
```

### 3.2 服务端重连处理

```typescript
// packages/server/src/rooms/reconnect-handler.ts
export function handleReconnect(
  connectionId: string,
  roomId: string,
  seatIndex: number,
  reconnectToken: string,
): ReconnectResult {
  const room = roomManager.findRoom(roomId);
  if (!room) return { success: false, error: 'ROOM_NOT_FOUND' };

  const player = room.players[seatIndex];
  if (!player) return { success: false, error: 'SEAT_NOT_FOUND' };

  // 校验重连令牌
  if (player.reconnectToken !== reconnectToken) {
    logger.warn('Reconnect token mismatch', { roomId, seatIndex });
    return { success: false, error: 'SEAT_MISMATCH' };
  }

  // 恢复在线状态
  player.isOnline = true;
  player.connectionId = connectionId;

  // 发送全量快照
  const session = gameManager.getSession(roomId);
  if (session) {
    stateSync.sendFullSnapshot(room, seatIndex, session);
  }

  // 广播重连通知
  stateSync.broadcastToRoom(room, {
    type: 'PLAYER_RECONNECTED',
    payload: { seatIndex, displayName: player.displayName },
  });

  // 恢复出牌计时器剩余时间（不重置）
  if (session?.currentPlayerSeat === seatIndex && session.turnTimer) {
    // 计时器继续运行，客户端收到快照后显示剩余倒计时
  }

  return { success: true, fullSnapshotRequired: true };
}
```

### 3.3 Playwright 测试脚本

```typescript
// tests/e2e/reconnect-scenario.spec.ts
import { test, expect } from '@playwright/test';

test.describe('V2: WebSocket 重连验证', () => {
  test('场景A: 他人回合掉线 + 30s后重连', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    // 创建房间 + 加入 + 开始游戏
    await pageA.goto('/');
    // ... 创建房间、获取邀请码、B 加入、开始游戏 ...

    // 轮到 B 出牌时，A 断网
    await expect(pageA.getByText('等待 B 出牌')).toBeVisible();
    await ctxA.setOffline(true);

    // 等待 30s
    await pageA.waitForTimeout(30_000);

    // A 恢复网络
    await ctxA.setOffline(false);

    // 验证自动重连
    await expect(pageA.getByText('已连接')).toBeVisible({ timeout: 10_000 });

    // 验证状态一致性
    const handA = await pageA.evaluate(() =>
      JSON.parse(sessionStorage.getItem('xiyou-hand-snapshot')!)
    );
    // ... 比对手牌/topCard/分数 ...
  });

  test('场景B: 自己回合掉线 + 60s超时弃牌', async ({ browser }) => {
    // ... 设置 A 回合 ...
    await ctxA.setOffline(true);
    // 等待 60s + 余量
    await pageB.waitForTimeout(62_000);
    // 验证 B 收到 A 的弃牌广播
    await expect(pageB.getByText('A 弃牌')).toBeVisible();
    await expect(pageB.getByText(/惩罚.*分/)).toBeVisible();
  });
});
```

---

## 4. 验证清单

- [ ] 场景 A：他人回合掉线 + 30s 重连成功
- [ ] 场景 A：状态完全一致（手牌/topCard/分数）
- [ ] 场景 A：B 游戏未被中断
- [ ] 场景 A：PLAYER_RECONNECTED 广播
- [ ] 场景 B：60s 超时自动弃牌
- [ ] 场景 B：弃牌惩罚正确（= tableCards.length）
- [ ] 场景 B：5 步编排执行
- [ ] 场景 C：token 匹配重连成功
- [ ] 场景 C：token 不匹配返回 SEAT_MISMATCH
- [ ] 场景 D：20 次重连成功率 > 95%
- [ ] 恢复时间 < 5s
- [ ] sessionStorage 重连令牌工作正常

---

## 5. 验证结果记录

> **状态：待验证（Phase 4 执行）**

| 指标 | 目标值 | 实测值 | 是否通过 |
|------|--------|--------|----------|
| 重连成功率 | > 95% | _待测_ | ⏳ |
| 恢复时间 | < 5s | _待测_ | ⏳ |
| 状态一致性 | 完全一致 | _待测_ | ⏳ |
| 60s 超时弃牌 | 正确触发 | _待测_ | ⏳ |
| 重连令牌验证 | 生效 | _待测_ | ⏳ |

### 失败处理

若验证未通过：
1. 重连成功率低 → 检查指数退避策略，增加重试次数
2. 恢复时间超标 → 检查全量快照体积（可能需优化增量同步）
3. 状态不一致 → 检查快照生成逻辑遗漏字段
4. 超时未触发 → 检查 turnTimer 与掉线检测的联动
5. 若无法通过 → 评估是否需引入 AI_BOT 托管备选（ADR-005 已拒绝，需重新评审）

---

## 6. 结论

此原型验证 ADR-005 的核心假设：**WAIT_RECONNECT + 超时 FORCE_PASS 方案在弱网下可保证 > 95% 重连成功率、< 5s 恢复时间、状态完全一致**。验证通过后，EP-06 的掉线/重连 Story 可按此方案全面实现。

**关联 Story**: EP-06-06（掉线处理）、EP-06-07（重连机制）、EP-06-08（出牌超时）
**关联里程碑**: M5
