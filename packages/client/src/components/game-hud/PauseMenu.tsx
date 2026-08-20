/**
 * EP-07-07：S6 暂停菜单
 *
 * 继续游戏 / 查看规则（克制提示卡）/ 设置（音效·动画开关，持久化）/ 离开房间。
 */
import { GamePhase } from '@xiyou/shared'
import { useState } from 'react'

import { disconnectAndLeave, leaveRoomLocally } from '../../lib/room-actions'
import { useGameStore } from '../../stores/game-store'
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'
import { Modal } from '../common/Modal'

export interface PauseMenuProps {
  onClose: () => void
}

export function PauseMenu({ onClose }: PauseMenuProps): React.JSX.Element {
  const settings = useUiStore((s) => s.settings)
  const setSettings = useUiStore((s) => s.setSettings)
  const setShowRestraintCard = useUiStore((s) => s.setShowRestraintCard)
  const phase = useGameStore((s) => s.phase)
  const [confirmLeave, setConfirmLeave] = useState(false)

  const inGame = phase !== GamePhase.WAITING

  const handleLeave = (): void => {
    if (inGame) {
      disconnectAndLeave()
    } else {
      leaveRoomLocally()
    }
    onClose()
  }

  return (
    <Modal title="游戏暂停" onClose={onClose}>
      <div className="pause-menu-content" data-testid="pause-menu">
        <div className="pause-actions">
          <Button variant="primary" onClick={onClose}>
            继续游戏
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              onClose()
              setShowRestraintCard(true)
            }}
          >
            查看规则
          </Button>
        </div>

        <fieldset className="pause-settings">
          <legend className="form-label">设置</legend>
          <label className="pause-setting-row">
            <span>音效</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) =>
                setSettings({ soundEnabled: e.target.checked })
              }
            />
          </label>
          <label className="pause-setting-row">
            <span>动画</span>
            <input
              type="checkbox"
              checked={settings.animationsEnabled}
              onChange={(e) =>
                setSettings({ animationsEnabled: e.target.checked })
              }
            />
          </label>
        </fieldset>

        <div className="pause-leave">
          {confirmLeave ? (
            <div className="pause-confirm-leave">
              <p className="restraint-text">
                {inGame
                  ? '游戏中离开将断开连接（座位保留，等待重连）。确定？'
                  : '确定离开房间？'}
              </p>
              <div className="wild-panel-footer">
                <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
                  取消
                </Button>
                <Button variant="danger" onClick={handleLeave}>
                  确认离开
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirmLeave(true)}>
              离开房间
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
