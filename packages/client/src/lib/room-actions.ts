/**
 * EP-07-06~09：房间/对局客户端动作
 *
 * 仅发送命令与维护本地 UI 状态，不做规则判定（服务端权威）。
 */
import {
  MessageType,
  type PlayerReadyBroadcastPayload,
} from '@xiyou/shared'

import { getWsClient } from '../network/ws-singleton'
import { useNetStore } from '../stores/net-store'

import { resetSessionLocally } from './net-sync'

export { resetSessionLocally }

/**
 * 离开房间（大厅/结算后可用；游戏中调用会被服务端拒绝）。
 * 服务端在 WAITING/GAME_OVER 阶段离开总是成功，因此本地乐观清理。
 */
export function leaveRoomLocally(): void {
  const { roomId } = useNetStore.getState()
  if (roomId) {
    getWsClient().send(MessageType.LEAVE_ROOM, { roomId })
  }
  getWsClient().clearSession()
  resetSessionLocally()
}

/**
 * 游戏中离开：关闭连接（服务端按掉线处理，座位保留等待重连）。
 * 本地清空会话回到主菜单。
 */
export function disconnectAndLeave(): void {
  const client = getWsClient()
  client.clearSession()
  client.close()
  resetSessionLocally()
}

/** 准备/取消准备（非房主）。PLAYER_READY 请求载荷为 { isReady }，
 *  协议类型表将 PLAYER_READY 映射为广播载荷（含 seatIndex），此处按请求侧发。 */
export function sendReady(isReady: boolean): void {
  getWsClient().send(
    MessageType.PLAYER_READY,
    { isReady } as PlayerReadyBroadcastPayload,
  )
}

/** 房主开始游戏 */
export function sendStartGame(roomId: string): void {
  getWsClient().send(MessageType.START_GAME, { roomId })
}

/** 请求重连/快照（异常恢复） */
export function requestSnapshot(roomId: string): void {
  getWsClient().send(MessageType.REQUEST_SNAPSHOT, { roomId })
}
