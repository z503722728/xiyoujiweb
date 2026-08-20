/**
 * 卡牌立绘图片懒加载缓存。
 *
 * 立绘位于 Vite public 目录（/cards/card_{face}.webp），运行时绝对路径加载。
 * - loadCardImage：懒加载 + 缓存（首次创建 <img>，后续命中缓存）
 * - preloadAllCardImages：启动时并行预加载全部 16 张
 * - isCardImageReady：判断图片是否已解码可绘制（drawImage 只能画已加载的图）
 *
 * 注意：本模块在 Node 测试环境无 DOM，仅在调用 loadCardImage 时才创建
 * Image；单测通过 stubGlobal('Image') 注入假实现即可覆盖。
 */
import { CardFace } from '@xiyou/shared'

/** face -> 立绘 URL（/cards/card_{face}.webp） */
const CARD_IMAGE_URLS: Partial<Record<CardFace, string>> = {
  [CardFace.FIVE]: '/cards/card_5.webp', // 孙悟空（齐天大圣）
  [CardFace.EIGHT]: '/cards/card_8.webp', // 猪八戒（天蓬元帅）
  [CardFace.THREE]: '/cards/card_3.webp', // 沙僧（卷帘大将）
  [CardFace.TEN]: '/cards/card_10.webp', // 唐僧（唐三藏）
  [CardFace.KING]: '/cards/card_13.webp', // 牛魔王
  [CardFace.QUEEN]: '/cards/card_12.webp', // 白骨精
  [CardFace.JACK]: '/cards/card_11.webp', // 蜘蛛精
  [CardFace.NINE]: '/cards/card_9.webp', // 红孩儿
  [CardFace.SEVEN]: '/cards/card_7.webp', // 黄风怪
  [CardFace.SIX]: '/cards/card_6.webp', // 黑熊精
  [CardFace.FOUR]: '/cards/card_4.webp', // 小钻风
  [CardFace.BIG_JOKER]: '/cards/card_14.webp', // 如来佛祖
  [CardFace.SMALL_JOKER]: '/cards/card_15.webp', // 观音菩萨
  [CardFace.ACE]: '/cards/card_1.webp', // 筋斗云（跳过）
  [CardFace.TWO]: '/cards/card_2.webp', // 乾坤袋（翻转）
  [CardFace.WILD]: '/cards/card_99.webp', // 道法自然（太极八卦）
}

/** 全部有立绘的面值（预加载用） */
const ALL_CARD_FACES: readonly CardFace[] = [
  CardFace.FIVE,
  CardFace.EIGHT,
  CardFace.THREE,
  CardFace.TEN,
  CardFace.KING,
  CardFace.QUEEN,
  CardFace.JACK,
  CardFace.NINE,
  CardFace.SEVEN,
  CardFace.SIX,
  CardFace.FOUR,
  CardFace.BIG_JOKER,
  CardFace.SMALL_JOKER,
  CardFace.ACE,
  CardFace.TWO,
  CardFace.WILD,
]

const cache = new Map<CardFace, HTMLImageElement>()

/** 返回指定面值对应的立绘 URL；无立绘返回 null */
export function getCardImageUrl(face: CardFace): string | null {
  return CARD_IMAGE_URLS[face] ?? null
}

/** 懒加载单张立绘：命中缓存直接返回，否则创建 <img> 并写入 src */
export function loadCardImage(face: CardFace): HTMLImageElement | null {
  const url = getCardImageUrl(face)
  if (!url) return null

  const cached = cache.get(face)
  if (cached) return cached

  const img = new Image()
  img.src = url
  cache.set(face, img)
  return img
}

/** 读取已缓存图片（不触发加载）；未缓存返回 null */
export function getCachedCardImage(face: CardFace): HTMLImageElement | null {
  return cache.get(face) ?? null
}

/** 图片是否已解码、可安全 drawImage */
export function isCardImageReady(
  img: HTMLImageElement | null,
): img is HTMLImageElement {
  return img !== null && img.complete && img.naturalWidth > 0
}

/**
 * 启动时预加载全部立绘。单张加载失败不抛出（降级为文字回退），
 * 整体在全部 settle 后 resolve。
 */
export async function preloadAllCardImages(): Promise<void> {
  await Promise.all(
    ALL_CARD_FACES.map((face) => {
      const img = loadCardImage(face)
      if (!img || img.complete) return Promise.resolve()
      return new Promise<void>((resolve) => {
        img.onload = (): void => resolve()
        img.onerror = (): void => resolve()
      })
    }),
  )
}

/** 清空缓存（测试用） */
export function clearCardImageCache(): void {
  cache.clear()
}
