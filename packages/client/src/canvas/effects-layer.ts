/**
 * 氛围特效层（表现增强）：漂浮金粉粒子 + 中央聚光呼吸 + 座位光晕呼吸
 *
 * 作为 DynamicRenderer 挂载进 CanvasRenderEngine 的动态层。
 * 与「事件型」粒子（出牌爆发/水墨拖尾）不同，此处是**常驻氛围**：
 *   - 漂浮粒子：确定性生成（固定 seed 的 mulberry32 PRNG），位置由
 *     sin(时间) 缓慢驱动，无每帧随机抖动，无 GC 压力
 *   - 中央聚光 / 座位光晕：低频呼吸（周期数秒），用 performance.now() 驱动
 *
 * 性能：dirtyRects 按 ~15fps（66ms）节流返回整屏，避免每帧全屏合成；
 * 粒子位置基于连续时间函数，即使合成频率降低，运动依然平滑连续。
 */
import { useGameStore } from '../stores/game-store'

import {
  fullRect,
  type CanvasRenderEngine,
  type DynamicRenderer,
  type Rect,
} from './render-engine'
import { computeTableLayout } from './table-renderer'

/** 漂浮粒子数量（克制，任务约束 40-60） */
const AMBIENT_PARTICLE_COUNT = 40

/** 全屏合成节流间隔：~15fps，肉眼对缓慢漂浮无感知 */
const DIRTY_INTERVAL_MS = 66

/** 确定性种子（固定，避免闪烁） */
const PARTICLE_SEED = 0x9e3779b9

/** 金粉墨点配色：金为主、淡墨为辅（水墨金粉意象） */
const GOLD_DUST_COLORS = ['#F5D570', '#F1C40F', '#D4AC0D']
const INK_DUST_COLORS = ['#4A4A6E', '#6A6A8E']

interface AmbientParticle {
  /** 归一化基准位置（0..1，乘画布尺寸得像素） */
  baseX: number
  baseY: number
  size: number
  color: string
  alpha: number
  /** 漂浮幅度（px） */
  ampX: number
  ampY: number
  /** 漂浮角速度（rad/s，缓慢） */
  speedX: number
  speedY: number
  phaseX: number
  phaseY: number
  /** 闪烁角速度与相位 */
  twinkle: number
  phaseTwinkle: number
}

/** mulberry32：确定性伪随机数发生器（同 seed 产生同序列） */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildAmbientParticles(count: number): AmbientParticle[] {
  const rnd = mulberry32(PARTICLE_SEED)
  const particles: AmbientParticle[] = []
  for (let i = 0; i < count; i++) {
    // 75% 金粉 / 25% 淡墨
    const palette = rnd() < 0.75 ? GOLD_DUST_COLORS : INK_DUST_COLORS
    const color = palette[Math.floor(rnd() * palette.length)]
    particles.push({
      baseX: 0.04 + rnd() * 0.92,
      baseY: 0.06 + rnd() * 0.88,
      size: 1.5 + rnd() * 2.5,
      color,
      alpha: 0.18 + rnd() * 0.35,
      ampX: 14 + rnd() * 36,
      ampY: 10 + rnd() * 26,
      speedX: 0.15 + rnd() * 0.25,
      speedY: 0.15 + rnd() * 0.25,
      phaseX: rnd() * Math.PI * 2,
      phaseY: rnd() * Math.PI * 2,
      twinkle: 0.5 + rnd() * 1.0,
      phaseTwinkle: rnd() * Math.PI * 2,
    })
  }
  return particles
}

export class AmbientEffectsRenderer implements DynamicRenderer {
  private readonly engine: CanvasRenderEngine
  private readonly particles: AmbientParticle[]
  private lastEmitAt = 0

  constructor(engine: CanvasRenderEngine) {
    this.engine = engine
    this.particles = buildAmbientParticles(AMBIENT_PARTICLE_COUNT)
  }

  update(): void {
    // 无逐帧状态：位置由 render 内的时间函数实时计算
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { widthPx, heightPx } = this.engine
    const now = performance.now()
    const t = now / 1000
    const game = useGameStore.getState()
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, game.players.length),
      game.mySeat,
    )

    // 1) 漂浮金粉粒子（确定性 sin 运动 + 缓慢闪烁）
    for (const p of this.particles) {
      const x = p.baseX * widthPx + Math.sin(t * p.speedX + p.phaseX) * p.ampX
      const y = p.baseY * heightPx + Math.sin(t * p.speedY + p.phaseY) * p.ampY
      const twinkle = 0.7 + 0.3 * Math.sin(t * p.twinkle + p.phaseTwinkle)
      ctx.globalAlpha = p.alpha * twinkle
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(x, y, p.size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // 2) 中央出牌区淡金聚光呼吸（周期 ~7s）
    const area = layout.playArea
    const acx = area.x + area.w / 2
    const acy = area.y + area.h / 2
    const breathe = 0.5 + 0.5 * Math.sin(t * 0.9 + 1.2)
    const glowR = area.w * (0.5 + breathe * 0.14)
    const glow = ctx.createRadialGradient(
      acx,
      acy,
      area.w * 0.08,
      acx,
      acy,
      glowR,
    )
    glow.addColorStop(0, `rgba(241, 196, 15, ${(0.05 + breathe * 0.07).toFixed(3)})`)
    glow.addColorStop(1, 'rgba(241, 196, 15, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(acx, acy, glowR, 0, Math.PI * 2)
    ctx.fill()

    // 3) 当前玩家座位金色光晕呼吸（周期 ~4.8s）
    if (game.currentPlayerSeat >= 0) {
      const seat = layout.seats.find(
        (s) => s.seatIndex === game.currentPlayerSeat,
      )
      if (seat) {
        const seatGlow = 0.5 + 0.5 * Math.sin(t * 1.3 + 0.4)
        const sr = layout.seatSize * (0.52 + seatGlow * 0.18)
        const sg = ctx.createRadialGradient(
          seat.x,
          seat.y,
          sr * 0.2,
          seat.x,
          seat.y,
          sr,
        )
        sg.addColorStop(0, `rgba(241, 196, 15, ${(0.1 + seatGlow * 0.12).toFixed(3)})`)
        sg.addColorStop(1, 'rgba(241, 196, 15, 0)')
        ctx.fillStyle = sg
        ctx.beginPath()
        ctx.arc(seat.x, seat.y, sr, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  dirtyRects(): Rect[] {
    const now = performance.now()
    if (now - this.lastEmitAt >= DIRTY_INTERVAL_MS) {
      this.lastEmitAt = now
      return [fullRect(this.engine.widthPx, this.engine.heightPx)]
    }
    return []
  }
}
