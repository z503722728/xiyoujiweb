/**
 * EP-07-06：S2 创建房间
 *
 * 玩家昵称 + 最大人数（2-12，默认 8）→ CREATE_ROOM。
 */
import { MessageType } from '@xiyou/shared'
import { useState } from 'react'

import { getWsClient } from '../../network/ws-singleton'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'

export interface CreateRoomProps {
  onBack: () => void
}

const MAX_PLAYER_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const DEFAULT_MAX_PLAYERS = 8

export function CreateRoom({ onBack }: CreateRoomProps): React.JSX.Element {
  const [playerName, setPlayerName] = useState('')
  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_MAX_PLAYERS)
  const errorMessage = useUiStore((s) => s.errorMessage)
  const setErrorMessage = useUiStore((s) => s.setErrorMessage)

  const trimmed = playerName.trim()
  const canCreate = trimmed.length > 0 && trimmed.length <= 16

  const handleCreate = (): void => {
    if (!canCreate) return
    setErrorMessage(null)
    getWsClient().send(MessageType.CREATE_ROOM, {
      hostName: trimmed,
      maxPlayers,
    })
  }

  return (
    <div className="screen room-form-screen">
      <header className="screen-header">
        <Button variant="secondary" onClick={onBack}>
          ← 返回
        </Button>
        <h2 className="screen-title">创建房间</h2>
      </header>

      <div className="form-panel">
        <label className="form-field">
          <span className="form-label">你的昵称</span>
          <input
            className="form-input"
            type="text"
            value={playerName}
            maxLength={16}
            placeholder="输入昵称（1-16 字）"
            onChange={(e) => {
              setPlayerName(e.target.value)
              setErrorMessage(null)
            }}
          />
        </label>

        <fieldset className="form-field">
          <legend className="form-label">最大玩家数</legend>
          <div className="max-players-grid" role="group" aria-label="最大玩家数">
            {MAX_PLAYER_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`max-player-option ${n === maxPlayers ? 'is-active' : ''}`}
                aria-pressed={n === maxPlayers}
                onClick={() => setMaxPlayers(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <span className="form-hint">默认 8 人，支持 2-12 人对局</span>
        </fieldset>

        {errorMessage && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}

        <Button
          variant="primary"
          disabled={!canCreate}
          className="form-submit"
          onClick={handleCreate}
        >
          创建房间
        </Button>
      </div>
    </div>
  )
}
