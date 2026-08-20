/**
 * GDD-5 §5.1：消息类型枚举
 * WebSocket 消息协议的 20 种消息类型
 * 房间相关 / 状态同步 / 玩家动作 / 动作结果 / 错误 / 心跳
 */
export enum MessageType {
  // —— 房间相关 ——
  /** 房间创建成功 */
  ROOM_CREATED = 'ROOM_CREATED',
  /** 加入房间成功 */
  ROOM_JOINED = 'ROOM_JOINED',
  /** 房间状态更新（玩家进出/准备状态变更） */
  ROOM_UPDATED = 'ROOM_UPDATED',
  /** 房间已关闭 */
  ROOM_CLOSED = 'ROOM_CLOSED',
  /** 玩家准备状态变更 */
  PLAYER_READY = 'PLAYER_READY',
  /** 游戏即将开始（发牌前通知） */
  GAME_STARTING = 'GAME_STARTING',

  // —— 状态同步 ——
  /** 私有状态同步（手牌，仅发送给对应玩家） */
  STATE_PRIVATE = 'STATE_PRIVATE',
  /** 公共状态广播（场上牌、分数、方向等） */
  STATE_PUBLIC = 'STATE_PUBLIC',
  /** 全量状态快照（重连时发送） */
  STATE_SNAPSHOT = 'STATE_SNAPSHOT',
  /** 出牌方向变更（技能牌 2 触发） */
  DIRECTION_CHANGED = 'DIRECTION_CHANGED',

  // —— 玩家动作 ——
  /** 出牌请求 */
  ACTION_PLAY = 'ACTION_PLAY',
  /** 弃牌请求 */
  ACTION_PASS = 'ACTION_PASS',
  /** 万能牌化身声明 */
  ACTION_WILD_TRANSFORM = 'ACTION_WILD_TRANSFORM',

  // —— 动作结果 ——
  /** 出牌结果（成功/失败，广播） */
  PLAY_RESULT = 'PLAY_RESULT',
  /** 轮到你出牌（私有） */
  TURN_NOTIFICATION = 'TURN_NOTIFICATION',
  /** 某玩家脱身通知 */
  ESCAPE_NOTIFICATION = 'ESCAPE_NOTIFICATION',
  /** 弃牌结果（广播） */
  PASS_RESULT = 'PASS_RESULT',
  /** 游戏结束 */
  GAME_OVER = 'GAME_OVER',

  // —— 错误 ——
  /** 错误消息 */
  ERROR = 'ERROR',

  // —— 系统心跳 ——
  /** 心跳 */
  HEARTBEAT = 'HEARTBEAT',
  /** 心跳回应 */
  HEARTBEAT_ACK = 'HEARTBEAT_ACK',

  // —— 客户端命令（客户端→服务端）——
  /** 创建房间请求 */
  CREATE_ROOM = 'CREATE_ROOM',
  /** 加入房间请求 */
  JOIN_ROOM = 'JOIN_ROOM',
  /** 离开房间请求 */
  LEAVE_ROOM = 'LEAVE_ROOM',
  /** 开始游戏请求 */
  START_GAME = 'START_GAME',
  /** 掉线重连请求 */
  RECONNECT = 'RECONNECT',
  /** 请求全量快照 */
  REQUEST_SNAPSHOT = 'REQUEST_SNAPSHOT',

  // —— 房间事件（服务端→客户端广播）——
  /** 玩家掉线通知 */
  PLAYER_DISCONNECTED = 'PLAYER_DISCONNECTED',
  /** 玩家重连通知 */
  PLAYER_RECONNECTED = 'PLAYER_RECONNECTED',
}
