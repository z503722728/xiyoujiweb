# Epic/Story 拆分总览 — 西游记在线联机扑克桌游《西游斗牌》

> 文档编号：PROD-EPIC-001
> 主笔：程基岩（engineering-lead）
> 日期：2026-08-17
> 阶段：Phase 4 · 预制作
> 依据：GDD-1~6、architecture.md、ADR-001~005、control-checklist.md（M1~M7）

---

## 1. 拆分原则

1. **GDD 可追溯**：每个 Story 标注对应的 GDD 章节 ID，确保需求可追溯。
2. **架构分层对齐**：Epic 按架构分层（基础层→核心层→玩法层）自底向上排序。
3. **里程碑映射**：每个 Epic 映射到 control-checklist.md 的里程碑 M1~M7，Story 的完成即里程碑推进。
4. **验证驱动**：game-core 相关 Story 一律先写测试（VDD），Story 内嵌测试文件路径。
5. **依赖有序**：Story 标注 blockedBy，确保无循环依赖、无超前实现。

---

## 2. Epic 清单与优先级

| Epic ID | 标题 | 架构层 | GDD | 里程碑 | Story 数 | 优先级 | 预估故事点 |
|---------|------|--------|-----|--------|----------|--------|-----------|
| EP-01 | 项目脚手架 | 基础层 | — | M1 | 6 | P0（最高） | 13 |
| EP-02 | 牌堆系统 | 核心层 | GDD-1 | M2 | 5 | P0 | 13 |
| EP-03 | 计分系统 | 核心层 | GDD-2 | M2 | 4 | P0 | 8 |
| EP-04 | 出牌系统 | 核心层 | GDD-3 | M2 | 8 | P0 | 21 |
| EP-05 | 回合流程系统 | 核心层 | GDD-4 | M2 | 6 | P0 | 15 |
| EP-06 | 联机系统 | 玩法层 | GDD-5 | M3/M5/M6 | 10 | P1 | 34 |
| EP-07 | 前端 UI 与渲染 | 玩法层 | GDD-6 | M4/M7 | 9 | P1 | 29 |
| EP-08 | 可访问性实现 | 玩法层 | GDD-6 + 可访问性规格 | M7 | 5 | P2 | 13 |
| EP-09 | 新手引导 | 玩法层 | GDD-6 §6 | M7 | 4 | P2 | 10 |

**合计：9 个 Epic，57 个 Story，总故事点 156**

### 2.1 优先级排序说明

```
P0（Phase 4 必须完成，阻塞一切）:
  EP-01 脚手架 → EP-02 牌堆 → EP-03 计分 → EP-04 出牌 → EP-05 回合流程
  （game-core 全部纯函数 + 单元测试，对应里程碑 M1~M2）

P1（Phase 4~5 初期，联机与 UI 骨架）:
  EP-06 联机系统 → EP-07 前端 UI
  （WebSocket 通信 + React/Canvas 渲染，对应里程碑 M3~M4、M7）

P2（Phase 5 中后期，体验增强）:
  EP-08 可访问性 → EP-09 新手引导
  （可访问性 Basic 级在 MVP 必须，Standard/Comprehensive 可延后）
```

> **注意**：EP-08 的 Basic 级（WCAG AA 最低要求）实际上穿插在 EP-07 中实现（键盘可访问、对比度、alt 标签），EP-08 聚焦 Standard/Comprehensive 级。Sprint 1 包含 EP-08 的 Basic 级条目。

---

## 3. 依赖关系图

```
EP-01 脚手架
  ├──→ EP-02 牌堆系统 ──→ EP-04 出牌系统 ──→ EP-05 回合流程
  │                         ↑                   │
  └──→ EP-03 计分系统 ──────┘                   │
                                                ↓
                              ┌── EP-06 联机系统 ──→ EP-07 前端 UI
                              │                        │
                              │                        ├──→ EP-08 可访问性
                              │                        └──→ EP-09 新手引导
                              ↓
                         M3/M5/M6/M7 里程碑
```

**关键依赖约束**：
- EP-02/03/04/05 全部依赖 EP-01（shared 类型 + game-core 脚手架）
- EP-04 依赖 EP-02（牌数据结构 + 万能牌化身）和 EP-03（弃牌计分）
- EP-05 依赖 EP-02/03/04（回合编排需调用出牌系统的 PassChainEvent）
- EP-06 依赖 EP-02~05（服务端需调用 game-core 执行权威逻辑）
- EP-07 依赖 EP-06（前端需通过 WebSocket 收发消息）和 EP-01（shared 类型）
- EP-08/09 依赖 EP-07（需 UI 组件存在才能增强）

---

## 4. Story ID 编号规则

```
EP-XX-YY
│      │
│      └── Story 序号（01~NN）
└── Epic 编号（01~09）

示例：EP-04-03 = 出牌系统 Epic 的第 3 个 Story
```

每个 Story 文件内含：
- Story ID、标题、描述、故事点
- 接受条件（Acceptance Criteria，可勾选）
- 依赖关系（blockedBy Story ID）
- 关联 GDD 章节
- 关联 ADR（如有）
- 测试证据路径（game-core Story 必填）

---

## 5. 里程碑映射总表

| 里程碑 | 目标 | 涉及 Epic | Sprint |
|--------|------|-----------|--------|
| M1 | Monorepo 骨架 + 类型同源 | EP-01 | Sprint 1 |
| M2 | game-core 核心规则 + 单元测试 | EP-02~05 | Sprint 2~3 |
| M3 | WebSocket 通信骨架 + 房间管理 | EP-06 (Part 1) | Sprint 4 |
| M4 | 原型 V1 — React + Canvas 协作 | EP-07 (Part 1) | Sprint 4 |
| M5 | 原型 V2 — 掉线重连 | EP-06 (Part 2) | Sprint 5 |
| M6 | 原型 V3 — 12 人性能压测 | EP-06 (Part 3) | Sprint 5 |
| M7 | MVP 端到端可玩 | EP-06~09 | Sprint 6~7 |

---

## 6. 各 Epic 详述索引

| 文件 | Epic |
|------|------|
| `epic-01-scaffold.md` | EP-01 项目脚手架 |
| `epic-02-card-deck.md` | EP-02 牌堆系统 |
| `epic-03-scoring.md` | EP-03 计分系统 |
| `epic-04-play-system.md` | EP-04 出牌系统 |
| `epic-05-turn-flow.md` | EP-05 回合流程系统 |
| `epic-06-multiplayer.md` | EP-06 联机系统 |
| `epic-07-frontend-ui.md` | EP-07 前端 UI 与渲染 |
| `epic-08-accessibility.md` | EP-08 可访问性实现 |
| `epic-09-tutorial.md` | EP-09 新手引导 |

---

> **文档结束** — 详细 Epic/Story 拆分见各独立文件。首个冲刺计划见 `production/sprints/sprint-1.md`。
