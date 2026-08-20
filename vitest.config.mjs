// vitest ESM 配置（.mjs 直载，避免 .ts 配置的 bundle 缓存清理）
// 说明：vitest.config.ts 仍为规范配置；本文件供本机测试运行使用，
// 运行方式：vitest run --config vitest.config.mjs
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const CLIENT_NM = resolve(__dirname, 'packages/client/node_modules')

/** @type {import('vitest/config').UserConfig} */
export default {
  pool: 'forks',
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
  resolve: {
    alias: {
      '@xiyou/shared': resolve(__dirname, 'packages/shared/src/index.ts'),
      '@xiyou/game-core': resolve(__dirname, 'packages/game-core/src/index.ts'),
      '@xiyou/client': resolve(__dirname, 'packages/client/src'),
      '@xiyou/server': resolve(__dirname, 'packages/server/src'),
      // react / react-dom 未提升到根 node_modules，定向解析到 client 依赖副本
      'react/jsx-runtime': resolve(CLIENT_NM, 'react/jsx-runtime.js'),
      'react/jsx-dev-runtime': resolve(CLIENT_NM, 'react/jsx-dev-runtime.js'),
      'react-dom/server': resolve(CLIENT_NM, 'react-dom/server.node.js'),
      'react-dom/client': resolve(CLIENT_NM, 'react-dom/client.js'),
      'react-dom': resolve(CLIENT_NM, 'react-dom/index.js'),
      'react': resolve(CLIENT_NM, 'react/index.js'),
    },
  },
}
