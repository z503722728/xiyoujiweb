/**
 * EP-07-07：DOM 手牌卡片（可与 Canvas 交互选中）
 *
 * 视觉与美术圣经一致：
 *   - 顶部类型色条 + 花色符号 + 立绘图片（占中部主体）+ 点数角标
 *   - 可出牌：类型色边框光晕
 *   - 选中：鎏金描边 + 上浮
 *   - 不可出：降不透明度 + 灰度
 *   - 万能牌化身：显示化身后的类型配色 + 化身类型的立绘
 */
import {
  CardType,
  FACE_TO_CHARACTER,
  FACE_TO_DISPLAY,
  Suit,
  type Card,
  type WildTransform,
} from '@xiyou/shared'
import { memo } from 'react'

import { getCardImageUrl } from '../../canvas/card-image-cache'
import {
  CARD_TYPE_COLORS,
  CARD_TYPE_LABELS,
  SUIT_SYMBOLS,
} from '../../canvas/table-renderer'

export interface DomCardProps {
  card: Card
  width: number
  height: number
  selected?: boolean
  highlighted?: boolean
  dimmed?: boolean
  /** 万能牌化身目标（绘制为化身后的牌） */
  wildTransform?: WildTransform | null
  /** 飞行动画中隐藏 */
  hidden?: boolean
  /** 点击回调（接收 card 参数，便于父组件用 useCallback 传稳定引用） */
  onClick?: (card: Card) => void
  /** 测试定位用 */
  testId?: string
}

/** 妖怪花色符号（排序标识） */
export function suitSymbolOf(card: Card): string {
  return card.suit === Suit.NONE ? '' : SUIT_SYMBOLS[card.suit]
}

/**
 * memo 自定义比较：仅状态类 props 变化才重渲。
 * card/wildTransform/onClick 用引用比较，配合父组件的 useMemo/useCallback，
 * 避免选中单张牌时整个手牌列表跟着重渲染。
 */
function domCardPropsEqual(prev: DomCardProps, next: DomCardProps): boolean {
  return (
    prev.card === next.card &&
    prev.width === next.width &&
    prev.height === next.height &&
    prev.selected === next.selected &&
    prev.highlighted === next.highlighted &&
    prev.dimmed === next.dimmed &&
    prev.hidden === next.hidden &&
    prev.wildTransform === next.wildTransform &&
    prev.onClick === next.onClick &&
    prev.testId === next.testId
  )
}

function DomCardImpl({
  card,
  width,
  height,
  selected = false,
  highlighted = false,
  dimmed = false,
  wildTransform = null,
  hidden = false,
  onClick,
  testId,
}: DomCardProps): React.JSX.Element {
  const scheme = wildTransform
    ? CARD_TYPE_COLORS[wildTransform.transformToType]
    : CARD_TYPE_COLORS[card.type]
  const isWildShown = card.type === CardType.WILD && !wildTransform
  const imageFace = wildTransform ? wildTransform.transformToFace : card.face
  const display = FACE_TO_DISPLAY[card.face]
  const character = card.characterName ?? FACE_TO_CHARACTER[card.face]
  const suitSymbol = suitSymbolOf(card)
  const artworkUrl = getCardImageUrl(imageFace)

  const classes = ['dom-card']
  if (selected) classes.push('is-selected')
  if (highlighted && !dimmed) classes.push('is-highlighted')
  if (dimmed) classes.push('is-dimmed')
  if (hidden) classes.push('is-hidden')
  if (isWildShown) classes.push('is-wild')
  if (wildTransform) classes.push('is-transformed')

  return (
    <div
      className={classes.join(' ')}
      data-testid={testId}
      data-card-id={card.cardId}
      style={{
        width,
        height,
        background: scheme.background,
        borderColor: scheme.main,
        color: card.type === CardType.SKILL ? '#D6EAF8' : scheme.text,
      }}
      onClick={onClick ? () => onClick(card) : undefined}
      role="button"
      aria-label={`${CARD_TYPE_LABELS[card.type]} ${display}`}
    >
      <div
        className="dom-card-bar"
        style={{
          background: isWildShown
            ? 'linear-gradient(90deg,#8E44AD,#16A085,#F39C12)'
            : scheme.main,
        }}
      >
        {suitSymbol && <span className="dom-card-suit">{suitSymbol}</span>}
        {wildTransform && (
          <span className="dom-card-transform-tag">化身{CARD_TYPE_LABELS[wildTransform.transformToType]}</span>
        )}
      </div>
      {artworkUrl && (
        <img
          className="dom-card-artwork"
          src={artworkUrl}
          alt=""
          loading="lazy"
          draggable={false}
          onError={(e) => {
            // 立绘加载失败时隐藏（不影响纯文字回退显示）
            e.currentTarget.style.display = 'none'
          }}
        />
      )}
      <div className="dom-card-bottom">
        <div className="dom-card-num">{display}</div>
        {character && width >= 56 && (
          <div className="dom-card-character">{character}</div>
        )}
        {!character && width < 56 && (
          <div className="dom-card-character">{CARD_TYPE_LABELS[card.type]}</div>
        )}
      </div>
      {isWildShown && <div className="dom-card-wild-hint">可化身</div>}
      {selected && <div className="dom-card-selected-mark">已选</div>}
    </div>
  )
}

/** memo 包装：状态不变时跳过重渲染（手牌选中卡顿修复） */
export const DomCard = memo(DomCardImpl, domCardPropsEqual)
