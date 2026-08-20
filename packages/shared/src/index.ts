/**
 * @xiyou/shared — 西游斗牌共享类型定义包
 *
 * GDD-1~6 全部 TypeScript 类型定义的统一导出
 * 客户端与服务端的唯一类型真相来源
 *
 * 文档对照：
 *   GDD-1: 牌堆系统（card-deck-system.md）
 *   GDD-2: 计分系统（scoring-system.md）
 *   GDD-3: 出牌系统（play-system.md）
 *   GDD-4: 回合流程系统（turn-flow-system.md）
 *   GDD-5: 联机系统（multiplayer-system.md）
 *   GDD-6: UX规格系统（ux-spec-system.md）
 */

// ===== 枚举 =====
export { CardType } from './enums/card-type'
export { CardFace } from './enums/card-face'
export { Suit } from './enums/suit'
export { GamePhase } from './enums/game-phase'
export { PlayDirection } from './enums/play-direction'
export { MessageType } from './enums/message-type'
export { PlayRejectReason } from './enums/play-reject-reason'
export {
  TransitionTrigger,
  SkillEffect,
  DisconnectStrategy,
  TimeoutAction,
} from './enums/transition-trigger'
export { RoomState, JoinRoomError } from './enums/room-state'

// ===== 类型 =====
export type {
  Card,
  DealResult,
  DrawResult,
} from './types/card'
export type { WildTransform, TransformedCard } from './types/wild-transform'
export type {
  PlayerScoreState,
  ScoreBoard,
  PassEvent,
  EndgameEvent,
  EscapeEvent,
} from './types/scoring'
export type {
  PlayTableState,
  PlayValidationResult,
  PlayAction,
  PlayResultEvent,
  PassChainEvent,
  PassChainStep,
  SkillSkipEffect,
  SkillReverseEffect,
  SkillEffectResult,
} from './types/play'
export type {
  TurnFlowState,
  PhaseTransition,
  DirectionChangeRecord,
  DirectionState,
  EndgameTurnResult,
  PassChainExecutionState,
  PassChainResult,
} from './types/turn-flow'
export type {
  Room,
  RoomPlayer,
  JoinResult,
  HostPermissions,
} from './types/room'
export type {
  PublicPlayerInfo,
  PublicGameState,
  PrivateGameState,
  GameStateSnapshot,
} from './types/game-state'
export type {
  TutorialState,
} from './types/tutorial'
export { TutorialStep, ExperienceStage } from './types/tutorial'

// ===== 协议类型 =====
export type {
  WebSocketMessage,
  TypedWebSocketMessage,
  MessagePayloadMap,
  RoomCreatedPayload,
  RoomJoinedPayload,
  RoomUpdatedPayload,
  RoomClosedPayload,
  PlayerReadyPayload,
  PlayerReadyBroadcastPayload,
  GameStartingPayload,
  StatePrivatePayload,
  StatePublicPayload,
  StateSnapshotPayload,
  DirectionChangedPayload,
  ActionPlayPayload,
  ActionPassPayload,
  ActionWildTransformPayload,
  PlayResultPayload,
  TurnNotificationPayload,
  EscapeNotificationPayload,
  PassResultPayload,
  GameOverPayload,
  ErrorPayload,
  HeartbeatPayload,
  HeartbeatAckPayload,
  CreateRoomPayload,
  JoinRoomPayload,
  LeaveRoomPayload,
  StartGamePayload,
  ReconnectPayload,
  RequestSnapshotPayload,
  PlayerDisconnectedPayload,
  PlayerReconnectedPayload,
} from './types/protocol'

// ===== 常量映射表 =====
export {
  FACE_TO_TYPE,
  FACE_TO_SORT_RANK,
  FACE_TO_DISPLAY,
  FACE_TO_CHARACTER,
} from './constants/face-mappings'
export { SUIT_RANK } from './constants/suit-rank'
export { RESTRAINT_TABLE } from './constants/restraint-table'
