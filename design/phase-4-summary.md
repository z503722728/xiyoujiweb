# Phase 4 预制作 - 阶段汇编总览

> 阶段：Phase 4 · 预制作  
> 主理人：游承峰（team-lead）  
> 日期：2026-08-17  
> 状态：已完成，待用户审批后进入 Phase 5 制作

---

## 阶段产出清单

| # | 产出物 | 负责人 | 路径 | 状态 |
|---|--------|--------|------|------|
| 1 | Epic/Story总览 | 程基岩 | `production/epics/epic-overview.md` | ✅ |
| 2 | Epic 01-09拆分 | 程基岩 | `production/epics/epic-01~09-*.md` | ✅ |
| 3 | 测试策略 | 程基岩 | `production/test-strategy/test-strategy.md` | ✅ |
| 4 | VDD模板+关键测试用例 | 程基岩 | `production/test-strategy/vdd-template.md` + `critical-test-cases.md` | ✅ |
| 5 | Vitest/Playwright配置 | 程基岩 | `production/test-strategy/*.config.ts` | ✅ |
| 6 | V1 React+Canvas原型 | 程基岩 | `production/prototypes/v1-react-canvas.md` | ✅ 方案就绪 |
| 7 | V2 WebSocket重连原型 | 程基岩 | `production/prototypes/v2-ws-reconnect.md` | ✅ 方案就绪 |
| 8 | V3 12人性能压测方案 | 程基岩 | `production/prototypes/v3-perf-benchmark.md` | ✅ 方案就绪 |
| 9 | Sprint 1计划 | 程基岩 | `production/sprints/sprint-1.md` | ✅ 已批准 |
| 10 | UX交互流程 | 文策渊 | `design/ux/interaction-flows.md` | ✅ |
| 11 | UX状态转换 | 文策渊 | `design/ux/state-transitions.md` | ✅ |
| 12 | UX边缘场景 | 文策渊 | `design/ux/edge-cases.md` | ✅ |
| 13 | 资产清单 | 林绘澄 | `design/assets/asset-manifest.md` | ✅ |
| 14 | 资产命名规范 | 林绘澄 | `design/assets/naming-convention.md` | ✅ |
| 15 | 资产尺寸规格 | 林绘澄 | `design/assets/size-specs.md` | ✅ |
| 16 | 交付清单 | 林绘澄 | `design/assets/delivery-checklist.md` | ✅ |

---

## 一、Epic/Story 拆分概要

**合计：9个Epic，57个Story，总故事点156**

| Epic | 系统 | Story数 | 故事点 | 优先级 | 里程碑 |
|------|------|---------|--------|--------|--------|
| EP-01 | 项目脚手架 | 6 | 13 | P0 | M1 |
| EP-02 | 牌堆系统(GDD-1) | 5 | 13 | P0 | M2 |
| EP-03 | 计分系统(GDD-2) | 4 | 8 | P0 | M2 |
| EP-04 | 出牌系统(GDD-3) | 8 | 21 | P0 | M2 |
| EP-05 | 回合流程(GDD-4) | 6 | 15 | P0 | M2 |
| EP-06 | 联机系统(GDD-5) | 10 | 34 | P1 | M3-M4 |
| EP-07 | 前端UI(GDD-6) | 9 | 29 | P1 | M7 |
| EP-08 | 可访问性 | 5 | 13 | P2 | M7 |
| EP-09 | 新手引导 | 4 | 10 | P2 | M7 |

### 依赖链
EP-01(脚手架) → EP-02~05(game-core纯函数,可并行) → EP-06(联机) → EP-07(UI) → EP-08/09

---

## 二、测试策略

### VDD三层金字塔
- **game-core纯函数**：验证驱动开发(VDD)，先写测试再写实现，覆盖率≥90%
- **集成测试**：服务端逻辑+WebSocket，覆盖率≥70%
- **E2E测试**：Playwright，覆盖关键用户旅程

### 关键测试用例
46条，对照GDD全部边缘情况：
- 万能牌化身克制链传递
- 技能牌2翻转方向同步
- 多张万能牌逐张化身
- 弃牌5步编排
- 终局2人技能牌交互
- 掉线重连状态恢复
- 12人并发场景

---

## 三、3项原型验证方案（Phase 5执行）

| 验证点 | 方案 | 通过标准 | 状态 |
|--------|------|---------|------|
| V1 React+Canvas协作 | AnimationDirector DOM↔Canvas切换编排 | 60fps,无闪烁,<16ms | 方案就绪,待执行 |
| V2 WebSocket重连 | 指数退避+Playwright 4场景测试 | 成功率>95%,恢复<5s | 方案就绪,待执行 |
| V3 12人性能压测 | 12模拟客户端+指标采集 | 帧率达标,内存≤2MB/房 | 方案就绪,待执行 |

### V3关键发现
全量STATE_PUBLIC在12人场景预计~6KB，超4KB预算。**增量更新是必需项**（仅传变更字段+牌数据仅传cardId）。Phase 1从首个STATE_PUBLIC就实现增量更新。

---

## 四、UX规格细化

### 7个端到端交互流程
- F1 创建房间→邀请→开始游戏（23步）
- F2 出牌全流程（含万能牌化身子流程W1-W6）
- F3 弃牌流程（确认弹窗→预估业障→5步弃牌链）
- F4 技能牌A/2使用（方向变更先于出牌权通知）
- F5 终局2人阶段（终局弃牌特殊确认弹窗）
- F6 掉线重连（三视角：掉线玩家/其他玩家/重连恢复）
- F7 新手引导10步

### 5项UX抉择（已采用）
1. 提示卡打开时出牌倒计时不暂停（服务端权威）
2. 色盲模式默认关闭
3. 12人紧凑模式省略昵称（Tooltip补全）
4. 新手引导非模态
5. 出牌超时1Hz脉冲（光敏安全）

---

## 五、资产规格

### 分离合成架构
源资产→运行时合成：7妖怪基础图+4花色角标运行时叠加，减少重复制作。

### 资产统计
- 源资产：约107项
- 运行时文件：约173个
- P0(MVP优先)：约86项，分8批交付
- 全量资产：≈6.5MB
- 首屏关键路径：≈2.3MB（优化后1.8MB，3G/4G下≤3s）

### 妖怪牌7角色名单（已确认）
K牛魔王 / Q白骨精 / J蜘蛛精 / 9红孩儿 / 7黄风怪 / 6黑熊精 / 4小钻风

---

## 六、Sprint 1计划（已批准）

| 项目 | 内容 |
|------|------|
| 目标 | EP-01项目脚手架，达成里程碑M1 |
| Story | EP-01-01~06（6个Story） |
| 故事点 | 13点 |
| 时长 | 1周 |
| 关键路径 | EP-01-03（shared类型定义，5点，需对照GDD逐项核对） |
| 完成标志 | pnpm install/typecheck/lint/dev/test全通过，M1勾选项全过 |

---

## 七、Phase 4期间发现并修正的问题

1. **妖怪牌计数偏差**：美术圣经原写"4花色×6点数=24张"错误，实际7面值×4花色=28张。已修正。
2. **妖怪牌7角色名单**：已确认并写入文档（K牛魔王/Q白骨精/J蜘蛛精/9红孩儿/7黄风怪/6黑熊精/4小钻风）
3. **增量更新必需**：V3发现12人场景全量广播超标，增量更新从Phase 1即实现

---

## 八、已知风险（Phase 5关注）

| 风险 | 等级 | 处理 |
|------|------|------|
| 3项原型验证待执行 | 中 | Phase 5 Sprint 4-5执行，通过后CONCERNS消解 |
| 终局连续技能牌A循环 | 低 | 原型测试验证是否需要20回合备选方案 |
| 妖怪牌7角色立绘制作量 | 中 | AI生成+人工统一线描风格 |
| 霞鹜文楷1.5MB延迟加载 | 低 | font-display:swap兜底 |

---

> Phase 4 汇编完成。待用户审批后，主理人将基于Sprint 1计划启动Phase 5制作——从EP-01项目脚手架开始，采用VDD验证驱动开发。
