import { useFormContext, useWatch } from 'react-hook-form'
import type { Mitigation } from '../../types'
import { FIELD_INPUT_CLASS } from './form-styles'
import type { ScenarioForm } from './form-paths'

/**
 * Mitigation controls rewrite the array so unrelated or currently unsupported
 * entries remain intact.
 */
export function MitigationsGroup({ readOnly }: { readOnly: boolean }) {
  const { control, setValue } = useFormContext<ScenarioForm>()
  const parts = useWatch({ control, name: 'config.parts' }) ?? []
  const mitigations = useWatch({ control, name: 'config.mitigations' }) ?? []
  const globalFxHedge = mitigations.find(
    (entry) =>
      entry.type === 'hedge_fx' && !entry.partId && !entry.supplierId,
  )

  const replacePartMitigation = (
    partId: string,
    type: Mitigation['type'],
    next: Mitigation | null,
  ) => {
    const without = mitigations.filter(
      (entry) => !(entry.partId === partId && entry.type === type),
    )
    setValue('config.mitigations', next ? [...without, next] : without, {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  const replaceExpediteMitigation = (
    partId: string,
    supplierId: string,
    enabled: boolean,
  ) => {
    const without = mitigations.filter(
      (entry) =>
        !(
          entry.type === 'expedite' &&
          entry.partId === partId &&
          entry.supplierId === supplierId
        ),
    )
    setValue(
      'config.mitigations',
      enabled
        ? [...without, { type: 'expedite', partId, supplierId }]
        : without,
      { shouldDirty: true, shouldValidate: true },
    )
  }

  const replaceGlobalFxHedge = (enabled: boolean) => {
    if (enabled && globalFxHedge) return
    const without = mitigations.filter(
      (entry) =>
        !(
          entry.type === 'hedge_fx' &&
          !entry.partId &&
          !entry.supplierId
        ),
    )
    const next: Mitigation | null = enabled
      ? globalFxHedge ?? { type: 'hedge_fx' }
      : null
    setValue('config.mitigations', next ? [...without, next] : without, {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  const hasUnrepresentedP1 = mitigations.some((entry) => {
    if (entry.type === 'hedge_fx') {
      return Boolean(entry.partId || entry.supplierId)
    }
    if (entry.type !== 'expedite') return false
    return !parts.some(
      (part) =>
        part.id === entry.partId &&
        part.legs.some((leg) => leg.supplierId === entry.supplierId),
    )
  })

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
        Mitigations
      </legend>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Dual-source parts, add safety buffer days, expedite supplier legs, or
        hedge FX exposure.
      </p>

      <div>
        <label className="flex items-center gap-2 text-sm text-[var(--color-dark-slate)]">
          <input
            type="checkbox"
            checked={Boolean(globalFxHedge)}
            disabled={readOnly}
            onChange={(event) =>
              replaceGlobalFxHedge(event.currentTarget.checked)
            }
            className="h-4 w-4 rounded border-[var(--color-border-subtle)] accent-[var(--color-orange)]"
          />
          Scenario-wide FX hedge
        </label>
      </div>

      {parts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-4 text-sm text-[var(--color-dark-slate-light)]">
          This version has no parts to mitigate.
        </p>
      ) : (
        <div className="space-y-3">
          {parts.map((part) => {
            const dualSource = mitigations.some(
              (entry) =>
                entry.type === 'dual_source' && entry.partId === part.id,
            )
            const buffer = mitigations.find(
              (entry) =>
                entry.type === 'add_buffer' && entry.partId === part.id,
            )
            // A buffer mitigation is assumption-backed. Reuse the leg's lead-time
            // assumption so the value traces back to a real registry entry.
            const bufferAssumptionId =
              buffer?.value?.assumptionId ??
              part.legs[0]?.leadTimeDays.assumptionId

            return (
              <div
                key={part.id}
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
              >
                <h3 className="font-semibold text-[var(--color-dark-slate)]">
                  Part {part.id}
                </h3>

                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-[var(--color-dark-slate)]">
                    <input
                      type="checkbox"
                      checked={dualSource}
                      disabled={readOnly}
                      onChange={(event) =>
                        replacePartMitigation(
                          part.id,
                          'dual_source',
                          event.target.checked
                            ? { type: 'dual_source', partId: part.id }
                            : null,
                        )
                      }
                      className="h-4 w-4 rounded border-[var(--color-border-subtle)] accent-[var(--color-orange)]"
                    />
                    Dual-source this part
                  </label>

                  <div>
                    <label
                      htmlFor={`buffer-days-${part.id}`}
                      className="block text-sm font-medium text-[var(--color-dark-slate)]"
                    >
                      Safety buffer days
                    </label>
                    <input
                      id={`buffer-days-${part.id}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={3650}
                      step={1}
                      disabled={readOnly || !bufferAssumptionId}
                      value={buffer?.value?.value ?? ''}
                      placeholder="No buffer"
                      onChange={(event) => {
                        const raw = event.target.value
                        if (raw === '') {
                          replacePartMitigation(part.id, 'add_buffer', null)
                          return
                        }
                        const days = Number(raw)
                        if (!Number.isFinite(days) || !bufferAssumptionId) return
                        replacePartMitigation(part.id, 'add_buffer', {
                          type: 'add_buffer',
                          partId: part.id,
                          value: { value: days, assumptionId: bufferAssumptionId },
                        })
                      }}
                      className={FIELD_INPUT_CLASS}
                    />
                    {!bufferAssumptionId ? (
                      <p className="mt-1 text-xs text-[var(--color-dark-slate-light)]">
                        This part has no lead-time assumption to anchor a buffer.
                      </p>
                    ) : null}
                  </div>
                </div>

                {part.legs.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <h4 className="text-sm font-medium text-[var(--color-dark-slate)]">
                      Expedite supplier legs
                    </h4>
                    {part.legs.map((leg) => (
                      <label
                        key={leg.supplierId}
                        className="flex items-center gap-2 text-sm text-[var(--color-dark-slate)]"
                      >
                        <input
                          type="checkbox"
                          checked={mitigations.some(
                            (entry) =>
                              entry.type === 'expedite' &&
                              entry.partId === part.id &&
                              entry.supplierId === leg.supplierId,
                          )}
                          disabled={readOnly}
                          onChange={(event) =>
                            replaceExpediteMitigation(
                              part.id,
                              leg.supplierId,
                              event.currentTarget.checked,
                            )
                          }
                          className="h-4 w-4 rounded border-[var(--color-border-subtle)] accent-[var(--color-orange)]"
                        />
                        Expedite supplier {leg.supplierId} for part {part.id}
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {hasUnrepresentedP1 ? (
        <p className="text-xs text-[var(--color-dark-slate-light)]">
          P1 mitigations not represented by these controls are preserved unchanged.
        </p>
      ) : null}
    </fieldset>
  )
}
