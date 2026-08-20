/**
 * EP-06：联机系统服务端组装
 *
 * 分层装配（架构文档 §4）：
 *   Network → Room Management → Game Logic → State Sync → Anti-Cheat
 *
 * createGameServer() 暴露可测试的服务句柄：
 *   - port 传入 0 时由系统分配随机端口（集成测试用）
 *   - 内部组件（connections / rooms / dispatcher）暴露给测试直接操作
 */
import { AntiCheatValidator } from './anti-cheat/validator'
import {
  DEFAULT_CONFIG,
  isDisableTurnTimerEnvSet,
  type ServerConfig,
} from './config'
import { GameSession } from './game/game-session'
import { ConnectionManager } from './network/connection-manager'
import { HeartbeatManager } from './network/heartbeat'
import { MessageDispatcher } from './network/message-dispatcher'
import { createWsServer } from './network/ws-server'
import { DisconnectHandler } from './rooms/disconnect-handler'
import { ReconnectHandler } from './rooms/reconnect-handler'
import { RoomManager } from './rooms/room-manager'
import { StateSyncEngine } from './sync/state-sync-engine'

export interface GameServerOptions {
  port?: number
  heartbeatIntervalMs?: number
  heartbeatTimeoutMs?: number
  turnTimeoutMs?: number
  frequentDisconnectTimeoutMs?: number
  frequentDisconnectThreshold?: number
  lobbySeatHoldMs?: number
  /** 关闭出牌超时（默认读环境变量 DISABLE_TURN_TIMER） */
  disableTurnTimer?: boolean
}

export interface GameServerHandle {
  start: () => Promise<void>
  stop: () => Promise<void>
  /** 实际监听端口（port=0 时为系统分配） */
  port: () => number
  connections: ConnectionManager
  rooms: RoomManager
  dispatcher: MessageDispatcher
  heartbeat: HeartbeatManager
}

export function createGameServer(options: GameServerOptions = {}): GameServerHandle {
  // DISABLE_TURN_TIMER=1/true 时关闭出牌超时（开发阶段），显式 options 优先
  const config: ServerConfig = {
    ...DEFAULT_CONFIG,
    disableTurnTimer: isDisableTurnTimerEnvSet(),
    ...options,
  }

  if (config.disableTurnTimer) {
    console.log('[server] DISABLE_TURN_TIMER 已开启：出牌超时倒计时关闭（开发模式）')
  }

  // 依赖注入自底向上装配
  const connections = new ConnectionManager()
  const sync = new StateSyncEngine(connections)
  const antiCheat = new AntiCheatValidator()

  const rooms = new RoomManager(
    {
      config: { lobbySeatHoldMs: config.lobbySeatHoldMs },
      createSession: (room, gameId) =>
        new GameSession({
          room,
          gameId,
          sync,
          antiCheat,
          config: {
            turnTimeoutMs: config.turnTimeoutMs,
            frequentDisconnectTimeoutMs: config.frequentDisconnectTimeoutMs,
            frequentDisconnectThreshold: config.frequentDisconnectThreshold,
            disableTurnTimer: config.disableTurnTimer,
          },
        }),
    },
  )

  const disconnectHandler = new DisconnectHandler({
    rooms,
    connections,
    sync,
    config: {
      lobbySeatHoldMs: config.lobbySeatHoldMs,
      frequentDisconnectThreshold: config.frequentDisconnectThreshold,
    },
  })

  const reconnect = new ReconnectHandler({ rooms, connections, sync })

  const dispatcher = new MessageDispatcher({ connections, rooms, reconnect })

  const heartbeat = new HeartbeatManager({
    connections,
    options: {
      intervalMs: config.heartbeatIntervalMs,
      timeoutMs: config.heartbeatTimeoutMs,
    },
    onTimeout: (connectionId) => {
      const info = connections.get(connectionId)
      // 先走掉线处理（标记离线 + 广播），再主动关闭底层 socket
      disconnectHandler.handleDisconnect(connectionId)
      if (info) {
        try {
          info.ws.close(4001, '心跳超时')
        } catch {
          // 忽略关闭异常
        }
      }
    },
    stateHashFor: (connectionId) => {
      const conn = connections.get(connectionId)
      if (!conn?.roomId) return null
      const session = rooms.getSession(conn.roomId)
      if (!session) return null
      return sync.computeStateHash(session.getPublicState())
    },
  })

  const wsServer = createWsServer(
    {
      connections,
      dispatcher,
      onDisconnect: (connectionId) => disconnectHandler.handleDisconnect(connectionId),
    },
    config.port,
  )

  return {
    async start(): Promise<void> {
      await wsServer.start()
      heartbeat.start()
      console.log(`[server] WebSocket 服务已启动，监听端口 ${wsServer.port()}`)
    },
    async stop(): Promise<void> {
      heartbeat.stop()
      await wsServer.stop()
      // 清除残留计时器（大厅保留/出牌超时），确保进程可正常退出
      rooms.dispose()
    },
    port: () => wsServer.port(),
    connections,
    rooms,
    dispatcher,
    heartbeat,
  }
}
