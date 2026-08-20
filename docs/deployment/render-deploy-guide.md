# 西游斗牌 — Render.com 免费部署指南

> 方案 A：一个 Web Service 同时托管前端静态文件 + 后端 WebSocket（同域部署）
> 成本：免费（750 小时/月，512MB RAM，免信用卡）

---

## 一、前置条件

1. 一个 **GitHub 账号**（代码托管，免费）
2. 一个 **Render 账号**（render.com，用 GitHub 账号一键登录）

---

## 二、部署步骤（约 10 分钟）

### 第 1 步：把项目推送到 GitHub

```bash
cd C:\Users\foxhe\WorkBuddy\2026-08-17-11-11-50

# 初始化 git（如果还没有）
git init

# 添加并提交
git add .
git commit -m "xiyou-poker: 西游斗牌联机扑克桌游 v0.1"

# 在 GitHub 网页新建一个空仓库（如 xiyou-poker），然后关联并推送
git remote add origin https://github.com/你的用户名/xiyou-poker.git
git branch -M main
git push -u origin main
```

> 注意：确认 `.gitignore` 已忽略 `node_modules`、`dist`、`.vite` 等（项目里已有）。

### 第 2 步：在 Render 手动创建 Web Service（免费）

> ⚠️ 注意：不要用 Blueprint（render.yaml 蓝图）——那是付费功能。免费版只能手动创建 Web Service。

1. 登录 **render.com** → 点 **New +** → 选 **Web Service**（不是 Blueprint）
2. 授权 Render 访问你的 GitHub 仓库
3. 选择刚才推送的 `xiyoujiweb` 仓库
4. 按下面配置（**Instance Type 选 Free**）：

| 配置项 | 填写内容 |
|--------|---------|
| Name | `xiyou-poker`（随意） |
| Region | Singapore（离国内最近）或 Oregon |
| Branch | `main` |
| Runtime | Node（自动检测） |
| **Build Command** | `pnpm install && pnpm -r run build` |
| **Start Command** | `node packages/server/dist/index.js` |
| **Instance Type** | **Free**（0.1 CPU / 512MB） |

5. 点 **Advanced** → **Add Environment Variables**，添加 2 个变量：

| Key | Value |
|-----|-------|
| `STATIC_DIR` | `packages/client/dist` |
| `DISABLE_TURN_TIMER` | `0` |

> ⚠️ **重要**：千万不要设置 `NODE_ENV=production`！否则 pnpm 会跳过 devDependencies（tsup/vite 等构建工具），导致构建失败。

6. 点 **Create Web Service**，等待自动构建部署

### 第 3 步：等待部署完成

- 首次部署约 3-5 分钟（装依赖 + 构建）
- 完成后，Render 会给你一个链接：`https://xiyou-poker.onrender.com`

### 第 4 步：分享给朋友

- 打开 `https://xiyou-poker.onrender.com` → 输入昵称 → 创建房间 → 把邀请码发给朋友 → 一起玩！

---

## 三、重要注意事项

### ⚠️ 冷启动（免费版的代价）
- Render 免费版 **15 分钟无访问会休眠**
- 下次访问需 **30-50 秒冷启动**（第一次打开会转圈等待）
- **建议**：和朋友约好时间一起玩，第一个人打开后等几十秒，之后所有人秒连

### ⚠️ 国内访问
- Render 服务器在海外，**国内朋友访问可能较慢或不稳定**
- 如果朋友都在国内，建议改用腾讯云 CloudBase（国内节点）

### 环境变量说明
| 变量 | 值 | 作用 |
|------|-----|------|
| `STATIC_DIR` | `packages/client/dist` | 前端静态文件路径 |
| `DISABLE_TURN_TIMER` | `"0"` | 出牌超时 60s（生产开启） |

> ⚠️ 不要设置 `NODE_ENV=production`，否则 pnpm 跳过 devDependencies 导致构建失败。

---

## 四、部署后的架构

```
Render Web Service（一个服务，同域）
├── GET  :PORT/health     → 健康检查 {"status":"ok"}
├── GET  :PORT/           → 前端静态文件（React + 立绘 WebP）
├── GET  :PORT/cards/*    → 卡牌立绘图片
└── WS   :PORT/ws         → 游戏 WebSocket 连接
```

前端通过同源 `/ws` 自动连接后端，无需跨域配置。

---

## 五、常见问题

**Q: 为什么第一次打开要等很久？**
A: 免费版冷启动，15 分钟无人访问会休眠，唤醒需 30-50 秒。升级付费版（$7/月）可常驻。

**Q: 房间能容纳多少人？**
A: 2-12 人（创建房间时可选）。

**Q: 数据会丢吗？**
A: 当前版本无数据库（无账号系统，纯邀请码加入），房间和游戏状态都在内存，服务重启即清空。这是设计决策（房间邀请制，无持久化需求）。

**Q: 想更新代码怎么办？**
A: 本地改完 → `git push` → Render 自动重新构建部署（约 2-3 分钟）。
