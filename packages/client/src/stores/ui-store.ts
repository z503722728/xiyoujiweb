/**
 * EP-07-01：Zustand UI 状态 store（纯客户端交互状态）
 *
 * 与游戏规则无关：选牌、万能牌化身声明（待确认）、面板开关、弃牌确认、
 * 新手引导状态（localStorage 持久化）、设置项。
 *
 * 设计约束（docs/architecture/architecture.md §3.2）：
 *   - uiStore 可被任意组件修改（不涉及游戏权威状态）。
 *   - 新手引导状态按 GDD-6 §7.3 持久化在 localStorage。
 */
import { createSsrFriendlyStore } from './create-ssr-store'

import type { TutorialState, WildTransform } from '@xiyou/shared'


/** 设置项 */
export interface UiSettings {
  /** 音效开关 */
  soundEnabled: boolean
  /** 动画开关 */
  animationsEnabled: boolean
}

export interface UiStoreState {
  /** 当前选中待出牌的手牌 cardId 列表 */
  selectedCardIds: string[]
  /** 万能牌化身声明（待确认出牌时一并发送） */
  wildTransforms: WildTransform[]
  /** 克制提示卡弹窗开关 */
  showRestraintCard: boolean
  /** 万能牌化身选择面板开关 */
  showWildPanel: boolean
  /** 弃牌确认弹窗开关 */
  showPassConfirm: boolean
  /** 全局错误提示（服务端 ERROR 消息镜像，表单/操作失败时展示） */
  errorMessage: string | null
  /** 全局事件通知（脱身/弃牌/掉线等，短暂展示） */
  notice: string | null
  /** 新手引导状态（localStorage 持久化） */
  tutorialState: TutorialState
  /** 客户端设置 */
  settings: UiSettings
}

export interface UiStoreActions {
  /** 切换选中（已选中则取消，未选中则加入） */
  toggleCard: (cardId: string) => void
  /** 批量设置选中 */
  setSelectedCardIds: (cardIds: string[]) => void
  /** 清空选中 */
  clearSelection: () => void
  /** 设置万能牌化身声明 */
  setWildTransforms: (transforms: WildTransform[]) => void
  /** 克制提示卡开关 */
  setShowRestraintCard: (show: boolean) => void
  /** 万能牌化身面板开关 */
  setShowWildPanel: (show: boolean) => void
  /** 弃牌确认弹窗开关 */
  setShowPassConfirm: (show: boolean) => void
  /** 设置/清除全局错误提示 */
  setErrorMessage: (message: string | null) => void
  /** 设置/清除全局事件通知 */
  setNotice: (notice: string | null) => void
  /** 合并更新新手引导状态（并持久化） */
  setTutorialState: (patch: Partial<TutorialState>) => void
  /** 合并更新设置项 */
  setSettings: (patch: Partial<UiSettings>) => void
  /** 重置为初始状态 */
  resetUi: () => void
}

export type UiStore = UiStoreState & UiStoreActions

/** localStorage 持久化键 */
export const TUTORIAL_STORAGE_KEY = 'xiyou.tutorial.v1'
export const SETTINGS_STORAGE_KEY = 'xiyou.settings.v1'

export const defaultTutorialState: TutorialState = {
  hasCompletedTutorial: false,
  stepCompleted: {},
  autoGuideDisabled: false,
  currentStep: -1,
}

export const defaultSettings: UiSettings = {
  soundEnabled: true,
  animationsEnabled: true,
}

/** 轻量 storage 适配器：localStorage 不可用时回退到内存（测试/隐私模式） */
export interface StorageAdapter {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export function createDefaultStorageAdapter(): StorageAdapter {
  try {
    const ls = globalThis.localStorage
    if (ls) {
      return {
        getItem: (key) => ls.getItem(key),
        setItem: (key, value) => ls.setItem(key, value),
        removeItem: (key) => ls.removeItem(key),
      }
    }
  } catch {
    // localStorage 被禁用：回退内存实现
  }
  const memory = new Map<string, string>()
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, value)
    },
    removeItem: (key) => {
      memory.delete(key)
    },
  }
}

function loadStored<T>(storage: StorageAdapter, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<T>
    // 合并保证缺失字段有默认值
    return { ...fallback, ...parsed }
  } catch {
    return fallback
  }
}

function persist(storage: StorageAdapter, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {
    // 存储失败不影响游戏运行
  }
}

export const useUiStore = createSsrFriendlyStore<UiStore>((set, get) => {
  const storage = createDefaultStorageAdapter()

  return {
    selectedCardIds: [],
    wildTransforms: [],
    showRestraintCard: false,
    showWildPanel: false,
    showPassConfirm: false,
    errorMessage: null,
    notice: null,
    tutorialState: loadStored(storage, TUTORIAL_STORAGE_KEY, defaultTutorialState),
    settings: loadStored(storage, SETTINGS_STORAGE_KEY, defaultSettings),

    toggleCard: (cardId) =>
      set((s) => ({
        selectedCardIds: s.selectedCardIds.includes(cardId)
          ? s.selectedCardIds.filter((id) => id !== cardId)
          : [...s.selectedCardIds, cardId],
      })),

    setSelectedCardIds: (cardIds) => set({ selectedCardIds: cardIds }),
    clearSelection: () =>
      set({ selectedCardIds: [], wildTransforms: [], showWildPanel: false }),
    setWildTransforms: (transforms) => set({ wildTransforms: transforms }),

    setShowRestraintCard: (show) => set({ showRestraintCard: show }),
    setShowWildPanel: (show) => set({ showWildPanel: show }),
    setShowPassConfirm: (show) => set({ showPassConfirm: show }),
    setErrorMessage: (errorMessage) => set({ errorMessage }),
    setNotice: (notice) => set({ notice }),

    setTutorialState: (patch) => {
      const next = { ...get().tutorialState, ...patch }
      set({ tutorialState: next })
      persist(storage, TUTORIAL_STORAGE_KEY, next)
    },

    setSettings: (patch) => {
      const next = { ...get().settings, ...patch }
      set({ settings: next })
      persist(storage, SETTINGS_STORAGE_KEY, next)
    },

    resetUi: () =>
      set({
        selectedCardIds: [],
        wildTransforms: [],
        showRestraintCard: false,
        showWildPanel: false,
        showPassConfirm: false,
        errorMessage: null,
        notice: null,
        tutorialState: get().tutorialState, // 引导进度属于用户记忆，不清除
        settings: get().settings,
      }),
  }
})
