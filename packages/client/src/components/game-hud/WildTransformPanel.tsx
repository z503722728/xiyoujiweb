/**
 * EP-07-07：万能牌化身选择面板（GDD-6 §4.4 / §8.3）
 *
 * 选类型 → 妖怪牌展开花色 → 技能牌选 A/2 → 确认化身。
 * 化身声明保存在 uiStore.wildTransforms，出牌时随 ACTION_PLAY 一并发送。
 */
import { CardFace, CardType, Suit, type Card, type WildTransform } from '@xiyou/shared'
import { useEffect, useMemo, useState } from 'react'

import {
  buildWildTransform,
  DEFAULT_FACE_FOR_TYPE,
  isTransformSelectionComplete,
  type TransformSelection,
} from '../../lib/game-ui-utils'
import { useGameStore } from '../../stores/game-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'
import { Modal } from '../common/Modal'

const TARGET_TYPES: CardType[] = [
  CardType.DIVINE,
  CardType.MONSTER,
  CardType.MASTER,
  CardType.SPECIAL,
  CardType.SKILL,
]

const TARGET_TYPE_LABELS: Record<CardType, string> = {
  [CardType.DIVINE]: '神仙牌',
  [CardType.MONSTER]: '妖怪牌',
  [CardType.MASTER]: '师傅牌',
  [CardType.SPECIAL]: '特殊牌',
  [CardType.SKILL]: '技能牌',
  [CardType.WILD]: '万能牌',
}

const SUIT_OPTIONS: Array<{ suit: Suit; label: string }> = [
  { suit: Suit.SPADE, label: '♠ 黑桃' },
  { suit: Suit.HEART, label: '♥ 红桃' },
  { suit: Suit.CLUB, label: '♣ 梅花' },
  { suit: Suit.DIAMOND, label: '♦ 方块' },
]

const SKILL_FACE_OPTIONS: Array<{ face: CardFace; label: string }> = [
  { face: CardFace.ACE, label: 'A（跳过）' },
  { face: CardFace.TWO, label: '2（翻转）' },
]

export function WildTransformPanel(): React.JSX.Element {
  const show = useUiStore((s) => s.showWildPanel)
  const setShow = useUiStore((s) => s.setShowWildPanel)
  const selectedCardIds = useUiStore((s) => s.selectedCardIds)
  const wildTransforms = useUiStore((s) => s.wildTransforms)
  const setWildTransforms = useUiStore((s) => s.setWildTransforms)
  const myHand = useGameStore((s) => s.myHand)

  // 目标万能牌：优先选中的、未化身完成的万能牌
  const targetCard = useMemo<Card | null>(() => {
    const wildInHand = myHand.filter((c) => c.isWild)
    const notTransformed = wildInHand.find(
      (c) =>
        selectedCardIds.includes(c.cardId) &&
        !wildTransforms.some((t) => t.wildCard.cardId === c.cardId),
    )
    if (notTransformed) return notTransformed
    const anySelected = wildInHand.find((c) => selectedCardIds.includes(c.cardId))
    return anySelected ?? null
  }, [myHand, selectedCardIds, wildTransforms])

  const existingTransform = useMemo<WildTransform | null>(
    () =>
      targetCard
        ? wildTransforms.find((t) => t.wildCard.cardId === targetCard.cardId) ?? null
        : null,
    [targetCard, wildTransforms],
  )

  const [selection, setSelection] = useState<TransformSelection>({
    targetType: CardType.DIVINE,
    targetSuit: Suit.NONE,
    targetFace: CardFace.FIVE,
  })

  // 切换目标牌时重置选择（保留已有化身的类型）
  useEffect(() => {
    if (!targetCard) return
    if (existingTransform) {
      setSelection({
        targetType: existingTransform.transformToType,
        targetSuit: existingTransform.transformToSuit,
        targetFace: existingTransform.transformToFace,
      })
    } else {
      setSelection({
        targetType: CardType.DIVINE,
        targetSuit: Suit.NONE,
        targetFace: DEFAULT_FACE_FOR_TYPE[CardType.DIVINE],
      })
    }
  }, [targetCard, existingTransform])

  if (!show) return <div data-testid="wild-panel-hidden" hidden />

  const close = (): void => setShow(false)

  const handleTypeSelect = (type: CardType): void => {
    setSelection((_prev) => ({
      targetType: type,
      targetSuit: type === CardType.MONSTER ? Suit.SPADE : Suit.NONE,
      targetFace: DEFAULT_FACE_FOR_TYPE[type],
    }))
  }

  const complete = isTransformSelectionComplete(selection)
  const canConfirm = targetCard !== null && complete

  const handleConfirm = (): void => {
    if (!targetCard || !complete) return
    const transform = buildWildTransform(targetCard, selection)
    const others = wildTransforms.filter(
      (t) => t.wildCard.cardId !== targetCard.cardId,
    )
    setWildTransforms([...others, transform])
    close()
  }

  const handleClearTransform = (): void => {
    if (!targetCard) return
    setWildTransforms(
      wildTransforms.filter((t) => t.wildCard.cardId !== targetCard.cardId),
    )
    close()
  }

  return (
    <Modal
      title="万能牌化身 — 请选择目标类型"
      onClose={close}
      footer={
        <div className="wild-panel-footer">
          {existingTransform && (
            <Button variant="danger" onClick={handleClearTransform}>
              取消化身
            </Button>
          )}
          <Button variant="secondary" onClick={close}>
            取消
          </Button>
          <Button variant="primary" disabled={!canConfirm} onClick={handleConfirm}>
            确认化身
          </Button>
        </div>
      }
    >
      <div className="wild-panel-content" data-testid="wild-transform-panel">
        {targetCard ? (
          <p className="wild-panel-target">
            万能牌（听用）
            {existingTransform
              ? ` · 已化身为${TARGET_TYPE_LABELS[existingTransform.transformToType]}`
              : ''}
          </p>
        ) : (
          <p className="wild-panel-target">请先在手牌中选中一张万能牌。</p>
        )}

        <div className="wild-type-grid" role="group" aria-label="化身类型">
          {TARGET_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`wild-type-option ${selection.targetType === t ? 'is-active' : ''}`}
              aria-pressed={selection.targetType === t}
              onClick={() => handleTypeSelect(t)}
            >
              {TARGET_TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        {selection.targetType === CardType.MONSTER && (
          <fieldset className="wild-suit-group">
            <legend className="form-label">选择花色（妖怪牌）</legend>
            <div className="wild-suit-options" role="group" aria-label="花色">
              {SUIT_OPTIONS.map((opt) => (
                <button
                  key={opt.suit}
                  type="button"
                  className={`wild-suit-option ${selection.targetSuit === opt.suit ? 'is-active' : ''}`}
                  aria-pressed={selection.targetSuit === opt.suit}
                  onClick={() =>
                    setSelection((prev) => ({ ...prev, targetSuit: opt.suit }))
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {selection.targetType === CardType.SKILL && (
          <fieldset className="wild-suit-group">
            <legend className="form-label">选择技能（技能牌）</legend>
            <div className="wild-suit-options" role="group" aria-label="技能效果">
              {SKILL_FACE_OPTIONS.map((opt) => (
                <button
                  key={opt.face}
                  type="button"
                  className={`wild-suit-option ${selection.targetFace === opt.face ? 'is-active' : ''}`}
                  aria-pressed={selection.targetFace === opt.face}
                  onClick={() =>
                    setSelection((prev) => ({ ...prev, targetFace: opt.face }))
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <p className="form-hint">
          {selection.targetType === CardType.MONSTER
            ? '妖怪牌化身默认取最大点数 K'
            : selection.targetType === CardType.SKILL
              ? '技能牌随时可出'
              : '确认后万能牌在手牌中显示为化身后的牌'}
        </p>
      </div>
    </Modal>
  )
}
