/**
 * EP-07-07：弃牌确认弹窗（GDD-6 §5.4）
 *
 * 预估业障分数："场上有 N 张牌" + "当前 X → 弃牌后 Y"。
 */
import { MessageType } from '@xiyou/shared'

import { computePassPenalty } from '../../lib/game-ui-utils'
import { getWsClient } from '../../network/ws-singleton'
import { useGameStore } from '../../stores/game-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'
import { Modal } from '../common/Modal'

export function PassConfirmDialog(): React.JSX.Element {
  const show = useUiStore((s) => s.showPassConfirm)
  const setShow = useUiStore((s) => s.setShowPassConfirm)
  const clearSelection = useUiStore((s) => s.clearSelection)
  const tableCards = useGameStore((s) => s.tableCards)
  const mySeat = useGameStore((s) => s.mySeat)
  const players = useGameStore((s) => s.players)

  if (!show) return <div data-testid="pass-confirm-hidden" hidden />

  const me = players.find((p) => p.seatIndex === mySeat)
  const currentPenalty = me?.penaltyScore ?? 0
  const penalty = computePassPenalty(tableCards)
  const afterPenalty = currentPenalty + penalty

  const close = (): void => setShow(false)

  const handleConfirm = (): void => {
    getWsClient().send(MessageType.ACTION_PASS, {})
    clearSelection()
    setShow(false)
  }

  return (
    <Modal
      title="确定不出牌？"
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            取消
          </Button>
          <Button variant="danger" onClick={handleConfirm}>
            确认不出牌
          </Button>
        </>
      }
    >
      <div className="pass-confirm-content" data-testid="pass-confirm-dialog">
        <p className="restraint-text">
          场上有 <b>{penalty}</b> 张牌，不出牌将获得 {penalty} 点业障值。
        </p>
        <p className="pass-penalty-preview">
          当前业障值：<span className="penalty-bad">{currentPenalty}</span> →
          弃牌后：<span className="penalty-bad">{afterPenalty}</span>
        </p>
        <p className="form-hint">业障分数越低，越接近功德圆满。</p>
      </div>
    </Modal>
  )
}
