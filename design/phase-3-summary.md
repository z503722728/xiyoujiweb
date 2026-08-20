# Phase 3 技术搭建 - 阶段汇编总览

> 阶段：Phase 3 · 技术搭建  
> 主理人：游承峰（team-lead）  
> 技术主程：程基岩（engineering-lead）  
> 美术总监：林绘澄（art-director）  
> 日期：2026-08-17  
> 状态：已完成，待用户审批后进入 Phase 4

---

## 阶段产出清单

| # | 产出物 | 负责人 | 路径 | 状态 |
|---|--------|--------|------|------|
| 1 | 主架构文档(1001行) | 程基岩 | `docs/architecture/architecture.md` | ✅ 通过 |
| 2 | ADR-001 前端框架 | 程基岩 | `docs/architecture/adr/ADR-001-*.md` | ✅ React 18 |
| 3 | ADR-002 后端+WebSocket | 程基岩 | `docs/architecture/adr/ADR-002-*.md` | ✅ Node.js+ws |
| 4 | ADR-003 渲染方案 | 程基岩 | `docs/architecture/adr/ADR-003-*.md` | ✅ DOM+Canvas 2D |
| 5 | ADR-004 状态管理 | 程基岩 | `docs/architecture/adr/ADR-004-*.md` | ✅ Zustand |
| 6 | ADR-005 掉线重连 | 程基岩 | `docs/architecture/adr/ADR-005-*.md` | ✅ WAIT_RECONNECT+FORCE_PASS |
| 7 | 架构评审报告 | 程基岩 | `docs/architecture/architecture-review.md` | ✅ PASS(附CONCERNS) |
| 8 | 控制清单 | 程基岩 | `docs/architecture/control-checklist.md` | ✅ 7里程碑 |
| 9 | 可访问性规格(7节) | 林绘澄 | `design/accessibility-requirements.md` | ✅ 通过 |
| 10 | 美术圣经v1.2色彩修正 | 林绘澄 | `design/art/art-bible.md` | ✅ 3处修正 |

---

## 一、技术栈选型

| 维度 | 选型 | 核心理由 |
|------|------|----------|
| 前端框架 | React 18 + TypeScript + Vite | 生态成熟、TS同源GDD类型、HMR快 |
| 后端运行时 | Node.js 20 LTS | 与前端共享game-core纯逻辑包、单线程契合GDD-5串行化 |
| WebSocket | ws 8.x（原生） | 不与GDD-5自定义20种协议冲突、低开销 |
| 渲染方案 | DOM/CSS(UI) + Canvas 2D(牌桌) | UI无障碍用DOM，牌桌性能用Canvas，拒绝WebGL过度工程 |
| 状态管理 | Zustand（三Store拆分） | 轻量、gameStore只读保障服务端权威 |
| 包管理 | pnpm monorepo | shared类型同源/game-core纯函数/client/server四包 |

---

## 二、架构核心设计

### Monorepo 四包结构
```
xiyou-poker/
├── packages/
│   ├── shared/      # 类型定义、消息协议、常量（GDD全TS接口）
│   ├── game-core/   # 纯逻辑核心（GDD-1~4纯函数，零IO，可独立测试）
│   ├── client/      # React+Canvas前端
│   └── server/      # Node.js+ws后端
```

### 客户端四层 + 服务端四层
- **客户端**：UI Shell(React) → Game Render(Canvas) → State Store(Zustand) → Network(WS Client)
- **服务端**：Network(WS Server) → Room Management → Game Logic(GDD-1~4) → State Sync

### 服务端权威架构
- 所有游戏逻辑在服务端执行，客户端仅展示与输入
- 5道防作弊校验：牌归属/回合/出牌合法性/万能牌化身/弃牌
- 分区状态同步：公共状态广播+私有状态(手牌)定向同步

---

## 三、掉线重连方案（7.5已确认）

**策略**：WAIT_RECONNECT（等待重连）+ 超时60s FORCE_PASS（自动弃牌）

- **不做AI托管**——复杂度高且影响公平
- **复用GDD-5 §8.5出牌超时机制**——掉线时若轮到自己，60秒后自动弃牌
- **重连**：全量快照恢复状态，≤5秒
- **座位保留**：游戏中至局末，大厅5分钟
- **身份验证**：reconnectToken存入sessionStorage（无账号系统适配）

---

## 四、可访问性规格

### 分级标准
- **Basic**：WCAG 2.1 AA最低 → Phase 1必须
- **Standard**：WCAG 2.1 AA完整+部分AAA → ⭐ Phase 1即达此级
- **Comprehensive**：AAA+增强 → Phase 3扩展版

### 美术圣经色彩修正（v1.2）
| 修正项 | 原值 | 修正后 | 对比度 |
|--------|------|--------|--------|
| 妖怪牌主色 | #7D3C98 (2.8:1❌) | #9B59B6 (3.8:1✅) | 提亮 |
| 技能牌点数色 | 玄青(1.8:1❌) | 符纹白#D6EAF8 (13.2:1✅) | 改浅色 |
| 按钮文字 | Regular 14px | Bold 16px | 大文字标准 |

### 色盲友好方案
- 三层替代标识：图标(形状) → 文字缩写(神/妖/师/技/特/万) → 边框纹理
- 色盲模式默认关闭，设置中提供开关

---

## 五、架构评审结果：PASS（附CONCERNS）

### 评审维度
| 维度 | 判定 | 说明 |
|------|------|------|
| 需求覆盖度 | ✅PASS | GDD全部需求有架构落点(26/26=100%) |
| 技术可行性 | ⚠️CONCERNS | 3项需原型验证 |
| 性能可达性 | ✅PASS | Canvas 2D+增量同步可达成 |
| 安全性 | ✅PASS | 服务端权威+5道校验+WSS |
| 可测试性 | ✅PASS | game-core纯函数零IO，VDD可行 |
| 可维护性 | ✅PASS | monorepo+类型同源+分层清晰 |
| 复杂度控制 | ✅PASS | 无过度工程 |

### 3项CONCERNS（Phase 4原型验证）
| 验证点 | 目标 | 通过标准 |
|--------|------|---------|
| V1 React+Canvas协作 | 手牌DOM↔Canvas切换动画 | 60fps，无闪烁，延迟<16ms |
| V2 WebSocket重连 | 模拟弱网下重连 | 成功率>95%，恢复<5s |
| V3 12人满桌性能 | 满负载渲染与消息 | 帧率达标，内存≤2MB/房 |

---

## 六、性能目标

| 指标 | 目标 | 依据 |
|------|------|------|
| 帧率 | 60fps(目标)/30fps(下限) | Canvas渲染 |
| 单房间内存 | ≤2MB | 165张牌+12人状态 |
| 首屏加载 | ≤3s | 含字体子集 |
| 重连时间 | ≤5s | 全量快照 |
| 出牌超时 | 60s | GDD-5 §8.5 |

---

## 七、控制清单（Phase 4-5执行依据）

程基岩产出7个里程碑：
- M1~M7，覆盖环境搭建→原型验证→核心实现→集成测试

---

## 八、所有待确认设计抉择状态

| 编号 | 决策 | 状态 |
|------|------|------|
| 7.1 | 胜负判定(积分并列) | ✅已确认(已修正) |
| 7.2 | 万能牌宽松规则 | ✅已确认 |
| 7.3 | 技能牌任何时候可出 | ✅已确认 |
| 7.4 | 脱身可观战不可看牌 | ✅已确认 |
| 7.5 | 掉线重连方案 | ✅已确认(WAIT_RECONNECT+FORCE_PASS) |

**项目所有设计抉择已全部确认完毕！**

---

> Phase 3 汇编完成。待用户审批后，主理人将基于控制清单启动 Phase 4 预制作——程基岩做Epic/Story拆分与测试框架脚手架，文策渊做UX规格细化，林绘澄做资产规格。
