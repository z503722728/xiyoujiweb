# 西游斗牌 · Xiyou Poker Studio

> **西游记在线联机扑克桌游** — pnpm monorepo 项目

## 项目结构

```
xiyou-poker/
├── packages/
│   ├── shared/         # 共享类型定义包（GDD-1~6 类型同源基础）
│   ├── game-core/      # 游戏核心纯函数（零 IO 依赖）
│   ├── client/         # 客户端（Vite + React 18 + Zustand）
│   └── server/         # 服务端（Node.js + ws + tsx）
├── tests/              # 单元测试
│   └── unit/
│       ├── shared/     # shared 包类型验证测试
│       └── game-core/  # game-core 纯函数测试
├── design/             # 设计文档
│   └── gdd/            # 游戏设计文档（GDD-1~6）
├── docs/               # 技术文档
│   └── architecture/   # 架构文档与 ADR
└── production/         # 制作文档
    ├── epics/          # Epic 与 Story 拆分
    ├── sprints/        # Sprint 计划
    └── test-strategy/  # 测试策略
```

## 环境要求

- **Node.js**: 20.x（见 `.nvmrc`）
- **包管理器**: pnpm 9.x
- **TypeScript**: 5.5+
- **代码风格**: ESLint 9 + Prettier 3（单引号、无分号、100 字符宽）

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式（同时启动 client:5173 与 server:3000）
pnpm dev

# 仅启动客户端
pnpm dev:client

# 仅启动服务端
pnpm dev:server

# 类型检查（4 个包）
pnpm typecheck

# 代码检查
pnpm lint
pnpm lint:fix

# 代码格式化
pnpm format
pnpm format:check

# 单元测试
pnpm test
pnpm test:unit:watch

# 构建所有包
pnpm build
```

## 端口分配

| 服务 | 端口 | 说明 |
|------|------|------|
| client (Vite) | 5173 | React HMR 开发服务器 |
| server (ws) | 3000 | WebSocket 游戏服务端 |

Vite 开发服务器已配置代理：客户端 `/ws` 请求自动转发到服务端 `:3000`。

## 质量门（M1）

| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `pnpm typecheck` | 4 包 0 error |
| Lint | `pnpm lint` | 0 error, 0 warning |
| 单元测试 | `pnpm test:unit` | 示例测试通过 |
| 构建 | `pnpm --filter shared build` | 成功 |
| 开发环境 | `pnpm dev` | client(:5173) + server(:3000) 同时启动 |

## 文档

- **GDD-1**: 牌堆系统（`design/gdd/card-deck-system.md`）
- **GDD-2**: 计分系统（`design/gdd/scoring-system.md`）
- **GDD-3**: 出牌系统（`design/gdd/play-system.md`）
- **GDD-4**: 回合流程系统（`design/gdd/turn-flow-system.md`）
- **GDD-5**: 联机系统（`design/gdd/multiplayer-system.md`）
- **GDD-6**: UX规格系统（`design/gdd/ux-spec-system.md`）

## License

MIT
