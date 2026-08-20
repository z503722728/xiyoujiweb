/**
 * stores 目录统一出口
 *
 * EP-07-01：三个独立 Zustand Store
 *   - game-store：服务端权威状态的本地只读镜像（仅 Network 层可 apply*）
 *   - ui-store：纯客户端 UI 状态（选牌、面板、引导、设置）
 *   - net-store：连接状态、房间、重连进度
 */
export { useGameStore, initialGameState } from './game-store'
export type {
  GameStore,
  GameStoreState,
  GameStoreActions,
  PublicStatePatch,
} from './game-store'

export { useUiStore, defaultTutorialState, defaultSettings } from './ui-store'
export type {
  UiStore,
  UiStoreState,
  UiStoreActions,
  UiSettings,
  StorageAdapter,
} from './ui-store'
export { TUTORIAL_STORAGE_KEY, SETTINGS_STORAGE_KEY } from './ui-store'

export { useNetStore, initialNetState } from './net-store'
export type {
  NetStore,
  NetStoreState,
  NetStoreActions,
  ConnectionStatus,
} from './net-store'

// 组件按字段订阅优化工具（zustand v4 提供的 useShallow）
export { useShallow } from 'zustand/react/shallow'
export { shallow } from 'zustand/shallow'
