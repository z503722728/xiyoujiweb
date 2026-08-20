/**
 * EP-07-06：S3 加入房间
 *
 * 玩家昵称 + 6 位邀请码 → JOIN_ROOM。
 */
import { MessageType } from '@xiyou/shared'
import { useState } from 'react'

import { getWsClient } from '../../network/ws-singleton'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'

export interface JoinRoomProps {
  onBack: () => void
}

const INVITE_CODE_LENGTH = 6

/** 邀请码规范化：去空白、转大写、仅保留合法字符 */
export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

export function JoinRoom({ onBack }: JoinRoomProps): React.JSX.Element {
  const [playerName, setPlayerName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const errorMessage = useUiStore((s) => s.errorMessage)
  const setErrorMessage = useUiStore((s) => s.setErrorMessage)

  const trimmed = playerName.trim()
  const code = normalizeInviteCode(inviteCode)
  const canJoin = trimmed.length > 0 && code.length === INVITE_CODE_LENGTH

  const handleJoin = (): void => {
    if (!canJoin) return
    setErrorMessage(null)
    getWsClient().send(MessageType.JOIN_ROOM, {
      inviteCode: code,
      playerName: trimmed,
    })
  }

  return (
    <div className="screen room-form-screen">
      <header className="screen-header">
        <Button variant="secondary" onClick={onBack}>
          ← 返回
        </Button>
        <h2 className="screen-title">加入房间</h2>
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

        <label className="form-field">
          <span className="form-label">邀请码</span>
          <input
            className="form-input invite-input"
            type="text"
            value={code}
            maxLength={INVITE_CODE_LENGTH}
            placeholder="6 位邀请码（如 X7K2MP）"
            onChange={(e) => {
              setInviteCode(e.target.value)
              setErrorMessage(null)
            }}
          />
          <span className="form-hint">房主在房间大厅查看 6 位邀请码</span>
        </label>

        {errorMessage && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}

        <Button
          variant="primary"
          disabled={!canJoin}
          className="form-submit"
          onClick={handleJoin}
        >
          加入房间
        </Button>
      </div>
    </div>
  )
}
