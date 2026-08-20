import { PlayDirection } from '@xiyou/shared'
import { describe, expect, it } from 'vitest'

describe('PlayDirection enum validation', () => {
  it('CLOCKWISE should equal CLOCKWISE', () => {
    expect(PlayDirection.CLOCKWISE).toBe('CLOCKWISE')
  })

  it('COUNTERCLOCKWISE should equal COUNTERCLOCKWISE', () => {
    expect(PlayDirection.COUNTERCLOCKWISE).toBe('COUNTERCLOCKWISE')
  })
})
