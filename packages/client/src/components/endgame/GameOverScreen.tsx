/**
 * EP-07-08：S7 结算页
 *
 * 最终排名（finalRank 升序 + 并列标识）+ 业障/功德视觉 + 再来一局 / 返回大厅。
 * 冠军行金色高亮。
 */
import { useMemo } from 'react'

import { resetSessionLocally } from '../../lib/room-actions'
import { useGameStore } from '../../stores/game-store'
import { Button } from '../common/Button'

/** 排名序号：并列处理（同分同 rank 时共用序号） */
function rankLabel(rank: number, prevRank: number | null, tied: boolean): string {
  if (tied && prevRank !== null) {
    return prevRank === rank ? `${rank}` : `${rank}*`
  }
  return `${rank}`
}

export function GameOverScreen(): React.JSX.Element {
  const finalRanking = useGameStore((s) => s.finalRanking)
  const winner = useGameStore((s) => s.winner)
  const players = useGameStore((s) => s.players)

  // 按 finalRank 升序；null 排最后
  const sorted = useMemo(() => {
    const list = [...(finalRanking ?? [])]
    list.sort((a, b) => {
      const ra = a.finalRank ?? Number.MAX_SAFE_INTEGER
      const rb = b.finalRank ?? Number.MAX_SAFE_INTEGER
      return ra - rb
    })
    return list
  }, [finalRanking])

  const winnerName = useMemo(() => {
    const w = sorted.find((p) => p.seatIndex === winner)
    return w?.displayName ?? players.find((p) => p.seatIndex === winner)?.displayName ?? '—'
  }, [sorted, winner, players])

  const handleBackToLobby = (): void => {
    resetSessionLocally()
  }

  return (
    <div className="screen game-over-screen" data-testid="game-over-screen">
      <header className="game-over-header">
        <h1 className="game-title-gold">🏆 游戏结束 🏆</h1>
        <p className="game-over-winner">功德圆满 · {winnerName}</p>
      </header>

      <section className="game-over-ranking">
        <table className="game-over-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>玩家</th>
              <th>业障值</th>
              <th>脱身顺序</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p, i) => {
              const prev = i > 0 ? sorted[i - 1] : null
              const tied =
                prev !== null &&
                p.penaltyScore === prev.penaltyScore &&
                p.finalRank === prev.finalRank
              const isChampion = p.seatIndex === winner || p.finalRank === 1
              return (
                <tr
                  key={p.seatIndex}
                  className={`game-over-row ${isChampion ? 'is-champion' : ''}`}
                  data-testid={`game-over-row-${p.seatIndex}`}
                >
                  <td>
                    {p.finalRank !== null
                      ? rankLabel(p.finalRank, prev?.finalRank ?? null, tied)
                      : '—'}
                  </td>
                  <td>{p.displayName}</td>
                  <td>
                    <span className={p.penaltyScore === 0 ? 'penalty-ok' : 'penalty-bad'}>
                      {p.penaltyScore === 0 ? `功德 ${p.penaltyScore}` : `业障 ${p.penaltyScore}`}
                    </span>
                  </td>
                  <td>
                    {p.isEscaped
                      ? p.escapeOrder !== null
                        ? `第 ${p.escapeOrder} 个脱身`
                        : '已脱身'
                      : '未脱身'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <footer className="game-over-actions">
        <Button variant="primary" onClick={handleBackToLobby}>
          再来一局
        </Button>
        <Button variant="secondary" onClick={handleBackToLobby}>
          返回大厅
        </Button>
      </footer>
    </div>
  )
}
