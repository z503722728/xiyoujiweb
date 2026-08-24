/**
 * EP-07-07：Canvas 牌桌容器
 *
 * 挂载渲染引擎 + 牌桌渲染器 + 出牌动画编排器（架构文档 §3.1）：
 *   - CanvasRenderEngine：rAF 循环 / DPR 适配 / 三层缓存
 *   - TableRenderer：牌桌背景、环形座位、中央出牌区、方向指示
 *   - AnimationDirector：DOM → Canvas 出牌飞行动画
 *
 * 通过 onReady 向父组件暴露 api：
 *   - playCardsToCenter：驱动一组手牌从 DOM 位置飞向中央出牌区
 *   - getLayout：当前牌桌布局（落点坐标计算用）
 */
import { useEffect, useRef } from 'react'

import { AnimationDirector } from '../../canvas/animation-director'
import { AmbientEffectsRenderer } from '../../canvas/effects-layer'
import { CanvasRenderEngine } from '../../canvas/render-engine'
import {
  attachTableRenderer,
  computeTableLayout,
  type TableLayout,
} from '../../canvas/table-renderer'
import { useGameStore } from '../../stores/game-store'

import type { Card } from '@xiyou/shared'

export interface FlightRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PlayToCenterOptions {
  durationMs?: number
  hideSource?: () => void
  restoreSource?: () => void
  onLand?: () => void
  glowColor?: string
}

export interface TableCanvasApi {
  /** 将一组牌从 DOM 位置飞到中央出牌区（Promise 落地后 resolve） */
  playCardsToCenter: (
    cards: Card[],
    fromRects: FlightRect[],
    toRect: FlightRect,
    opts?: PlayToCenterOptions,
  ) => Promise<void>
  /** 当前牌桌布局（Canvas 像素坐标） */
  getLayout: () => TableLayout
}

export interface TableCanvasProps {
  onReady?: (api: TableCanvasApi) => void
  /** 占位宽高（canvas 尚未布局时的初始值） */
  fallbackWidth?: number
  fallbackHeight?: number
}

/** 安全降级：DOM API 在非浏览器环境缺失时返回默认值 */
function safeWindowSize(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 1280, h: 720 }
  return {
    w: window.innerWidth || 1280,
    h: window.innerHeight || 720,
  }
}

export function TableCanvas({
  onReady,
  fallbackWidth,
  fallbackHeight,
}: TableCanvasProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const apiRef = useRef<TableCanvasApi | null>(null)

  // 用 ref 保存最新 props，避免挂载后回调过期（effect 仅初始化一次）
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const fallbackWidthRef = useRef(fallbackWidth)
  fallbackWidthRef.current = fallbackWidth
  const fallbackHeightRef = useRef(fallbackHeight)
  fallbackHeightRef.current = fallbackHeight

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const fallback = safeWindowSize()
    const engine = new CanvasRenderEngine(canvas, {
      width: fallbackWidthRef.current ?? fallback.w,
      height: fallbackHeightRef.current ?? fallback.h,
    })
    const tableRenderer = attachTableRenderer(engine)
    const director = new AnimationDirector(engine)
    const ambientEffects = new AmbientEffectsRenderer(engine)
    engine.addDynamicRenderer(director)
    engine.addDynamicRenderer(ambientEffects)
    engine.start()

    // 尺寸自适应：canvas 容器尺寸变化时同步引擎
    const measure = (): void => {
      const rect = canvas.getBoundingClientRect()
      const w =
        rect.width > 0 ? rect.width : fallbackWidthRef.current ?? fallback.w
      const h =
        rect.height > 0 ? rect.height : fallbackHeightRef.current ?? fallback.h
      engine.resize(w, h)
    }
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null
    ro?.observe(canvas)

    const api: TableCanvasApi = {
      playCardsToCenter: (cards, fromRects, toRect, opts = {}) =>
        director.playCardsToCenter(cards, fromRects, toRect, opts),
      getLayout: () =>
        computeTableLayout(
          engine.widthPx,
          engine.heightPx,
          Math.max(4, useGameStore.getState().players.length),
        ),
    }
    apiRef.current = api
    onReadyRef.current?.(api)

    return () => {
      ro?.disconnect()
      engine.removeDynamicRenderer(director)
      engine.removeDynamicRenderer(ambientEffects)
      tableRenderer.detach()
      engine.stop()
      apiRef.current = null
    }
     
  }, [])

  return <canvas ref={canvasRef} className="game-canvas" data-testid="game-canvas" />
}
