/**
 * EP-07-07：计分板侧栏（GDD-6 §6 业障/功德视觉）
 *
 * 各玩家：头像（昵称首字）+ 昵称 + 手牌数 + 业障值 + 脱身状态。
 * 业障 0 → 金色"功德"；业障 > 0 → 红色"业障"。
 */
import { useGameStore } from '../../stores/game-store'

export function ScoreBoard(): React.JSX.Element {
  const players = useGameStore((s) => s.players)
  const mySeat = useGameStore((s) => s.mySeat)
  const currentPlayerSeat = useGameStore((s) => s.currentPlayerSeat)

  return (
    <aside className="score-board" aria-label="计分板">
      <h3 className="score-board-title">计分板</h3>
      <ul className="score-board-list">
        {players.map((p) => {
          const isMe = p.seatIndex === mySeat
          const isCurrent = p.seatIndex === currentPlayerSeat
          const penaltyClass =
            p.penaltyScore === 0 ? 'penalty-ok' : 'penalty-bad'
          return (
            <li
              key={p.seatIndex}
              className={`score-row ${isMe ? 'is-me' : ''} ${isCurrent ? 'is-current' : ''}`}
            >
              <span className="score-avatar" aria-hidden="true">
                {p.displayName.slice(0, 1) || '?'}
              </span>
              <span className="score-name" title={p.displayName}>
                {p.displayName}
                {isMe && <span className="score-you">（我）</span>}
                {isCurrent && <span className="score-turn">出牌中</span>}
              </span>
              <span className="score-hand">手牌 {p.handCardCount}</span>
              {p.isEscaped ? (
                <span className="score-escaped">
                  {p.escapeOrder !== null ? `已脱身·第${p.escapeOrder}个` : '已脱身'}
                </span>
              ) : (
                <span className={`score-penalty ${penaltyClass}`}>
                  {p.penaltyScore === 0 ? '功德' : `业障 ${p.penaltyScore}`}
                </span>
              )}
              {!p.isOnline && <span className="score-offline">离线</span>}
            </li>
          )
        })}
        {players.length === 0 && <li className="score-empty">暂无玩家</li>}
      </ul>
    </aside>
  )
}
