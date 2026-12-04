import { describe, expect, it } from 'vitest'
import {
  MAX_COMPARE_IDS,
  NumericIdSchema,
  RunIdSchema,
  parseIdsParam,
} from './ids'

const RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV'
const RUN_ID_2 = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAW'
const RUN_ID_3 = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAX'
const RUN_ID_4 = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAY'

describe('RunIdSchema', () => {
  it('accepts a valid ULID run ID', () => {
    expect(RunIdSchema.safeParse(RUN_ID).success).toBe(true)
  })

  it('rejects lowercase, oversized and path-like values', () => {
    expect(
      RunIdSchema.safeParse('r_01arz3ndektsv4rrffq69g5fav').success,
    ).toBe(false)
    expect(RunIdSchema.safeParse(`${RUN_ID}A`).success).toBe(false)
    expect(RunIdSchema.safeParse('r_').success).toBe(false)
    expect(RunIdSchema.safeParse('../').success).toBe(false)
    expect(RunIdSchema.safeParse('//evil.com').success).toBe(false)
    expect(RunIdSchema.safeParse('r_../../etc/passwd').success).toBe(false)
  })
})

describe('NumericIdSchema', () => {
  it('keeps valid numeric IDs as strings', () => {
    const parsed = NumericIdSchema.safeParse('9007199254740993')
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(typeof parsed.data).toBe('string')
  })

  it('rejects zero-padded, zero and overlong values', () => {
    expect(NumericIdSchema.safeParse('0').success).toBe(false)
    expect(NumericIdSchema.safeParse('01').success).toBe(false)
    expect(NumericIdSchema.safeParse('1234567890123456789').success).toBe(false)
    expect(NumericIdSchema.safeParse('-1').success).toBe(false)
  })
})

describe('parseIdsParam', () => {
  it('returns no ids for an absent or empty parameter', () => {
    expect(parseIdsParam(null)).toEqual({ ids: [] })
    expect(parseIdsParam(undefined)).toEqual({ ids: [] })
    expect(parseIdsParam('')).toEqual({ ids: [] })
  })

  it('dedupes ids and keeps the first occurrence order', () => {
    expect(parseIdsParam(`${RUN_ID},${RUN_ID_2},${RUN_ID}`)).toEqual({
      ids: [RUN_ID, RUN_ID_2],
    })
  })

  it('caps the list at three ids', () => {
    const result = parseIdsParam(
      `${RUN_ID},${RUN_ID_2},${RUN_ID_3},${RUN_ID_4}`,
    )
    expect(result).toEqual({
      ids: [RUN_ID, RUN_ID_2, RUN_ID_3],
    })
    expect(MAX_COMPARE_IDS).toBe(3)
  })

  it('rejects invalid segments without echoing them', () => {
    expect(parseIdsParam('..%2F..%2Fetc')).toEqual({ error: 'invalid_ids' })
    expect(parseIdsParam('//evil.com')).toEqual({ error: 'invalid_ids' })
    expect(parseIdsParam(`${RUN_ID},`)).toEqual({ error: 'invalid_ids' })
    expect(parseIdsParam('r_01arz3ndektsv4rrffq69g5fav')).toEqual({
      error: 'invalid_ids',
    })
  })
})
