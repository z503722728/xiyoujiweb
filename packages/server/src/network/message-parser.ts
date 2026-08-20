/**
 * EP-06-01：入站消息解析与校验
 *
 * 两级校验：
 *   1. JSON 反序列化 —— 非法 JSON 拒绝（INVALID_MESSAGE）
 *   2. Zod schema 校验 —— payload 结构不合法拒绝（INVALID_PAYLOAD）
 *
 * 校验失败记录日志并返回错误码，由消息分发器转为 ERROR 消息。
 */
import { MessageType } from '@xiyou/shared'
import { z } from 'zod'

/** 客户端→服务端消息（已通过解析与 schema 校验） */
export interface IncomingMessage {
  type: MessageType
  payload: unknown
  sequenceNumber?: number
  timestamp?: number
}

export type ParseResult =
  | { ok: true; message: IncomingMessage }
  | { ok: false; code: string; error: string }

/** 万能牌化身声明（客户端仅携带化身字段，牌实体由服务端按 cardId 解析） */
const wildTransformRefSchema = z.object({
  transformToType: z.string().min(1),
  transformToFace: z.number().int(),
  transformToSuit: z.string().min(1),
})

const wildTransformSchema = z.object({
  wildCard: z.object({ cardId: z.string().min(1) }).passthrough(),
  transformToType: z.string().min(1),
  transformToFace: z.number().int(),
  transformToSuit: z.string().min(1),
})

const actionPlaySchema = z.object({
  cardIds: z.array(z.string().min(1)).min(1).max(12),
  wildTransforms: z.array(wildTransformRefSchema).optional(),
})

/** 各客户端命令消息的 payload schema */
const CLIENT_SCHEMAS: Partial<Record<MessageType, z.ZodType<unknown>>> = {
  [MessageType.CREATE_ROOM]: z.object({
    hostName: z.string().min(1).max(20),
    maxPlayers: z.number().int().min(4).max(12).optional(),
  }),
  [MessageType.JOIN_ROOM]: z.object({
    inviteCode: z.string().min(1).max(16),
    playerName: z.string().min(1).max(20),
  }),
  [MessageType.LEAVE_ROOM]: z.object({
    roomId: z.string().min(1),
  }),
  [MessageType.START_GAME]: z.object({
    roomId: z.string().min(1),
  }),
  [MessageType.RECONNECT]: z.object({
    roomId: z.string().min(1),
    seatIndex: z.number().int().min(0),
    reconnectToken: z.string().min(1),
  }),
  [MessageType.REQUEST_SNAPSHOT]: z.object({
    roomId: z.string().min(1),
  }),
  [MessageType.PLAYER_READY]: z.object({
    isReady: z.boolean(),
  }),
  [MessageType.ACTION_PLAY]: actionPlaySchema,
  [MessageType.ACTION_PASS]: z.object({}),
  [MessageType.ACTION_WILD_TRANSFORM]: z.object({
    transform: wildTransformSchema,
  }),
  [MessageType.HEARTBEAT_ACK]: z.object({
    sequenceNumber: z.number().int().optional(),
    publicStateHash: z.string().optional(),
  }),
}

/**
 * 解析入站原始 JSON 消息。
 * 任何异常（JSON 非法 / 未知类型 / payload 不合法）都返回失败，
 * 由分发器拒绝并向客户端发送 ERROR。
 */
export function parseIncomingMessage(raw: string): ParseResult {
  let obj: unknown
  try {
    obj = JSON.parse(raw)
  } catch {
    return { ok: false, code: 'INVALID_MESSAGE', error: '消息不是合法 JSON' }
  }

  if (obj === null || typeof obj !== 'object') {
    return { ok: false, code: 'INVALID_MESSAGE', error: '消息必须是 JSON 对象' }
  }

  const record = obj as Record<string, unknown>
  const { type, payload, sequenceNumber, timestamp } = record

  if (typeof type !== 'string' || !(type in MessageType)) {
    return { ok: false, code: 'UNKNOWN_MESSAGE_TYPE', error: `未知消息类型: ${String(type)}` }
  }

  const messageType = type as MessageType
  const schema = CLIENT_SCHEMAS[messageType]
  if (schema) {
    const result = schema.safeParse(payload ?? {})
    if (!result.success) {
      const issue = result.error.issues[0]
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        error: `payload 校验失败: ${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`.trim(),
      }
    }
  }

  return {
    ok: true,
    message: {
      type: messageType,
      payload,
      sequenceNumber: typeof sequenceNumber === 'number' ? sequenceNumber : undefined,
      timestamp: typeof timestamp === 'number' ? timestamp : undefined,
    },
  }
}
