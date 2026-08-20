import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

/**
 * Vitest 配置
 *
 * 通过 resolve.alias 将 @xiyou/* 工作区包直接映射到源码 src，
 * 避免 node_modules 中的陈旧副本/链接问题，确保测试始终运行最新源码。
 *
 * react / react-dom 未提升到根 node_modules（仅在 packages/client 下），
 * 根目录的组件测试通过 alias 定向解析到 client 的依赖副本。
 */
const CLIENT_NM = resolve(__dirname, 'packages/client/node_modules')

export default defineConfig({
  // 使用 forks 池：集成测试含真实 WebSocket 服务器/心跳计时器，
  // threads 池下 worker 的打开句柄可能导致进程退出挂起
  pool: 'forks',
  // React 17+ 自动 JSX runtime（组件文件无需显式 import React）
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
  resolve: {
    alias: {
      '@xiyou/shared': resolve(__dirname, 'packages/shared/src/index.ts'),
      '@xiyou/game-core': resolve(
        __dirname,
        'packages/game-core/src/index.ts',
      ),
      '@xiyou/client': resolve(__dirname, 'packages/client/src'),
      '@xiyou/server': resolve(__dirname, 'packages/server/src'),
      // 注意：Vite 对象别名做前缀匹配且取首个命中，更具体的 key 必须在前
      'react/jsx-runtime': resolve(CLIENT_NM, 'react/jsx-runtime.js'),
      'react/jsx-dev-runtime': resolve(CLIENT_NM, 'react/jsx-dev-runtime.js'),
      'react-dom/server': resolve(CLIENT_NM, 'react-dom/server.node.js'),
      'react-dom/client': resolve(CLIENT_NM, 'react-dom/client.js'),
      'react-dom': resolve(CLIENT_NM, 'react-dom/index.js'),
      'react': resolve(CLIENT_NM, 'react/index.js'),
    },
  },
})
