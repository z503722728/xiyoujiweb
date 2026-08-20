/**
 * EP-07-01：Zustand 游戏状态 store（服务端权威状态的本地只读镜像）
 *
 * 设计约束（docs/architecture/architecture.md §3.2 / ADR-004）：
 *   - gameStore 是服务端 PublicGameState + PrivateGameState 的镜像，**只读**。
 *     客户端任何代码都不得直接修改游戏状态，只能通过 Network 层调用 apply* 方法
 *     接收服务端推送（STATE_PUBLIC / STATE_PRIVATE / STATE_SNAPSHOT /
 *     TURN_NOTIFICATION / DIRECTION_CHANGED）。
 *   - 组件按字段订阅（useGameStore(s => s.topCard)），高频更新用 useShallow 优化。
 *
 * 增量协议支持：STATE_PUBLIC 可能携带 Partial<PublicGameState>（服务端 diff），
 * 字段合并时保留字段声明顺序（与服务端 getPublicState() 一致），
 * 确保 JSON.stringify 结果一致，公共状态哈希可比对。
 */
import {
  GamePhase,
  PlayDirection,
  type Card,
  type GameOverPayload,
  type GameStateSnapshot,
  type PlayerScoreState,
  type PrivateGameState,
  type PublicGameState,
  type PublicPlayerInfo,
  type TurnNotificationPayload,
} from '@xiyou/shared'

import { createSsrFriendlyStore } from './create-ssr-store'

/**
 * 公共状态增量补丁：服务端 STATE_PUBLIC 可能仅传变更字段（GDD-5 §3.4）。
 */
export type PublicStatePatch = Partial<PublicGameState>

export interface GameStoreState {
  // —— 公共状态（镜像 PublicGameState）——
  // 字段顺序与 shared 的 PublicGameState 接口一致，保证哈希可比对
  phase: GamePhase
  currentPlayerSeat: number
  direction: PlayDirection
  isFirstPlayOfRound: boolean
  tableCards: Card[]
  topCard: Card | null
  players: PublicPlayerInfo[]
  roundCount: number

  // —— 私有状态（仅本玩家）——
  myHand: Card[]
  mySeat: number

  // —— 回合通知（TURN_NOTIFICATION 附带）——
  /** 可出牌列表（cardId 数组，服务端判定，客户端仅高亮提示） */
  playableCardIds: string[]
  /** 是否轮到自己出牌 */
  isMyTurn: boolean

  // —— 原始镜像（调试/哈希比对用）——
  /** 最近一次合并完成的完整公共状态 */
  publicState: PublicGameState | null
  /** 最近一次同步的私有状态 */
  privateState: PrivateGameState | null

  // —— 终局结算（GAME_OVER 消息镜像）——
  /** 最终排名（升序，finalRank 1 = 冠军；null = 尚无终局） */
  finalRanking: PlayerScoreState[] | null
  /** 冠军座位号（-1 = 尚无终局） */
  winner: number
}

export interface GameStoreActions {
  /** 应用公共状态（支持增量 patch，字段合并） */
  applyPublicState: (patch: PublicStatePatch) => void
  /** 应用私有状态（手牌） */
  applyPrivateState: (hand: Card[], seat: number) => void
  /** 应用 TURN_NOTIFICATION（可出牌高亮 + 回合归属） */
  applyTurnNotification: (payload: TurnNotificationPayload) => void
  /** 应用全量快照（重连 / REQUEST_SNAPSHOT 恢复） */
  applySnapshot: (snapshot: GameStateSnapshot) => void
  /** 应用方向变更（DIRECTION_CHANGED） */
  applyDirectionChanged: (direction: PlayDirection, nextPlayerSeat: number) => void
  /** 应用 GAME_OVER（终局排名镜像，服务端 finishGame 后广播） */
  applyGameOver: (payload: GameOverPayload) => void
  /** 重置为初始状态（离开房间/重连清场） */
  resetGame: () => void
}

export type GameStore = GameStoreState & GameStoreActions

/** 初始状态（字段声明顺序与服务端 getPublicState() 一致） */
export const initialGameState: GameStoreState = {
  phase: GamePhase.WAITING,
  currentPlayerSeat: -1,
  direction: PlayDirection.CLOCKWISE,
  isFirstPlayOfRound: true,
  tableCards: [],
  topCard: null,
  players: [],
  roundCount: 0,

  myHand: [],
  mySeat: -1,

  playableCardIds: [],
  isMyTurn: false,

  publicState: null,
  privateState: null,
  finalRanking: null,
  winner: -1,
}

/** 仅合并补丁中显式存在的字段（undefined 忽略，null 视为有效值） */
function mergePatch<T extends object>(base: T, patch: Partial<T>): T {
  const next = { ...base }
  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = patch[key]
    if (value !== undefined) {
      next[key] = value
    }
  }
  return next
}

export const useGameStore = createSsrFriendlyStore<GameStore>((set) => ({
  ...initialGameState,

  applyPublicState: (patch) =>
    set((s) => {
      const merged = mergePatch(
        s.publicState ??
          {
            phase: s.phase,
            currentPlayerSeat: s.currentPlayerSeat,
            direction: s.direction,
            isFirstPlayOfRound: s.isFirstPlayOfRound,
            tableCards: s.tableCards,
            topCard: s.topCard,
            players: s.players,
            roundCount: s.roundCount,
          },
        patch,
      )
      // 同时展开到顶层字段，方便组件按字段订阅
      return { ...s, ...merged, publicState: merged }
    }),

  applyPrivateState: (hand, seat) =>
    set((s) => {
      const privateState: PrivateGameState = { myHand: hand, mySeat: seat }
      return { ...s, myHand: hand, mySeat: seat, privateState }
    }),

  applyTurnNotification: (payload) =>
    set((s) => ({
      ...s,
      currentPlayerSeat: payload.yourSeat,
      topCard: payload.topCard ?? s.topCard,
      isFirstPlayOfRound: payload.isFirstPlayOfRound,
      playableCardIds: payload.playableCardIds,
      isMyTurn: true,
      mySeat: payload.yourSeat,
      publicState: s.publicState
        ? {
            ...s.publicState,
            currentPlayerSeat: payload.yourSeat,
            topCard: payload.topCard ?? s.publicState.topCard,
            isFirstPlayOfRound: payload.isFirstPlayOfRound,
          }
        : s.publicState,
    })),

  applySnapshot: (snapshot) =>
    set(() => {
      const { public: pub, private: priv } = snapshot
      return {
        phase: pub.phase,
        currentPlayerSeat: pub.currentPlayerSeat,
        direction: pub.direction,
        isFirstPlayOfRound: pub.isFirstPlayOfRound,
        tableCards: pub.tableCards,
        topCard: pub.topCard,
        players: pub.players,
        roundCount: pub.roundCount,
        myHand: priv.myHand,
        mySeat: priv.mySeat,
        playableCardIds: [],
        isMyTurn: false,
        publicState: pub,
        privateState: priv,
        finalRanking: null,
        winner: -1,
      }
    }),

  applyDirectionChanged: (direction, nextPlayerSeat) =>
    set((s) => ({
      ...s,
      direction,
      currentPlayerSeat: nextPlayerSeat,
      publicState: s.publicState
        ? { ...s.publicState, direction, currentPlayerSeat: nextPlayerSeat }
        : s.publicState,
    })),

  applyGameOver: (payload) =>
    set((s) => ({
      ...s,
      phase: GamePhase.GAME_OVER,
      finalRanking: payload.finalRanking,
      winner: payload.winner,
      isMyTurn: false,
      playableCardIds: [],
      publicState: s.publicState
        ? { ...s.publicState, phase: GamePhase.GAME_OVER }
        : s.publicState,
    })),

  resetGame: () => set({ ...initialGameState }),
}))
