# 交付清单与优先级 — 西游记在线联机扑克桌游

> **文档版本**：v1.0
> **主笔**：林绘澄（art-director）
> **日期**：2026-08-17
> **状态**：Phase 4 产出，待用户审批
> **依赖文档**：`design/assets/asset-manifest.md`（资产清单）、`design/assets/naming-convention.md`（命名规范）、`design/assets/size-specs.md`（尺寸规格）、`design/art/art-bible.md` v1.2、`design/accessibility-requirements.md`
> **适用范围**：Phase 5（MVP 制作）与 Phase 2（扩展）的资产分批交付计划、验收标准

---

## 目录

1. [交付总则](#1-交付总则)
2. [Phase 5 — MVP 首批资产（P0）](#2-phase-5--mvp-首批资产p0)
3. [Phase 2 — 扩展资产（P1/P2）](#3-phase-2--扩展资产p1p2)
4. [分批交付计划](#4-分批交付计划)
5. [验收标准](#5-验收标准)
6. [风险与依赖](#6-风险与依赖)

---

## 1. 交付总则

### 1.1 优先级定义

| 优先级 | 含义 | 交付阶段 | 验收门槛 |
|--------|------|----------|----------|
| **P0** | MVP 必需，缺则核心玩法不可运行/不可识别 | Phase 5 制作首批 | 必须 100% 交付且通过验收 |
| **P1** | 核心版增强，提升体验但不阻塞 MVP | Phase 2 扩展 | Phase 2 末交付 |
| **P2** | 扩展版/理想，锦上添花 | Phase 3+ | 按需排期 |

### 1.2 交付原则

1. **玩法优先**：能跑通一局完整对局所需的资产优先于装饰性资产。
2. **识别优先**：六类牌色彩编码 + 牌类标识图标 + 花色角标是可玩性基础，最高优先。
3. **信息优先**：牌面点数/花色/牌名的可读性优先于角色立绘精美度。
4. **降级可用**：MVP 阶段允许动效用简化版/占位，但牌面与 UI 不可降级。
5. **可访问性底线**：P0 资产须满足 Basic 级可访问性（对比度、非色觉标识、焦点可见）。

### 1.3 交付物形态

每个资产交付时须包含：
- 源文件（PSD/AI/SVG 源）
- 运行时文件（WebP/SVG/PNG/WebM/WOFF2，按命名规范）
- 1x/2x/3x 三档（位图）
- 资产清单勾选记录

---

## 2. Phase 5 — MVP 首批资产（P0）

### 2.1 卡牌资产（P0）

#### 批次 A：核心牌面与牌背（最高优先）

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| C-B-01 | `card_back_unified_{1x,2x,3x}.webp` | 统一牌背 | 三档分辨率；印章清晰；不泄露牌类 |
| C-D-01 | `card_deity_5_wukong_{1x,2x,3x}.webp` | 神仙5悟空 | 点数"5"最高对比度；悟空金甲；天青仙金 |
| C-D-02 | `card_deity_8_bajie_{1x,2x,3x}.webp` | 神仙8八戒 | 同上规范 |
| C-D-03 | `card_deity_3_shaseng_{1x,2x,3x}.webp` | 神仙3沙僧 | 同上规范 |
| C-M-01 | `card_monster_K_niuhorn_{1x,2x,3x}.webp` | 妖怪K牛魔王 | 基础图无花色角标；妖紫#9B59B6 |
| C-M-02 | `card_monster_Q_bone_{1x,2x,3x}.webp` | 妖怪Q白骨精 | 同上 |
| C-M-03 | `card_monster_J_spider_{1x,2x,3x}.webp` | 妖怪J蜘蛛精 | 同上 |
| C-M-04 | `card_monster_9_redboy_{1x,2x,3x}.webp` | 妖怪9红孩儿 | 同上 |
| C-M-05 | `card_monster_7_yellowwind_{1x,2x,3x}.webp` | 妖怪7黄风怪 | 同上 |
| C-M-06 | `card_monster_6_bear_{1x,2x,3x}.webp` | 妖怪6黑熊精 | 同上 |
| C-M-07 | `card_monster_4_scout_{1x,2x,3x}.webp` | 妖怪4小钻风 | 同上 |
| C-T-01 | `card_master_10_tangseng_{1x,2x,3x}.webp` | 师傅10唐僧 | 袈裟橙；唐僧主体 |
| C-S-01 | `card_skill_A_skip_{1x,2x,3x}.webp` | 技能A跳过 | 玄青牌框+符纹白点数#D6EAF8（13.2:1） |
| C-S-02 | `card_skill_2_flip_{1x,2x,3x}.webp` | 技能2翻转 | 同上 |
| C-X-01 | `card_special_BIG_buddha_{1x,2x,3x}.webp` | 大王如来 | 帝金#D4AC0D；佛光 |
| C-X-02 | `card_special_SMALL_guanyin_{1x,2x,3x}.webp` | 小王观音 | 同上 |
| C-W-01 | `card_wild_WILD_prism_{1x,2x,3x}.webp` | 万能听用棱镜 | 幻彩渐变；抽象无角色 |

**批次 A 小计**：17 项资产 × 3 分辨率 = 51 文件

#### 批次 B：花色角标与牌框模板

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| C-SU-01~04 | `icon_suit_{spade,heart,club,diamond}_*.svg` | 4 花色角标 | 国风改造形；去色后仍可辨识 |
| C-F-01~06 | `card_frame_{deity,monster,master,skill,special,wild}.svg` | 6 牌框模板 | 与牌面比例一致；可复用着色 |

**批次 B 小计**：10 项 SVG

### 2.2 UI 资产（P0）

#### 批次 C：核心操作 UI

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| U-B-01~05 | `ui_button_{primary,danger,secondary,icon,skill}_{状态}.svg` | 5 类按钮×5状态 | Bold 16px；对比度达标 |
| U-P-01~04 | `ui_panel_scroll_{top,bottom},ui_panel_divider_gold,ui_overlay_mask` | 面板装饰 | 卷轴意象；暗金描边 |
| U-S5-01 | `ui_screen_s5_seat_player_card.svg` | 玩家座位卡 | 头像+手牌数+业障+状态 |
| U-S5-03 | `ui_screen_s5_playarea_spotlight` | 出牌区聚光 | 径向渐变；可程序化 |
| U-S5-04 | `ui_screen_s5_turn_indicator_halo.svg` | 回合光环 | 印泥红#C0392B |
| U-S4-04 | `ui_screen_s4_invite_code_badge.svg` | 邀请码徽章 | 含复制按钮态 |
| U-S1-01 | `ui_screen_s1_title_logo.svg` | 标题字效 | 鎏金渐变 |

**批次 C 小计**：~12 项（按钮含状态展开）

#### 批次 D：提示卡与业障视觉

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| U-H-01~06 | `ui_hint_*.svg` | 6 提示卡图示 | 国风云纹箭头；色彩编码对齐 |
| U-K-01~03 | `ui_karma_seal_tier{0,1,2}.svg` | 业障3档（0功德/1-5/6-15） | 区分清晰 |
| U-K-06 | `ui_karma_escaped_badge.svg` | 脱身标识 | 翡翠绿#27AE60 |

**批次 D 小计**：10 项 SVG

### 2.3 图标资产（P0）

#### 批次 E：功能与牌类图标

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| I-F-01~12 | `icon_func_*.svg` | 12 功能图标 | 24×24 viewBox；统一线宽 |
| I-T-01~06 | `icon_type_*.svg` | 6 牌类标识 | 16×16；去色可辨识（色盲第一层） |
| I-A-01~02 | `icon_arrow_{cw,ccw}.svg` | 2 方向箭头 | 翻转可形变 |

**批次 E 小计**：20 项 SVG

### 2.4 背景与纹理（P0）

#### 批次 F：牌桌背景与基础纹理

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| BG-01 | `bg_table_ink_night_{1920,750}.webp` | 牌桌水墨背景 | 桌面+移动；≤200KB/120KB |
| BG-02 | `bg_menu_ink_flow_{1920,750}.webp` | 主菜单背景 | 含流动动效或降级静态 |
| TX-01 | `tex_ricepaper_512.webp` | 宣纸纹理 | 可平铺；multiply混合 |

**批次 F 小计**：5 文件

### 2.5 动效（P0）

#### 批次 G：核心动效

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| FX-C-01 | `fx_card_play_ink_trail.webm` | 出牌水墨拖尾 | ≤80KB；300ms |
| FX-C-02 | `fx_card_play_ink_splash` | 落牌墨溅 | ≤40KB（可程序化） |
| FX-C-03 | `fx_card_flip_3d` | 翻牌3D | ≤60KB；400ms |
| FX-C-04 | `fx_card_flip_ink_burst` | 翻牌墨溅 | ≤40KB |
| FX-S-01 | `fx_skill_skip_vanish.webm` | A隐身波纹 | ≤50KB；600ms |
| FX-S-02 | `fx_skill_skip_stamp.webm` | A跳过印章 | ≤50KB |
| FX-S-03 | `fx_skill_flip_world.webm` | 2乾坤颠倒 | ≤150KB；800ms |
| FX-S-04 | `fx_skill_flip_arrow` | 2箭头反转 | ≤30KB（可程序化） |
| FX-K-01 | `fx_karma_seal_burn.webm` | 业障烙入 | ≤40KB |
| FX-K-02 | `fx_karma_gold_rise.webm` | 金光上升 | ≤80KB |
| FX-K-03 | `fx_karma_score_roll` | 分数滚动 | 等宽字体（可程序化） |
| FX-R-01 | `fx_turn_halo_transfer` | 回合光环转移 | ≤30KB（可程序化） |
| FX-R-02 | `fx_turn_pulse` | 头像脉冲 | Canvas程序化 |
| FX-W-01 | `fx_wild_prism_rotate` | 棱镜旋转 | Canvas程序化 |
| FX-W-02 | `fx_wild_gradient_flow` | 幻彩流动 | Canvas程序化（8s循环） |
| FX-W-03 | `fx_wild_transform_morph.webm` | 化身变换 | ≤80KB |
| FX-P-01 | `fx_particle_soft_64.png` | 软边粒子64 | ≤4KB |
| FX-P-03 | `fx_particle_ink_dot_32.png` | 墨点粒子 | ≤3KB |

**批次 G 小计**：~18 项（含程序化）

### 2.6 字体（P0）

#### 批次 H：字体子集

| 资产 ID | 文件名 | 说明 | 验收要点 |
|---------|--------|------|----------|
| F-02 | `font_source_han_sans.woff2` | 思源黑体 | ≤1.0MB；首屏加载 |
| F-03 | `font_source_han_serif.woff2` | 思源宋体 | ≤0.6MB；牌面点数必需 |
| F-04 | `font_jbmono.woff2` | JetBrains Mono | ≤0.1MB；计分必需 |
| F-01 | `font_lxgw_wenkai.woff2` | 霞鹜文楷 | ≈1.5MB；延迟加载 |

**批次 H 小计**：4 文件

### 2.7 P0 资产汇总

| 批次 | 内容 | 项数 | 文件数 |
|------|------|------|--------|
| A | 核心牌面与牌背 | 17 | 51（×3分辨率）+ 10 SVG |
| C | 核心操作 UI | ~12 | ~12 SVG |
| D | 提示卡与业障 | 10 | 10 SVG |
| E | 功能与牌类图标 | 20 | 20 SVG |
| F | 背景与纹理 | 5 | 5 WebP |
| G | 核心动效 | ~18 | ~12 WebM + 2 PNG + 程序化 |
| H | 字体 | 4 | 4 WOFF2 |
| **P0 合计** | — | **~86 项** | **~116 文件** |

---

## 3. Phase 2 — 扩展资产（P1/P2）

### 3.1 P1 核心版增强

#### 批次 I：UI 增强

| 资产 ID | 文件名 | 说明 |
|---------|--------|------|
| U-P-05 | `ui_tooltip_bubble.svg` | 工具提示气泡 |
| U-S1-02 | `ui_screen_s1_bg_ink_flow_loop` | 水墨流动背景动画 |
| U-S4-01 | `ui_screen_s4_room_gate_arch.svg` | 山门牌坊 |
| U-S4-02 | `ui_screen_s4_room_lantern_card.svg` | 灯笼卡片 |
| U-S4-03 | `ui_screen_s4_room_roundtable_top.svg` | 圆桌俯视图 |
| U-S5-02 | `ui_screen_s5_seat_empty_slot.svg` | 空位轮廓 |
| U-S5-05 | `ui_screen_s5_hand_fan_guide.svg` | 手牌扇形引导 |
| U-S7-01 | `ui_screen_s7_result_trophy.svg` | 奖杯 |
| U-S7-02 | `ui_screen_s7_result_rank_badge.svg` | 排名徽章 |
| U-S8-01 | `ui_screen_s8_spectator_status_banner.svg` | 观战状态条 |
| U-K-04 | `ui_karma_seal_tier3.svg` | 深重业障妖气 |
| U-K-05 | `ui_karma_aura_gold.svg` | 功德金光 |
| I-F-07 | `icon_func_chat.svg` | 聊天图标 |

#### 批次 J：背景与动效增强

| 资产 ID | 文件名 | 说明 |
|---------|--------|------|
| BG-03 | `bg_room_hall_mist_{1920,750}.webp` | 房间大厅背景 |
| BG-04 | `bg_endgame_dark_{1920,750}.webp` | 终局变暗背景 |
| TX-02 | `tex_silk_512.webp` | 绢丝纹理 |
| TX-03 | `tex_goldfoil_512.webp` | 金箔纹理 |
| FX-O-01~06 | `fx_counter_*.webm` | 6 克制光效 |
| FX-K-04 | `fx_karma_aura_burst.webm` | 功德圆满金光 |
| FX-E-01 | `fx_endgame_dim` | 终局变暗（可程序化） |
| FX-E-02 | `fx_endgame_spotlight` | 终局聚光 |
| FX-P-02 | `fx_particle_soft_128.png` | 软边粒子128 |
| FX-P-04 | `fx_particle_gold_spark_48.png` | 金星粒子 |

### 3.2 P2 扩展版（Phase 3+）

| 资产 ID | 文件名 | 说明 |
|---------|--------|------|
| BG-05 | `bg_victory_aurora_{1920,750}.webp` | 胜利金光背景 |
| C-HD-01 | `char_deity_5_wukong_hd_{2x,3x}.webp` | 悟空高清立绘 |
| C-HD-02 | `char_special_BIG_buddha_hd_{2x,3x}.webp` | 如来高清立绘 |
| C-HD-03 | `char_special_SMALL_guanyin_hd_{2x,3x}.webp` | 观音高清立绘 |
| 师傅牌场景变体 | `card_master_10_tangseng_{scene}_{2x}.webp` | 4 取经场景变体（可选） |

### 3.3 P1/P2 汇总

| 优先级 | 项数 | 说明 |
|--------|------|------|
| P1 | ~32 项 | 核心版增强 |
| P2 | ~7 项 | 扩展版/理想 |

---

## 4. 分批交付计划

### 4.1 Phase 5 内部分批（建议顺序）

| 批次 | 内容 | 依赖 | 目标 |
|------|------|------|------|
| 第 1 批 | 批次 H 字体 + 批次 F 背景/纹理 | 无 | 引擎可渲染基础环境 |
| 第 2 批 | 批次 A 卡牌牌面+牌背 + 批次 B 角标/牌框 | 字体 | 牌面可显示，核心玩法可视 |
| 第 3 批 | 批次 E 图标 + 批次 C 核心 UI | 牌面 | 操作可用，UI 完整 |
| 第 4 批 | 批次 D 提示卡/业障 | UI | 认知辅助与计分反馈 |
| 第 5 批 | 批次 G 动效 | 全部静态资产 | 动效接入，体验完整 |

> **理由**：字体与背景最先（渲染基座）→ 牌面（玩法核心）→ UI（操作）→ 提示/计分（辅助）→ 动效（体验）。每批完成后可阶段性验收。

### 4.2 Phase 2 分批

| 批次 | 内容 | 目标 |
|------|------|------|
| 第 6 批 | 批次 I UI 增强 | 屏幕体验完整 |
| 第 7 批 | 批次 J 背景/动效增强 | 视觉表现力提升 |

---

## 5. 验收标准

### 5.1 通用验收标准（所有资产）

| # | 标准 | 检查方式 |
|---|------|----------|
| 1 | 文件名符合命名规范 | 资产管线自动校验 |
| 2 | 文件格式正确（WebP/SVG/PNG/WebM/WOFF2） | 校验扩展名与头 |
| 3 | 尺寸/分辨率符合规格 | 尺寸校验脚本 |
| 4 | 文件大小不超预算 | 大小校验 |
| 5 | 色彩模式 sRGB（位图） | 色彩模式检查 |
| 6 | 暗色主题对比度达标 | 对比度工具验证 |
| 7 | 无孤立资产（所有资产被引用） | 引用扫描（Grep 资产名） |
| 8 | 无缺失引用（代码引用的资产存在） | 引用扫描反向校验 |

### 5.2 卡牌资产专项验收

| # | 标准 | 验收要点 |
|---|------|----------|
| K1 | 牌面比例 2.5:3.5 | 240×336 / 480×672 / 720×1008 |
| K2 | 点数角标清晰可读 | 左上+右下对称；最高对比度色 |
| K3 | 点数为最高视觉优先级 | 角色立绘不遮挡点数 |
| K4 | 类色条 + 牌类标识图标 | 底部8%；图标去色可辨识 |
| K5 | 妖怪牌基础图无花色角标 | 角标区预留空位 |
| K6 | 妖怪牌运行时花色叠加正确 | 7基础×4角标=28合成正确 |
| K7 | 牌背不泄露牌类 | 统一背面 |
| K8 | 技能牌点数用符纹白#D6EAF8 | 对比度13.2:1 |
| K9 | 妖怪牌主色#9B59B6 | 对比度3.8:1（大文字标准） |

### 5.3 UI 资产专项验收

| # | 标准 | 验收要点 |
|---|------|----------|
| U1 | 按钮 Bold 16px（主/危险/技能） | 大文字≥3:1标准 |
| U2 | 按钮五状态完整 | Default/Hover/Active/Disabled/Loading |
| U3 | 卷轴面板意象 | 顶底木轴+金线分隔 |
| U4 | 提示卡色彩编码对齐美术圣经 | 神仙金/妖怪紫/师傅橙 |
| U5 | 业障4档视觉区分清晰 | 0功德/1-5/6-15/16+ |
| U6 | 所有图标有 alt/aria-label | 可访问性 V-10 |

### 5.4 图标资产专项验收

| # | 标准 | 验收要点 |
|---|------|----------|
| I1 | viewBox 统一（24×24 / 16×16） | 矢量规格 |
| I2 | 线宽一致（2px主/1.5px辅） | 笔触统一 |
| I3 | 牌类标识去色后可辨识 | 色盲第一层（可访问性 §3.4.1） |
| I4 | 花色国风改造形 | 竹叶/莲蕾/三瓣梅/宝钻 |

### 5.5 动效资产专项验收

| # | 标准 | 验收要点 |
|---|------|----------|
| F1 | 时长 200-600ms（主流程） | 美术圣经 §8.1 |
| F2 | 无 3-60Hz 闪烁 | 光敏安全（可访问性 V-09） |
| F3 | 支持 prefers-reduced-motion | 可关闭（可访问性 M-04） |
| F4 | 性能达标（60fps/30fps下限） | 美术圣经 §8.3 |
| F5 | 粒子上限 200/场景 | 性能预算 |

### 5.6 字体资产专项验收

| # | 标准 | 验收要点 |
|---|------|----------|
| F1 | WOFF2 格式 | 现代浏览器 |
| F2 | 子集化（无全量字体） | 体积控制 |
| F3 | font-display: swap | 无 FOIT |
| F4 | 霞鹜文楷延迟加载 | 首屏不阻塞 |

### 5.7 可访问性验收（P0 资产必须）

| # | 标准 | 来源 |
|---|------|------|
| A1 | 主要文字对比度 ≥ 4.5:1 | 可访问性 V-01 |
| A2 | 牌类色彩 + 非色觉标识（图标） | 可访问性 V-04 |
| A3 | 牌面点数对比度 ≥ 3:1（大文字） | 可访问性 §4.3 |
| A4 | 焦点可见性 | 可访问性 V-08 |
| A5 | 图标有文本替代 | 可访问性 V-10 |

---

## 6. 风险与依赖

### 6.1 资产制作风险

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| 妖怪牌角色立绘工作量（7 角色） | 制作周期 | 共用立绘方案已减量；AI 生成辅助 |
| 动效 WebM 兼容性 | 部分浏览器 | 序列帧 PNG 降级方案 |
| 字体体积（霞鹜文楷1.5MB） | 首屏加载 | 子集化 + 延迟加载 + font-display:swap |
| AI 生成角色风格一致性 | 视觉不统一 | 统一提示词 + 人工后期统一线描风格 |

### 6.2 依赖项

| 依赖 | 协作方 | 状态 | 说明 |
|------|--------|------|------|
| 妖怪牌角色名单最终确认 | design-strategist | 待确认 | 需确认7角色（K牛魔王等）为最终版 |
| Canvas/WebGL 渲染能力 | engineering-lead | 待确认 | 需确认 Canvas 2D 粒子上限、WebM 解码支持 |
| 牌面角色映射 | design-strategist | 已确认 | 5悟空/8八戒/3沙僧/10唐僧（美术圣经已确认） |
| 可访问性分级 | art-director 自产 | 已产出 | Standard 级（Phase 1 目标） |

### 6.3 待用户确认（影响交付）

详见 `asset-manifest.md` §9，关键项：
1. 妖怪牌共用立绘方案确认（影响7 vs 28 张立绘工作量）
2. 万能牌视觉（抽象棱镜 vs 具象分身）
3. 动效实现方式（WebM/序列帧/程序化）

---

> **文档结束** — 本交付清单为 Phase 4 产出。Phase 5 制作阶段须按本清单分批交付与验收，P0 资产 100% 通过验收方可进入 MVP 联调。任何资产调整须同步更新资产清单与本文档版本号。
