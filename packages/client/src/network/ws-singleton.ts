/**
 * EP-07-09：WebSocket 客户端单例
 *
 * 屏幕组件与 App 共享同一连接实例：
 *   - App 挂载时调用 ensureWsClient() 建立连接并订阅消息
 *   - 屏幕组件调用 getWsClient().send(...) 发送命令
 *   - 退出房间/测试收尾调用 disposeWsClient()
 *
 * 连接地址解析顺序：
 *   1. import.meta.env.VITE_WS_URL（测试/自定义网关）
 *   2. 当前页面同源 /ws（Vite dev 代理 → :3000）
 *   3. 兜底 ws://localhost:5173/ws
 */
import { createWsClient } from './ws-client'

import type { XiyouWsClient } from './ws-client'


let singleton: XiyouWsClient | null = null

/** 读取 VITE_WS_URL（防御性：import.meta.env 类型在部分 tsconfig 下不可用） */
function envWsUrl(): string | undefined {
  const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> }
  return meta.env?.VITE_WS_URL
}

/** 解析 WebSocket 服务地址 */
export function resolveWsUrl(): string {
  const fromEnv = envWsUrl()
  if (fromEnv) return fromEnv

  if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    return `${proto}://${window.location.host}/ws`
  }
  return 'ws://localhost:5173/ws'
}

/** 获取（必要时创建并连接）全局 WebSocket 客户端 */
export function getWsClient(): XiyouWsClient {
  if (!singleton) {
    singleton = createWsClient({ url: resolveWsUrl() })
    singleton.connect()
  }
  return singleton
}

/** 强制新建（测试隔离用） */
export function createFreshWsClient(): XiyouWsClient {
  singleton?.close()
  singleton = createWsClient({ url: resolveWsUrl() })
  singleton.connect()
  return singleton
}

/** 断开并清空单例（测试收尾 / 应用卸载） */
export function disposeWsClient(): void {
  singleton?.close()
  singleton = null
}

/** 当前单例（未创建返回 null，测试用） */
export function peekWsClient(): XiyouWsClient | null {
  return singleton
}
