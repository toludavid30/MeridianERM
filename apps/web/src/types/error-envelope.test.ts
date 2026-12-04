import { ApiErrorSchema } from '@meridian/contracts'
import invalidFixture from '@meridian/contracts/fixtures/error-envelope.invalid.json'
import validFixture from '@meridian/contracts/fixtures/error-envelope.valid.json'
import { describe, expect, it } from 'vitest'

describe('error envelope contract', () => {
  it('accepts a valid fixture and rejects an invalid fixture', () => {
    expect(ApiErrorSchema.safeParse(validFixture).success).toBe(true)
    expect(ApiErrorSchema.safeParse(invalidFixture).success).toBe(false)
  })
})
