/**
 * 静态文件服务（部署改造：Render.com 方案 A 单服务同域部署）
 *
 * 职责：
 *   - 从指定目录（STATIC_DIR，即 client 构建产物 dist）提供静态文件
 *   - SPA fallback：无扩展名路径（前端路由）返回 index.html
 *   - 路径安全：防止目录穿越（../ 逃逸出静态目录）
 *   - MIME 类型映射 + 404 处理
 *
 * 说明：本模块仅处理静态资源；/health 健康检查由 ws-server.ts 的 HTTP 层负责。
 */
import { readFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'

/** 静态资源 MIME 类型映射（覆盖 client dist 常见产物） */
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
}

export type StaticHandler = (req: IncomingMessage, res: ServerResponse) => void

/**
 * 创建静态文件请求处理器。
 *
 * @param staticDir 静态资源根目录（绝对路径或相对 CWD 的路径）
 * @returns 处理单个 HTTP 请求的函数
 */
export function createStaticHandler(staticDir: string): StaticHandler {
  const root = path.resolve(staticDir)
  const indexFile = path.join(root, 'index.html')

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Method Not Allowed')
      return
    }

    // 解析并解码路径（解码失败视为非法请求）
    let pathname: string
    try {
      pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Bad Request')
      return
    }

    // 目录穿越防护：'.' + pathname 先抵消前导斜杠的绝对路径语义，再解析到静态目录内
    const filePath = path.resolve(root, '.' + pathname)
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Forbidden')
      return
    }

    // SPA fallback：无扩展名的路径（前端路由 /room/xxx 等）一律返回 index.html
    const hasExtension = path.extname(pathname) !== ''
    const target = hasExtension ? filePath : indexFile

    try {
      let resolved = target
      const info = await stat(resolved)
      // 目录请求（如 /）→ 目录内 index.html
      if (info.isDirectory()) {
        resolved = path.join(resolved, 'index.html')
        await stat(resolved)
      }

      const body = await readFile(resolved)
      const ext = path.extname(resolved).toLowerCase()
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Content-Length': body.length,
      })
      res.end(body)
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
    }
  }
}
