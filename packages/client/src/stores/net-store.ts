/**
 * EP-07-01：Zustand 网络状态 store
 *
 * 连接状态 / 房间 / 邀请码 / 消息序列号 / 重连进度。
 * 由 Network 层（ws-client）维护写入，UI 层订阅展示。
 */
import { createSsrFriendlyStore } from './create-ssr-store'

import type { Room } from '@xiyou/shared'


/** WebSocket 连接状态 */
export type ConnectionStatus =
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'DISCONNECTED'

export interface NetStoreState {
  /** 当前连接状态 */
  connectionStatus: ConnectionStatus
  /** 当前房间（ROOM_UPDATED / 创建加入成功时更新） */
  room: Room | null
  /** 6 位邀请码（从 room.inviteCode 便捷读取） */
  inviteCode: string | null
  /** 最近一次成功处理的服务端消息序列号 */
  lastSequenceNumber: number
  /** 当前指数退避重连计数 */
  reconnectAttempts: number
  /** 自己所在座位号（房间内） */
  mySeat: number | null
  /** 房间 ID（重连/请求快照用） */
  roomId: string | null
}

export interface NetStoreActions {
  setConnectionStatus: (status: ConnectionStatus) => void
  setRoom: (room: Room | null) => void
  setInviteCode: (inviteCode: string | null) => void
  setLastSequenceNumber: (seq: number) => void
  setReconnectAttempts: (attempts: number) => void
  setMySeat: (seat: number | null) => void
  /** 重置网络状态（断开/退出房间） */
  resetNet: () => void
}

export type NetStore = NetStoreState & NetStoreActions

export const initialNetState: NetStoreState = {
  connectionStatus: 'DISCONNECTED',
  room: null,
  inviteCode: null,
  lastSequenceNumber: 0,
  reconnectAttempts: 0,
  mySeat: null,
  roomId: null,
}

export const useNetStore = createSsrFriendlyStore<NetStore>((set) => ({
  ...initialNetState,

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setRoom: (room) =>
    set({ room, inviteCode: room?.inviteCode ?? null, roomId: room?.roomId ?? null }),
  setInviteCode: (inviteCode) => set({ inviteCode }),
  setLastSequenceNumber: (lastSequenceNumber) =>
    set({ lastSequenceNumber: Math.max(lastSequenceNumber, 0) }),
  setReconnectAttempts: (reconnectAttempts) =>
    set({ reconnectAttempts: Math.max(reconnectAttempts, 0) }),
  setMySeat: (mySeat) => set({ mySeat }),

  resetNet: () => set({ ...initialNetState }),
}))
