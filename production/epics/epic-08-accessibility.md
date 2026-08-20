# EP-08：可访问性实现

> Epic ID: EP-08
> 优先级: P2（Basic 级穿插 EP-07 实现，本 Epic 聚焦 Standard/Comprehensive 级）
> 架构层: 玩法层（client）
> GDD: GDD-6 + 可访问性规格文档
> 里程碑: M7（MVP 必含 Basic 级）
> Story 数: 5
> 预估故事点: 13

---

## Epic 描述

基于可访问性规格文档（accessibility-requirements.md）的三级分级体系，实现可访问性特性。Basic 级（WCAG 2.1 AA 最低）穿插在 EP-07 的组件实现中（键盘可访问、对比度、alt 标签、色盲非色觉标识），本 Epic 聚焦 Standard 级与 Comprehensive 级的增强特性。

**关联文档**：
- `design/accessibility-requirements.md`（v1.0，art-director 产出）
- GDD-6 §1.4 设计原则
- 美术圣经（暗色主题、色彩编码）

**验收标准（Epic 级）**：
- [ ] Basic 级全部要求在 EP-07 组件中实现（穿插验收）
- [ ] Standard 级特性实现（动画关闭、键盘快捷键全集、触控目标）
- [ ] Comprehensive 级特性实现（屏幕阅读器增强、高对比度模式）
- [ ] 可访问性测试通过（axe-core 自动化 + 手动测试）

---

## Story 列表

### EP-08-01：键盘导航与快捷键 — a11y/keyboard

**故事点**: 3
**描述**: 实现完整键盘导航与快捷键。Basic 级：Tab 导航 + Enter/Space 激活全部交互元素。Standard 级：出牌/弃牌/查看提示卡等游戏快捷键全集。

**接受条件**:
- [ ] 全部交互元素可通过 Tab 导航到达（Basic 级）
- [ ] Enter/Space 可激活按钮/卡片选择（Basic 级）
- [ ] 键盘焦点有清晰视觉指示（Basic 级，焦点轮廓 ≥ 2px）
- [ ] 游戏快捷键（Standard 级）：
  - 数字键 1~9：选择对应手牌
  - Enter：出牌
  - P：弃牌
  - H：查看克制提示卡
  - W：万能牌化身面板
  - Esc：关闭弹窗/暂停
- [ ] 快捷键不与浏览器/屏幕阅读器冲突
- [ ] 快捷键可在设置中查看与关闭

**依赖**: EP-07-06、EP-07-07
**关联**: 可访问性规格 §1.2（Basic）、§1.3（Standard）
**测试证据**: `tests/e2e/a11y-keyboard.spec.ts` + axe-core 扫描

---

### EP-08-02：色盲友好方案 — a11y/colorblind

**故事点**: 2
**描述**: 实现 6 类牌的非色觉标识。颜色不作为唯一信息传达手段，每类牌附加图形/纹理标识。

**接受条件**:
- [ ] 6 类牌色彩编码 + 非色觉标识（可访问性规格 §3）：
  - 神仙牌（金）+ 星形图标
  - 妖怪牌（墨青）+ 獠牙图标
  - 师傅牌（朱砂）+ 袈裟纹
  - 技能牌（青绿）+ 闪电纹
  - 特殊牌（玄黑鎏金）+ 太极纹
  - 万能牌（七彩）+ 漩涡纹
- [ ] 卡牌点数有文字标注（不依赖颜色辨识面值）
- [ ] 焦点/选中状态有非色觉指示（边框 + 缩放）
- [ | 色盲模拟器（Chrome DevTools）下可辨识全部牌类

**依赖**: EP-07-04
**关联**: 可访问性规格 §3、美术圣经色彩编码
**测试证据**: `tests/e2e/a11y-colorblind.spec.ts`（色盲模拟截图）

---

### EP-08-03：动画减弱模式 — a11y/reduced-motion

**故事点**: 2
**描述**: 实现动画/动效可关闭功能。响应 `prefers-reduced-motion` 系统设置 + 手动开关。

**接受条件**:
- [ ] 响应 `prefers-reduced-motion: reduce` CSS 媒体查询（Standard 级）
- [ ] 设置面板手动开关：动画开/关（uiStore.settings.animationsEnabled）
- [ ] 动画关闭时：出牌直接到位（无飞行动画）、粒子不显示、翻转用渐变替代
- [ ] 关键状态变更仍有非动画反馈（闪烁/高亮/缩放）
- [ ] 无闪烁频率 3-60Hz 的内容（光敏性癫痫防护，Basic 级）

**依赖**: EP-07-03、EP-07-05
**关联**: 可访问性规格 §1.3（Standard）、§1.2（Basic 光敏防护）
**测试证据**: `tests/e2e/a11y-reduced-motion.spec.ts`

---

### EP-08-04：屏幕阅读器支持 — a11y/aria

**故事点**: 3
**描述**: 实现 ARIA 标注与屏幕阅读器支持。全部 UI 组件有语义化 HTML + ARIA 属性，Canvas 内信息有 DOM 替代标签。

**接受条件**:
- [ ] 全部交互元素有 aria-label（Basic 级）
- [ ] 卡牌 DOM 元素有 aria-label（如"孙悟空，神仙牌，5点"）
- [ ] 游戏状态有 aria-live 区域（分数变化、回合切换朗读）
- [ ] Canvas 牌桌有 DOM 替代描述（aria-describedby）
- [ ] 屏幕阅读器可读取：当前回合、topCard、各玩家分数、手牌
- [ ] 克制提示卡可被屏幕阅读器朗读（DOM 弹窗，非 Canvas）
- [ ] 语义化 HTML：nav/main/section/button 等

**依赖**: EP-07-06、EP-07-07
**关联**: 可访问性规格 §1.2（Basic alt/aria）、§1.4（Comprehensive 屏幕阅读器增强）
**测试证据**: `tests/e2e/a11y-screen-reader.spec.ts` + axe-core 扫描 0 violations

---

### EP-08-05：对比度验证与高对比模式 — a11y/contrast

**故事点**: 3
**描述**: 验证暗色主题对比度满足 WCAG 标准，并实现高对比度模式（Comprehensive 级）。

**接受条件**:
- [ ] 暗色主题文字对比度 ≥ 4.5:1（正常文字，Basic 级）
- [ ] 大文字（≥18px 或 14px Bold）对比度 ≥ 3:1（Basic 级）
- [ ] 主要文字对比度 ≥ 7:1（AAA 级，美术圣经验证已达 15.3:1）
- [ ] 高对比度模式开关（Comprehensive 级）：增强边框、加大文字
- [ ] 触控目标最小 44×44px（Standard 级，移动端适配预留）
- [ ] 页面可放大至 200% 不丢失内容/功能（Basic 级）
- [ ] axe-core 自动化扫描 0 color-contrast violations

**依赖**: EP-07-06、EP-07-07
**关联**: 可访问性规格 §4（对比度验证）、§1.2~1.4
**测试证据**: `tests/e2e/a11y-contrast.spec.ts` + axe-core 报告

---

> **Epic 完成标志**：可访问性 Basic 级（MVP 必须）全部通过，Standard 级发布前完成，Comprehensive 级按需。axe-core 扫描 0 violations。
