import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { AssumptionBadge } from '../../components/badges/AssumptionBadge'
import { FormField } from '../../components/FormField'
import type { ScenarioConfig } from '../../types'
import { FIELD_INPUT_CLASS } from './form-styles'
import { legFieldPath, partLegsPath, type ScenarioForm } from './form-paths'

interface SupplyGroupProps {
  readOnly: boolean
}

/**
 * Supply controls are the supplier legs already stored in the version. Part and
 * supplier IDs are opaque references and stay read-only; the editable values are
 * the disruption probability, severity (lead time) and leg cost assumptions.
 */
export function SupplyGroup({ readOnly }: SupplyGroupProps) {
  const { control } = useFormContext<ScenarioForm>()
  const { fields } = useFieldArray({ control, name: 'config.parts' })
  const parts = useWatch({ control, name: 'config.parts' }) ?? []

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
        Supply
      </legend>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Disruption probability and severity per supplier leg. Regions are
        resolved from the referenced supplier entity, so they are not edited
        here.
      </p>

      {fields.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-4 text-sm text-[var(--color-dark-slate-light)]">
          This version has no supplier legs. Clone a scenario with supplier links
          or load the Baseline preset.
        </p>
      ) : (
        <div className="space-y-4">
          {fields.map((field, index) => {
            const part = parts[index]
            if (!part) return null
            return (
              <PartEditor
                key={field.id}
                partIndex={index}
                part={part}
                readOnly={readOnly}
              />
            )
          })}
        </div>
      )}
    </fieldset>
  )
}

function PartEditor({
  partIndex,
  part,
  readOnly,
}: {
  partIndex: number
  part: ScenarioConfig['parts'][number]
  readOnly: boolean
}) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<ScenarioForm>()
  const { fields } = useFieldArray({
    control,
    name: partLegsPath(partIndex),
  })
  const legs = part.legs

  return (
    <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4">
      <h3 className="font-semibold text-[var(--color-dark-slate)]">
        Part {part.id}
      </h3>

      {fields.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
          No supplier legs in this version.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          {fields.map((legField, legIndex) => {
            const leg = legs[legIndex]
            if (!leg) return null
            const legErrors = errors.config?.parts?.[partIndex]?.legs?.[legIndex]

            return (
              <fieldset
                key={legField.id}
                className="grid gap-3 rounded-md bg-[var(--color-surface-elevated)] p-3 sm:grid-cols-3"
              >
                <legend className="px-1 text-sm font-medium text-[var(--color-dark-slate)]">
                  Supplier {leg.supplierId}
                </legend>

                <input
                  type="hidden"
                  {...register(legFieldPath(partIndex, legIndex, 'probability', 'assumptionId'))}
                />
                <input
                  type="hidden"
                  {...register(legFieldPath(partIndex, legIndex, 'leadTimeDays', 'assumptionId'))}
                />
                <input
                  type="hidden"
                  {...register(legFieldPath(partIndex, legIndex, 'cost', 'assumptionId'))}
                />

                <FormField
                  id={`supply-probability-${partIndex}-${legIndex}`}
                  label="Disruption probability"
                  hint="Probability in [0, 1]."
                  error={legErrors?.probability?.value?.message}
                  labelAdornment={
                    <AssumptionBadge
                      assumptionId={leg.probability.assumptionId}
                    />
                  }
                >
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1}
                    step="0.01"
                    disabled={readOnly}
                    className={FIELD_INPUT_CLASS}
                    {...register(legFieldPath(partIndex, legIndex, 'probability', 'value'), {
                      valueAsNumber: true,
                    })}
                  />
                </FormField>

                <FormField
                  id={`supply-severity-${partIndex}-${legIndex}`}
                  label="Disruption severity (days)"
                  hint="Lead-time days added by a disruption, 0–3,650."
                  error={legErrors?.leadTimeDays?.value?.message}
                  labelAdornment={
                    <AssumptionBadge
                      assumptionId={leg.leadTimeDays.assumptionId}
                    />
                  }
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={3650}
                    step={1}
                    disabled={readOnly}
                    className={FIELD_INPUT_CLASS}
                    {...register(legFieldPath(partIndex, legIndex, 'leadTimeDays', 'value'), {
                      valueAsNumber: true,
                    })}
                  />
                </FormField>

                <FormField
                  id={`supply-cost-${partIndex}-${legIndex}`}
                  label="Leg cost (USD)"
                  hint="Cost assumption for this leg."
                  error={legErrors?.cost?.value?.message}
                  labelAdornment={
                    <AssumptionBadge
                      assumptionId={leg.cost.assumptionId}
                    />
                  }
                >
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1e12}
                    step="any"
                    disabled={readOnly}
                    className={FIELD_INPUT_CLASS}
                    {...register(legFieldPath(partIndex, legIndex, 'cost', 'value'), {
                      valueAsNumber: true,
                    })}
                  />
                </FormField>
              </fieldset>
            )
          })}
        </div>
      )}
    </div>
  )
}
