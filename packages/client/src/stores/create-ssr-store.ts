/**
 * EP-07-01：SSR 友好的 Zustand 工厂
 *
 * 说明：本项目为纯客户端 SPA（Vite），不存在真实服务端渲染。
 * 但 react-dom/server（renderToStaticMarkup）被单元测试用来渲染组件静态标记，
 * 而 zustand 默认的 getServerSnapshot 返回创建时的初始状态，导致测试读不到
 * 已更新的状态。此处将 getServerState 指向 getState，使静态渲染读取当前状态。
 * 对运行时行为无影响（浏览器端 useSyncExternalStore 走 getSnapshot）。
 */
import { useStore, type UseBoundStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

import type { StateCreator } from 'zustand'

export function createSsrFriendlyStore<T>(
  initializer: StateCreator<T, [], [], T>,
): UseBoundStore<StoreApi<T>> {
  const api = createStore<T>(initializer)
  // 覆盖 getServerState：静态渲染快照取当前状态（本包无 hydration 场景）
  ;(api as StoreApi<T> & { getServerState: () => T }).getServerState = api.getState
  const hook = Object.assign(
    (selector: (state: T) => unknown) => useStore(api, selector),
    api,
  ) as unknown as UseBoundStore<StoreApi<T>>
  return hook
}
