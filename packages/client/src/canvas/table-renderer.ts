/**
 * EP-07-04：牌桌画面渲染
 *
 * 组成（docs/architecture/architecture.md §3.1 / 美术圣经 §2.2）：
 *   - TableRenderer：牌桌背景（暗色 #1A1A2E）+ 4-12 人弹性环形座位布局（静态层）
 *   - CardRenderer / drawCard：Canvas 程序化卡牌，六类牌色彩编码
 *   - HandLayout：扇形手牌排列（由 DOM HandOverlay 渲染，见 GameHUD.tsx）
 *   - PlayAreaRenderer：中央出牌区 + topCard 显示（动态层）
 *   - DirectionIndicator：顺/逆时针方向指示器（动态层）
 *
 * 驱动方式：不持有游戏状态，从 gameStore / uiStore 按字段订阅
 * （watchSlice），状态变化 → engine.markDirty → 下一帧重绘。
 */
import {
  CardType,
  PlayDirection,
  Suit,
  FACE_TO_CHARACTER,
  FACE_TO_DISPLAY,
  type Card,
  type PublicPlayerInfo,
  type WildTransform,
} from '@xiyou/shared'

import { useGameStore } from '../stores/game-store'

import { isCardImageReady, loadCardImage } from './card-image-cache'
import {
  type CanvasRenderEngine,
  type DynamicRenderer,
  type Rect,
  type StaticRenderer,
} from './render-engine'

// ===== 美术圣经 §2.2 六类牌色彩编码 =====

export interface TypeColorScheme {
  main: string
  accent: string
  text: string
  background: string
}

export const CARD_TYPE_COLORS: Record<CardType, TypeColorScheme> = {
  /** 神仙牌：天青仙金（#5DADE2 + #F1C40F） */
  [CardType.DIVINE]: {
    main: '#5DADE2',
    accent: '#F1C40F',
    text: '#EBF5FB',
    background: '#16213E',
  },
  /** 妖怪牌：妖紫 #9B59B6 */
  [CardType.MONSTER]: {
    main: '#9B59B6',
    accent: '#196F3D',
    text: '#F5F0E1',
    background: '#1C1C2E',
  },
  /** 师傅牌：袈裟橙 #E67E22 */
  [CardType.MASTER]: {
    main: '#E67E22',
    accent: '#F4D03F',
    text: '#F5F0E1',
    background: '#16213E',
  },
  /** 技能牌：玄青牌框 #1A5276 + 符纹白点数 #D6EAF8 */
  [CardType.SKILL]: {
    main: '#1A5276',
    accent: '#2E86C1',
    text: '#D6EAF8',
    background: '#16213E',
  },
  /** 特殊牌：帝金 #D4AC0D */
  [CardType.SPECIAL]: {
    main: '#D4AC0D',
    accent: '#FDEBD0',
    text: '#FCF3CF',
    background: '#16213E',
  },
  /** 万能牌：幻彩渐变 #8E44AD → #16A085 → #F39C12 */
  [CardType.WILD]: {
    main: '#8E44AD',
    accent: '#16A085',
    text: '#FFFFFF',
    background: '#1A1A2E',
  },
}

/** 牌类中文标签（克制提示卡 / 座位角标用） */
export const CARD_TYPE_LABELS: Record<CardType, string> = {
  [CardType.DIVINE]: '神仙',
  [CardType.MONSTER]: '妖怪',
  [CardType.MASTER]: '师傅',
  [CardType.SKILL]: '技能',
  [CardType.SPECIAL]: '特殊',
  [CardType.WILD]: '万能',
}

/** 花色符号（妖怪牌排序标识） */
export const SUIT_SYMBOLS: Record<Suit, string> = {
  [Suit.SPADE]: '♠',
  [Suit.HEART]: '♥',
  [Suit.CLUB]: '♣',
  [Suit.DIAMOND]: '♦',
  [Suit.NONE]: '',
}

// ===== 布局 =====

export interface SeatPosition {
  seatIndex: number
  x: number
  y: number
}

export interface TableLayout {
  centerX: number
  centerY: number
  seats: SeatPosition[]
  seatSize: number
  playArea: Rect
  handArea: Rect
}

/**
 * 炉石式牌桌布局：自己固定在下方中央（手牌上方），对手沿椭圆分布在上半部分与两侧。
 * mySeat ≥ 0 时座位整体旋转，使 mySeat 落在正下方（angle = π/2）；
 * mySeat < 0（观战）时退化为座位 0 在正下方。
 */
export function computeTableLayout(
  width: number,
  height: number,
  playerCount: number,
  mySeat = 0,
): TableLayout {
  const centerX = width / 2
  const centerY = height * 0.36
  const minDim = Math.min(width, height)
  const radiusX = Math.min(width * 0.42, minDim * 0.44)
  const radiusY = Math.min(height * 0.235, minDim * 0.24)

  const count = Math.max(1, Math.min(12, Math.max(4, playerCount)))
  const seatOffset = mySeat >= 0 && mySeat < count ? mySeat : 0
  const seats: SeatPosition[] = []
  for (let i = 0; i < count; i++) {
    // 屏幕坐标角度：增加 → 视觉顺时针；相对自己座位的偏移决定环绕位置
    const angle = Math.PI / 2 + (((i - seatOffset + count) % count) * 2 * Math.PI) / count
    seats.push({
      seatIndex: i,
      x: centerX + radiusX * Math.cos(angle),
      y: centerY + radiusY * Math.sin(angle),
    })
  }

  // 相邻座位最小间距 → 座位面板尺寸（不重叠、信息可读）
  let minDist = Infinity
  for (let i = 0; i < seats.length; i++) {
    const a = seats[i]
    const b = seats[(i + 1) % seats.length]
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    if (d < minDist) minDist = d
  }
  const seatSize = Math.max(48, Math.min(96, Math.floor(minDist * 0.7)))

  const playArea: Rect = {
    x: centerX - 100,
    y: centerY - 88,
    w: 200,
    h: 176,
  }
  const handArea: Rect = {
    x: width * 0.05,
    y: height * 0.66,
    w: width * 0.9,
    h: height * 0.32,
  }
  return { centerX, centerY, seats, seatSize, playArea, handArea }
}

/** 方向指示器锚点：出牌区右侧边缘（不占中央 C 位），小尺寸金色弧线 */
export function computeDirectionAnchor(layout: TableLayout): {
  x: number
  y: number
  radius: number
} {
  const area = layout.playArea
  return {
    x: area.x + area.w + 56,
    y: area.y + area.h * 0.5,
    radius: 30,
  }
}

export interface HandCardSlot {
  card: Card
  x: number
  y: number
  w: number
  h: number
  rotation: number
}

/**
 * 炉石式扇形手牌：中间牌在弧线最高处，两端沿弧线向两侧下方延伸（∩ 形弧度）。
 * 扇形整体底部对齐 handArea 底边（底边距 8px），弧线最低点（两端牌）锚定底部。
 */
export function computeHandFan(
  cards: Card[],
  area: Rect,
  maxCardW = 96,
  maxCardH = 134,
): HandCardSlot[] {
  const n = Math.max(1, cards.length)
  const overlap = n > 8 ? 0.5 : n > 5 ? 0.65 : 0.85

  // 【修复】卡牌高度不超出 handArea 可用空间（上下各留 8px），
  // 避免小窗口下 cardH 大于 area.h 导致手牌溢出到操作区
  const maxAvailH = Math.max(1, area.h - 16)
  const cardH = Math.min(maxCardH, maxAvailH)
  const cardW = Math.min(
    maxCardW,
    Math.max(1, cardH * (maxCardW / maxCardH)),
    area.w / (n * overlap + (1 - overlap)),
  )

  const totalSpan = cardW * n * overlap
  const startX = area.x + (area.w - totalSpan) / 2
  // 底部对齐：弧线最低点（两端牌）底边距 area 底部 8px
  const baseY = area.y + area.h - cardH - 8
  // 弧线隆起高度：中间牌相对两端抬升；受 area 顶部约束，避免中间牌越出 area 顶部
  const lift = Math.min(cardH * 0.26, Math.max(0, baseY - area.y))
  const maxRotation = Math.min(0.35, n * 0.03)

  const slots: HandCardSlot[] = []
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const rotation = (t - 0.5) * 2 * maxRotation
    const x = startX + i * cardW * overlap
    // 弧形分布：t=0.5（中间）隆起 lift，两端落回 baseY（抛物线近似圆弧）
    const arcT = 1 - Math.pow(Math.abs(t - 0.5) * 2, 2)
    const y = baseY - arcT * lift
    slots.push({ card: cards[i], x, y, w: cardW, h: cardH, rotation })
  }
  return slots
}

// ===== Canvas 绘图工具 =====

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
): number {
  let size = baseSize
  ctx.font = `${size}px system-ui, sans-serif`
  while (size > 8 && ctx.measureText(text).width > maxWidth) {
    size -= 1
    ctx.font = `${size}px system-ui, sans-serif`
  }
  return size
}

/**
 * 以「覆盖」方式绘制立绘：保持原图宽高比、中心裁切，铺满目标矩形，
 * 避免立绘被拉伸变形。
 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (iw <= 0 || ih <= 0) return

  const scale = Math.max(dw / iw, dh / ih)
  const sw = dw / scale
  const sh = dh / scale
  const sx = (iw - sw) / 2
  const sy = (ih - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

// ===== 国风水墨装饰绘制（美术圣经 §4.1 水墨渲染标准） =====

/**
 * 正八边形路径（用于中央出牌区装饰线框）。
 * startAngle 默认为 -π/2，使顶点指向正上方（相当于八边形旋转 22.5°）。
 */
function octagonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle = -Math.PI / 2,
): void {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = startAngle + (i * Math.PI) / 4
    const vx = cx + rx * Math.cos(a)
    const vy = cy + ry * Math.sin(a)
    if (i === 0) ctx.moveTo(vx, vy)
    else ctx.lineTo(vx, vy)
  }
  ctx.closePath()
}

/** 水墨晕染圆：低对比度多层径向渐变，模拟泼墨（透明度 ≤ 30%，不承载信息） */
function drawInkWashCircles(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  heightPx: number,
): void {
  const minDim = Math.min(widthPx, heightPx)
  // 固定布局的晕染点（相对坐标），避免每帧随机抖动
  const spots = [
    { fx: 0.14, fy: 0.22, r: 0.34 },
    { fx: 0.86, fy: 0.18, r: 0.3 },
    { fx: 0.1, fy: 0.78, r: 0.32 },
    { fx: 0.9, fy: 0.72, r: 0.36 },
    { fx: 0.5, fy: 0.5, r: 0.55 },
  ]
  for (const s of spots) {
    const sx = widthPx * s.fx
    const sy = heightPx * s.fy
    const sr = minDim * s.r
    const g = ctx.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr)
    g.addColorStop(0, 'rgba(21, 40, 78, 0.28)')
    g.addColorStop(0.6, 'rgba(21, 40, 78, 0.12)')
    g.addColorStop(1, 'rgba(21, 40, 78, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, widthPx, heightPx)
  }
}

/** 底部水墨山脉剪影：多层半透明山形折线，由远到近递增对比度 */
function drawMountainSilhouette(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  heightPx: number,
): void {
  const baseY = heightPx
  // 三层远山，透明度递增，营造纵深
  const layers = [
    { alpha: 0.1, height: heightPx * 0.1, offset: 0, peaks: 7 },
    { alpha: 0.16, height: heightPx * 0.075, offset: widthPx * 0.12, peaks: 5 },
    { alpha: 0.22, height: heightPx * 0.055, offset: widthPx * 0.05, peaks: 4 },
  ]
  for (const layer of layers) {
    ctx.save()
    ctx.globalAlpha = layer.alpha
    ctx.fillStyle = '#0F0F1F'
    ctx.beginPath()
    ctx.moveTo(0, baseY)
    const seg = widthPx / layer.peaks
    for (let i = 0; i <= layer.peaks; i++) {
      const px = i * seg + layer.offset
      // 用正弦折线模拟山脊（确定性，无随机抖动）
      const peak =
        i % 2 === 0 ? layer.height : layer.height * (0.45 + 0.55 * Math.sin(i * 1.7))
      ctx.lineTo(px, baseY - peak)
    }
    ctx.lineTo(widthPx, baseY)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
}

// ===== 卡牌绘制 =====

export interface CardDrawOptions {
  x: number
  y: number
  w: number
  h: number
  rotation?: number
  opacity?: number
  /** 可出牌高亮（类型色光晕） */
  highlighted?: boolean
  /** 选中（鎏金描边） */
  selected?: boolean
  /** 不可出（降不透明度 + 灰度） */
  dimmed?: boolean
  /** 悬停 */
  hovered?: boolean
  /** 万能牌化身目标（绘制为化身后的牌） */
  wildTransform?: WildTransform | null
}

/** 万能牌幻彩渐变端点色 */
const WILD_GRADIENT = ['#8E44AD', '#16A085', '#F39C12']

/**
 * 程序化卡牌绘制（无图片资产）：类色条 + 点数 + 角色名 + 花色符号。
 * 色彩编码与美术圣经 §2.2 一致。
 */
export function drawCard(
  ctx: CanvasRenderingContext2D,
  card: Card,
  opts: CardDrawOptions,
): void {
  const {
    x,
    y,
    w,
    h,
    rotation = 0,
    opacity = 1,
    highlighted = false,
    selected = false,
    dimmed = false,
    wildTransform = null,
  } = opts

  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  if (rotation !== 0) ctx.rotate(rotation)
  if (dimmed) {
    ctx.filter = 'grayscale(0.5)'
    ctx.globalAlpha = opacity * 0.4
  } else {
    ctx.globalAlpha = opacity
  }

  const cx = -w / 2
  const cy = -h / 2
  const scheme = wildTransform
    ? CARD_TYPE_COLORS[wildTransform.transformToType]
    : CARD_TYPE_COLORS[card.type]

  drawCardBody(ctx, card, cx, cy, w, h, wildTransform, scheme)

  // 可出牌高亮：类型色边框光晕（呼吸由外部动画驱动，此处静态光晕）
  if (highlighted) {
    ctx.save()
    ctx.shadowColor = scheme.main
    ctx.shadowBlur = 10
    ctx.strokeStyle = scheme.main
    ctx.lineWidth = 2
    roundRectPath(ctx, cx + 1, cy + 1, w - 2, h - 2, 8)
    ctx.stroke()
    ctx.restore()
  }

  // 选中：鎏金描边 2px
  if (selected) {
    ctx.strokeStyle = '#F1C40F'
    ctx.lineWidth = 2
    roundRectPath(ctx, cx, cy, w, h, 8)
    ctx.stroke()
  }

  ctx.restore()
}

function drawCardBody(
  ctx: CanvasRenderingContext2D,
  card: Card,
  cx: number,
  cy: number,
  w: number,
  h: number,
  wildTransform: WildTransform | null,
  scheme: TypeColorScheme,
): void {
  const radius = 8
  // 牌体
  roundRectPath(ctx, cx, cy, w, h, radius)
  ctx.fillStyle = scheme.background
  ctx.fill()
  ctx.strokeStyle = scheme.main
  ctx.lineWidth = 1.5
  ctx.stroke()

  // 顶部类型色条
  ctx.save()
  roundRectPath(ctx, cx, cy, w, h, radius)
  ctx.clip()
  if (card.type === CardType.WILD && !wildTransform) {
    const grad = ctx.createLinearGradient(cx, 0, cx + w, 0)
    grad.addColorStop(0, WILD_GRADIENT[0])
    grad.addColorStop(0.5, WILD_GRADIENT[1])
    grad.addColorStop(1, WILD_GRADIENT[2])
    ctx.fillStyle = grad
  } else {
    ctx.fillStyle = scheme.main
  }
  ctx.fillRect(cx, cy, w, h * 0.3)
  ctx.restore()

  // 花色符号（妖怪牌角标）
  const suitSymbol = SUIT_SYMBOLS[card.suit]
  if (suitSymbol) {
    ctx.font = `${Math.max(10, Math.round(w * 0.18))}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = scheme.text
    ctx.globalAlpha *= 0.9
    ctx.fillText(suitSymbol, cx + w * 0.18, cy + h * 0.14)
    ctx.globalAlpha /= 0.9
  }

  // 立绘（顶部色条下方）；未加载完成时回退点数+角色名文字
  const imageFace = wildTransform ? wildTransform.transformToFace : card.face
  const artwork = loadCardImage(imageFace)
  const numText = FACE_TO_DISPLAY[card.face]

  if (isCardImageReady(artwork)) {
    const margin = Math.max(2, Math.round(w * 0.05))
    const imgX = cx + margin
    const imgY = cy + h * 0.3 + margin
    const imgW = w - margin * 2
    const imgH = h - h * 0.3 - margin * 2
    drawImageCover(ctx, artwork, imgX, imgY, imgW, imgH)

    // 点数角标：右上角（叠加在色条右端），牌面信息仍可读
    const badgeText = FACE_TO_DISPLAY[imageFace]
    const badgeSize = fitFontSize(ctx, badgeText, w * 0.3, Math.round(w * 0.22))
    ctx.font = `bold ${badgeSize}px system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = scheme.text
    ctx.fillText(badgeText, cx + w - margin, cy + h * 0.14)
  } else {
    // 中心点数
    const numSize = fitFontSize(ctx, numText, w * 0.7, Math.round(w * 0.42))
    ctx.font = `bold ${numSize}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = card.type === CardType.SKILL ? '#D6EAF8' : scheme.text
    ctx.fillText(numText, cx + w / 2, cy + h * 0.52)

    // 角色名
    const characterName = card.characterName ?? FACE_TO_CHARACTER[card.face]
    if (characterName && w >= 58) {
      const nameSize = fitFontSize(
        ctx,
        characterName,
        w * 0.92,
        Math.round(w * 0.16),
      )
      ctx.font = `${nameSize}px system-ui, sans-serif`
      ctx.fillStyle = '#C4C4D4'
      ctx.fillText(characterName, cx + w / 2, cy + h * 0.8)
    } else if (w < 58) {
      // 小尺寸仅保留类型标签
      const label = CARD_TYPE_LABELS[card.type]
      ctx.font = `${Math.max(8, Math.round(w * 0.2))}px system-ui, sans-serif`
      ctx.fillStyle = scheme.text
      ctx.fillText(label, cx + w / 2, cy + h * 0.8)
    }
  }
}

// ===== 座位面板 =====

export function drawSeatPanel(
  ctx: CanvasRenderingContext2D,
  info: PublicPlayerInfo,
  x: number,
  y: number,
  size: number,
  isCurrent: boolean,
  isMe: boolean,
): void {
  const w = size
  const h = Math.round(size * 0.9)
  const px = x - w / 2
  const py = y - h / 2
  const radius = Math.max(6, Math.round(size * 0.14))
  const compact = size <= 64

  ctx.save()

  // 离线玩家：整体降透明度 + 灰度（灰度滤镜作用于静态层，低频重渲，性能可接受）
  if (!info.isOnline) {
    ctx.globalAlpha = 0.55
    ctx.filter = 'grayscale(0.7)'
  }

  // 面板底：暗色圆角矩形 + 纵向渐变（远山青 → 深墨）
  const panelGrad = ctx.createLinearGradient(px, py, px, py + h)
  panelGrad.addColorStop(0, '#1E2A4A')
  panelGrad.addColorStop(1, '#141A33')
  roundRectPath(ctx, px, py, w, h, radius)
  ctx.fillStyle = panelGrad
  ctx.fill()

  // 边框：当前玩家金色光晕 / 自己柔金 / 普通雾灰
  if (isCurrent) {
    ctx.save()
    ctx.shadowColor = '#F1C40F'
    ctx.shadowBlur = 16
    ctx.strokeStyle = '#F1C40F'
    ctx.lineWidth = 2.5
    roundRectPath(ctx, px, py, w, h, radius)
    ctx.stroke()
    ctx.restore()
  } else {
    ctx.strokeStyle = isMe ? '#D4AC0D' : '#3A3A5C'
    ctx.lineWidth = isMe ? 1.5 : 1.2
    roundRectPath(ctx, px, py, w, h, radius)
    ctx.stroke()
  }

  // 顶部金色装饰条（当前：金箔渐变；自己：柔金细条）
  ctx.save()
  roundRectPath(ctx, px, py, w, h, radius)
  ctx.clip()
  if (isCurrent) {
    const barGrad = ctx.createLinearGradient(px, 0, px + w, 0)
    barGrad.addColorStop(0, '#B7950B')
    barGrad.addColorStop(0.5, '#F1C40F')
    barGrad.addColorStop(1, '#B7950B')
    ctx.fillStyle = barGrad
    ctx.fillRect(px, py, w, 4)
  } else if (isMe) {
    ctx.fillStyle = 'rgba(212, 172, 13, 0.5)'
    ctx.fillRect(px, py, w, 2)
  }
  ctx.restore()

  // 头像圆（昵称首字）：当前玩家微放大 + 金色光晕
  const avatarR = Math.round(size * (compact ? 0.18 : 0.22))
  const avatarX = x
  const avatarY = py + avatarR + 7

  if (isCurrent) {
    ctx.save()
    ctx.shadowColor = '#F1C40F'
    ctx.shadowBlur = 14
  }
  ctx.beginPath()
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2)
  const avatarGrad = ctx.createRadialGradient(
    avatarX - avatarR * 0.35,
    avatarY - avatarR * 0.35,
    avatarR * 0.15,
    avatarX,
    avatarY,
    avatarR,
  )
  avatarGrad.addColorStop(0, isCurrent ? '#F5D570' : '#4A4A6E')
  avatarGrad.addColorStop(1, isCurrent ? '#D4AC0D' : '#2A2A4E')
  ctx.fillStyle = avatarGrad
  ctx.fill()
  ctx.strokeStyle = isCurrent ? '#F1C40F' : isMe ? '#D4AC0D' : '#4A4A6E'
  ctx.lineWidth = isCurrent ? 2 : 1
  ctx.stroke()
  if (isCurrent) ctx.restore()

  ctx.fillStyle = '#F5F0E1'
  ctx.font = `bold ${Math.round(avatarR * 0.9)}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(info.displayName.slice(0, 1) || '?', avatarX, avatarY + 1)

  // 昵称
  if (!compact) {
    const nameSize = fitFontSize(ctx, info.displayName, w - 8, 12)
    ctx.font = `bold ${nameSize}px system-ui, sans-serif`
    ctx.fillStyle = isMe ? '#F5F0E1' : '#C4C4D4'
    ctx.fillText(info.displayName, x, avatarY + avatarR + 12)
  }

  // 手牌数徽章（圆形，当前玩家高亮）
  const badgeR = Math.max(6, Math.round(size * 0.09))
  const badgeY = compact ? avatarY + avatarR + 8 : avatarY + avatarR + 24
  ctx.beginPath()
  ctx.arc(x, badgeY, badgeR, 0, Math.PI * 2)
  ctx.fillStyle = isCurrent ? '#F1C40F' : '#2A2A4E'
  ctx.fill()
  ctx.strokeStyle = isCurrent ? '#B7950B' : '#4A4A6E'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = isCurrent ? '#1A1A2E' : '#F5F0E1'
  ctx.font = `bold ${Math.round(badgeR * 1.1)}px system-ui, sans-serif`
  ctx.fillText(String(info.handCardCount), x, badgeY + 1)

  // 业障 / 功德 / 脱身
  const lineY = badgeY + badgeR + 9
  let statusText: string
  let statusColor: string
  if (info.isEscaped) {
    statusText = '已脱身'
    statusColor = '#27AE60'
  } else if (info.penaltyScore === 0) {
    statusText = '功德'
    statusColor = '#F1C40F'
  } else {
    statusText = `业 ${info.penaltyScore}`
    statusColor = '#E74C3C'
  }
  ctx.fillStyle = statusColor
  ctx.font = `bold ${compact ? 10 : 11}px system-ui, sans-serif`
  ctx.fillText(statusText, x, lineY)

  ctx.restore()

  // 掉线标识（独立绘制，不受灰度滤镜影响）
  if (!info.isOnline) {
    ctx.save()
    ctx.fillStyle = '#C0392B'
    ctx.font = 'bold 10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('掉线', x, py + h - 5)
    ctx.restore()
  }
}

// ===== 动态渲染器：中央出牌区 =====

export class PlayAreaRenderer implements DynamicRenderer {
  private readonly engine: CanvasRenderEngine
  private dirty: Rect[] = []
  private unsubscribe: (() => void)[] = []

  constructor(engine: CanvasRenderEngine) {
    this.engine = engine
  }

  attach(): void {
    const markPlayAreaDirty = (): void => this.markDirty()
    this.unsubscribe.push(
      watchSlice(useGameStore, (s) => s.topCard, markPlayAreaDirty),
      watchSlice(useGameStore, (s) => s.tableCards, markPlayAreaDirty),
      watchSlice(useGameStore, (s) => s.isFirstPlayOfRound, markPlayAreaDirty),
    )
    this.markDirty()
  }

  detach(): void {
    for (const unsub of this.unsubscribe) unsub()
    this.unsubscribe = []
  }

  update(): void {
    // 静态绘制，无逐帧插值
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { widthPx, heightPx } = this.engine
    const game = useGameStore.getState()
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, game.players.length),
    )
    const area = layout.playArea
    const areaCx = area.x + area.w / 2
    const areaCy = area.y + area.h / 2

    // 出牌区底台：八边形金色线框 + 中心淡金聚光（美术圣经 §7.4）
    ctx.save()

    octagonPath(ctx, areaCx, areaCy, area.w * 0.52, area.h * 0.58)
    ctx.fillStyle = 'rgba(22, 33, 62, 0.85)'
    ctx.fill()

    // 中心聚光（径向渐变淡金，向外渐隐）
    const glow = ctx.createRadialGradient(
      areaCx,
      areaCy,
      area.w * 0.1,
      areaCx,
      areaCy,
      area.w * 0.6,
    )
    glow.addColorStop(0, 'rgba(241, 196, 15, 0.08)')
    glow.addColorStop(1, 'rgba(241, 196, 15, 0)')
    octagonPath(ctx, areaCx, areaCy, area.w * 0.52, area.h * 0.58)
    ctx.fillStyle = glow
    ctx.fill()

    // 金色细线（外圈 + 内圈双层）
    ctx.strokeStyle = 'rgba(212, 172, 13, 0.6)'
    ctx.lineWidth = 1.5
    octagonPath(ctx, areaCx, areaCy, area.w * 0.52, area.h * 0.58)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(212, 172, 13, 0.22)'
    ctx.lineWidth = 1
    octagonPath(ctx, areaCx, areaCy, area.w * 0.46, area.h * 0.52)
    ctx.stroke()

    if (game.topCard) {
      // 顶牌放大居中：视觉焦点（立绘清晰可读），克制金色光效围绕
      const cardW = Math.min(110, area.w * 0.55)
      const cardH = cardW * 1.4
      const cardX = area.x + (area.w - cardW) / 2
      const cardY = area.y + (area.h - cardH) / 2 - 3
      drawCard(ctx, game.topCard, {
        x: cardX,
        y: cardY,
        w: cardW,
        h: cardH,
        highlighted: true,
      })
      // 顶牌焦点：金色描边 + 阴影（美术圣经 §5.4 P1）
      ctx.save()
      ctx.shadowColor = '#F1C40F'
      ctx.shadowBlur = 18
      ctx.strokeStyle = 'rgba(241, 196, 15, 0.85)'
      ctx.lineWidth = 1.5
      roundRectPath(ctx, cardX - 2, cardY - 2, cardW + 4, cardH + 4, 10)
      ctx.stroke()
      ctx.restore()
      // 场上牌数（八边形底部内侧，避开顶牌）
      ctx.font = 'bold 12px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#F5D570'
      ctx.fillText(`场上 ${game.tableCards.length} 张`, area.x + area.w / 2, area.y + area.h - 4)
    } else {
      ctx.font = '14px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = game.isFirstPlayOfRound ? '#F1C40F' : '#9AA0A6'
      ctx.fillText('回合首牌', area.x + area.w / 2, area.y + area.h / 2)
    }
    ctx.restore()

    this.dirty = [area]
  }

  dirtyRects(): Rect[] {
    const rects = this.dirty
    this.dirty = []
    return rects
  }

  private markDirty(): void {
    const { widthPx, heightPx } = this.engine
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, useGameStore.getState().players.length),
    )
    this.dirty.push(layout.playArea)
    this.engine.requestFrame()
  }
}

// ===== 动态渲染器：方向指示器 =====

const DIRECTION_ANIM_MS = 800

export class DirectionIndicator implements DynamicRenderer {
  private readonly engine: CanvasRenderEngine
  private dirty: Rect[] = []
  private unsubscribe: (() => void)[] = []
  private currentDirection: PlayDirection = PlayDirection.CLOCKWISE
  private animating = false
  private animStart = 0

  constructor(engine: CanvasRenderEngine) {
    this.engine = engine
    this.currentDirection = useGameStore.getState().direction
  }

  attach(): void {
    this.unsubscribe.push(
      watchSlice(useGameStore, (s) => s.direction, (_, next) => {
        this.currentDirection = next
        this.animating = true
        this.animStart = performance.now()
        this.markDirty()
      }),
    )
    this.markDirty()
  }

  detach(): void {
    for (const unsub of this.unsubscribe) unsub()
    this.unsubscribe = []
  }

  update(): void {
    if (!this.animating) return
    if (performance.now() - this.animStart >= DIRECTION_ANIM_MS) {
      this.animating = false
    }
    this.markDirty()
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { widthPx, heightPx } = this.engine
    const game = useGameStore.getState()
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, game.players.length),
    )
    const progress = this.animating
      ? easeOutCubic(
          Math.min(1, (performance.now() - this.animStart) / DIRECTION_ANIM_MS),
        )
      : 1

    // 边缘锚点：出牌区右侧，小弧线不再占据中央
    const anchor = computeDirectionAnchor(layout)
    drawDirectionArrow(
      ctx,
      anchor.x,
      anchor.y,
      anchor.radius,
      this.currentDirection,
      progress,
    )
    this.dirty = [directionDirtyRect(anchor)]
  }

  dirtyRects(): Rect[] {
    const rects = this.dirty
    this.dirty = []
    return rects
  }

  private markDirty(): void {
    const { widthPx, heightPx } = this.engine
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, useGameStore.getState().players.length),
    )
    this.dirty.push(directionDirtyRect(computeDirectionAnchor(layout)))
    this.engine.requestFrame()
  }
}

/** 方向指示器脏区域：弧线 + 箭头尖端 + 下方文字标签的覆盖范围 */
function directionDirtyRect(anchor: {
  x: number
  y: number
  radius: number
}): Rect {
  const r = anchor.radius
  return {
    x: anchor.x - r - 20,
    y: anchor.y - r - 20,
    w: r * 2 + 40,
    h: r * 2 + 84,
  }
}

/** 环形方向箭头：金色弧段 + 两端圆点 + 箭头 + 方向文字标签（尺寸随 radius 缩放） */
function drawDirectionArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  direction: PlayDirection,
  progress: number,
): void {
  const sweep = (Math.PI * 0.55) * progress
  // 弧段起点固定在下半区，箭头端随 direction 前进
  const startAngle =
    direction === PlayDirection.CLOCKWISE
      ? Math.PI * 0.6
      : Math.PI * 0.6 + sweep
  const endAngle =
    direction === PlayDirection.CLOCKWISE
      ? Math.PI * 0.6 + sweep
      : Math.PI * 0.6
  // 随半径缩放的笔画尺寸（边缘小弧线也清晰可读）
  const lineW = Math.max(2, radius * 0.11)
  const dotR = Math.max(2.5, radius * 0.12)

  ctx.save()
  ctx.lineCap = 'round'

  // 金色弧线（带微光）
  ctx.save()
  ctx.shadowColor = '#F1C40F'
  ctx.shadowBlur = Math.max(6, radius * 0.3)
  ctx.strokeStyle = '#F1C40F'
  ctx.lineWidth = lineW
  ctx.globalAlpha = 0.95
  ctx.beginPath()
  ctx.arc(cx, cy, radius, startAngle, endAngle)
  ctx.stroke()
  ctx.restore()

  // 弧线两端金色圆点装饰
  for (const a of [startAngle, endAngle]) {
    const dx = cx + radius * Math.cos(a)
    const dy = cy + radius * Math.sin(a)
    ctx.beginPath()
    ctx.arc(dx, dy, dotR, 0, Math.PI * 2)
    ctx.fillStyle = '#F5D570'
    ctx.fill()
  }

  // 箭头尖端（位于弧段行进方向末端）
  const tipAngle = endAngle
  const tipX = cx + radius * Math.cos(tipAngle)
  const tipY = cy + radius * Math.sin(tipAngle)
  // 切向：顺时针 = (-sinθ, cosθ)；逆时针取反
  const tangentDir = direction === PlayDirection.CLOCKWISE ? 1 : -1
  const tx = -Math.sin(tipAngle) * tangentDir
  const ty = Math.cos(tipAngle) * tangentDir
  const size = Math.max(7, radius * 0.36)

  ctx.fillStyle = '#F5D570'
  ctx.beginPath()
  ctx.moveTo(tipX + tx * size * 1.3, tipY + ty * size * 1.3)
  ctx.lineTo(
    tipX + Math.cos(tipAngle + Math.PI * 0.72) * size,
    tipY + Math.sin(tipAngle + Math.PI * 0.72) * size,
  )
  ctx.lineTo(
    tipX + Math.cos(tipAngle - Math.PI * 0.72) * size,
    tipY + Math.sin(tipAngle - Math.PI * 0.72) * size,
  )
  ctx.closePath()
  ctx.fill()

  // 方向文字标签（金色小字，位于弧段下方）
  const label = direction === PlayDirection.CLOCKWISE ? '顺时针' : '逆时针'
  ctx.font = 'bold 11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#F5D570'
  ctx.globalAlpha = 0.9
  ctx.fillText(label, cx, cy + radius + 16)

  ctx.restore()
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

// ===== 复合渲染器：牌桌 =====

export class TableRenderer implements StaticRenderer {
  private readonly engine: CanvasRenderEngine
  private readonly playArea: PlayAreaRenderer
  private readonly direction: DirectionIndicator
  private unsubscribe: (() => void)[] = []

  constructor(engine: CanvasRenderEngine) {
    this.engine = engine
    this.playArea = new PlayAreaRenderer(engine)
    this.direction = new DirectionIndicator(engine)
  }

  /** 注册到引擎（静态 + 动态层）并订阅 store */
  attach(): void {
    this.engine.setStaticRenderer(this)
    this.engine.addDynamicRenderer(this.playArea)
    this.engine.addDynamicRenderer(this.direction)
    this.playArea.attach()
    this.direction.attach()

    // 座位/玩家信息变化 → 静态层失效（低频）
    const invalidate = (): void => this.engine.invalidateStatic()
    this.unsubscribe.push(
      watchSlice(useGameStore, (s) => s.players, invalidate),
      watchSlice(useGameStore, (s) => s.currentPlayerSeat, invalidate),
      watchSlice(useGameStore, (s) => s.mySeat, invalidate),
      watchSlice(useGameStore, (s) => s.roundCount, invalidate),
      watchSlice(useGameStore, (s) => s.phase, invalidate),
    )
    this.engine.invalidateStatic()
  }

  detach(): void {
    for (const unsub of this.unsubscribe) unsub()
    this.unsubscribe = []
    this.playArea.detach()
    this.direction.detach()
    this.engine.removeDynamicRenderer(this.direction)
    this.engine.removeDynamicRenderer(this.playArea)
    this.engine.setStaticRenderer(null)
  }

  /** 静态层：牌桌背景 + 座位布局 */
  render(ctx: CanvasRenderingContext2D): void {
    const { widthPx, heightPx } = this.engine
    const game = useGameStore.getState()
    const layout = computeTableLayout(
      widthPx,
      heightPx,
      Math.max(4, game.players.length),
      game.mySeat,
    )
    const minDim = Math.min(widthPx, heightPx)

    // 背景：水墨晕染（中心远山青 #1B2A52 → 宣纸暗 #16213E → 深墨 #0F0F1F）
    const bg = ctx.createRadialGradient(
      layout.centerX,
      layout.centerY,
      minDim * 0.05,
      layout.centerX,
      layout.centerY,
      Math.max(widthPx, heightPx) * 0.72,
    )
    bg.addColorStop(0, '#1B2A52')
    bg.addColorStop(0.45, '#16213E')
    bg.addColorStop(1, '#0F0F1F')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, widthPx, heightPx)

    // 水墨晕染圆（泼墨层次）
    drawInkWashCircles(ctx, widthPx, heightPx)

    // 底部水墨山脉剪影（低对比度，不干扰信息）
    drawMountainSilhouette(ctx, widthPx, heightPx)

    // 手牌托盘：底部深色渐变衬底 + 顶部淡金细线（视觉分层：手牌为焦点区）
    const hand = layout.handArea
    const trayGrad = ctx.createLinearGradient(0, hand.y - 24, 0, hand.y + hand.h)
    trayGrad.addColorStop(0, 'rgba(15, 15, 31, 0)')
    trayGrad.addColorStop(0.35, 'rgba(15, 15, 31, 0.55)')
    trayGrad.addColorStop(1, 'rgba(15, 15, 31, 0.85)')
    ctx.fillStyle = trayGrad
    ctx.fillRect(0, hand.y - 24, widthPx, hand.h + 24)
    ctx.strokeStyle = 'rgba(212, 172, 13, 0.28)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(widthPx * 0.08, hand.y + 4)
    ctx.lineTo(widthPx * 0.92, hand.y + 4)
    ctx.stroke()

    // 桌面圆环装饰（淡金细虚线）
    ctx.save()
    ctx.strokeStyle = 'rgba(212, 172, 13, 0.18)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 8])
    ctx.beginPath()
    ctx.arc(layout.centerX, layout.centerY, minDim * 0.26, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()

    // 座位面板
    const playerBySeat = new Map<number, PublicPlayerInfo>()
    for (const p of game.players) playerBySeat.set(p.seatIndex, p)
    for (const seat of layout.seats) {
      const info = playerBySeat.get(seat.seatIndex)
      if (!info) continue
      const isCurrent = seat.seatIndex === game.currentPlayerSeat
      const isMe = seat.seatIndex === game.mySeat
      drawSeatPanel(ctx, info, seat.x, seat.y, layout.seatSize, isCurrent, isMe)
    }

    // 回合计数（顶栏信息由 DOM 承担，此处仅底纹提示）
    if (game.roundCount > 0) {
      ctx.font = '12px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#9AA0A6'
      ctx.fillText(`回合 #${game.roundCount}`, widthPx / 2, 20)
    }
  }
}

// ===== Store 字段订阅工具 =====

/**
 * 按字段订阅 zustand store：仅当选中切片变化时触发回调。
 * 渲染器不持有游戏状态，绘制时实时读取；订阅只负责"标记脏区域"。
 */
export function watchSlice<TState, T>(
  store: {
    subscribe: (listener: (state: TState, prevState: TState) => void) => () => void
  },
  select: (state: TState) => T,
  onChanged: (prev: T, next: T) => void,
): () => void {
  return store.subscribe((state, prevState) => {
    const prev = select(prevState)
    const next = select(state)
    if (!Object.is(prev, next)) {
      onChanged(prev, next)
    }
  })
}

/** 便捷工厂：注册牌桌渲染器到引擎并返回 TableRenderer */
export function attachTableRenderer(
  engine: CanvasRenderEngine,
): TableRenderer {
  const renderer = new TableRenderer(engine)
  renderer.attach()
  return renderer
}
