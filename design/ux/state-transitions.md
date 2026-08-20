# UX 细化文档 2：状态转换规格

> 文档编号：UX-STATE-002  
> 系统：状态转换规格（State Transitions）  
> 策划：文策渊（design-strategist）  
> 依赖：GDD-6 UX规格系统、GDD-1~5 全系统 GDD、美术圣经 v1.2  
> 评审强度：Full  
> 状态：待评审  
> 最后更新：2026-08-17

---

## 0. 文档说明

本文档定义游戏中所有视觉与逻辑状态的**枚举值、转换条件、转换方向与视觉表现**。状态转换是交互流程（`interaction-flows.md`）的底层支撑——交互流程描述"做什么"，状态转换描述"从什么态到什么态"。

本文档分四大类状态：
1. **牌的视觉状态**（手牌 6 种状态）
2. **玩家状态**（在线/掉线/重连/脱身/观战）
3. **回合状态**（玩家视角的回合阶段）
4. **UI 面板状态**（屏幕与面板的显隐/模态状态）

所有视觉表现均引用美术圣经 v1.2 色值与动效规格。

---

## 1. 牌的视觉状态转换

### 1.1 状态枚举

```typescript
enum CardVisualState {
  UNPLAYABLE   = 'UNPLAYABLE',   // 不可出（无法压制 topCard）
  PLAYABLE     = 'PLAYABLE',     // 可出（能压制 topCard）
  SKILL        = 'SKILL',        // 技能牌（任何时候可出）
  WILD         = 'WILD',         // 万能牌（可化身）
  SELECTED     = 'SELECTED',     // 选中（待确认出牌）
  WILD_TRANSFORMED = 'WILD_TRANSFORMED', // 万能牌已化身（选中态变体）
}
```

> **说明**：「当前出牌玩家」是玩家座位的状态，非牌的状态，见第 2 节。手牌区中每张牌独立维护其视觉状态。

### 1.2 状态视觉表现汇总

| 状态 | 不透明度 | 边框/光效 | 位移 | 角标 | 色彩引用 |
|------|----------|-----------|------|------|----------|
| UNPLAYABLE | 0.4 | 灰度滤镜 50% | 下沉 0px | 无 | 灰度 |
| PLAYABLE | 1.0 | 类型色边框光晕（呼吸） | 上浮 8px | 无 | 牌类主色（§2.2） |
| SKILL | 1.0 | 青绿脉冲光效 | 上浮 8px | "随时可出" | 翡翠绿 `#27AE60` |
| WILD | 1.0 | 虹光流动边框 | 上浮 8px | "万能" | 幻彩渐变 `#8E44AD→#16A085→#F39C12` |
| SELECTED | 1.0 | 鎏金描边 2px | 上浮 16px + 缩放 1.05 | 保留原角标 | 暗金 `#D4AC0D` |
| WILD_TRANSFORMED | 1.0 | 鎏金描边 + 虹光保留标记 | 上浮 16px + 缩放 1.05 | "化身" + 化身目标角标 | 化身目标牌色 + 虹光角标 |

### 1.3 状态转换图

```
                    ┌─────────────────────────────────────────┐
                    │         (收到 TURN_NOTIFICATION)          │
                    │     服务端下发 playableCardIds            │
                    └──────────────┬──────────────────────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │   按 playableCardIds 与牌属性判定    │
                    └──┬──────────┬──────────┬─────┘
                       │          │          │
              不在列表  │   在列表  │  技能牌   │  万能牌
                       │          │          │
                       ▼          ▼          ▼
                  UNPLAYABLE   PLAYABLE    SKILL      WILD
                       │          │          │          │
                       │   玩家点击牌          │          │
                       │          │          │          │
                       │    ┌─────┴─────┐    │          │
                       │    │           │    │          │
                       │    ▼           ▼    ▼          ▼
                       │  SELECTED  SELECTED  SELECTED  弹出化身面板
                       │    │           │    │          │
                       │    │           │    │          │ 确认化身
                       │    │           │    │          ▼
                       │    │           │    │    WILD_TRANSFORMED
                       │    │           │    │          │
                       │  再次点击(取消)  │    │          │
                       │    │           │    │          │
                       └────┴───────────┴────┴──────────┘
                                   │
                          点击"出牌"按钮
                                   │
                                   ▼
                            (飞出动画→移除)
```

### 1.4 转换条件矩阵

| From → To | 触发条件 |
|-----------|----------|
| 任意 → UNPLAYABLE | 收到 `TURN_NOTIFICATION`，该牌 cardId 不在 `playableCardIds` 中，且非技能牌/万能牌 |
| 任意 → PLAYABLE | 收到 `TURN_NOTIFICATION`，该牌 cardId 在 `playableCardIds` 中，且非技能牌/万能牌 |
| 任意 → SKILL | 牌类型为 SKILL（任何时候可出，7.3） |
| 任意 → WILD | 牌 isWild=true（任何时候可出） |
| PLAYABLE/SKILL → SELECTED | 玩家点击该牌（非万能牌） |
| WILD → WILD_TRANSFORMED | 玩家在化身面板确认化身目标 |
| SELECTED → PLAYABLE/SKILL | 玩家再次点击该牌（取消选中） |
| WILD_TRANSFORMED → WILD | 玩家在化身面板点击"取消化身" |
| SELECTED/WILD_TRANSFORMED → 飞出 | 玩家点击"出牌"按钮，服务端校验通过 |
| 任意 → UNPLAYABLE（非自己回合） | 非当前出牌玩家时，所有手牌进入"不可交互"态（视觉同 UNPLAYABLE 但原因不同） |

### 1.5 非自己回合的手牌状态

当玩家**非当前出牌者**时，手牌区所有牌进入"不可交互"态：
- 视觉：不透明度 0.7（略高于 UNPLAYABLE 的 0.4，表示"不是不能出，而是还没轮到你"）
- 交互：点击无响应，悬停仍可上浮查看牌面（仅查看，不选中）
- 转换：收到属于自己的 `TURN_NOTIFICATION` 后，重新按 `playableCardIds` 判定各牌状态

### 1.6 万能牌化身后状态保留

万能牌确认化身后（WILD_TRANSFORMED），即使玩家取消选中再重新点击：
- 该牌仍保持化身后的牌面显示（视觉变换不回退）
- 重新点击进入 SELECTED 态时，描边为鎏金，但保留虹光"化身"角标
- 玩家可通过化身面板的"取消化身"按钮回退为 WILD 态（牌面变回万能牌）

### 1.7 状态重置时机

| 事件 | 手牌状态重置行为 |
|------|-----------------|
| 收到新的 `TURN_NOTIFICATION` | 全部手牌按新 `playableCardIds` 重新判定 |
| 收到 `STATE_PRIVATE`（新摸牌） | 新牌加入手牌，按当前是否自己回合判定状态 |
| 出牌成功（`PLAY_RESULT`） | 已出的牌从手牌移除，剩余牌重新判定 |
| 弃牌清场（`PASS_RESULT`）→ 新回合 | 若自己为新回合起始，全部牌变为 PLAYABLE（首牌无限制） |
| 游戏结束 | 全部手牌进入不可交互态，等待结算页 |

---

## 2. 玩家状态转换

### 2.1 状态枚举

```typescript
enum PlayerConnectionState {
  ONLINE       = 'ONLINE',       // 在线，正常参与
  RECONNECTING = 'RECONNECTING', // 掉线，正在重连中
  AUTO_PASSED  = 'AUTO_PASSED',  // 超时自动弃牌（座位保留，仍等待重连）
}

enum PlayerGameState {
  ACTIVE = 'ACTIVE',   // 活跃（未脱身，正常参与出牌）
  ESCAPED = 'ESCAPED', // 已脱身（手牌打完，观战中）
}
```

玩家完整状态 = 连接状态 × 游戏状态，组合如下：

| 组合 | 含义 | UI 表现 |
|------|------|--------|
| ONLINE × ACTIVE | 正常活跃玩家 | 正常头像 + 手牌数 + 业障值 |
| ONLINE × ESCAPED | 已脱身，在线观战 | 头像 + "✅ 已脱身"标 + 观战视角（S8） |
| RECONNECTING × ACTIVE | 掉线重连中 | 头像灰化 + "reconnecting"标 |
| RECONNECTING × ESCAPED | 脱身后掉线 | 头像灰化 + "已脱身"标 |
| AUTO_PASSED × ACTIVE | 超时弃牌，座位保留 | 头像灰化 + "⏰ 超时"标 |

### 2.2 连接状态转换图

```
                 ┌──────────────────┐
                 │      ONLINE      │
                 └────────┬─────────┘
                          │ 网络断开
                          ▼
                 ┌──────────────────┐
                 │   RECONNECTING   │
                 └────────┬─────────┘
                          │
                ┌─────────┴─────────┐
                │                   │
          重连成功(60s内)      60s超时未重连
                │                   │
                ▼                   ▼
           ONLINE            AUTO_PASSED
                                  │
                                  │ 重连成功
                                  ▼
                              ONLINE
                                  │
                          局末仍未重连
                                  ▼
                            (移出房间)
```

### 2.3 转换条件

| From → To | 触发条件 | 数据来源 |
|-----------|----------|----------|
| ONLINE → RECONNECTING | 客户端 WebSocket `onclose`/`onerror`，或服务端心跳超时 60s | GDD-5 §4.1 |
| RECONNECTING → ONLINE | 重连请求成功（reconnectToken 验证通过） | GDD-5 §4.2 |
| RECONNECTING → AUTO_PASSED | 出牌计时器 60s 超时，服务端执行 FORCE_PASS | GDD-5 §4.3 |
| AUTO_PASSED → ONLINE | 玩家在局末前重连成功 | GDD-5 §4.2 |
| AUTO_PASSED → 移出 | 局末结束仍未重连 | GDD-5 §4.2 |

### 2.4 游戏状态转换图

```
                 ┌──────────────────┐
                 │      ACTIVE      │
                 └────────┬─────────┘
                          │ 手牌打完（出牌后 handCardCount=0）
                          ▼
                 ┌──────────────────┐
                 │     ESCAPED      │
                 └────────┬─────────┘
                          │
                          │ 游戏结束
                          ▼
                    (进入结算页 S7)
```

### 2.5 脱身转换细节

| 阶段 | 行为 |
|------|------|
| 触发 | 出牌后服务端检测 `handCardCount === 0`（GDD-2 §6.1），调用 `applyEscape` |
| 标记 | isEscaped=true, isActive=false, escapeOrder 递增, escapedAt 记录 |
| 广播 | `← ESCAPE_NOTIFICATION`（playerSeat, escapeOrder, triggersEndgame） |
| 客户端 | 脱身玩家：手牌区替换为"已脱身"状态展示；切换至 S8 观战视角（7.4 已确认） |
| 终局检查 | 若 activePlayerCount 降至 2，triggersEndgame=true，进入终局（F5） |

### 2.6 观战视角（ESCAPED 玩家）权限矩阵

| 信息 | 可见 | 说明 |
|------|------|------|
| 场上出牌 | ✅ | 公共状态 |
| 各玩家手牌数量 | ✅ | 公共状态 |
| 各玩家业障分数 | ✅ | 公共状态 |
| 出牌方向 | ✅ | 公共状态 |
| 脱身状态 | ✅ | 公共状态 |
| 其他玩家手牌内容 | ❌ | 私有数据，脱身玩家无权查看（7.4） |
| 自己的原手牌 | ❌ | 已打出，不再显示 |
| 聊天频道 | ✅ | 聊天权限保留（7.4） |
| 出牌/弃牌操作 | ❌ | 无操作按钮（GDD-6 §2.9） |

### 2.7 视觉反馈

| 状态 | 头像表现 | 标签 |
|------|----------|------|
| ONLINE × ACTIVE | 正常彩色头像 + 印泥红光环（若当前出牌者） | 无 |
| ONLINE × ESCAPED | 彩色头像 + 金色佛光环绕（业障值=0 时） | "✅ 已脱身"（暗金） |
| RECONNECTING | 灰度 50% + 半透明 | "🔌 重连中"（月白） |
| AUTO_PASSED | 灰度 50% + 半透明 | "⏰ 超时弃牌"（朱砂红） |

---

## 3. 回合状态转换（玩家视角）

### 3.1 状态枚举

```typescript
enum TurnState {
  WAITING      = 'WAITING',      // 等待他人出牌（非自己回合）
  MY_TURN      = 'MY_TURN',      // 轮到自己出牌（未操作）
  PLAYING      = 'PLAYING',      // 出牌动画/请求处理中
  PASS_CONFIRM = 'PASS_CONFIRM', // 弃牌确认弹窗显示中
  RESOLVING    = 'RESOLVING',    // 弃牌/技能效果处理中（等待服务端）
}
```

### 3.2 状态转换图

```
        ┌─────────────────────────────────────────────┐
        │                  WAITING                     │
        │       (等待他人出牌，观看动画)                 │
        └────────────────────┬────────────────────────┘
                             │ 收到 TURN_NOTIFICATION
                             ▼
        ┌─────────────────────────────────────────────┐
        │                  MY_TURN                     │
        │    (倒计时启动 60s，手牌区高亮可出牌)          │
        └──────┬──────────────────────┬───────────────┘
               │                      │
        玩家点击牌+出牌          玩家点击"不出牌"
               │                      │
               ▼                      ▼
        ┌──────────┐          ┌──────────────┐
        │ PLAYING  │          │ PASS_CONFIRM │
        │ (请求中) │          │ (确认弹窗)    │
        └────┬─────┘          └──────┬───────┘
             │                       │
      服务端 │                 确认   │ 取消
      PLAY_  │              弃牌     │
      RESULT │                │      │
             │                ▼      │ MY_TURN
             │         ┌──────────┐  │
             │         │RESOLVING │  │
             │         │(弃牌处理)│  │
             │         └────┬─────┘  │
             │              │        │
             ▼              ▼        │
        ┌────────────────────────┐   │
        │      WAITING           │◄──┘
        │ (出牌权转给下一位)       │
        └────────────────────────┘
```

### 3.3 转换条件

| From → To | 触发条件 |
|-----------|----------|
| WAITING → MY_TURN | 收到属于自己的 `TURN_NOTIFICATION` |
| MY_TURN → PLAYING | 玩家点击"出牌"，发送 `ACTION_PLAY` |
| MY_TURN → PASS_CONFIRM | 玩家点击"不出牌"按钮 |
| PASS_CONFIRM → MY_TURN | 玩家点击"取消" |
| PASS_CONFIRM → RESOLVING | 玩家点击"确认不出牌"，发送 `ACTION_PASS` |
| PLAYING → WAITING | 收到 `PLAY_RESULT` 且自己非下一位出牌者 |
| PLAYING → MY_TURN | 收到 `PLAY_RESULT` 且技能牌 2 翻转后自己又获得出牌权（罕见） |
| RESOLVING → WAITING | 收到 `PASS_RESULT` 且自己非新回合起始（不可能，弃牌者必为新回合起始） |
| RESOLVING → MY_TURN | 收到 `PASS_RESULT` + `TURN_NOTIFICATION`（自己为新回合起始） |
| MY_TURN → RESOLVING | 倒计时 60s 超时，自动弃牌（不经过 PASS_CONFIRM） |

### 3.4 各状态 UI 表现

| 状态 | 手牌区 | 操作区 | 倒计时 | 顶栏 |
|------|--------|--------|--------|------|
| WAITING | 不可交互（0.7 透明度） | 隐藏出牌/弃牌按钮 | 不显示 | 显示"轮到 [玩家名] 出牌" |
| MY_TURN | 可交互，高亮可出牌 | 显示出牌/弃牌按钮 | 显示倒计时圆环 | 显示"轮到你出牌"（高亮） |
| PLAYING | 不可交互（请求处理中） | 按钮 Loading | 暂停 | 不变 |
| PASS_CONFIRM | 不可交互 | 弹窗覆盖 | 暂停 | 不变 |
| RESOLVING | 不可交互 | 按钮 Loading | 暂停 | 不变 |

### 3.5 倒计时行为

- **启动**：进入 MY_TURN 时启动 60s 倒计时圆环（GDD-5 §8.5）。
- **暂停**：进入 PLAYING/PASS_CONFIRM/RESOLVING 时暂停。
- **恢复**：若请求被服务端拒绝（如 `CANNOT_BEAT`），回到 MY_TURN，倒计时恢复（继续剩余时间）。
- **超时**：倒计时归零 → 自动进入 RESOLVING（发送 `ACTION_PASS`），不弹确认弹窗。
- **视觉**：详见 `edge-cases.md` EC-2（倒计时圆环 + 最后 10s 变红）。

---

## 4. UI 面板状态转换

### 4.1 屏幕状态枚举

```typescript
enum ScreenState {
  S1_MAIN_MENU    = 'S1_MAIN_MENU',     // 主菜单
  S2_CREATE_ROOM  = 'S2_CREATE_ROOM',   // 创建房间
  S3_JOIN_ROOM    = 'S3_JOIN_ROOM',     // 加入房间
  S4_LOBBY        = 'S4_LOBBY',         // 房间大厅
  S5_TABLE_HUD    = 'S5_TABLE_HUD',     // 牌桌 HUD（核心）
  S6_PAUSE        = 'S6_PAUSE',         // 暂停菜单
  S7_RESULT       = 'S7_RESULT',        // 结算页
  S8_SPECTATE     = 'S8_SPECTATE',      // 观战视角（脱身）
}
```

### 4.2 屏幕转换图

```
                    S1_MAIN_MENU
                   ╱            ╲
            创建房间            加入房间
                ╱                  ╲
        S2_CREATE_ROOM          S3_JOIN_ROOM
                ╲                  ╱
                 S4_LOBBY ◄────────
                    │
              (房主开始游戏)
                    │
                    ▼
              S5_TABLE_HUD ◄──────┐
                │       │         │
            暂停(P)  脱身     再来一局
                │       │         │
                ▼       ▼         │
          S6_PAUSE   S8_SPECTATE  │
                │       │         │
            继续/离开  游戏结束    │
                │       │         │
                ▼       ▼         │
          S5_TABLE_HUD  S7_RESULT─┘
                          │
                    返回大厅
                          │
                          ▼
                      S4_LOBBY
```

### 4.3 屏幕转换条件

| From → To | 触发条件 |
|-----------|----------|
| S1 → S2 | 点击"创建房间" |
| S1 → S3 | 点击"加入房间" |
| S2 → S4 | 房间创建成功（`ROOM_CREATED`） |
| S3 → S4 | 加入成功（`ROOM_JOINED`） |
| S2/S3 → S1 | 点击"返回" |
| S4 → S5 | `GAME_STARTING` + `STATE_PUBLIC`/`STATE_PRIVATE` |
| S5 → S6 | 点击暂停按钮 / 按 P 键 |
| S6 → S5 | 点击"继续游戏" / 按 P/ESC |
| S5 → S8 | 自己脱身（`ESCAPE_NOTIFICATION` 且为自己） |
| S8 → S7 | 游戏结束（`GAME_OVER`） |
| S5 → S7 | 游戏结束（`GAME_OVER`，未脱身玩家） |
| S7 → S4 | 点击"再来一局" / "返回大厅"（房间状态回 WAITING，GDD-5 §8.6） |
| S6 → S4 | 点击"离开房间"（离开游戏） |

### 4.4 模态面板状态

除屏幕切换外，S5 牌桌 HUD 上叠加多种模态/非模态面板：

```typescript
enum OverlayState {
  NONE              = 'NONE',              // 无叠加
  RESTRAINT_CARD    = 'RESTRAINT_CARD',    // 克制提示卡
  WILD_TRANSFORM    = 'WILD_TRANSFORM',    // 万能牌化身面板
  PASS_CONFIRM      = 'PASS_CONFIRM',      // 弃牌确认弹窗
  ENDGAME_PASS_CONFIRM = 'ENDGAME_PASS_CONFIRM', // 终局弃牌确认
  PAUSE             = 'PAUSE',             // 暂停菜单
  TUTORIAL_BUBBLE   = 'TUTORIAL_BUBBLE',   // 新手引导气泡（非模态）
  RECONNECT_BANNER  = 'RECONNECT_BANNER',  // 重连横幅（非模态）
  CHAT              = 'CHAT',              // 聊天面板（非模态）
}
```

### 4.5 面板叠加规则

| 面板 | 模态？ | 可与其他面板共存？ | 优先级 |
|------|--------|-------------------|--------|
| PAUSE | 模态 | 否（独占） | 最高 |
| PASS_CONFIRM | 模态 | 否 | 高 |
| ENDGAME_PASS_CONFIRM | 模态 | 否 | 高 |
| WILD_TRANSFORM | 模态 | 否 | 高 |
| RESTRAINT_CARD | 半模态 | 可与 TUTORIAL_BUBBLE 共存 | 中 |
| TUTORIAL_BUBBLE | 非模态 | 可与多数共存 | 低 |
| RECONNECT_BANNER | 非模态 | 可与所有共存 | 低（顶部横幅） |
| CHAT | 非模态 | 可与多数共存 | 低 |

### 4.6 面板状态转换

```
NONE ──点击克制提示──→ RESTRAINT_CARD ──关闭/ESC──→ NONE
  │                                                       
  ├──点击万能牌──→ WILD_TRANSFORM ──确认/取消──→ NONE
  │                                                       
  ├──点击不出牌──→ PASS_CONFIRM ──确认/取消──→ NONE / RESOLVING
  │                                                       
  ├──点击暂停/P──→ PAUSE ──继续/ESC──→ NONE
  │                                                       
  ├──(新手触发)──→ TUTORIAL_BUBBLE ──跳过/自动──→ NONE
  │                                                       
  └──(网络断开)──→ RECONNECT_BANNER ──重连成功──→ NONE
```

### 4.7 克制提示卡面板的特殊行为

克制提示卡（RESTRAINT_CARD）打开时（GDD-6 §3.3）：
- **本地暂停**：游戏画面暂停动画（仅本地，不暂停服务端——服务端仍在运行，倒计时仍在走）。
- **提示**：面板顶部显示"提示卡打开期间，出牌倒计时仍在继续"小字提示，避免玩家误以为时间暂停。
- **交互**：点击提示卡中某牌类 → 高亮该牌类在当前手牌中的牌（即使面板关闭后高亮保留 2s）。
- **ESC 关闭**：支持 ESC 键关闭，回到 NONE。

### 4.8 暂停菜单（PAUSE）的特殊行为

- **本地暂停**：暂停本地动画播放，但服务端游戏继续（其他玩家不受影响）。
- **风险提示**：暂停期间若轮到自己出牌，倒计时仍在走，可能超时。暂停菜单显示"暂停期间出牌计时继续，请注意超时"提示。
- **离开房间**：点击"离开房间"会弹出二次确认"确定离开？当前进度将丢失"，确认后断开连接返回 S1。

---

## 5. 跨状态一致性约束

### 5.1 状态来源权威性

| 状态类别 | 权威来源 | 客户端角色 |
|----------|----------|-----------|
| 牌视觉状态 | 服务端 `playableCardIds`（TURN_NOTIFICATION） | 仅展示，不高亮非法牌 |
| 玩家连接状态 | 服务端 isOnline（STATE_PUBLIC） | 本地掉线检测 + 服务端确认 |
| 玩家游戏状态 | 服务端 isEscaped/isActive（STATE_PUBLIC） | 仅展示 |
| 回合状态 | 服务端 currentPlayerSeat（STATE_PUBLIC） | 本地操作触发转换，服务端校验 |
| 屏幕状态 | 客户端根据消息自行管理 | 客户端权威（受服务端消息驱动） |

### 5.2 状态不一致恢复

当客户端检测到状态不一致时（GDD-5 §8.2）：
1. **心跳哈希不匹配**：客户端比对本地公共状态哈希与服务端心跳哈希，不一致时发送 `REQUEST_SNAPSHOT`。
2. **序列号跳跃**：消息序列号不连续时，请求全量快照。
3. **全量快照恢复**：收到 `STATE_SNAPSHOT` 后，客户端重建所有状态——手牌、公共状态、玩家状态、回合状态，UI 面板强制关闭所有模态面板回到 NONE，重新根据快照渲染。

### 5.3 状态转换的原子性

- 牌视觉状态、玩家状态、回合状态的转换应**原子化**：一次 `STATE_PUBLIC` 推送可能同时变更多个状态（如出牌导致脱身 + 出牌权转移 + 终局触发），客户端应一次性应用所有变更，避免中间态闪烁。
- 视觉动画可分阶段播放（先出牌动画、再脱身动画、再终局变暗），但逻辑状态应瞬间一致。

---

## 6. 状态转换与可访问性

### 6.1 状态变化的非视觉传达

为确保色盲玩家与屏幕阅读器用户能感知状态变化（可访问性 V-04 颜色不作为唯一手段）：

| 状态变化 | 非视觉补充 |
|----------|-----------|
| 牌可出/不可出 | 可出牌上浮 8px（位移差）+ 牌类图标；不可出牌下沉+灰度（不仅是颜色） |
| 轮到自己 | 顶栏文字"轮到你出牌" + 倒计时圆环（形状）+ aria-live 公告 |
| 方向翻转 | 顶栏箭头形状反转 + 文字"方向已翻转为逆时针" |
| 脱身 | "✅ 已脱身"文字标签 + aria-live 公告 |
| 掉线 | "🔌 重连中"文字标签 + 顶部横幅 |

### 6.2 动效关闭后的状态转换

当玩家开启"动效可关闭"（可访问性 M-04，`prefers-reduced-motion` 或手动开关）：
- 所有状态转换的**过渡动画**替换为即时切换（无过渡）。
- 状态变化仍通过**颜色、位移、文字标签**传达，不依赖动画。
- 例：出牌动画从"飞行 300ms + 落定"变为"瞬间出现在出牌区"；脱身从"金光大盛 500ms"变为"瞬间显示已脱身标签"。
- 倒计时圆环仍保留（功能性动效，非装饰性），但去掉最后 10s 的闪烁（改为持续红色）。

---

> **文档结束** — UX 细化文档 2 状态转换规格，待主理人评审。  
> 与 `interaction-flows.md`（交互流程）、`edge-cases.md`（边缘场景 UX）配套使用。
