/**
 * EP-07-08：S8 观战视角（脱身玩家）
 *
 * GDD-6 §2.9 / 7.4 已确认规则：
 *   - 可见：场上出牌、各玩家手牌数、业障分数、出牌方向、脱身状态
 *   - 不可见：其他玩家手牌内容（手牌区替换为战绩信息）
 *   - 无出牌/弃牌按钮
 */
import { GamePhase, PlayDirection } from '@xiyou/shared'
import { useEffect, useMemo, useState } from 'react'

import { computeDrawPileCount } from '../../lib/game-ui-utils'
import { useGameStore } from '../../stores/game-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'
import { ScoreBoard } from '../common/ScoreBoard'
import { TableCanvas } from '../common/TableCanvas'
import { PauseMenu } from '../game-hud/PauseMenu'

export function SpectateView(): React.JSX.Element {
  const players = useGameStore((s) => s.players)
  const mySeat = useGameStore((s) => s.mySeat)
  const direction = useGameStore((s) => s.direction)
  const roundCount = useGameStore((s) => s.roundCount)
  const phase = useGameStore((s) => s.phase)
  const tableCards = useGameStore((s) => s.tableCards)
  const setShowRestraintCard = useUiStore((s) => s.setShowRestraintCard)
  const notice = useUiStore((s) => s.notice)
  const setNotice = useUiStore((s) => s.setNotice)

  const [pauseOpen, setPauseOpen] = useState(false)

  // 事件通知 toast 自动消失
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice, setNotice])

  const me = useMemo(
    () => players.find((p) => p.seatIndex === mySeat) ?? null,
    [players, mySeat],
  )
  const drawPileCount = useMemo(
    () => computeDrawPileCount(players, tableCards, players.length),
    [players, tableCards],
  )
  const directionLabel =
    direction === PlayDirection.CLOCKWISE ? '➡️ 顺时针' : '⬅️ 逆时针'
  const isEndgame = phase === GamePhase.ENDGAME

  return (
    <div className="game-hud spectate-view" data-testid="spectate-view">
      <div className="game-canvas-wrap">
        <TableCanvas />
        <header className="game-topbar">
          <Button variant="secondary" className="pause-btn" onClick={() => setPauseOpen(true)}>
            暂停
          </Button>
          <span className="topbar-info topbar-spectate-badge">已脱身 · 观战中</span>
          <span className="topbar-info">回合 #{roundCount}</span>
          <span className="topbar-info">{directionLabel}</span>
          {isEndgame && <span className="topbar-endgame">⚡ 终局阶段 ⚡</span>}
          <span className="topbar-info">底牌 {drawPileCount} 张</span>
        </header>

        <ScoreBoard />

        {notice && (
          <div className="game-notice-toast" role="status" data-testid="game-notice">
            {notice}
          </div>
        )}

        <section className="spectate-panel" data-testid="spectate-panel">
          {me ? (
            <>
              <p className="spectate-title">
                {me.isEscaped
                  ? `你的战绩：已脱身${me.escapeOrder !== null ? `（第 ${me.escapeOrder} 个）` : ''}`
                  : `当前业障值：${me.penaltyScore}`}
              </p>
              <p className="spectate-penalty">业障值：{me.penaltyScore}</p>
              <p className="form-hint">等待游戏结束…</p>
            </>
          ) : (
            <p className="form-hint">观战中…</p>
          )}
          <Button
            variant="secondary"
            className="spectate-rules-btn"
            onClick={() => setShowRestraintCard(true)}
          >
            克制提示卡
          </Button>
        </section>
      </div>

      {pauseOpen && <PauseMenu onClose={() => setPauseOpen(false)} />}
    </div>
  )
}
