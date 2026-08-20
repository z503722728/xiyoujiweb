/**
 * EP-07-07：S5 牌桌 HUD（核心屏幕）
 *
 * 整合（GDD-6 §2.6）：
 *   - 顶栏：暂停 / 回合 / 方向 / 底牌剩余数 / 终局标识
 *   - Canvas 牌桌（TableCanvas：背景 + 座位 + 出牌区 + 方向指示）
 *   - DOM 手牌区（HandOverlay：点击选中，可出牌高亮，配合 animation-director 飞行动画）
 *   - 计分板侧栏 + 操作区（GameActions：克制提示 / 出牌 / 不出牌）
 *   - 弹窗：暂停菜单 / 克制提示 / 万能化身 / 弃牌确认
 *
 * 性能（ADR-004 / architecture-review）：GameHUD 用 useShallow 批量订阅公共状态；
 * 手牌区（HandOverlay）与操作区（GameActions）拆分为 memo 子组件并各自订阅所需字段，
 * 避免任一状态变化（如 topCard 更新）触发整个 HUD 含 Canvas/手牌的全量重渲。
 */
import { sortHandForDisplay } from '@xiyou/game-core'
import {
  GamePhase,
  MessageType,
  PlayDirection,
  type Card,
  type WildTransform,
} from '@xiyou/shared'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import {
  computeHandFan,
  computeTableLayout,
} from '../../canvas/table-renderer'
import { computeDrawPileCount } from '../../lib/game-ui-utils'
import { getWsClient } from '../../network/ws-singleton'
import { useGameStore } from '../../stores/game-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'
import { DomCard } from '../common/DomCard'
import { ScoreBoard } from '../common/ScoreBoard'
import {
  TableCanvas,
  type TableCanvasApi,
} from '../common/TableCanvas'

import { PauseMenu } from './PauseMenu'

import type { Rect } from '../../canvas/render-engine'

interface HandOverlayProps {
  handArea: Rect
  width: number
  height: number
  flyingIds: string[]
}

/** DOM 手牌覆盖层：仅订阅手牌相关字段，避免其它状态变化触发重渲 */
const HandOverlay = memo(function HandOverlay({
  handArea,
  width,
  height,
  flyingIds,
}: HandOverlayProps): React.JSX.Element {
  const { myHand, isMyTurn, playableCardIds } = useGameStore(
    useShallow((s) => ({
      myHand: s.myHand,
      isMyTurn: s.isMyTurn,
      playableCardIds: s.playableCardIds,
    })),
  )
  const { selectedCardIds, wildTransforms, toggleCard, setShowWildPanel } =
    useUiStore(
      useShallow((s) => ({
        selectedCardIds: s.selectedCardIds,
        wildTransforms: s.wildTransforms,
        toggleCard: s.toggleCard,
        setShowWildPanel: s.setShowWildPanel,
      })),
    )

  const wildByCardId = useMemo(() => {
    const map = new Map<string, WildTransform>()
    for (const t of wildTransforms) map.set(t.wildCard.cardId, t)
    return map
  }, [wildTransforms])

  const handSlots = useMemo(
    () => computeHandFan(sortHandForDisplay(myHand), handArea),
    [myHand, handArea],
  )
  const selectedSet = useMemo(() => new Set(selectedCardIds), [selectedCardIds])
  const playableSet = useMemo(() => new Set(playableCardIds), [playableCardIds])

  // 稳定引用：DomCard 已 memo 化，回调引用稳定才能避免无关手牌重渲
  const handleCardClick = useCallback(
    (card: Card): void => {
      if (!isMyTurn) return
      const playable = playableSet.has(card.cardId)
      if (!playable && !card.isWild) return
      toggleCard(card.cardId)
      if (card.isWild && !selectedSet.has(card.cardId)) {
        setShowWildPanel(true)
      }
    },
    [isMyTurn, playableSet, selectedSet, toggleCard, setShowWildPanel],
  )

  return (
    <div className="dom-hand-overlay" style={{ width, height }}>
      {handSlots.map((slot, i) => {
        const card = slot.card
        const isSelected = selectedSet.has(card.cardId)
        const isPlayable = playableSet.has(card.cardId)
        const dimmed = isMyTurn ? !isPlayable : true
        const lift = isSelected ? 16 : 0
        const transform = wildByCardId.get(card.cardId) ?? null
        return (
          <div
            key={card.cardId}
            className="dom-card-slot"
            style={{
              left: slot.x,
              top: slot.y - lift,
              width: slot.w,
              height: slot.h,
              transform: `rotate(${slot.rotation}rad)`,
            }}
          >
            <DomCard
              card={card}
              width={slot.w}
              height={slot.h}
              selected={isSelected}
              highlighted={isPlayable}
              dimmed={dimmed}
              wildTransform={transform}
              hidden={flyingIds.includes(card.cardId)}
              onClick={handleCardClick}
              testId={`hand-card-${i}`}
            />
          </div>
        )
      })}
    </div>
  )
})

interface GameActionsProps {
  onAnimatePlay: (cards: Card[]) => void
}

/** 操作区（克制提示 / 出牌 / 不出牌）：仅订阅出牌动作所需字段 */
const GameActions = memo(function GameActions({
  onAnimatePlay,
}: GameActionsProps): React.JSX.Element {
  const { myHand, isMyTurn } = useGameStore(
    useShallow((s) => ({ myHand: s.myHand, isMyTurn: s.isMyTurn })),
  )
  const {
    selectedCardIds,
    wildTransforms,
    clearSelection,
    setShowWildPanel,
    setShowPassConfirm,
    setShowRestraintCard,
    settings,
  } = useUiStore(
    useShallow((s) => ({
      selectedCardIds: s.selectedCardIds,
      wildTransforms: s.wildTransforms,
      clearSelection: s.clearSelection,
      setShowWildPanel: s.setShowWildPanel,
      setShowPassConfirm: s.setShowPassConfirm,
      setShowRestraintCard: s.setShowRestraintCard,
      settings: s.settings,
    })),
  )

  const wildByCardId = useMemo(() => {
    const map = new Map<string, WildTransform>()
    for (const t of wildTransforms) map.set(t.wildCard.cardId, t)
    return map
  }, [wildTransforms])

  const selectedSet = useMemo(() => new Set(selectedCardIds), [selectedCardIds])
  const selectedCards = useMemo(
    () => myHand.filter((c) => selectedSet.has(c.cardId)),
    [myHand, selectedSet],
  )
  const selectedWilds = useMemo(
    () => selectedCards.filter((c) => c.isWild),
    [selectedCards],
  )
  const missingTransforms = selectedWilds.some(
    (w) => !wildByCardId.has(w.cardId),
  )

  const handlePlay = useCallback((): void => {
    if (!isMyTurn) return
    if (selectedCards.length === 0) return
    if (missingTransforms) {
      setShowWildPanel(true)
      return
    }
    const wildTransformsForPlay = selectedWilds.map((w) => {
      const t = wildByCardId.get(w.cardId)
      return t as WildTransform
    })
    const ok = getWsClient().send(MessageType.ACTION_PLAY, {
      cardIds: selectedCards.map((c) => c.cardId),
      ...(wildTransformsForPlay.length > 0
        ? { wildTransforms: wildTransformsForPlay }
        : {}),
    })
    if (ok && settings.animationsEnabled) {
      onAnimatePlay(selectedCards)
    }
    clearSelection()
  }, [
    isMyTurn,
    selectedCards,
    missingTransforms,
    selectedWilds,
    wildByCardId,
    settings.animationsEnabled,
    onAnimatePlay,
    clearSelection,
    setShowWildPanel,
  ])

  const handlePass = useCallback((): void => {
    if (!isMyTurn) return
    setShowPassConfirm(true)
  }, [isMyTurn, setShowPassConfirm])

  return (
    <footer className="game-actions">
      <Button
        variant="secondary"
        className="action-hint-btn"
        onClick={() => setShowRestraintCard(true)}
      >
        克制提示卡
      </Button>
      <Button
        variant="primary"
        className="action-play-btn"
        disabled={!isMyTurn || selectedCards.length === 0}
        onClick={handlePlay}
      >
        出牌
      </Button>
      <Button
        variant="danger"
        className="action-pass-btn"
        disabled={!isMyTurn}
        onClick={handlePass}
      >
        不出牌
      </Button>
    </footer>
  )
})

export function GameHUD(): React.JSX.Element {
  // —— 公共状态（useShallow 批量订阅，仅当这些字段浅比较变化时重渲）——
  const {
    players,
    currentPlayerSeat,
    direction,
    roundCount,
    phase,
    tableCards,
    topCard,
    isMyTurn,
  } = useGameStore(
    useShallow((s) => ({
      players: s.players,
      currentPlayerSeat: s.currentPlayerSeat,
      direction: s.direction,
      roundCount: s.roundCount,
      phase: s.phase,
      tableCards: s.tableCards,
      topCard: s.topCard,
      isMyTurn: s.isMyTurn,
    })),
  )

  // —— UI 状态 ——
  const { errorMessage, notice, setNotice } = useUiStore(
    useShallow((s) => ({
      errorMessage: s.errorMessage,
      notice: s.notice,
      setNotice: s.setNotice,
    })),
  )

  const [pauseOpen, setPauseOpen] = useState(false)
  const [flyingIds, setFlyingIds] = useState<string[]>([])
  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth || 1280, h: window.innerHeight || 720 }
      : { w: 1280, h: 720 },
  )
  const wrapRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<TableCanvasApi | null>(null)

  // 视口尺寸自适应（DOM 手牌布局与 Canvas 保持同一坐标系）
  // 注意：测量内容盒高度（减去 padding-bottom 的操作区预留），
  // 使 handArea 布局上移、避开底部操作按钮（见 styles.css --game-actions-reserve）
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const measure = (): void => {
      const rect = wrap.getBoundingClientRect()
      const cs =
        typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle(wrap)
          : null
      const padTop = cs ? parseFloat(cs.paddingTop) || 0 : 0
      const padBottom = cs ? parseFloat(cs.paddingBottom) || 0 : 0
      const h = rect.height - padTop - padBottom
      if (rect.width > 0 && h > 0) {
        setViewport({ w: rect.width, h })
      }
    }
    measure()
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(wrap)
    return () => ro?.disconnect()
  }, [])

  // 事件通知 toast 自动消失
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice, setNotice])

  // —— 派生（useMemo 依赖仅 viewport / players.length，尺寸或人数变化才重算）——
  const layout = useMemo(
    () => computeTableLayout(viewport.w, viewport.h, Math.max(4, players.length)),
    [viewport, players.length],
  )
  const drawPileCount = useMemo(
    () => computeDrawPileCount(players, tableCards, players.length),
    [players, tableCards],
  )

  const currentPlayerName =
    players.find((p) => p.seatIndex === currentPlayerSeat)?.displayName ?? '—'
  const directionLabel =
    direction === PlayDirection.CLOCKWISE ? '➡️ 顺时针' : '⬅️ 逆时针'
  const isEndgame = phase === GamePhase.ENDGAME

  // 出牌飞行动画（稳定引用：仅访问 ref 与 setFlyingIds，保证 GameActions memo 生效）
  const animatePlay = useCallback((cards: Card[]): void => {
    const wrap = wrapRef.current
    const api = apiRef.current
    if (!wrap || !api) return
    const wrapRect = wrap.getBoundingClientRect()
    const fromRects = cards.map((card) => {
      const el = wrap.querySelector<HTMLElement>(
        `[data-card-id="${card.cardId}"]`,
      )
      if (!el) return { x: 0, y: 0, w: 60, h: 84 }
      const r = el.getBoundingClientRect()
      return {
        x: r.left - wrapRect.left,
        y: r.top - wrapRect.top,
        w: r.width,
        h: r.height,
      }
    })
    setFlyingIds(cards.map((c) => c.cardId))
    void api
      .playCardsToCenter(cards, fromRects, api.getLayout().playArea, {
        onLand: () => setFlyingIds([]),
      })
      .catch(() => setFlyingIds([]))
  }, [])

  return (
    <div className="game-hud" data-testid="game-hud">
      {/* Canvas 牌桌 + DOM 手牌覆盖层（同一坐标系） */}
      <div className="game-canvas-wrap" ref={wrapRef}>
        <TableCanvas
          fallbackWidth={viewport.w}
          fallbackHeight={viewport.h}
          onReady={(api) => {
            apiRef.current = api
          }}
        />
        <HandOverlay
          handArea={layout.handArea}
          width={viewport.w}
          height={viewport.h}
          flyingIds={flyingIds}
        />

        {/* 顶栏 */}
        <header className="game-topbar">
          <Button variant="secondary" className="pause-btn" onClick={() => setPauseOpen(true)}>
            暂停
          </Button>
          <span className="topbar-info">回合 #{roundCount}</span>
          <span className="topbar-info">{directionLabel}</span>
          {isEndgame && <span className="topbar-endgame">⚡ 终局阶段 ⚡</span>}
          <span className="topbar-info">底牌 {drawPileCount} 张</span>
          <span className="topbar-turn">
            轮到 <b>{currentPlayerName}</b> 出牌
          </span>
        </header>

        {/* 出牌区信息浮层（顶牌文字，避免遮挡 canvas 图形） */}
        <div className="game-play-area-label">
          {topCard ? (
            <span>场上 {tableCards.length} 张</span>
          ) : (
            <span>{isMyTurn ? '回合首牌' : '等待出牌…'}</span>
          )}
        </div>

        {/* 错误提示浮层 */}
        {errorMessage && (
          <div className="game-error-toast" role="alert">
            {errorMessage}
          </div>
        )}

        {/* 事件通知浮层 */}
        {notice && (
          <div className="game-notice-toast" role="status" data-testid="game-notice">
            {notice}
          </div>
        )}

        {/* 计分板 */}
        <ScoreBoard />

        {/* 操作区 */}
        <GameActions onAnimatePlay={animatePlay} />
      </div>

      {pauseOpen && <PauseMenu onClose={() => setPauseOpen(false)} />}
    </div>
  )
}
