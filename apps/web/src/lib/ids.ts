import { z } from 'zod'

// Run IDs are `r_` + a 26-character Crockford base32 ULID. Uppercase only.
export const RunIdSchema = z
  .string()
  .regex(/^r_[0-9A-HJKMNP-TV-Z]{26}$/, 'Invalid run ID')

// Scenario/entity IDs are decimal strings. Keep them as strings: the values can
// exceed Number.MAX_SAFE_INTEGER and the API treats them as opaque.
export const NumericIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,17}$/, 'Invalid numeric ID')

export const MAX_COMPARE_IDS = 3

export type ParseIdsResult = { ids: string[] } | { error: 'invalid_ids' }

/**
 * Parses the Compare `?ids=` query parameter: split, dedupe, cap at three and
 * validate each shape. The error carries no input so callers can redirect
 * without echoing attacker-controlled text.
 */
export function parseIdsParam(raw: string | null | undefined): ParseIdsResult {
  if (raw === null || raw === undefined || raw === '') return { ids: [] }

  const ids: string[] = []
  const seen = new Set<string>()
  for (const value of raw.split(',')) {
    if (seen.has(value)) continue
    seen.add(value)
    ids.push(value)
  }

  for (const id of ids) {
    if (!RunIdSchema.safeParse(id).success) return { error: 'invalid_ids' }
  }

  return { ids: ids.slice(0, MAX_COMPARE_IDS) }
}
