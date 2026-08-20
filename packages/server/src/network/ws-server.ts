/**
 * EP-06-01：WebSocket 服务端（基于 ws 8.x，HTTP + WebSocket 混合服务）
 *
 * 职责：
 *   - 监听端口，连接建立时注册 connectionId
 *   - message 事件 → 消息分发器（JSON 反序列化 + Zod 校验 + 路由）
 *   - close / error 事件 → 掉线处理（幂等）
 *   - HTTP 层：GET /health 健康检查 + 静态文件服务（STATIC_DIR 设置时启用）
 *
 * 心跳由 HeartbeatManager 独立管理，本类只负责连接生命周期。
 *
 * 部署改造（Render.com 方案 A）：将纯 WebSocket 服务改为挂载在 node:http
 * server 上的混合服务，WebSocket 限定 /ws 路径，静态文件走 HTTP 请求事件，
 * 二者同域共存、互不冲突。
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Server } from 'node:http'

import { WebSocket, WebSocketServer } from 'ws'

import { createStaticHandler, type StaticHandler } from '../static-server'

import type { ConnectionManager } from './connection-manager'
import type { MessageDispatcher } from './message-dispatcher'

export interface WsServerDeps {
  connections: ConnectionManager
  dispatcher: MessageDispatcher
  onDisconnect: (connectionId: string) => void
}

export interface WsServerHandle {
  start: () => Promise<void>
  stop: () => Promise<void>
  port: () => number
}

export function createWsServer(
  deps: WsServerDeps,
  port: number,
  staticDir: string | undefined = process.env.STATIC_DIR,
): WsServerHandle {
  let wss: WebSocketServer | null = null
  let httpServer: Server | null = null

  return {
    async start(): Promise<void> {
      if (httpServer) return

      // STATIC_DIR 未设置时不启用静态服务（开发/测试行为不变）
      const staticHandler: StaticHandler | null = staticDir
        ? createStaticHandler(staticDir)
        : null

      httpServer = createServer((req, res) => {
        handleHttpRequest(req, res, staticHandler)
      })

      wss = new WebSocketServer({ server: httpServer, path: '/ws' })

      wss.on('connection', (ws: WebSocket) => {
        const conn = deps.connections.register(ws)

        ws.on('message', (data: Buffer) => {
          deps.dispatcher.handle(conn.connectionId, data.toString('utf-8'))
        })
        ws.on('close', () => deps.onDisconnect(conn.connectionId))
        ws.on('error', () => {
          // 连接级错误：由 close 事件统一走掉线处理（错误后 ws 必然 close）
        })
      })

      const server = httpServer
      await new Promise<void>((resolve, reject) => {
        const onError = (err: Error): void => {
          console.error('[server] 服务器错误:', err)
          reject(err)
        }
        server.once('listening', () => {
          server.removeListener('error', onError)
          resolve()
        })
        server.once('error', onError)
        server.listen(port)
      }).catch((err) => {
        // 端口被占用等致命错误：停止监听并抛出
        wss?.close()
        wss = null
        server.close()
        httpServer = null
        throw err
      })
    },

    async stop(): Promise<void> {
      if (!httpServer) return
      deps.connections.closeAll()
      const server = httpServer
      const ws = wss
      wss = null
      httpServer = null
      // 先关闭 WS 服务（终结客户端并移除 upgrade 监听），再关闭 HTTP 服务
      ws?.close()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },

    port(): number {
      if (!httpServer) return port
      const addr = httpServer.address()
      return typeof addr === 'object' && addr !== null ? addr.port : port
    },
  }
}

/** HTTP 请求处理：/health 健康检查 + 静态文件（未启用静态服务时返回 404） */
function handleHttpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  staticHandler: StaticHandler | null,
): void {
  const pathname = (req.url ?? '/').split('?')[0]
  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ status: 'ok' }))
    return
  }

  if (staticHandler) {
    void staticHandler(req, res)
    return
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not Found')
}
