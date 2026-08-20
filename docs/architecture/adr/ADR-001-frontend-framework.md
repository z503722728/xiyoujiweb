# ADR-001：前端框架选型 — React

> 状态：已决策（Proposed）
> 日期：2026-08-17
> 决策者：程基岩（engineering-lead）
> 影响范围：packages/client 全部前端代码

---

## 上下文

本项目是 Web 浏览器联机扑克桌游，前端需要承担：

1. **UI 外壳渲染**：8 个屏幕（主菜单/创建房间/加入房间/房间大厅/牌桌 HUD/暂停/结算/观战，GDD-6 §2），含表单输入、模态弹窗、列表渲染。
2. **实时状态响应**：通过 WebSocket 接收服务端推送（20 种 MessageType，GDD-5 §5），高频更新游戏状态（出牌、分数跳动、回合切换、方向翻转）。
3. **与 Canvas 协同**：牌桌画面由 Canvas 2D 渲染（ADR-003），React 负责 HUD 覆盖层与 UI 组件，两者需高效协作。
4. **状态管理**：需管理服务端状态镜像（只读）+ 纯客户端 UI 状态（选牌、面板开关）+ 网络状态（连接/重连），见 ADR-004。
5. **TypeScript 同源**：GDD 全部接口用 TypeScript 定义，前端必须原生支持 TS，与 `shared` 包共享类型。

### 候选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| **React 18** | 生态最成熟；TypeScript 支持一流；Vite 原生集成；组件库/工具链丰富；团队熟悉度高 | 运行时体积相对大（~40KB gzip）；虚拟 DOM 有开销 |
| Vue 3 | 模板语法直观；响应式系统优秀；体积较小（~30KB）；Composition API 灵活 | 游戏类生态不如 React；Canvas 集成案例较少 |
| Svelte 5 | 编译时框架、零运行时开销；体积最小；性能极佳；响应式原生 | 生态最小；编译步骤增加复杂度；团队学习成本；大型项目案例少 |
| SolidJS | 细粒度响应式、无虚拟 DOM、性能接近原生 | 生态最小；社区规模小；长期维护风险 |

---

## 决策

**选择 React 18 + TypeScript + Vite。**

### 选型理由

1. **生态成熟度**：React 拥有最成熟的 Web 游戏前端生态。本项目需要的 WebSocket 集成、状态管理（Zustand）、Canvas 协同（通过 refs + useEffect）均有大量参考实践。对于 Full 评审强度的项目，成熟生态降低技术风险。

2. **TypeScript 原生支持**：GDD-1~6 全部用 TypeScript 定义接口（Card、ScoreBoard、PlayTableState 等数十个类型）。React + TS 是业界最成熟的组合，`shared` 包的类型可无缝导入前端，实现类型同源。

3. **与 Canvas 协同**：React 负责 UI 外壳（DOM），Canvas 负责牌桌画面（ADR-003）。React 通过 `useRef` 持有 Canvas 元素，通过 `useEffect` 订阅 Zustand store 变化驱动 Canvas 重绘。这种"React 管 DOM、Canvas 管像素"的分工清晰，React 的虚拟 DOM 不会干扰 Canvas 的逐帧渲染。

4. **Vite 构建工具**：Vite 提供极速 HMR（热更新 < 50ms）、ESM 原生支持、生产构建优化（Rollup）。对于频繁迭代的游戏开发，HMR 速度直接影响开发效率。

5. **状态管理灵活性**：React 不绑定特定状态管理方案，可选择轻量的 Zustand（ADR-004）而非笨重的 Redux。对于高频更新的游戏状态，Zustand 的细粒度订阅优于 Redux 的全局 re-render。

6. **团队熟悉度**：React 是 Web 开发最主流框架，后续团队成员上手成本最低。

### 不选 Svelte/SolidJS 的原因

Svelte 和 SolidJS 性能更优，但本项目瓶颈不在框架运行时——牌桌渲染由 Canvas 承担（不经过虚拟 DOM），React 的 DOM 开销仅影响 UI 外壳（低频更新的菜单/HUD）。框架性能差异在此场景下可忽略，而生态成熟度与团队熟悉度的权重更高。Full 评审强度下，降低技术风险优先于追求极致性能。

### 版本锁定

- React: 18.3.x
- React DOM: 18.3.x
- TypeScript: 5.4.x
- Vite: 5.2.x
- @vitejs/plugin-react: 4.2.x

---

## 后果

### 正面

- 前端开发可立即启动，无需框架学习成本。
- `shared` 包类型无缝共享，编译期类型安全。
- 丰富的社区资源与参考实现，降低联机/Canvas 集成风险。
- Vite HMR 提升迭代效率。

### 负面

- React 运行时体积（~40KB gzip）略大于 Svelte/Vue。**缓解**：牌桌渲染走 Canvas 不经 DOM，React 仅渲染轻量 UI 外壳，实际 DOM 节点数少，性能影响可忽略。
- React 19（并发特性）尚未在本项目使用。**缓解**：Phase 1 使用稳定的 18.x，待 19.x 成熟后评估升级。

### 需关注的验证点

- React 组件与 Canvas 渲染循环的协作模式需在预制作阶段（Phase 4）原型验证。
- Zustand 高频更新（如 12 人场景下连续状态推送）是否导致不必要的 React re-render，需用 `useShallow` 选择器优化。
