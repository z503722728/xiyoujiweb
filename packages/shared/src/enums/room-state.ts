/**
 * GDD-5 §2.1：房间状态枚举
 */
export enum RoomState {
  /** 等待玩家准备 */
  WAITING = 'WAITING',
  /** 游戏进行中 */
  IN_GAME = 'IN_GAME',
  /** 游戏结束 */
  GAME_OVER = 'GAME_OVER',
}

/**
 * GDD-5 §2.2：加入房间错误码
 */
export enum JoinRoomError {
  /** 房间不存在 */
  ROOM_NOT_FOUND = 'ROOM_NOT_FOUND',
  /** 游戏进行中 */
  GAME_IN_PROGRESS = 'GAME_IN_PROGRESS',
  /** 房间已满 */
  ROOM_FULL = 'ROOM_FULL',
}
