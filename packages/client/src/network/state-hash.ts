/**
 * EP-07-02：公共状态哈希工具
 *
 * 服务端用 node:crypto sha256 对 JSON.stringify(公共状态) 取哈希（GDD-5 §8.2），
 * 心跳消息附带。客户端必须用相同算法比对，不一致时请求全量快照。
 *
 * - computeStateHash：异步，优先 Web Crypto SHA-256（浏览器/Node20+ 均可用），
 *   与服务端算法一致；环境不支持时回退同步 FNV-1a（仅调试用）。
 * - computeStateHashSync：同步版本（测试/轻量场景）。
 */
/** FNV-1a 32-bit（回退算法，非加密用途） */
export function fnv1a(str: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0')
  }
  return out
}

/** 服务端未进入会话时心跳附带的占位哈希 */
export const NO_SESSION_HASH = 'NO_SESSION'

/**
 * 计算公共状态的 SHA-256 十六进制摘要（服务端同款算法）。
 * 字段顺序须与服务端 getPublicState() 保持一致（见 game-store 注释）。
 */
export async function computeStateHash(state: unknown): Promise<string> {
  const json = JSON.stringify(state)
  try {
    const crypto = globalThis.crypto
    if (typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined') {
      const data = new TextEncoder().encode(json)
      const digest = await crypto.subtle.digest('SHA-256', data)
      return bytesToHex(new Uint8Array(digest))
    }
  } catch {
    // Web Crypto 不可用：回退 FNV-1a
  }
  return fnv1a(json)
}

/** 同步哈希（非加密，测试/比对临时用） */
export function computeStateHashSync(state: unknown): string {
  return fnv1a(JSON.stringify(state))
}
