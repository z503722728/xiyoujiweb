# 资产命名规范 — 西游记在线联机扑克桌游

> **文档版本**：v1.0
> **主笔**：林绘澄（art-director）
> **日期**：2026-08-17
> **状态**：Phase 4 产出，待用户审批
> **依赖文档**：`design/art/art-bible.md` v1.2 §9.5（命名前缀基础）、`design/assets/asset-manifest.md`（资产清单）
> **适用范围**：全部美术资产文件命名、目录组织、引用约定

---

## 目录

1. [命名总则](#1-命名总则)
2. [类别前缀规范](#2-类别前缀规范)
3. [完整命名模式](#3-完整命名模式)
4. [卡牌资产命名](#4-卡牌资产命名)
5. [UI 资产命名](#5-ui-资产命名)
6. [图标资产命名](#6-图标资产命名)
7. [背景与纹理命名](#7-背景与纹理命名)
8. [动效与粒子命名](#8-动效与粒子命名)
9. [字体命名](#9-字体命名)
10. [目录结构](#10-目录结构)
11. [命名约定细则](#11-命名约定细则)
12. [示例速查表](#12-示例速查表)

---

## 1. 命名总则

### 1.1 核心原则

1. **全小写**：所有文件名一律小写，避免大小写敏感系统（Linux 服务器）的引用错误。
2. **下划线分词**：单词间用下划线 `_` 连接，不使用空格、连字符或中文。
3. **语义自解释**：文件名应能反映资产类别、牌类/用途、标识符、变体与分辨率，无需查表即可理解。
4. **ASCII 字符**：仅使用字母、数字、下划线。不含中文、特殊符号、空格。
5. **稳定可追溯**：命名一经确定不可随意变更；资产清单（asset-manifest）的资产 ID 与文件名严格对应。

### 1.2 与美术圣经的衔接

美术圣经 §9.5 已定义类别前缀与基础命名示例。本规范在此基础上**扩展为完整规则**：增加牌类代码、变体、分辨率后缀、状态后缀的标准化。

---

## 2. 类别前缀规范

| 前缀 | 含义 | 文件格式 | 示例 |
|------|------|----------|------|
| `card_` | 卡牌资产（牌面、牌背、牌框） | WebP / SVG | `card_deity_5_wukong_2x.webp` |
| `ui_` | UI 元素（按钮、面板、屏幕专属） | SVG / WebP / CSS | `ui_button_primary.svg` |
| `bg_` | 背景资产（场景背景） | WebP | `bg_table_ink_night_1920.webp` |
| `tex_` | 可平铺纹理 | WebP / PNG | `tex_ricepaper_512.webp` |
| `icon_` | 图标（功能/花色/牌类/箭头） | SVG | `icon_suit_spade_bamboo.svg` |
| `fx_` | 特效/粒子/动效 | WebM / PNG / WebP | `fx_play_ink_trail.webm` |
| `char_` | 高清角色立绘（过场/特写） | WebP | `char_deity_5_wukong_hd_2x.webp` |
| `font_` | 字体文件 | WOFF2 | `font_lxgw_wenkai.woff2` |

> **变更说明**：美术圣经 §9.5 原将纹理归入 `bg_`。本规范将可平铺纹理独立为 `tex_` 前缀，与场景大图 `bg_` 区分，便于管线分类处理。

---

## 3. 完整命名模式

### 3.1 通用命名模式

```
{prefix}_{type}_{identifier}_{variant}_{resolution}.{ext}
```

| 字段 | 必填 | 说明 | 取值示例 |
|------|------|------|----------|
| `prefix` | 是 | 类别前缀 | card / ui / bg / tex / icon / fx / char / font |
| `type` | 是 | 子类型/牌类代码 | deity / monster / master / skill / special / wild / button / panel / suit / func / type / arrow / particle ... |
| `identifier` | 是 | 唯一标识（点数+角色 / 用途 / 编号） | 5_wukong / K_niuhorn / primary / spade_bamboo / play_ink_trail |
| `variant` | 否 | 变体/状态/场景 | hd / cw / tier0 / stamp / vanish ... |
| `resolution` | 位图必填 | 分辨率档 | 1x / 2x / 3x（矢量资产省略） |
| `ext` | 是 | 文件扩展名 | webp / svg / png / woff2 / webm / css |

### 3.2 牌类代码（type 字段固定值）

| 牌类 | type 代码 | 对应 CardType |
|------|-----------|--------------|
| 神仙牌 | `deity` | DIVINE |
| 妖怪牌 | `monster` | MONSTER |
| 师傅牌 | `master` | MASTER |
| 技能牌 | `skill` | SKILL |
| 特殊牌 | `special` | SPECIAL |
| 万能牌 | `wild` | WILD |
| 牌背 | `back` | — |
| 牌框 | `frame` | — |

### 3.3 点数标识（identifier 字段）

| 面值 | 标识 | 说明 |
|------|------|------|
| A | `A` | 技能牌跳过 |
| 2 | `2` | 技能牌翻转 |
| 3 | `3` | 沙僧 |
| 4 | `4` | 小钻风 |
| 5 | `5` | 悟空 |
| 6 | `6` | 黑熊精 |
| 7 | `7` | 黄风怪 |
| 8 | `8` | 八戒 |
| 9 | `9` | 红孩儿 |
| 10 | `10` | 唐僧 |
| J | `J` | 蜘蛛精 |
| Q | `Q` | 白骨精 |
| K | `K` | 牛魔王 |
| 大王 | `BIG` | 如来佛祖 |
| 小王 | `SMALL` | 观音菩萨 |
| 听用 | `WILD` | 如意棱镜 |

### 3.4 分辨率后缀

| 后缀 | 含义 | 适用 |
|------|------|------|
| `_1x` | 基础分辨率 | 位图 |
| `_2x` | Retina 分辨率（制作基准） | 位图 |
| `_3x` | 高 DPR 分辨率（按需） | 位图 |
| （省略） | 矢量自适应 | SVG / CSS |
| `_hd` | 高清立绘变体 | char_ 资产 |

---

## 4. 卡牌资产命名

### 4.1 牌面图

```
card_{牌类}_{点数}_{角色拼音}_{分辨率}.webp
```

**示例**：
- `card_deity_5_wukong_2x.webp` — 神仙牌 5 孙悟空 2x
- `card_deity_8_bajie_1x.webp` — 神仙牌 8 猪八戒 1x
- `card_monster_K_niuhorn_2x.webp` — 妖怪牌 K 牛魔王基础图 2x（无花色角标）
- `card_monster_Q_bone_2x.webp` — 妖怪牌 Q 白骨精 2x
- `card_master_10_tangseng_2x.webp` — 师傅牌 10 唐僧 2x
- `card_skill_A_skip_2x.webp` — 技能牌 A 跳过 2x
- `card_skill_2_flip_2x.webp` — 技能牌 2 翻转 2x
- `card_special_BIG_buddha_2x.webp` — 特殊牌 大王 如来 2x
- `card_special_SMALL_guanyin_2x.webp` — 特殊牌 小王 观音 2x
- `card_wild_WILD_prism_2x.webp` — 万能牌 听用 棱镜 2x

### 4.2 卡牌背面

```
card_back_unified_{分辨率}.webp
```

**示例**：
- `card_back_unified_1x.webp`
- `card_back_unified_2x.webp`
- `card_back_unified_3x.webp`

### 4.3 花色角标（妖怪牌专用，与 UI 图标共用）

```
icon_suit_{花色}_{国风形态}.svg
```

| 花色 | 形态 | 文件名 |
|------|------|--------|
| 黑桃 spade | 竹叶 bamboo | `icon_suit_spade_bamboo.svg` |
| 红桃 heart | 莲蕾 lotus | `icon_suit_heart_lotus.svg` |
| 梅花 club | 三瓣梅 plum | `icon_suit_club_plum.svg` |
| 方块 diamond | 宝钻 token | `icon_suit_diamond_token.svg` |

### 4.4 牌框模板

```
card_frame_{牌类}.svg
```

**示例**：
- `card_frame_deity.svg`
- `card_frame_monster.svg`
- `card_frame_master.svg`
- `card_frame_skill.svg`
- `card_frame_special.svg`
- `card_frame_wild.svg`

### 4.5 高清角色立绘（Phase 2 可选）

```
char_{牌类}_{点数}_{角色拼音}_hd_{分辨率}.webp
```

**示例**：
- `char_deity_5_wukong_hd_2x.webp`
- `char_special_BIG_buddha_hd_2x.webp`

---

## 5. UI 资产命名

### 5.1 按钮

```
ui_button_{类型}_{状态}.svg
```

| 类型 | 文件名（Default） |
|------|-------------------|
| 主按钮 | `ui_button_primary.svg` |
| 危险按钮 | `ui_button_danger.svg` |
| 次要按钮 | `ui_button_secondary.svg` |
| 图标按钮 | `ui_button_icon.svg` |
| 技能按钮 | `ui_button_skill.svg` |

**状态后缀**（追加在类型后）：
- `ui_button_primary_hover.svg`
- `ui_button_primary_active.svg`
- `ui_button_primary_disabled.svg`
- `ui_button_primary_loading.svg`

> 若按钮以 CSS 实现，状态以 CSS 类名表达（`.btn-primary:hover`），不产生独立文件。

### 5.2 面板装饰

```
ui_panel_{类型}.svg
```

**示例**：
- `ui_panel_scroll_top.svg`
- `ui_panel_scroll_bottom.svg`
- `ui_panel_divider_gold.svg`
- `ui_overlay_mask.svg`
- `ui_tooltip_bubble.svg`

### 5.3 屏幕专属资产

```
ui_screen_{屏幕编号}_{标识}.svg
```

**示例**：
- `ui_screen_s1_title_logo.svg` — S1 标题字效
- `ui_screen_s4_invite_code_badge.svg` — S4 邀请码徽章
- `ui_screen_s5_seat_player_card.svg` — S5 玩家座位卡
- `ui_screen_s5_playarea_spotlight.svg` — S5 出牌区聚光
- `ui_screen_s5_turn_indicator_halo.svg` — S5 回合光环
- `ui_screen_s7_result_trophy.svg` — S7 奖杯
- `ui_screen_s8_spectator_status_banner.svg` — S8 观战状态条

> 屏幕编号 S1-S8 对应 UX 规格 §2.1 屏幕清单。

### 5.4 提示卡图示

```
ui_hint_{标识}.svg
```

**示例**：
- `ui_hint_triangle_cycle.svg`
- `ui_hint_skill_special_cover.svg`
- `ui_hint_wild_transform.svg`
- `ui_hint_suit_order.svg`
- `ui_hint_skill_effect.svg`
- `ui_hint_arrow_cloud.svg`

### 5.5 业障 / 功德元素

```
ui_karma_{元素}_{变体}.svg
```

**示例**：
- `ui_karma_seal_tier0.svg` — 功德圆满佛光
- `ui_karma_seal_tier1.svg` — 轻微业障淡红印
- `ui_karma_seal_tier2.svg` — 中度业障红印
- `ui_karma_seal_tier3.svg` — 深重业障妖气
- `ui_karma_aura_gold.svg` — 功德金光
- `ui_karma_escaped_badge.svg` — 脱身标识

---

## 6. 图标资产命名

### 6.1 功能图标

```
icon_func_{功能}.svg
```

**示例**：
- `icon_func_play.svg`
- `icon_func_pass.svg`
- `icon_func_skill.svg`
- `icon_func_room.svg`
- `icon_func_settings.svg`
- `icon_func_help.svg`
- `icon_func_chat.svg`
- `icon_func_online.svg`
- `icon_func_offline.svg`
- `icon_func_turn.svg`
- `icon_func_skip.svg`
- `icon_func_flip.svg`

### 6.2 牌类标识图标

```
icon_type_{牌类}_{形态}.svg
```

**示例**：
- `icon_type_deity_cloud.svg` — 祥云
- `icon_type_monster_eye.svg` — 妖眼
- `icon_type_master_lotus.svg` — 莲花
- `icon_type_skill_hexagram.svg` — 法阵六芒星
- `icon_type_special_wheel.svg` — 法轮
- `icon_type_wild_prism.svg` — 棱镜

### 6.3 方向箭头

```
icon_arrow_{方向}.svg
```

**示例**：
- `icon_arrow_cw.svg` — 顺时针
- `icon_arrow_ccw.svg` — 逆时针

---

## 7. 背景与纹理命名

### 7.1 场景背景

```
bg_{场景}_{变体}_{尺寸或分辨率}.webp
```

**示例**：
- `bg_table_ink_night_1920.webp` — 牌桌水墨夜景 桌面版
- `bg_table_ink_night_750.webp` — 牌桌水墨夜景 移动版
- `bg_menu_ink_flow_1920.webp` — 主菜单水墨流动 桌面版
- `bg_room_hall_mist_1920.webp` — 房间大厅云雾
- `bg_endgame_dark_1920.webp` — 终局变暗
- `bg_victory_aurora_1920.webp` — 胜利金光

> 背景以**宽度像素**为后缀（1920 桌面 / 750 移动），不用 1x/2x/3x，因背景按视口自适应缩放。

### 7.2 可平铺纹理

```
tex_{纹理类型}_{尺寸}.webp
```

**示例**：
- `tex_ricepaper_512.webp` — 宣纸纹理 512×512
- `tex_silk_512.webp` — 绢丝纹理 512×512
- `tex_goldfoil_512.webp` — 金箔纹理 512×512

---

## 8. 动效与粒子命名

### 8.1 动效资产

```
fx_{类别}_{标识}.webm
fx_{类别}_{标识}.png   （序列帧降级）
```

**类别前缀**：
| 类别 | 前缀 | 说明 |
|------|------|------|
| 卡牌动效 | `fx_card_` | 出牌/翻牌 |
| 技能动效 | `fx_skill_` | A/2 效果 |
| 计分动效 | `fx_karma_` | 业障/功德 |
| 回合动效 | `fx_turn_` | 回合切换 |
| 终局动效 | `fx_endgame_` | 终局变化 |
| 克制动效 | `fx_counter_` | 克制光效 |
| 万能动效 | `fx_wild_` | 万能牌动画 |

**示例**：
- `fx_card_play_ink_trail.webm` — 出牌水墨拖尾
- `fx_card_flip_3d.webm` — 翻牌3D
- `fx_skill_skip_vanish.webm` — A隐身波纹
- `fx_skill_skip_stamp.webm` — A跳过印章
- `fx_skill_flip_world.webm` — 2乾坤颠倒
- `fx_skill_flip_arrow.webm` — 2方向箭头反转
- `fx_karma_seal_burn.webm` — 业障烙入
- `fx_karma_gold_rise.webm` — 金光上升
- `fx_karma_aura_burst.webm` — 功德圆满
- `fx_turn_halo_transfer.webm` — 回合光环转移
- `fx_endgame_dim.webm` — 终局变暗
- `fx_counter_deity_monster.webm` — 神仙克妖怪
- `fx_counter_wild_any.webm` — 万能克任意
- `fx_wild_prism_rotate.webm` — 棱镜旋转
- `fx_wild_gradient_flow.webm` — 幻彩流动
- `fx_wild_transform_morph.webm` — 化身变换

> 简单循环动效（脉冲/渐变）以 Canvas 程序化实现，不产出文件；复杂叙事动效产出 WebM + PNG 序列帧降级。

### 8.2 粒子贴图

```
fx_particle_{形态}_{尺寸}.png
```

**示例**：
- `fx_particle_soft_64.png` — 软边圆 64×64
- `fx_particle_soft_128.png` — 软边圆 128×128
- `fx_particle_ink_dot_32.png` — 墨点 32×32
- `fx_particle_gold_spark_48.png` — 金星 48×48

---

## 9. 字体命名

```
font_{字体缩写}.woff2
```

| 字体 | 缩写 | 文件名 |
|------|------|--------|
| 霞鹜文楷 | lxgw_wenkai | `font_lxgw_wenkai.woff2` |
| 思源黑体 | source_han_sans | `font_source_han_sans.woff2` |
| 思源宋体 | source_han_serif | `font_source_han_serif.woff2` |
| JetBrains Mono | jbmono | `font_jbmono.woff2` |

> 若同一字体分多子集（如标题字子集、正文字子集），追加子集标识：`font_lxgw_wenkai_title.woff2`。

---

## 10. 目录结构

```
assets/
├── cards/
│   ├── deity/          # 神仙牌
│   ├── monster/       # 妖怪牌基础图
│   ├── master/        # 师傅牌
│   ├── skill/         # 技能牌
│   ├── special/       # 特殊牌
│   ├── wild/          # 万能牌
│   ├── back/          # 牌背
│   └── frames/        # 牌框模板
├── ui/
│   ├── buttons/       # 按钮
│   ├── panels/        # 面板装饰
│   ├── screens/       # 屏幕专属
│   ├── hints/         # 提示卡图示
│   └── karma/         # 业障/功德
├── icons/
│   ├── suits/         # 花色图标
│   ├── func/          # 功能图标
│   ├── types/         # 牌类标识
│   └── arrows/        # 方向箭头
├── backgrounds/       # 场景背景
├── textures/          # 可平铺纹理
├── fx/
│   ├── cards/         # 卡牌动效
│   ├── skills/        # 技能动效
│   ├── karma/         # 计分动效
│   ├── turn/          # 回合动效
│   ├── endgame/       # 终局动效
│   ├── counter/       # 克制光效
│   ├── wild/          # 万能动效
│   └── particles/     # 粒子贴图
├── chars/             # 高清角色立绘（Phase 2）
└── fonts/             # 字体
```

> 目录分类与命名前缀对应，便于资产管线按目录批量处理。

---

## 11. 命名约定细则

### 11.1 角色拼音规范

角色名使用英文拼音/意译，全小写，单词间无分隔（单段）：

| 角色 | 拼音标识 |
|------|----------|
| 孙悟空 | `wukong` |
| 猪八戒 | `bajie` |
| 沙僧 | `shaseng` |
| 唐僧 | `tangseng` |
| 牛魔王 | `niuhorn`（niu + horn，意译"牛角"） |
| 白骨精 | `bone` |
| 蜘蛛精 | `spider` |
| 红孩儿 | `redboy` |
| 黄风怪 | `yellowwind` |
| 黑熊精 | `bear` |
| 小钻风 | `scout` |
| 如来佛祖 | `buddha` |
| 观音菩萨 | `guanyin` |

### 11.2 引用约定

- 代码中引用资产使用**相对路径 + 完整文件名**，不含分辨率后缀的硬编码（分辨率由加载器按 DPR 动态选择）。
- 资产清单的**资产 ID**（如 `C-D-01`）用于文档追踪，不直接用于文件名；文件名以语义命名为准。
- 妖怪牌运行时合成：代码引用 `card_monster_K_niuhorn_{res}.webp` 基础图 + `icon_suit_spade_bamboo.svg` 角标，由 Canvas 叠加。

### 11.3 版本与迭代

- 资产迭代不改文件名，通过版本管理（git）追踪变更。
- 若资产语义变更（如换角色），新建文件并废弃旧文件，在资产清单标注废弃。
- 命名规范本身迭代时，同步更新美术圣经 §9.5 与本文档版本号。

### 11.4 禁止项

- 禁止使用：中文、空格、大写字母（BIG/SMALL/A/J/Q/K 等点数标识除外——这些是约定常量）、特殊符号、连字符（`-`）作为分词。
- 禁止使用模糊命名：`card_01.webp`、`temp.png`、`final_v2.webp`。
- 禁止同义异名：同一资产不得有两个文件名。

> **例外**：点数标识 `A`/`J`/`Q`/`K`/`BIG`/`SMALL`/`WILD` 保留大写，因其为扑克面值约定常量，便于代码枚举匹配。其余字段全小写。

---

## 12. 示例速查表

| 资产 | 文件名 |
|------|--------|
| 神仙牌5悟空 2x | `card_deity_5_wukong_2x.webp` |
| 妖怪牌K牛魔王 1x | `card_monster_K_niuhorn_1x.webp` |
| 师傅牌10唐僧 3x | `card_master_10_tangseng_3x.webp` |
| 技能牌A跳过 2x | `card_skill_A_skip_2x.webp` |
| 特殊牌大王如来 2x | `card_special_BIG_buddha_2x.webp` |
| 万能牌听用 2x | `card_wild_WILD_prism_2x.webp` |
| 统一牌背 2x | `card_back_unified_2x.webp` |
| 黑桃花色角标 | `icon_suit_spade_bamboo.svg` |
| 神仙牌框模板 | `card_frame_deity.svg` |
| 主按钮 hover 态 | `ui_button_primary_hover.svg` |
| 卷轴面板顶饰 | `ui_panel_scroll_top.svg` |
| S5 出牌区聚光 | `ui_screen_s5_playarea_spotlight.svg` |
| 三角克制图示 | `ui_hint_triangle_cycle.svg` |
| 业障印记中度档 | `ui_karma_seal_tier2.svg` |
| 设置功能图标 | `icon_func_settings.svg` |
| 神仙牌类标识 | `icon_type_deity_cloud.svg` |
| 顺时针方向箭头 | `icon_arrow_cw.svg` |
| 牌桌水墨背景桌面 | `bg_table_ink_night_1920.webp` |
| 宣纸纹理 | `tex_ricepaper_512.webp` |
| 出牌水墨拖尾动效 | `fx_card_play_ink_trail.webm` |
| 软边粒子 64 | `fx_particle_soft_64.png` |
| 霞鹜文楷字体 | `font_lxgw_wenkai.woff2` |
| 悟空高清立绘 2x | `char_deity_5_wukong_hd_2x.webp` |

---

> **文档结束** — 本命名规范为 Phase 4 产出。所有美术资产须严格遵循本规范，资产管线须按本规范校验文件名，不合规资产拒绝入库。
