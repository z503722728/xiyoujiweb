/**
 * EP-07-07：克制关系提示卡（GDD-6 §3）
 *
 * 三角循环克制图 + 覆盖型克制 + 万能牌 + 妖怪花色 + 技能牌效果，
 * 缓解认知过载，玩家无需记忆即可游玩。
 */
import { CardType, RESTRAINT_TABLE } from '@xiyou/shared'

import {
  CARD_TYPE_COLORS,
  CARD_TYPE_LABELS,
} from '../../canvas/table-renderer'
import { useUiStore } from '../../stores/ui-store'
import { Modal } from '../common/Modal'

const CYCLE_TYPES: CardType[] = [
  CardType.DIVINE,
  CardType.MONSTER,
  CardType.MASTER,
]

/** 三角循环中每个类型被谁克制（来自 RESTRAINT_TABLE 逆向） */
function restrainedBy(t: CardType): string {
  const attackers = (Object.keys(RESTRAINT_TABLE) as CardType[]).filter(
    (atk) => RESTRAINT_TABLE[atk].includes(t),
  )
  return attackers.length > 0 ? CARD_TYPE_LABELS[attackers[0]] : '—'
}

/** 类型在三角循环图中的顶点位置（顺时针） */
const CYCLE_POSITION: Record<CardType, 'top' | 'bottom-left' | 'bottom-right'> = {
  [CardType.DIVINE]: 'top',
  [CardType.MONSTER]: 'bottom-right',
  [CardType.MASTER]: 'bottom-left',
  [CardType.SKILL]: 'bottom-right',
  [CardType.SPECIAL]: 'bottom-right',
  [CardType.WILD]: 'bottom-right',
}

export function RestraintHintCard(): React.JSX.Element {
  const show = useUiStore((s) => s.showRestraintCard)
  const setShow = useUiStore((s) => s.setShowRestraintCard)

  if (!show) return <div data-testid="restraint-card-hidden" hidden />

  const close = (): void => setShow(false)

  return (
    <Modal title="克制关系总览" onClose={close}>
      <div className="restraint-card-content" data-testid="restraint-card">
        <section className="restraint-section">
          <h4 className="restraint-section-title">── 三角循环克制 ──</h4>
          <div className="restraint-cycle" role="img" aria-label="三角循环克制关系">
            {CYCLE_TYPES.map((t) => (
              <div
                key={t}
                className={`restraint-cycle-node restraint-cycle-${CYCLE_POSITION[t]}`}
                style={{ borderColor: CARD_TYPE_COLORS[t].main, color: CARD_TYPE_COLORS[t].text }}
              >
                <strong>{CARD_TYPE_LABELS[t]}</strong>
                <small>被 {restrainedBy(t)} 克制</small>
              </div>
            ))}
          </div>
        </section>

        <section className="restraint-section">
          <h4 className="restraint-section-title">── 覆盖型克制 ──</h4>
          <div className="restraint-overlay">
            <span
              className="restraint-chip"
              style={{ color: CARD_TYPE_COLORS[CardType.SKILL].text }}
            >
              技能牌(A/2)
            </span>
            <span className="restraint-arrow">→</span>
            <span
              className="restraint-chip"
              style={{ color: CARD_TYPE_COLORS[CardType.SPECIAL].text }}
            >
              特殊牌(大王/小王)
            </span>
            <span className="restraint-arrow">→</span>
            <span className="restraint-chip">三类核心牌</span>
          </div>
        </section>

        <section className="restraint-section">
          <h4 className="restraint-section-title">── 万能牌 ──</h4>
          <p className="restraint-text">听用：可化身任何牌，参与对应克制。</p>
        </section>

        <section className="restraint-section">
          <h4 className="restraint-section-title">── 妖怪牌花色 ──</h4>
          <p className="restraint-text">
            黑桃 <b>♠</b> &gt; 红桃 <b>♥</b> &gt; 梅花 <b>♣</b> &gt; 方块 <b>♦</b>
            （仅妖怪牌同点数时比花色）
          </p>
        </section>

        <section className="restraint-section">
          <h4 className="restraint-section-title">── 技能牌效果 ──</h4>
          <p className="restraint-text">A：跳过自己回合，下一位出牌</p>
          <p className="restraint-text">2：翻转方向，上一位继续出牌</p>
        </section>
      </div>
    </Modal>
  )
}
