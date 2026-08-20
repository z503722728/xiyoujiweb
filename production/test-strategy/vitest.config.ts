/**
 * Vitest 配置模板 — 西游记在线联机扑克桌游
 *
 * 用于 game-core / shared / client(store) / server 单元测试
 * Story: EP-01-02（测试脚手架）
 * 依据: control-checklist.md §1.3 工具链（Vitest 1.x）
 */
import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  // 根目录为 monorepo 根
  root: resolve(__dirname, '.'),

  // 解析 @xiyou/* workspace 包别名
  resolve: {
    alias: {
      '@xiyou/shared': resolve(__dirname, 'packages/shared/src'),
      '@xiyou/game-core': resolve(__dirname, 'packages/game-core/src'),
      '@xiyou/client': resolve(__dirname, 'packages/client/src'),
      '@xiyou/server': resolve(__dirname, 'packages/server/src'),
    },
  },

  test: {
    // 测试文件位置
    include: [
      'tests/unit/**/*.test.ts',
      'packages/*/src/**/*.test.ts',
    ],

    // 环境：game-core 用 node（纯函数），client 用 jsdom（需 DOM）
    environment: 'node',

    // 覆盖率配置
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'tests/evidence/coverage',

      // 覆盖率目标
      thresholds: {
        // game-core 最高标准
        statements: 70,
        branches: 70,
        functions: 70,
        lines: 70,
      },

      // 覆盖范围
      include: [
        'packages/game-core/src/**/*.ts',
        'packages/shared/src/**/*.ts',
        'packages/server/src/**/*.ts',
        'packages/client/src/stores/**/*.ts',
      ],
      exclude: [
        'packages/*/src/index.ts',
        'packages/*/src/**/*.d.ts',
        'packages/*/src/**/types.ts',
        '**/*.config.ts',
        '**/node_modules/**',
      ],
    },

    // 全局设置
    globals: true,
    clearMocks: true,
    restoreMocks: true,
  },
});
