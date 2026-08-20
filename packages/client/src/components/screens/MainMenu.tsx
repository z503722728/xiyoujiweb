/**
 * EP-07-06：S1 主菜单
 *
 * 鎏金大标题《西游斗牌》 + 创建房间 / 加入房间 / 规则教程。
 */
import { useUiStore } from '../../stores/ui-store'
import { Button } from '../common/Button'

export type MenuTarget = 'CREATE' | 'JOIN'

export interface MainMenuProps {
  onNavigate: (target: MenuTarget) => void
}

export function MainMenu({ onNavigate }: MainMenuProps): React.JSX.Element {
  const setShowRestraintCard = useUiStore((s) => s.setShowRestraintCard)

  return (
    <div className="screen main-menu">
      <header className="main-menu-title">
        <h1 className="game-title-gold">西游斗牌</h1>
        <p className="game-title-sub">西游记 · 联机扑克桌游</p>
      </header>

      <nav className="main-menu-actions" aria-label="主菜单">
        <Button variant="primary" className="menu-btn" onClick={() => onNavigate('CREATE')}>
          创建房间
        </Button>
        <Button variant="secondary" className="menu-btn" onClick={() => onNavigate('JOIN')}>
          加入房间
        </Button>
        <Button
          variant="secondary"
          className="menu-btn"
          onClick={() => setShowRestraintCard(true)}
        >
          规则教程
        </Button>
      </nav>

      <footer className="main-menu-footer">
        <small>v0.1.0 · 服务端权威 · 克制提示可随时查看</small>
      </footer>
    </div>
  )
}
