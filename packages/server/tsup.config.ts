import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  dts: false,
  clean: true,
  sourcemap: true,
  // 将 workspace 包（@xiyou/shared、@xiyou/game-core）一并打包进产物，
  // 避免运行时解析到它们的 src/index.ts（.ts 源文件）导致 ERR_UNKNOWN_FILE_EXTENSION。
  // 生产部署（Render 等）需要自包含产物。
  noExternal: ['@xiyou/shared', '@xiyou/game-core'],
})
