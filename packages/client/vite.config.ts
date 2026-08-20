import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/**
 * Vite 配置
 * - React 插件
 * - 端口 5173
 * - 代理 /ws → 服务端 :3000（WebSocket 与 HTTP 代理）
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@xiyou/shared': path.resolve(__dirname, '../shared/src/index.ts'),
      '@xiyou/game-core': path.resolve(__dirname, '../game-core/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // WebSocket 代理：客户端 ws://localhost:5173/ws → 服务端 ws://localhost:3000
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
      // HTTP 代理（用于 REST API 健康检查等）
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'zustand'],
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    target: 'es2022',
  },
})
