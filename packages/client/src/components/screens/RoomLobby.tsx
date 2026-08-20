/**
 * EP-07-06：S4 房间大厅
 *
 * 玩家列表 + 邀请码（复制）+ 准备/取消 + 房主开始游戏。
 */
import { RoomState, type RoomPlayer } from '@xiyou/shared'
import { useState } from 'react'

import {
  leaveRoomLocally,
  sendReady,
  sendStartGame,
} from '../../lib/room-actions'
import { useNetStore } from '../../stores/net-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'

/** 空座位占位总数（最大玩家数） */
function seatSlots(roomPlayers: RoomPlayer[], maxPlayers: number): Array<
  RoomPlayer | null
> {
  const sorted = [...roomPlayers].sort((a, b) => a.seatIndex - b.seatIndex)
  const slots: Array<RoomPlayer | null> = [...sorted]
  for (let i = slots.length; i < maxPlayers; i++) {
    slots.push(null)
  }
  return slots
}

export function RoomLobby(): React.JSX.Element {
  const room = useNetStore((s) => s.room)
  const mySeat = useNetStore((s) => s.mySeat)
  const errorMessage = useUiStore((s) => s.errorMessage)
  const [copied, setCopied] = useState(false)

  if (!room) {
    return (
      <div className="screen room-form-screen">
        <p className="form-hint">房间信息已失效，请返回主菜单。</p>
      </div>
    )
  }

  const me = room.players.find((p) => p.seatIndex === mySeat)
  const isHost = me?.isHost ?? false
  const onlineCount = room.players.filter((p) => p.isOnline).length
  const allReady =
    room.players.length >= room.minPlayers &&
    room.players.every((p) => p.isReady)
  const canStart = isHost && room.roomState === RoomState.WAITING && allReady
  const isInGame = room.roomState === RoomState.IN_GAME

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(room.inviteCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // 剪贴板不可用（权限/非安全上下文）：提示手动抄写
      setCopied(false)
    }
  }

  const handleLeave = (): void => {
    leaveRoomLocally()
  }

  return (
    <div className="screen lobby-screen">
      <header className="lobby-header">
        <Button variant="secondary" onClick={handleLeave}>
          ← 离开房间
        </Button>
        <div className="lobby-invite">
          <span className="form-label">房间邀请码</span>
          <code className="invite-code" data-testid="invite-code">
            {room.inviteCode}
          </code>
          <Button variant="secondary" onClick={handleCopy}>
            {copied ? '已复制 ✓' : '复制'}
          </Button>
        </div>
      </header>

      {errorMessage && (
        <p className="form-error" role="alert">
          {errorMessage}
        </p>
      )}

      <section className="lobby-players">
        <h3 className="score-board-title">玩家列表（在线 {onlineCount}/{room.maxPlayers}）</h3>
        <ul className="lobby-player-list">
          {seatSlots(room.players, room.maxPlayers).map((p, i) => {
            if (!p) {
              return (
                <li key={`empty-${i}`} className="lobby-seat lobby-seat-empty">
                  <span className="lobby-seat-index">{i + 1}</span>
                  <span className="lobby-empty">等待加入…</span>
                </li>
              )
            }
            const isMe = p.seatIndex === mySeat
            return (
              <li
                key={p.seatIndex}
                className={`lobby-seat ${isMe ? 'is-me' : ''}`}
                data-testid={`lobby-player-${p.seatIndex}`}
              >
                <span className="lobby-seat-index">{p.seatIndex + 1}</span>
                <span className="lobby-name">
                  {p.displayName}
                  {p.isHost && <span className="lobby-badge-host">房主</span>}
                  {isMe && <span className="lobby-badge-me">（我）</span>}
                </span>
                {!p.isOnline && <span className="lobby-badge-offline">离线</span>}
                <span className={p.isReady ? 'lobby-ready-yes' : 'lobby-ready-no'}>
                  {p.isReady ? '✅ 已准备' : '⏳ 未准备'}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <footer className="lobby-actions">
        {isHost ? (
          <Button
            variant="primary"
            disabled={!canStart}
            className="lobby-start-btn"
            onClick={() => sendStartGame(room.roomId)}
          >
            {canStart
              ? '开始游戏'
              : room.players.length < room.minPlayers
                ? `至少需要 ${room.minPlayers} 人（当前 ${room.players.length} 人）`
                : '等待全员准备…'}
          </Button>
        ) : (
          <Button
            variant={me?.isReady ? 'secondary' : 'primary'}
            className="lobby-ready-btn"
            disabled={isInGame}
            onClick={() => sendReady(!(me?.isReady ?? false))}
          >
            {me?.isReady ? '取消准备' : '准备'}
          </Button>
        )}
      </footer>
    </div>
  )
}
