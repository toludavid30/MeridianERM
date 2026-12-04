import { useFormContext, useWatch } from 'react-hook-form'
import { AssumptionBadge } from '../../components/badges/AssumptionBadge'
import { FormField } from '../../components/FormField'
import { FIELD_INPUT_CLASS } from './form-styles'
import type { ScenarioForm } from './form-paths'

interface GroupProps {
  readOnly: boolean
}

/**
 * Systemic copula loadings. Both are assumption-backed values in [0, 0.8].
 */
export function LinkageGroup({ readOnly }: GroupProps) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ScenarioForm>()
  const copula = useWatch({ control, name: 'config.copula' })
  const copulaErrors = errors.config?.copula

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
        Linkage
      </legend>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Systemic dependence between supply and energy shocks. Loadings are
        bounded to [0, 0.8] so one domain cannot fully determine the other.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <input
          type="hidden"
          {...register('config.copula.supply.assumptionId')}
        />
        <input
          type="hidden"
          {...register('config.copula.energy.assumptionId')}
        />

        <FormField
          id="copula-supply"
          label="Supply copula loading"
          hint="Finite number in [0, 0.8]."
          error={copulaErrors?.supply?.value?.message}
          labelAdornment={
            copula ? (
              <AssumptionBadge
                assumptionId={copula.supply.assumptionId}
              />
            ) : undefined
          }
        >
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={0.8}
            step="0.01"
            disabled={readOnly}
            className={FIELD_INPUT_CLASS}
            {...register('config.copula.supply.value', { valueAsNumber: true })}
          />
        </FormField>

        <FormField
          id="copula-energy"
          label="Energy copula loading"
          hint="Finite number in [0, 0.8]."
          error={copulaErrors?.energy?.value?.message}
          labelAdornment={
            copula ? (
              <AssumptionBadge
                assumptionId={copula.energy.assumptionId}
              />
            ) : undefined
          }
        >
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={0.8}
            step="0.01"
            disabled={readOnly}
            className={FIELD_INPUT_CLASS}
            {...register('config.copula.energy.value', { valueAsNumber: true })}
          />
        </FormField>
      </div>
    </fieldset>
  )
}

/**
 * Energy stress is a contract addition for FR-SCN-02. Older versions do not
 * carry it, so the group offers to add it using the existing energy copula
 * assumption ID rather than inventing a registry reference.
 */
export function EnergyStressGroup({ readOnly }: GroupProps) {
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<ScenarioForm>()
  const energyStress = useWatch({ control, name: 'config.energyStress' })
  const copula = useWatch({ control, name: 'config.copula' })

  const addEnergyStress = () => {
    if (!copula) return
    setValue(
      'config.energyStress',
      { value: 1, assumptionId: copula.energy.assumptionId },
      { shouldDirty: true, shouldValidate: true },
    )
  }

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
        Energy stress
      </legend>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Multiplier applied to the energy module before the copula links it to
        supply. Values are bounded to [0, 10].
      </p>

      {energyStress ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            type="hidden"
            {...register('config.energyStress.assumptionId')}
          />
          <FormField
            id="energy-stress"
            label="Stress multiplier"
            hint="1 is the calibrated baseline."
            error={errors.config?.energyStress?.value?.message}
            labelAdornment={
              <AssumptionBadge
                assumptionId={energyStress.assumptionId}
              />
            }
          >
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={10}
              step="0.1"
              disabled={readOnly}
              className={FIELD_INPUT_CLASS}
              {...register('config.energyStress.value', {
                valueAsNumber: true,
              })}
            />
          </FormField>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-4">
          <p className="text-sm text-[var(--color-dark-slate-light)]">
            This version has no energy stress assumption.
          </p>
          <button
            type="button"
            onClick={addEnergyStress}
            disabled={readOnly || !copula}
            className="mt-2 rounded-md border border-[var(--color-orange)] px-3 py-1.5 text-sm font-semibold text-[var(--color-orange)] hover:bg-[var(--color-orange-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add energy stress
          </button>
        </div>
      )}
    </fieldset>
  )
}
