/**
 * 卡牌立绘图片缓存单元测试。
 *
 * 环境无 DOM，通过 stubGlobal('Image') 注入假 Image 实现，
 * 覆盖 URL 映射、懒加载缓存、就绪判断三条路径。
 */
import { CardFace } from '@xiyou/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearCardImageCache,
  getCardImageUrl,
  getCachedCardImage,
  isCardImageReady,
  loadCardImage,
} from '@xiyou/client/canvas/card-image-cache'

class FakeImage {
  src = ''
  complete = false
  naturalWidth = 0
  naturalHeight = 0
  width = 0
  height = 0
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
}

beforeEach(() => {
  clearCardImageCache()
  vi.stubGlobal('Image', FakeImage)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('card-image-cache', () => {
  it('getCardImageUrl 返回 /cards/card_{face}.webp', () => {
    expect(getCardImageUrl(CardFace.FIVE)).toBe('/cards/card_5.webp')
    expect(getCardImageUrl(CardFace.BIG_JOKER)).toBe('/cards/card_14.webp')
    expect(getCardImageUrl(CardFace.SMALL_JOKER)).toBe('/cards/card_15.webp')
    expect(getCardImageUrl(CardFace.WILD)).toBe('/cards/card_99.webp')
  })

  it('loadCardImage 懒加载并缓存同一实例', () => {
    const a = loadCardImage(CardFace.FIVE)
    const b = loadCardImage(CardFace.FIVE)
    expect(a).not.toBeNull()
    expect(b).toBe(a)
    expect(getCachedCardImage(CardFace.FIVE)).toBe(a)
    expect(getCachedCardImage(CardFace.KING)).toBeNull()
  })

  it('图片未解码时 isCardImageReady 为 false', () => {
    const img = loadCardImage(CardFace.FIVE)
    expect(isCardImageReady(img)).toBe(false)
  })

  it('图片解码完成后 isCardImageReady 为 true', () => {
    const img = loadCardImage(CardFace.FIVE)
    expect(img).not.toBeNull()
    const fake = img as unknown as FakeImage
    fake.complete = true
    fake.naturalWidth = 480
    fake.naturalHeight = 672
    expect(isCardImageReady(img)).toBe(true)
  })
})
