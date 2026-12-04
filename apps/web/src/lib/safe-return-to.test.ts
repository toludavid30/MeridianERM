import { describe, expect, it } from 'vitest'
import { safeReturnTo } from './safe-return-to'

describe('safeReturnTo', () => {
  it.each([
    '//evil.com',
    '/\\evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    '/%2f%2fevil.com',
    '/%5cevil.com',
    '/..%2fevil.com',
    '',
  ])('rejects unsafe return target %s', (value) => {
    expect(safeReturnTo(value)).toBe('/')
  })

  it('accepts a same-origin relative path', () => {
    expect(safeReturnTo('/overview/r_x')).toBe('/overview/r_x')
  })
})
