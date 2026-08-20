# 原型验证 V3：12 人满桌性能压测

> 文档编号：PROD-PROTO-V3
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 里程碑: M6 — 12 人性能压测
> 消解风险: R2（状态同步一致性）+ R3（Canvas 渲染性能），architecture-review §3 V3
> ADR: ADR-002（Node.js + ws）、ADR-003（Canvas 2D）

---

## 1. 验证目标

验证 12 人满桌下的渲染性能与消息体积。这是性能压力上限场景，验证 Canvas 帧率、消息体积预算、单房间内存预算。

### 通过标准（控制清单 M6）

| 指标 | 目标值 | 验证方法 |
|------|--------|----------|
| Canvas 帧率 | ≥ 30fps（目标 60fps） | Chrome DevTools Performance（Intel UHD 集显） |
| 单条 STATE_PUBLIC 广播 | ≤ 4KB | 消息体积日志 |
| 单房间内存 | ≤ 2MB | Node.js process.memoryUsage |
| 完整对局 | 跑通 | 12 客户端模拟完整流程 |
| 增量更新优化 | 验证通过 | 全量 vs 增量消息体积对比 |

---

## 2. 压测方案

### 2.1 测试架构

```
┌───────────────────────────────────────────────────────────┐
│                    压测控制脚本                              │
│                                                           │
│  · 创建 12 个模拟 WebSocket 客户端                          │
│  · 模拟完整对局流程（发牌→多轮出牌→弃牌→终局）               │
│  · 收集性能指标                                            │
└───────────────────────┬───────────────────────────────────┘
                        │
          ┌─────────────┼─────────────┐
          ↓             ↓             ↓
    ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ Client 1 │  │ Client 6 │  │Client 12 │
    │ (模拟)   │  │ (模拟)   │  │ (真实    │
    │          │  │          │  │  浏览器)  │
    └─────┬────┘  └─────┬────┘  └─────┬────┘
          │             │             │
          └─────────────┼─────────────┘
                        │ WSS
                        ↓
              ┌──────────────────┐
              │  Node.js Server  │
              │  · 1 个 12 人房间  │
              │  · 完整 GameSession│
              │  · StateSyncEngine│
              └──────────────────┘
```

### 2.2 模拟客户端设计

11 个模拟客户端（纯 WebSocket，无浏览器）+ 1 个真实浏览器（验证渲染性能）：

```typescript
// tests/benchmarks/stress-12p.ts
import WebSocket from 'ws';

class SimulatedClient {
  private ws: WebSocket;
  public receivedMessages: { type: string; size: number; seq: number }[] = [];

  constructor(private seatIndex: number, private serverUrl: string) {}

  async connect(roomId: string, inviteCode: string): Promise<void> {
    this.ws = new WebSocket(this.serverUrl);
    await new Promise(r => this.ws.on('open', r));
    // 加入房间
    this.send('JOIN_ROOM', { inviteCode, playerName: `Player${this.seatIndex}` });
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      this.receivedMessages.push({
        type: msg.type,
        size: data.length,
        seq: msg.sequenceNumber,
      });
    });
  }

  async playCard(cardIds: string[]): Promise<void> {
    this.send('ACTION_PLAY', { cards: cardIds });
  }

  async pass(): Promise<void> {
    this.send('ACTION_PASS', {});
  }

  private send(type: string, payload: unknown): void {
    this.ws.send(JSON.stringify({ type, payload, timestamp: Date.now() }));
  }
}
```

### 2.3 压测流程

```
1. 启动 server（:3000）
2. 控制脚本创建 12 人房间
3. 12 个模拟客户端加入 + 准备 + 开始
4. 模拟完整对局：
   a. 发牌（验证 STATE_PRIVATE 12 次）
   b. 多轮出牌（每轮 12 人依次出牌，约 5~8 轮）
   c. 弃牌（触发 5 步编排 + 全场摸牌）
   d. 脱身（至 2 人）
   e. 终局 + 结算
5. 同时真实浏览器（Client 12）运行，Chrome DevTools 录制性能
6. 收集指标
```

---

## 3. 性能指标采集

### 3.1 服务端指标

```typescript
// 服务端指标采集中间件
export class PerfMetrics {
  // 消息体积统计
  messageSizes: Map<string, number[]> = new Map(); // type → sizes[]

  // 房间内存
  recordRoomMemory(roomId: string, session: GameSession): void {
    const mem = this.estimateSessionSize(session);
    logger.info('Room memory', { roomId, sizeBytes: mem, sizeMB: (mem / 1024 / 1024).toFixed(2) });
  }

  private estimateSessionSize(session: GameSession): number {
    // 估算：牌堆 + 手牌 + 计分 + 回合状态
    let size = 0;
    size += JSON.stringify(session.deck).length;
    size += JSON.stringify(session.hands).length;
    size += JSON.stringify(session.scoreBoard).length;
    size += JSON.stringify(session.turnFlow).length;
    return size;
  }

  // 广播消息体积
  recordBroadcast(type: string, payload: unknown): void {
    const size = JSON.stringify(payload).length;
    if (!this.messageSizes.has(type)) this.messageSizes.set(type, []);
    this.messageSizes.get(type)!.push(size);
  }

  getReport() {
    const report: Record<string, { count: number; avgBytes: number; maxBytes: number }> = {};
    for (const [type, sizes] of this.messageSizes) {
      report[type] = {
        count: sizes.length,
        avgBytes: sizes.reduce((a, b) => a + b, 0) / sizes.length,
        maxBytes: Math.max(...sizes),
      };
    }
    return report;
  }
}
```

### 3.2 客户端渲染指标（真实浏览器）

```typescript
// 真实浏览器内的性能监测（注入到页面）
export class ClientPerfMonitor {
  private fps = 0;
  private frameCount = 0;
  private lastTime = performance.now();

  startFrameLoop(): void {
    const loop = () => {
      this.frameCount++;
      const now = performance.now();
      if (now - this.lastTime >= 1000) {
        this.fps = this.frameCount;
        this.frameCount = 0;
        this.lastTime = now;
        // 上报
        window.__perfData = { fps: this.fps, ... };
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
```

### 3.3 增量更新对比验证

```typescript
// 对比全量 vs 增量 STATE_PUBLIC 消息体积
function compareSyncStrategies(session: GameSession): void {
  // 全量
  const fullState = session.getPublicState();
  const fullSize = JSON.stringify(fullState).length;

  // 增量（仅传变更字段）
  const diff = computeDiff(lastPublicState, fullState);
  const diffSize = JSON.stringify(diff).length;

  logger.info('Sync strategy comparison', {
    fullSize, diffSize,
    reduction: ((1 - diffSize / fullSize) * 100).toFixed(1) + '%',
  });
}
```

---

## 4. 预期指标与验证清单

### 4.1 预期分析

| 指标 | 预期值 | 依据 |
|------|--------|------|
| Canvas 帧率 | 45~60fps | 12 人 = 11 对手信息区 + 中央出牌 + 手牌 + ≤150 粒子，Canvas 2D 可承受 |
| STATE_PUBLIC 全量 | ~6KB（12 人） | 12 个 PublicPlayerInfo × ~500B |
| STATE_PUBLIC 增量 | ~1~2KB | 仅传变更字段（如 1 人分数变化） |
| 单房间内存 | ~1~1.5MB | 165 张牌 × ~200B + 12 人状态 + 历史 |
| 动作往返延迟 | ~50~80ms | 本地测试，单线程 O(1) 查表 |

> **注意**：全量 STATE_PUBLIC 在 12 人场景可能超 4KB 预算（预期 ~6KB），因此增量更新是必需的。验证增量更新后 ≤ 4KB 达标。

### 4.2 验证清单

- [ ] 12 个模拟客户端连接同一房间成功
- [ ] 完整对局流程跑通（发牌→出牌→弃牌→脱身→终局→结算）
- [ ] Canvas 帧率 ≥ 30fps（Intel UHD 集显，真实浏览器）
- [ ] Canvas 帧率目标 60fps（高性能设备）
- [ ] 全量 STATE_PUBLIC 消息体积记录（预期 > 4KB，验证增量必要性）
- [ ] 增量 STATE_PUBLIC ≤ 4KB 达标
- [ ] 单房间内存 ≤ 2MB
- [ ] 消息序列号正确递增，无跳跃
- [ ] 12 人座位布局 Canvas 不重叠
- [ ] 粒子自动降至 ≤ 150（12 人场景）
- [ ] 降帧策略在帧率 < 30fps 时激活

---

## 5. 验证结果记录

> **状态：待验证（Phase 4 执行）**

| 指标 | 目标值 | 实测值 | 是否通过 |
|------|--------|--------|----------|
| Canvas 帧率（集显） | ≥ 30fps | _待测_ | ⏳ |
| Canvas 帧率（高性能） | 60fps | _待测_ | ⏳ |
| 全量 STATE_PUBLIC | 记录（预期>4KB） | _待测_ | — |
| 增量 STATE_PUBLIC | ≤ 4KB | _待测_ | ⏳ |
| 单房间内存 | ≤ 2MB | _待测_ | ⏳ |
| 完整对局 | 跑通 | _待测_ | ⏳ |
| 增量优化效果 | 验证通过 | _待测_ | ⏳ |

### 失败处理

若验证未通过：
1. 帧率不达标 → 启用降帧策略（粒子 150→100，简化光效），仍不达标则评估视口裁剪（仅绘制可见座位）
2. 增量消息超 4KB → 进一步精简 PublicPlayerInfo 字段（仅传 cardId 不传完整 Card）
3. 内存超标 → 检查历史记录是否过多（限制 tableCards 历史）
4. 若无法通过 → 升级评估 MessagePack 序列化（架构债务 D1 预留）

---

## 6. 结论

此原型验证 12 人满桌场景的性能上限。关键发现预期：**全量 STATE_PUBLIC 在 12 人场景可能超 4KB 预算，因此增量更新是必需的**——验证增量更新后 ≤ 4KB 达标即可。Canvas 2D 在 12 人场景应能维持 ≥ 30fps（降帧策略保证）。

验证通过后，EP-06 的状态同步引擎（增量更新）与 EP-07 的 Canvas 渲染引擎（降帧策略）可按此方案全面实现。

**关联 Story**: EP-06-04（状态同步引擎）、EP-06-09（性能压测）、EP-07-03（Canvas 渲染引擎）
**关联里程碑**: M6
