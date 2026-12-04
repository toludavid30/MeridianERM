import type { FieldArrayPath, FieldPath } from 'react-hook-form'
import type { ScenarioUpdateRequest } from '../../types'

export type ScenarioForm = ScenarioUpdateRequest
export type ScenarioField = FieldPath<ScenarioForm>

// Dynamic RHF paths are built from numeric indexes, so they cannot be inferred
// as literal field paths. These helpers keep the casts in one place.
export function partLegsPath(partIndex: number): FieldArrayPath<ScenarioForm> {
  return `config.parts.${partIndex}.legs` as FieldArrayPath<ScenarioForm>
}

export function legFieldPath(
  partIndex: number,
  legIndex: number,
  field: 'probability' | 'leadTimeDays' | 'cost',
  leaf: 'value' | 'assumptionId',
): ScenarioField {
  return `config.parts.${partIndex}.legs.${legIndex}.${field}.${leaf}` as ScenarioField
}

export function marketVolatilityPath(
  factorIndex: number,
  leaf: 'value' | 'assumptionId',
): ScenarioField {
  return `config.marketFactors.${factorIndex}.volatility.${leaf}` as ScenarioField
}
