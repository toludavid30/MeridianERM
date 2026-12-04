import type { ScenarioConfig, ScenarioResponse, ScenarioUpdateRequest } from '../../types'

/**
 * Maps a scenario version onto the editable request shape. Only the fields the
 * Builder owns are rendered; `mergeConfig` keeps the rest of the version intact.
 */
export function toScenarioFormValues(scenario: ScenarioResponse): ScenarioUpdateRequest {
  return {
    name: scenario.name,
    description: scenario.description,
    // Clone the config so form edits never mutate the cached query response.
    config: structuredClone(scenario.config),
  }
}

/**
 * A form remount after a save can drop fields that were never registered. Merge
 * the edited config over the version that was loaded so preserved settings
 * (horizon, confidence levels, orders) can never be lost by saving.
 */
export function mergeConfig(original: ScenarioConfig, edited: ScenarioConfig): ScenarioConfig {
  return {
    ...original,
    ...edited,
    horizonDays: edited.horizonDays ?? original.horizonDays,
    confidence: edited.confidence ?? original.confidence,
    orders: edited.orders ?? original.orders,
  }
}

/** Clone names are server text, so strip control characters and cap at 80. */
export function cloneName(name: string): string {
  const cleaned = Array.from(name)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0
      return code >= 0x20 && code !== 0x7f
    })
    .join('')
    .trim()
  const candidate = `${cleaned || 'Scenario'} copy`
  return candidate.slice(0, 80).trim() || 'Scenario copy'
}
