/**
 * EP-07-09：服务端推送 → 本地 Store 镜像应用（仅依赖 stores，无网络层依赖）
 *
 * 供 Network 层（ws-client）调用，避免 ws-client ↔ room-actions 循环依赖。
 */
import { RoomState, type GameOverPayload } from '@xiyou/shared'

import { useGameStore } from '../stores/game-store'
import { useNetStore } from '../stores/net-store'
import { useUiStore } from '../stores/ui-store'

/** 清除本地全部会话状态（房间/游戏/UI） */
export function resetSessionLocally(): void {
  useNetStore.getState().resetNet()
  useGameStore.getState().resetGame()
  useUiStore.getState().resetUi()
}

/**
 * 应用 GAME_OVER（服务端 finishGame 后广播）。
 * 除镜像排名外，同步房间回 WAITING（服务端已改但未广播 ROOM_UPDATED），
 * 供"再来一局"返回大厅使用。
 */
export function applyGameOverLocally(payload: GameOverPayload): void {
  useGameStore.getState().applyGameOver(payload)
  const net = useNetStore.getState()
  if (net.room) {
    useNetStore.getState().setRoom({
      ...net.room,
      roomState: RoomState.WAITING,
      currentGameId: null,
      players: net.room.players.map((pl) => ({
        ...pl,
        isReady: false,
        isOnline: true,
      })),
    })
  }
  useUiStore.getState().resetUi()
}
