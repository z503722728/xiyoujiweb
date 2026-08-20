/**
 * GDD-5 §1：服务端权威架构
 *
 * 西游斗牌 - WebSocket 服务端（EP-06 联机系统）
 *
 * 启动：pnpm --filter @xiyou/server dev (tsx watch)
 * 生产构建：pnpm --filter @xiyou/server build (tsup)
 */
import { createGameServer } from './server'

const PORT = Number(process.env.PORT) || 3000

const server = createGameServer({ port: PORT })

server.start().catch((err) => {
  console.error('[server] 启动失败:', err)
  process.exit(1)
})

// 优雅关闭
function shutdown(): void {
  console.log('\n[server] 正在关闭服务器...')
  server
    .stop()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[server] 关闭失败:', err)
      process.exit(1)
    })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
