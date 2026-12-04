import { useFormContext, useWatch } from 'react-hook-form'
import { AssumptionBadge } from '../../components/badges/AssumptionBadge'
import { FormField } from '../../components/FormField'
import { FIELD_INPUT_CLASS } from './form-styles'
import { marketVolatilityPath, type ScenarioForm } from './form-paths'

/**
 * Market volatility multipliers for the factors already linked to the version.
 * Symbols are data references and stay read-only; only the multiplier changes.
 */
export function MarketGroup({ readOnly }: { readOnly: boolean }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ScenarioForm>()
  const factors = useWatch({ control, name: 'config.marketFactors' }) ?? []

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
        Market volatility
      </legend>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Multipliers applied to each market factor. Values are bounded to
        [0, 10], where 1 keeps the calibrated volatility.
      </p>

      {factors.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-4 text-sm text-[var(--color-dark-slate-light)]">
          This version has no market factors.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {factors.map((factor, index) =>
            factor.volatility ? (
              <div key={factor.symbol}>
                <input
                  type="hidden"
                  {...register(marketVolatilityPath(index, 'assumptionId'))}
                />
                <FormField
                  id={`market-volatility-${index}`}
                  label={`${factor.symbol} multiplier`}
                  hint="Finite number in [0, 10]."
                  error={
                    errors.config?.marketFactors?.[index]?.volatility?.value
                      ?.message
                  }
                  labelAdornment={
                    <AssumptionBadge
                      assumptionId={factor.volatility.assumptionId}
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
                    {...register(marketVolatilityPath(index, 'value'), {
                      valueAsNumber: true,
                    })}
                  />
                </FormField>
              </div>
            ) : (
              <div
                key={factor.symbol}
                className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-4"
              >
                <p className="text-sm font-medium text-[var(--color-dark-slate)]">
                  {factor.symbol}
                </p>
                <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
                  No volatility assumption stored for this factor.
                </p>
              </div>
            ),
          )}
        </div>
      )}
    </fieldset>
  )
}
