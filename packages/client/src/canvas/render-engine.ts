/**
 * EP-07-03：Canvas 渲染引擎
 *
 * 职责（docs/architecture/architecture.md §3.4 / ADR-003）：
 *   - requestAnimationFrame 60fps 循环
 *   - devicePixelRatio 适配（Retina @2x）
 *   - 三层渲染：Static（牌桌背景/座位，低频，离屏缓存）/ Dynamic（卡牌移动，高频）/
 *     Particle（水墨光效，高频）
 *   - 脏区域渲染：仅将变化区域合成到主画布；静态层缓存为离屏 Canvas
 *   - 粒子对象池（≤200），复用避免 GC 抖动
 *   - 降帧策略：帧率 < 30fps 自动降低粒子数量（200→100）
 *   - 不持有游戏状态：渲染器从 gameStore/uiStore 订阅 → markDirty → 下一帧重绘
 *
 * 合成管线：
 *   静态层 → staticCache（仅失效时重渲）
 *   动态层 → dynamicCache（每帧全量重渲）
 *   粒子层 → particleCache（每帧全量重渲）
 *   主画布  = 合成 staticCache + (脏区域 ∩ dynamicCache) + (脏区域 ∩ particleCache)
 */

/** 脏区域（CSS 像素坐标） */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 静态渲染器：低频内容（牌桌背景、座位），渲染进离屏缓存 */
export interface StaticRenderer {
  render(ctx: CanvasRenderingContext2D): void
}

/** 动态渲染器：高频内容（卡牌移动、动画、指示器） */
export interface DynamicRenderer {
  update?(dtMs: number): void
  render(ctx: CanvasRenderingContext2D): void
  /** 本帧需要合成到主画布的区域；空数组 = 无变化 */
  dirtyRects(): Rect[]
}

/** 粒子系统质量档位 */
export type ParticleQuality = 'high' | 'low'

export interface ParticleSpawnOptions {
  x: number
  y: number
  vx?: number
  vy?: number
  /** 直径（CSS px） */
  size?: number
  color?: string
  /** 存活时长（ms） */
  lifeMs?: number
  /** 每毫秒重力加速度（向下为正） */
  gravity?: number
  /** 是否随生命衰减淡出 */
  fadeOut?: boolean
}

interface Particle extends Required<ParticleSpawnOptions> {
  active: boolean
  bornAt: number
}

export interface RenderEngineOptions {
  /** CSS 像素宽度 */
  width: number
  /** CSS 像素高度 */
  height: number
  /** 像素比（默认 window.devicePixelRatio） */
  dpr?: number
  /** 降帧阈值（低于该帧率降低粒子数，默认 30） */
  lowFpsThreshold?: number
  /** 粒子预算（默认 200） */
  particleBudget?: number
  /** 脏区域合并上限：超过则整屏重绘（默认 8） */
  maxDirtyRects?: number
  /** 脏区域总面积超过画布比例则整屏重绘（默认 0.6） */
  fullRedrawAreaRatio?: number
}

export function rectArea(r: Rect): number {
  return r.w * r.h
}

export function fullRect(w: number, h: number): Rect {
  return { x: 0, y: 0, w, h }
}

function clampRect(r: Rect, w: number, h: number): Rect {
  const x = Math.max(0, Math.round(r.x))
  const y = Math.max(0, Math.round(r.y))
  const right = Math.min(w, Math.round(r.x + r.w))
  const bottom = Math.min(h, Math.round(r.y + r.h))
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) }
}

/**
 * 粒子系统（对象池）
 * 预算内复用粒子对象，避免高频创建/销毁引发 GC 抖动。
 */
export class ParticleSystem {
  private readonly pool: Particle[]
  private readonly budget: number
  private readonly maxActive: number
  private activeCount = 0
  private quality: ParticleQuality = 'high'

  constructor(budget = 200) {
    this.budget = budget
    this.maxActive = budget
    const base: Particle = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#F1C40F',
      lifeMs: 800,
      gravity: 0,
      fadeOut: true,
      active: false,
      bornAt: 0,
    }
    this.pool = Array.from({ length: budget }, () => ({ ...base }))
  }

  /** 帧率劣化时降低并发粒子数（200 → 100） */
  setQuality(quality: ParticleQuality): void {
    if (this.quality === quality) return
    this.quality = quality
    const cap = quality === 'low' ? Math.floor(this.budget / 2) : this.budget
    // 释放超出上限的活跃粒子
    let count = 0
    for (const p of this.pool) {
      if (p.active) {
        count += 1
        if (count > cap) p.active = false
      }
    }
    this.recount()
  }

  get activeParticleCount(): number {
    return this.activeCount
  }

  /** 获取粒子（对象池复用）。池满返回 null。 */
  spawn(opts: ParticleSpawnOptions, now = Date.now()): boolean {
    if (this.activeCount >= this.maxActive) return false
    for (const p of this.pool) {
      if (p.active) continue
      p.x = opts.x
      p.y = opts.y
      p.vx = opts.vx ?? 0
      p.vy = opts.vy ?? 0
      p.size = opts.size ?? 4
      p.color = opts.color ?? '#F1C40F'
      p.lifeMs = opts.lifeMs ?? 800
      p.gravity = opts.gravity ?? 0
      p.fadeOut = opts.fadeOut ?? true
      p.active = true
      p.bornAt = now
      this.activeCount += 1
      return true
    }
    return false
  }

  update(dtMs: number, now = Date.now()): void {
    for (const p of this.pool) {
      if (!p.active) continue
      if (now - p.bornAt >= p.lifeMs) {
        p.active = false
        this.activeCount -= 1
        continue
      }
      p.vy += p.gravity * dtMs
      p.x += p.vx * dtMs
      p.y += p.vy * dtMs
    }
  }

  draw(ctx: CanvasRenderingContext2D, now = Date.now()): void {
    for (const p of this.pool) {
      if (!p.active) continue
      const progress = (now - p.bornAt) / p.lifeMs
      const alpha = p.fadeOut ? 1 - Math.min(1, progress) : 1
      if (alpha <= 0) continue
      ctx.globalAlpha = alpha * 0.85
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  clear(): void {
    for (const p of this.pool) p.active = false
    this.activeCount = 0
  }

  private recount(): void {
    let count = 0
    for (const p of this.pool) if (p.active) count += 1
    this.activeCount = count
  }
}

function createOffscreenCanvas(width: number, height: number, dpr: number): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context 不可用')
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { canvas, ctx }
}

export class CanvasRenderEngine {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private staticCtx: CanvasRenderingContext2D
  private dynamicCtx: CanvasRenderingContext2D
  private particleCtx: CanvasRenderingContext2D
  private readonly staticCache: HTMLCanvasElement
  private readonly dynamicCache: HTMLCanvasElement
  private readonly particleCache: HTMLCanvasElement

  readonly particles: ParticleSystem

  private readonly lowFpsThreshold: number
  private readonly maxDirtyRects: number
  private readonly fullRedrawAreaRatio: number

  private width: number
  private height: number
  private dprValue: number

  private rafId: number | null = null
  private lastFrameAt = 0
  private emaFps = 0
  private running = false

  private staticRenderer: StaticRenderer | null = null
  private staticDirty = true
  private readonly dynamicRenderers = new Set<DynamicRenderer>()
  private readonly explicitDirty: Rect[] = []
  private forceFull = false

  constructor(canvas: HTMLCanvasElement, options: RenderEngineOptions) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context 不可用')
    }
    this.ctx = ctx

    this.width = options.width
    this.height = options.height
    this.dprValue = options.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
    this.lowFpsThreshold = options.lowFpsThreshold ?? 30
    this.maxDirtyRects = options.maxDirtyRects ?? 8
    this.fullRedrawAreaRatio = options.fullRedrawAreaRatio ?? 0.6
    this.particles = new ParticleSystem(options.particleBudget ?? 200)

    // 主画布尺寸
    this.applyCanvasSize()

    const staticBuf = createOffscreenCanvas(this.width, this.height, this.dprValue)
    const dynamicBuf = createOffscreenCanvas(this.width, this.height, this.dprValue)
    const particleBuf = createOffscreenCanvas(this.width, this.height, this.dprValue)
    this.staticCache = staticBuf.canvas
    this.dynamicCache = dynamicBuf.canvas
    this.particleCache = particleBuf.canvas
    this.staticCtx = staticBuf.ctx
    this.dynamicCtx = dynamicBuf.ctx
    this.particleCtx = particleBuf.ctx
  }

  // ===== 尺寸与像素比 =====

  get widthPx(): number {
    return this.width
  }

  get heightPx(): number {
    return this.height
  }

  get dpr(): number {
    return this.dprValue
  }

  /** 当前估算帧率（EMA） */
  get fps(): number {
    return this.emaFps
  }

  /** 调整画布 CSS 尺寸（容器 resize 时调用） */
  resize(width: number, height: number): void {
    this.width = Math.max(1, Math.round(width))
    this.height = Math.max(1, Math.round(height))
    this.dprValue =
      this.dprValue ||
      (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
    this.applyCanvasSize()
    this.resizeBuffers()
    this.invalidateStatic()
    this.markFullDirty()
  }

  private applyCanvasSize(): void {
    this.canvas.width = Math.max(1, Math.round(this.width * this.dprValue))
    this.canvas.height = Math.max(1, Math.round(this.height * this.dprValue))
    this.canvas.style.width = `${this.width}px`
    this.canvas.style.height = `${this.height}px`
    this.ctx.setTransform(this.dprValue, 0, 0, this.dprValue, 0, 0)
  }

  private resizeBuffers(): void {
    const rebuild = (
      existing: HTMLCanvasElement,
      ctx: CanvasRenderingContext2D,
    ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
      existing.width = Math.max(1, Math.round(this.width * this.dprValue))
      existing.height = Math.max(1, Math.round(this.height * this.dprValue))
      ctx.setTransform(this.dprValue, 0, 0, this.dprValue, 0, 0)
      ctx.clearRect(0, 0, this.width, this.height)
      return { canvas: existing, ctx }
    }
    const s = rebuild(this.staticCache, this.staticCtx)
    const d = rebuild(this.dynamicCache, this.dynamicCtx)
    const p = rebuild(this.particleCache, this.particleCtx)
    this.staticCtx = s.ctx
    this.dynamicCtx = d.ctx
    this.particleCtx = p.ctx
  }

  // ===== 图层管理 =====

  /** 注册静态渲染器（同类型单例，重复注册覆盖） */
  setStaticRenderer(renderer: StaticRenderer | null): void {
    this.staticRenderer = renderer
    this.invalidateStatic()
  }

  /** 注册动态渲染器 */
  addDynamicRenderer(renderer: DynamicRenderer): void {
    this.dynamicRenderers.add(renderer)
    this.markFullDirty()
  }

  removeDynamicRenderer(renderer: DynamicRenderer): void {
    this.dynamicRenderers.delete(renderer)
    this.markFullDirty()
  }

  /** 标记静态层缓存失效（下一帧重渲静态层） */
  invalidateStatic(): void {
    this.staticDirty = true
    this.requestFrame()
  }

  /** 标记某区域需要合成（Zustand 订阅回调调用） */
  markDirty(rect: Rect): void {
    this.explicitDirty.push(clampRect(rect, this.width, this.height))
    this.requestFrame()
  }

  /** 标记整屏重绘 */
  markFullDirty(): void {
    this.forceFull = true
    this.requestFrame()
  }

  // ===== 帧循环 =====

  start(): void {
    if (this.running) return
    this.running = true
    this.lastFrameAt = performance.now()
    this.rafId = requestAnimationFrame(this.frame)
  }

  stop(): void {
    this.running = false
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  /** 请求下一帧（内部 + 外部均可调用） */
  requestFrame(): void {
    if (this.running || this.rafId !== null) return
    this.rafId = requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number): void => {
    this.rafId = null
    if (!this.running) {
      // 由 requestFrame 唤醒的单帧模式
    }
    const dt = Math.min(Math.max(now - this.lastFrameAt, 0), 100)
    this.lastFrameAt = now
    this.trackFps(dt)
    this.renderFrame(dt, now)
    if (this.running) {
      this.rafId = requestAnimationFrame(this.frame)
    }
  }

  private trackFps(dtMs: number): void {
    if (dtMs <= 0) return
    const instantFps = 1000 / dtMs
    this.emaFps = this.emaFps === 0 ? instantFps : this.emaFps * 0.9 + instantFps * 0.1
  }

  // ===== 渲染管线 =====

  private renderFrame(dtMs: number, now: number): void {
    // 降帧策略：帧率低于阈值时降低粒子数
    this.particles.setQuality(this.emaFps < this.lowFpsThreshold ? 'low' : 'high')

    // 1) 更新动态层与粒子
    for (const renderer of this.dynamicRenderers) {
      renderer.update?.(dtMs)
    }
    this.particles.update(dtMs, now)

    // 2) 重渲动态层与粒子层（离屏）
    this.dynamicCtx.clearRect(0, 0, this.width, this.height)
    for (const renderer of this.dynamicRenderers) {
      renderer.render(this.dynamicCtx)
    }
    this.particleCtx.clearRect(0, 0, this.width, this.height)
    this.particles.draw(this.particleCtx, now)

    // 3) 静态层失效时重渲缓存
    if (this.staticDirty) {
      this.staticCtx.clearRect(0, 0, this.width, this.height)
      if (this.staticRenderer) {
        this.staticRenderer.render(this.staticCtx)
      }
      this.staticDirty = false
      this.forceFull = true
    }

    // 4) 收集脏区域
    const rects: Rect[] = [...this.explicitDirty]
    this.explicitDirty.length = 0
    for (const renderer of this.dynamicRenderers) {
      for (const r of renderer.dirtyRects()) {
        rects.push(clampRect(r, this.width, this.height))
      }
    }
    if (this.particles.activeParticleCount > 0) {
      rects.push(fullRect(this.width, this.height))
    }
    if (this.forceFull) {
      rects.push(fullRect(this.width, this.height))
    }

    const merged = this.mergeDirtyRects(rects)
    if (merged.length === 0) return

    // 5) 合成到主画布
    this.composite(merged)
    this.forceFull = false
  }

  private mergeDirtyRects(rects: Rect[]): Rect[] {
    const valid = rects
      .map((r) => clampRect(r, this.width, this.height))
      .filter((r) => r.w > 0 && r.h > 0)
    if (valid.length === 0) return []
    if (valid.length === 1) return valid

    // 整屏判定：区域过多或覆盖面积过大
    const totalArea = valid.reduce((sum, r) => sum + rectArea(r), 0)
    if (
      valid.length > this.maxDirtyRects ||
      totalArea / (this.width * this.height) > this.fullRedrawAreaRatio
    ) {
      return [fullRect(this.width, this.height)]
    }

    // 简单合并：两两求并集（数量少，O(n²) 足够）
    const merged: Rect[] = []
    for (const r of valid) {
      const hit = merged.find((m) => rectsIntersect(m, r))
      if (hit) {
        hit.x = Math.min(hit.x, r.x)
        hit.y = Math.min(hit.y, r.y)
        hit.w = Math.max(hit.x + hit.w, r.x + r.w) - hit.x
        hit.h = Math.max(hit.y + hit.h, r.y + r.h) - hit.y
      } else {
        merged.push({ ...r })
      }
    }
    return merged
  }

  private composite(rects: Rect[]): void {
    const { width, height } = this
    const ctx = this.ctx
    const full = rects.length === 1 && rects[0].w === width && rects[0].h === height

    if (full) {
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(this.staticCache, 0, 0, width, height)
      ctx.drawImage(this.dynamicCache, 0, 0, width, height)
      ctx.drawImage(this.particleCache, 0, 0, width, height)
      return
    }

    for (const r of rects) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.clearRect(r.x, r.y, r.w, r.h)
      // 静态层：绘制缓存（被裁剪到脏区域）
      ctx.drawImage(this.staticCache, 0, 0, width, height)
      ctx.drawImage(this.dynamicCache, 0, 0, width, height)
      ctx.drawImage(this.particleCache, 0, 0, width, height)
      ctx.restore()
    }
  }
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  )
}
