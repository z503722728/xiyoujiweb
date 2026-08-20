# 原型验证 V1：React + Canvas 协作

> 文档编号：PROD-PROTO-V1
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 里程碑: M4 — React + Canvas 协作原型
> 消解风险: R3（Canvas 渲染性能 / DOM↔Canvas 切换，architecture-review §3 V1）
> ADR: ADR-003（DOM/CSS + Canvas 2D 混合渲染）

---

## 1. 验证目标

验证 React 组件（DOM）与 Canvas 2D 渲染引擎的协作是否流畅，特别是**手牌 DOM↔Canvas 切换动画**——这是 ADR-003 渲染方案的核心技术风险点。

### 通过标准（控制清单 M4）

| 指标 | 目标值 | 验证方法 |
|------|--------|----------|
| 动画帧率 | 60fps | Chrome DevTools Performance |
| DOM↔Canvas 切换 | 无闪烁/跳变 | 视觉审查 |
| 状态更新延迟 | < 16ms | Zustand subscribe → Canvas 重绘时间测量 |
| 帧时间 | ≤ 16ms/帧 | Performance Timeline |

---

## 2. 原型设计

### 2.1 最小牌桌原型结构

```
┌─────────────────────────────────────────┐
│              最小牌桌原型                 │
│                                         │
│  ┌─────────────────────────────────┐    │
│  │       Canvas 2D 层（底）        │    │
│  │  · 牌桌背景（暗色 #1A1A2E）     │    │
│  │  · 中央出牌区（topCard）        │    │
│  │  · 飞行动画绘制区               │    │
│  └─────────────────────────────────┘    │
│  ┌─────────────────────────────────┐    │
│  │       DOM 手牌区（上层）        │    │
│  │  · 5~7 张手牌（DOM 卡片）       │    │
│  │  · 悬停/选中 CSS transition     │    │
│  └─────────────────────────────────┘    │
│  ┌─────────────────────────────────┐    │
│  │       DOM HUD（顶层）           │    │
│  │  · "出牌"按钮 · 分数显示        │    │
│  └─────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

### 2.2 核心验证流程：选牌→飞行→落地

```
1. 用户点击 DOM 手牌（选中 → CSS 高亮）
2. 用户点击"出牌"按钮
3. AnimationDirector 编排切换：
   a. 从 DOM 手牌元素 getBoundingClientRect() 获取起始坐标
   b. 在 Canvas 同坐标创建飞行牌精灵
   c. DOM 手牌元素 opacity → 0（隐藏，不删除避免 reflow）
   d. Canvas 逐帧绘制抛物线飞行（300ms，~18帧 @60fps）
   e. 飞行结束 → 牌留在 Canvas 出牌区（topCard）
   f. Zustand store 更新 topCard 状态
4. Canvas 出牌区重绘新 topCard
```

### 2.3 Zustand → Canvas 订阅链路

```
gameStore.topCard 变更
  → CanvasRenderEngine.subscribe(callback)  ← Zustand 原生 subscribe，不经过 React
  → callback: markDirty(playArea)           ← 标记出牌区脏区域
  → 下一帧 rAF: redrawDirtyRegions()        ← 仅重绘脏区域
  → 测量: subscribe → redraw 完成 < 16ms
```

---

## 3. 实现方案

### 3.1 文件结构

```
packages/client/src/prototype/
├── v1-react-canvas/
│   ├── PrototypeApp.tsx        # 原型入口组件
│   ├── MockGameStore.ts        # 模拟 gameStore（含 topCard、myHand）
│   ├── CanvasLayer.ts          # Canvas 渲染层（rAF 循环 + 脏区域）
│   ├── HandDomLayer.tsx        # DOM 手牌层（React 组件）
│   ├── AnimationDirector.ts    # DOM↔Canvas 切换编排
│   └── perf-monitor.ts         # 性能监测（帧率、延迟）
```

### 3.2 关键代码片段（AnimationDirector 切换编排）

```typescript
// AnimationDirector.ts — DOM↔Canvas 切换核心
export class AnimationDirector {
  constructor(
    private canvas: CanvasRenderingContext2D,
    private store: GameStore,
  ) {
    // 订阅 store，但不触发 React re-render
    this.store.subscribe(this.onStateChange);
  }

  /** 编排"出牌"动画：DOM → Canvas 飞行 → Canvas 静态 */
  playCardAnimation(cardEl: HTMLElement, card: Card) {
    // 1. 获取 DOM 元素屏幕坐标
    const rect = cardEl.getBoundingClientRect();
    const canvasRect = this.canvas.canvas.getBoundingClientRect();
    const startX = rect.left - canvasRect.left;
    const startY = rect.top - canvasRect.top;

    // 2. 隐藏 DOM 元素（opacity，不删除避免 reflow）
    cardEl.style.opacity = '0';
    cardEl.style.transition = 'opacity 50ms';

    // 3. Canvas 绘制飞行动画（抛物线 300ms）
    const duration = 300;
    const endX = canvasRect.width / 2;  // 出牌区中央
    const endY = canvasRect.height / 2;
    const startTime = performance.now();

    const animate = (now: number) => {
      const t = Math.min((now - startTime) / duration, 1);
      // 抛物线插值
      const x = startX + (endX - startX) * t;
      const y = startY + (endY - startY) * t - 80 * Math.sin(Math.PI * t); // 抛物线弧
      this.drawFlyingCard(card, x, y);
      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        // 4. 动画结束，更新 store → Canvas 出牌区重绘
        this.store.setState({ topCard: card });
      }
    };
    requestAnimationFrame(animate);
  }
}
```

### 3.3 性能监测代码

```typescript
// perf-monitor.ts — 帧率与延迟监测
export class PerfMonitor {
  private frameTimes: number[] = [];
  private subscribeLatencies: number[] = [];

  recordFrame(frameTimeMs: number) {
    this.frameTimes.push(frameTimeMs);
    if (this.frameTimes.length > 300) this.frameTimes.shift(); // 保留 5s @60fps
  }

  recordSubscribeLatency(latencyMs: number) {
    this.subscribeLatencies.push(latencyMs);
    if (this.subscribeLatencies.length > 100) this.subscribeLatencies.shift();
  }

  getReport() {
    const avgFrame = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    const maxFrame = Math.max(...this.frameTimes);
    const avgLatency = this.subscribeLatencies.reduce((a, b) => a + b, 0) / this.subscribeLatencies.length;
    return {
      avgFrameMs: avgFrame,
      maxFrameMs: maxFrame,
      avgFps: 1000 / avgFrame,
      avgSubscribeLatencyMs: avgLatency,
      frameCount: this.frameTimes.length,
    };
  }
}
```

---

## 4. 验证方法

### 4.1 测试步骤

1. 启动原型：`pnpm --filter client dev`，访问原型页面
2. 手动操作：点击手牌选中 → 点击出牌 → 观察飞行动画
3. 连续操作 20 次（模拟高频出牌）
4. Chrome DevTools Performance 录制 5 秒
5. 查看 Performance 报告：帧率、帧时间、Long Tasks
6. 查看 PerfMonitor 报告：平均帧率、最大帧时间、订阅延迟

### 4.2 验证清单

- [ ] 选牌→飞行→落地全流程视觉无闪烁
- [ ] DOM 手牌隐藏与 Canvas 飞行起始坐标对齐（无跳变）
- [ ] 飞行结束 Canvas 出牌区显示新 topCard
- [ ] 动画期间帧率 ≥ 60fps（Performance 报告）
- [ ] 最大帧时间 ≤ 16ms
- [ ] Zustand subscribe → Canvas 重绘延迟 < 16ms
- [ ] 连续 20 次操作无内存泄漏（DevTools Memory）

---

## 5. 验证结果记录

> **状态：待验证（Phase 4 执行）**
>
> 原型代码就绪后，按 §4 步骤执行验证，结果填入下表。

| 指标 | 目标值 | 实测值 | 是否通过 |
|------|--------|--------|----------|
| 动画帧率 | 60fps | _待测_ | ⏳ |
| 最大帧时间 | ≤ 16ms | _待测_ | ⏳ |
| DOM↔Canvas 切换 | 无闪烁 | _待测_ | ⏳ |
| 订阅延迟 | < 16ms | _待测_ | ⏳ |
| 内存泄漏 | 无 | _待测_ | ⏳ |

### 失败处理

若验证未通过：
1. 帧率不达标 → 检查脏区域优化是否覆盖全屏重绘
2. 切换闪烁 → 检查 DOM 隐藏与 Canvas 绘制的时序对齐
3. 订阅延迟超标 → 检查 Zustand subscribe 是否经过 React 渲染周期（应直接订阅）
4. 若无法通过 → 升级评估 WebGL 方案（ADR-003 备选）

---

## 6. 结论

此原型验证 ADR-003 的核心技术假设：**DOM 手牌与 Canvas 飞行动画的切换可以无闪烁地完成，且 Zustand 直接订阅 Canvas 的性能满足 60fps 预算**。验证通过后，EP-07 的 Canvas 渲染引擎与 AnimationDirector 可按此模式全面实现。

**关联 Story**: EP-07-03（Canvas 渲染引擎）、EP-07-05（出牌动画）
**关联里程碑**: M4
