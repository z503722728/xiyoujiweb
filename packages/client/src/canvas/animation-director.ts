/**
 * EP-07-05：出牌动画编排（AnimationDirector）
 *
 * 统一编排 DOM ↔ Canvas 切换（docs/architecture/architecture.md §3.3）：
 *   - 选牌 → 飞行动画：从 DOM 手牌位置（getBoundingClientRect）获取起点坐标，
 *     Canvas 同位置开始绘制，沿抛物线轨迹飞向中央出牌区
 *   - 飞行时 DOM 节点隐藏（hideSource 回调），Canvas 逐帧绘制
 *   - 落地后回归 Canvas 静态绘制（出牌区由 PlayAreaRenderer 展示）
 *   - 克制光效（radialGradient，'lighter' 叠加）+ 水墨拖尾粒子（对象池）
 *
 * 作为 DynamicRenderer 注册进 CanvasRenderEngine，与粒子系统协作。
 */
import { CardFace, RESTRAINT_TABLE, type Card } from '@xiyou/shared'

import { useGameStore } from '../stores/game-store'

import {
  type CanvasRenderEngine,
  type DynamicRenderer,
  type Rect,
} from './render-engine'
import { CARD_TYPE_COLORS, drawCard } from './table-renderer'

/** 水墨拖尾淡墨色（国风水墨，非纯黑） */
const TRAIL_INK_COLORS = ['#4A4A6E', '#3A3A5C', '#5A5A7E']

export interface FlightRect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point2D {
  x: number
  y: number
}

export interface FlyCardsOptions {
  /** DOM 手牌位置（getBoundingClientRect 结果，CSS 像素） */
  fromRects: FlightRect[]
  /** 落点（中央出牌区） */
  toRect: FlightRect
  /** 飞行时长（ms，默认 600） */
  durationMs?: number
  /** 飞行开始时隐藏 DOM 节点 */
  hideSource?: () => void
  /** 落地后恢复 DOM（一般不需要，卡牌由 Canvas 静态绘制接管） */
  restoreSource?: () => void
  /** 全部落地回调 */
  onLand?: () => void
  /** 克制光效颜色（默认按首张牌类型色） */
  glowColor?: string
}

interface FlightCard {
  card: Card
  fromX: number
  fromY: number
  toX: number
  toY: number
  fromW: number
  fromH: number
  toW: number
  toH: number
  fromRotation: number
  toRotation: number
  controlX: number
  controlY: number
  delayMs: number
}

interface ActiveFlight {
  startAt: number
  durationMs: number
  cards: FlightCard[]
  done: boolean
  resolve: () => void
  onLand?: () => void
  restoreSource?: () => void
  /** 飞行开始时的顶牌快照（克制判定用，避免动画期间 topCard 已被服务端更新） */
  defender: Card | null
}

interface LandingGlow {
  x: number
  y: number
  radius: number
  color: string
  startAt: number
  durationMs: number
}

/** 克制光波：扩散同心圆（克制方类型色） */
interface RestraintWave {
  x: number
  y: number
  radius: number
  color: string
  startAt: number
  durationMs: number
}

export class AnimationDirector implements DynamicRenderer {
  private readonly engine: CanvasRenderEngine
  private activeFlights: ActiveFlight[] = []
  private glows: LandingGlow[] = []
  private restraintWaves: RestraintWave[] = []

  constructor(engine: CanvasRenderEngine) {
    this.engine = engine
  }

  /**
   * 将一组手牌从 DOM 位置飞到中央出牌区。
   * 返回的 Promise 在全部卡牌落地（克制光效触发）后 resolve。
   */
  playCardsToCenter(
    cards: Card[],
    fromRects: FlightRect[],
    toRect: FlightRect,
    opts: Omit<FlyCardsOptions, 'fromRects' | 'toRect'> = {},
  ): Promise<void> {
    const durationMs = opts.durationMs ?? 600
    const fallbackFrom: FlightRect = {
      x: toRect.x,
      y: toRect.y,
      w: toRect.w,
      h: toRect.h,
    }

    const flightCards: FlightCard[] = cards.map((card, i) => {
      const from = fromRects[i] ?? fromRects[fromRects.length - 1] ?? fallbackFrom
      const fromX = from.x + from.w / 2
      const fromY = from.y + from.h / 2
      const toX = toRect.x + toRect.w / 2
      const toY = toRect.y + toRect.h / 2
      const dist = Math.hypot(toX - fromX, toY - fromY)
      const arcHeight = Math.min(150, Math.max(70, dist * 0.35))
      return {
        card,
        fromX,
        fromY,
        toX,
        toY,
        fromW: from.w,
        fromH: from.h,
        // 落地尺寸 = 出牌区 topCard 尺寸
        toW: toRect.w * 0.5,
        toH: toRect.h * 0.72,
        fromRotation: -0.12 + (i % 3) * 0.1,
        toRotation: 0,
        controlX: (fromX + toX) / 2 + (i % 2 === 0 ? -24 : 24),
        controlY: Math.min(fromY, toY) - arcHeight,
        delayMs: i * 55,
      }
    })

    let resolveFn: () => void = () => {}
    const promise = new Promise<void>((resolve) => {
      resolveFn = resolve
    })

    if (cards.length === 0) {
      resolveFn()
      return promise
    }

    const flight: ActiveFlight = {
      startAt: performance.now(),
      durationMs,
      cards: flightCards,
      done: false,
      resolve: resolveFn,
      onLand: opts.onLand,
      restoreSource: opts.restoreSource,
      // 快照飞行开始时的顶牌，供落地克制判定使用
      defender: useGameStore.getState().topCard,
    }
    this.activeFlights.push(flight)
    opts.hideSource?.()
    this.engine.requestFrame()
    return promise
  }

  /** 触发克制光效（落地/出牌结果时调用） */
  playRestraintGlow(x: number, y: number, color: string, radius = 90): void {
    this.glows.push({
      x,
      y,
      radius,
      color,
      startAt: performance.now(),
      durationMs: 500,
    })
    this.engine.requestFrame()
  }

  /** 触发克制光波：扩散同心圆（克制方类型色） */
  playRestraintWave(x: number, y: number, color: string, radius = 120): void {
    this.restraintWaves.push({
      x,
      y,
      radius,
      color,
      startAt: performance.now(),
      durationMs: 650,
    })
    this.engine.requestFrame()
  }

  update(dtMs: number): void {
    void dtMs
    const now = performance.now()

    for (const flight of this.activeFlights) {
      if (flight.done) continue
      let anyActive = false
      for (const fc of flight.cards) {
        const local = (now - flight.startAt - fc.delayMs) / flight.durationMs
        if (local <= 0 || local >= 1) continue
        anyActive = true
        const t = easeInOutQuad(Math.min(1, local))
        const pos = bezierPoint(fc, t)
        // 水墨拖尾粒子（淡墨色 + 确定性抖动，复用对象池，无随机闪烁）
        const seed = local * 100 + fc.delayMs
        const inkIdx = Math.floor(hash01(seed) * TRAIL_INK_COLORS.length)
        const isTypeDot = hash01(seed + 0.7) < 0.18
        this.engine.particles.spawn({
          x: pos.x + (hash01(seed + 1.3) - 0.5) * 10,
          y: pos.y + (hash01(seed + 2.1) - 0.5) * 10,
          vx: (hash01(seed + 3.7) - 0.5) * 0.15,
          vy: -0.06 - hash01(seed + 4.9) * 0.08,
          size: 2 + hash01(seed + 5.3) * 3,
          color: isTypeDot
            ? CARD_TYPE_COLORS[fc.card.type].main
            : TRAIL_INK_COLORS[inkIdx],
          lifeMs: 480,
          gravity: 0.0002,
        })
      }

      if (!anyActive) {
        flight.done = true
        // 落地：微光晕扩散 + （克制时）克制光波 + 墨点爆发 + 恢复 DOM + resolve
        const first = flight.cards[0]
        const glowColor = CARD_TYPE_COLORS[first.card.type].main
        this.playRestraintGlow(first.toX, first.toY, glowColor, 70)
        // 克制光波：仅跨类型克制（三角循环 + 覆盖型）触发，同类型大小比较不触发
        const isRestraint =
          flight.defender !== null &&
          RESTRAINT_TABLE[first.card.type].includes(flight.defender.type)
        if (isRestraint) {
          this.playRestraintWave(first.toX, first.toY, glowColor)
        }
        for (let k = 0; k < 10; k++) {
          const bseed = flight.startAt + k
          this.engine.particles.spawn({
            x: first.toX,
            y: first.toY,
            vx: (hash01(bseed) - 0.5) * 0.5,
            vy: (hash01(bseed + 11) - 0.5) * 0.5,
            size: 3 + hash01(bseed + 23) * 4,
            color:
              hash01(bseed + 37) < 0.3
                ? TRAIL_INK_COLORS[
                    Math.floor(hash01(bseed + 41) * TRAIL_INK_COLORS.length)
                  ]
                : glowColor,
            lifeMs: 560,
            gravity: 0.0004,
          })
        }
        flight.onLand?.()
        flight.restoreSource?.()
        flight.resolve()
      }
    }

    // 清理已结束的飞行与光效
    if (this.activeFlights.some((f) => f.done)) {
      this.activeFlights = this.activeFlights.filter((f) => !f.done)
    }
    if (this.glows.length > 0) {
      this.glows = this.glows.filter(
        (g) => now - g.startAt < g.durationMs,
      )
    }
    if (this.restraintWaves.length > 0) {
      this.restraintWaves = this.restraintWaves.filter(
        (w) => now - w.startAt < w.durationMs,
      )
    }

    if (
      this.activeFlights.length > 0 ||
      this.glows.length > 0 ||
      this.restraintWaves.length > 0
    ) {
      this.engine.requestFrame()
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const now = performance.now()

    for (const flight of this.activeFlights) {
      if (flight.done) continue
      for (const fc of flight.cards) {
        const local = (now - flight.startAt - fc.delayMs) / flight.durationMs
        if (local <= 0 || local >= 1) continue
        const t = easeInOutQuad(Math.min(1, local))
        const p = bezierPoint(fc, t)
        const w = lerp(fc.fromW, fc.toW, t)
        const h = lerp(fc.fromH, fc.toH, t)
        const rotation = lerp(fc.fromRotation, fc.toRotation, t)

        // 技能牌 A（筋斗云）：飞行轨迹旁飘过祥云
        if (fc.card.face === CardFace.ACE) {
          drawAuspiciousCloud(
            ctx,
            p.x - w * 0.62,
            p.y + h * 0.3,
            w * 0.95,
            t,
          )
        }

        // 技能牌 2（乾坤袋）：卡牌水平翻转（1 → -1 → 1）
        if (fc.card.face === CardFace.TWO) {
          const flipX = Math.cos(t * Math.PI)
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.scale(flipX, 1)
          ctx.translate(-w / 2, -h / 2)
          drawCard(ctx, fc.card, {
            x: 0,
            y: 0,
            w,
            h,
            rotation,
            highlighted: false,
            dimmed: false,
          })
          ctx.restore()
        } else {
          drawCard(ctx, fc.card, {
            x: p.x - w / 2,
            y: p.y - h / 2,
            w,
            h,
            rotation,
            highlighted: false,
            dimmed: false,
          })
        }
      }
    }

    for (const glow of this.glows) {
      const local = (now - glow.startAt) / glow.durationMs
      if (local >= 1) continue
      drawGlow(ctx, glow, local)
    }

    for (const wave of this.restraintWaves) {
      const local = (now - wave.startAt) / wave.durationMs
      if (local >= 1) continue
      drawRestraintWave(ctx, wave, local)
    }
  }

  dirtyRects(): Rect[] {
    const now = performance.now()
    const rects: Rect[] = []
    for (const flight of this.activeFlights) {
      for (const fc of flight.cards) {
        const local = (now - flight.startAt - fc.delayMs) / flight.durationMs
        if (local <= 0 || local >= 1) continue
        const p = bezierPoint(fc, easeInOutQuad(Math.min(1, local)))
        rects.push({ x: p.x - 70, y: p.y - 70, w: 140, h: 140 })
      }
    }
    for (const glow of this.glows) {
      const r = glow.radius * 1.4
      rects.push({ x: glow.x - r, y: glow.y - r, w: r * 2, h: r * 2 })
    }
    for (const wave of this.restraintWaves) {
      const r = wave.radius * 1.5
      rects.push({ x: wave.x - r, y: wave.y - r, w: r * 2, h: r * 2 })
    }
    return rects
  }
}

// ===== 数学工具 =====

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** 二次贝塞尔曲线点 */
function bezierPoint(fc: FlightCard, t: number): Point2D {
  const u = 1 - t
  const x =
    u * u * fc.fromX + 2 * u * t * fc.controlX + t * t * fc.toX
  const y =
    u * u * fc.fromY + 2 * u * t * fc.controlY + t * t * fc.toY
  return { x, y }
}

/** 克制光效：radialGradient + 'lighter' 叠加 */
function drawGlow(
  ctx: CanvasRenderingContext2D,
  glow: LandingGlow,
  local: number,
): void {
  const alpha = (1 - local) * 0.6
  const radius = glow.radius * (0.4 + local * 0.9)
  const grad = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, radius)
  grad.addColorStop(0, glow.color)
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(glow.x, glow.y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** 克制光波：扩散同心圆（克制方类型色，向外渐隐） */
function drawRestraintWave(
  ctx: CanvasRenderingContext2D,
  wave: RestraintWave,
  local: number,
): void {
  const progress = easeOutCubic(local)
  const maxR = wave.radius * (0.5 + progress * 0.8)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let ring = 0; ring < 3; ring++) {
    const r = maxR * (0.45 + ring * 0.28)
    const alpha = (1 - local) * 0.7 * (1 - ring * 0.22)
    if (alpha <= 0) continue
    ctx.globalAlpha = Math.max(0, alpha)
    ctx.strokeStyle = wave.color
    ctx.lineWidth = 2 + ring
    ctx.beginPath()
    ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

/** 筋斗云祥云：三圆叠加成云，淡入淡出，随飞行飘过 */
function drawAuspiciousCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  progress: number,
): void {
  const alpha = Math.sin(progress * Math.PI) * 0.45
  if (alpha <= 0) return
  const r = scale * 0.28
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(235, 240, 250, 0.92)'
  ctx.beginPath()
  ctx.arc(cx - r * 0.9, cy, r, 0, Math.PI * 2)
  ctx.arc(cx, cy - r * 0.55, r * 1.25, 0, Math.PI * 2)
  ctx.arc(cx + r * 0.95, cy, r * 0.9, 0, Math.PI * 2)
  ctx.fill()
  // 淡金描边（祥云金边）
  ctx.strokeStyle = 'rgba(241, 196, 15, 0.5)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

/** 确定性 hash：0..1，同输入同输出（替代 Math.random 避免闪烁） */
function hash01(n: number): number {
  const s = Math.sin(n) * 43758.5453123
  return s - Math.floor(s)
}

/** 便捷：按卡牌类型取克制光效主色 */
export function glowColorFor(card: Card): string {
  return CARD_TYPE_COLORS[card.type].main
}
