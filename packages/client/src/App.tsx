/**
 * EP-07-09：App 根组件 —— 屏幕状态机 + 消息分发
 *
 * 屏幕路由（无路由库，手写 screen state，服务端状态驱动）：
 *   MENU/CREATE/JOIN（本地菜单状态）→ LOBBY（netStore.room 驱动）
 *   → GAME/SPECTATE（gameStore.phase + 脱身状态驱动）→ GAME_OVER（finalRanking 驱动）
 *
 * 消息分发：
 *   - 状态同步类（STATE_* / TURN_NOTIFICATION / DIRECTION_CHANGED /
 *     ROOM_* / GAME_* / ERROR / HEARTBEAT）由 ws-client 写入 stores
 *   - 本组件订阅 onMessage，处理 UI 级事件（脱身/弃牌/掉线 → 通知 toast）
 */
import {
  MessageType,
  type EscapeNotificationPayload,
  type PassResultPayload,
  type PlayResultPayload,
  type PlayerDisconnectedPayload,
  type PlayerReconnectedPayload,
  type WebSocketMessage,
} from '@xiyou/shared'
import { useEffect, useState } from 'react'

import { GameOverScreen } from './components/endgame/GameOverScreen'
import { SpectateView } from './components/endgame/SpectateView'
import { GameHUD } from './components/game-hud/GameHUD'
import { PassConfirmDialog } from './components/game-hud/PassConfirmDialog'
import { RestraintHintCard } from './components/game-hud/RestraintHintCard'
import { WildTransformPanel } from './components/game-hud/WildTransformPanel'
import { CreateRoom } from './components/screens/CreateRoom'
import { JoinRoom } from './components/screens/JoinRoom'
import { MainMenu, type MenuTarget } from './components/screens/MainMenu'
import { RoomLobby } from './components/screens/RoomLobby'
import { deriveScreen, isPlayerEscaped } from './lib/game-ui-utils'
import { disposeWsClient, getWsClient } from './network/ws-singleton'
import { useGameStore } from './stores/game-store'
import { useNetStore } from './stores/net-store'
import { useUiStore } from './stores/ui-store'

type MenuScreen = 'MENU' | 'CREATE' | 'JOIN'

/** 服务端事件 → 中文通知（toast） */
function noticeFor(msg: WebSocketMessage): string | null {
  switch (msg.type) {
    case MessageType.ESCAPE_NOTIFICATION: {
      const p = msg.payload as EscapeNotificationPayload
      return `🎉 玩家脱身了！（第 ${p.escapeOrder} 个 · 剩余 ${p.activePlayerCount} 人）`
    }
    case MessageType.PASS_RESULT: {
      const p = msg.payload as PassResultPayload
      return `玩家弃牌，获得 ${p.penaltyScore} 点业障`
    }
    case MessageType.PLAY_RESULT: {
      const p = msg.payload as PlayResultPayload
      if (p.triggersEscape && p.escapedPlayer !== undefined) {
        return null // 由 ESCAPE_NOTIFICATION 展示
      }
      if (p.skillEffect) {
        return p.skillEffect === 'REVERSE' ? '乾坤颠倒！出牌方向翻转' : '筋斗云！跳过回合'
      }
      return null
    }
    case MessageType.PLAYER_DISCONNECTED: {
      const p = msg.payload as PlayerDisconnectedPayload
      return `⚠️ ${p.displayName} 掉线了`
    }
    case MessageType.PLAYER_RECONNECTED: {
      const p = msg.payload as PlayerReconnectedPayload
      return `${p.displayName} 已重连`
    }
    default:
      return null
  }
}

function App() {
  const [menuScreen, setMenuScreen] = useState<MenuScreen>('MENU')

  // —— 服务端状态订阅（屏幕推导）——
  const room = useNetStore((s) => s.room)
  const phase = useGameStore((s) => s.phase)
  const finalRanking = useGameStore((s) => s.finalRanking)
  const players = useGameStore((s) => s.players)
  const mySeat = useGameStore((s) => s.mySeat)
  const setNotice = useUiStore((s) => s.setNotice)

  // 建立连接 + 订阅 UI 级消息
  useEffect(() => {
    const client = getWsClient()
    const unsub = client.onMessage((msg) => {
      const notice = noticeFor(msg)
      if (notice) setNotice(notice)
    })
    return () => {
      unsub()
      disposeWsClient()
    }
  }, [setNotice])

  // 退出房间后回主菜单
  useEffect(() => {
    if (!room) {
      setMenuScreen('MENU')
    }
  }, [room])

  const screen = deriveScreen({
    room,
    phase,
    finalRanking,
    isEscaped: isPlayerEscaped(players, mySeat),
  })

  const handleMenuNavigate = (target: MenuTarget): void => {
    setMenuScreen(target)
  }

  let content: React.JSX.Element
  switch (screen) {
    case 'GAME':
      content = <GameHUD />
      break
    case 'SPECTATE':
      content = <SpectateView />
      break
    case 'GAME_OVER':
      content = <GameOverScreen />
      break
    case 'LOBBY':
      content = <RoomLobby />
      break
    case 'MENU':
    default:
      // CREATE / JOIN 为本地菜单状态（deriveScreen 仅返回 MENU）
      content =
        menuScreen === 'CREATE' ? (
          <CreateRoom onBack={() => setMenuScreen('MENU')} />
        ) : menuScreen === 'JOIN' ? (
          <JoinRoom onBack={() => setMenuScreen('MENU')} />
        ) : (
          <MainMenu onNavigate={handleMenuNavigate} />
        )
      break
  }

  return (
    <div className="app-root">
      {content}
      {/* 全局浮层（克制提示卡 / 万能化身 / 弃牌确认），按需自隐藏 */}
      <RestraintHintCard />
      <WildTransformPanel />
      <PassConfirmDialog />
    </div>
  )
}

export default App
