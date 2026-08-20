/**
 * Playwright E2E 配置模板 — 西游记在线联机扑克桌游
 *
 * 用于多浏览器实例联机对局 E2E 测试
 * Story: EP-07-09（E2E 4人完整对局）
 * 依据: control-checklist.md §1.3 工具链（Playwright 1.x）
 *
 * 使用方法：
 *   pnpm test:e2e                              # 全部 E2E
 *   pnpm test:e2e -- --grep "4人完整对局"       # 按标题筛选
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  // 测试目录
  testDir: './tests/e2e',

  // 并行度：E2E 串行执行（联机场景需顺序启动服务器）
  fullyParallel: false,
  workers: 1,

  // 重试：联机测试不稳定时重试
  retries: process.env.CI ? 2 : 0,

  // 超时：联机对局较长
  timeout: 120_000,
  expect: {
    timeout: 10_000,
  },

  // 报告
  reporter: [
    ['html', { outputFolder: 'tests/evidence/playwright-report' }],
    ['list'],
  ],

  // 截图：失败时截图 + 关键步骤手动截图
  use: {
    // 基础 URL：client dev server
    baseURL: 'http://localhost:5173',

    // 浏览器
    browserName: 'chromium',

    // 截图
    screenshot: 'only-on-failure',

    // 录像（失败时）
    video: 'retain-on-failure',

    // 跟踪
    trace: 'retain-on-failure',

    // 视口（桌面优先，1920x1080）
    viewport: { width: 1920, height: 1080 },
  },

  // 项目配置
  projects: [
    {
      name: 'chromium-desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
      },
    },
    // Phase 2 可追加 Firefox / Mobile 配置
  ],

  // 开发服务器自动启动（client + server）
  webServer: [
    {
      command: 'pnpm --filter server dev',
      port: 3000,
      timeout: 30_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter client dev',
      port: 5173,
      timeout: 30_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
