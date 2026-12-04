import { zodResolver } from '@hookform/resolvers/zod'
import { ScenarioUpdateRequestSchema } from '@meridian/contracts'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FormField } from '../../components/FormField'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { formatDateTime } from '../../lib/format'
import {
  scenarioErrorMessage,
  useScenario,
  useUpdateScenario,
} from '../../lib/scenario-queries'
import { useAuthStore } from '../../stores/auth'
import type { ScenarioResponse, ScenarioUpdateRequest } from '../../types'
import { EnergyStressGroup, LinkageGroup } from './LinkageGroup'
import { MarketGroup } from './MarketGroup'
import { MitigationsGroup } from './MitigationsGroup'
import { RunLauncher } from './RunLauncher'
import {
  mergeConfig,
  toScenarioFormValues,
} from './scenario-form-defaults'
import { FIELD_INPUT_CLASS } from './form-styles'
import { SupplyGroup } from './SupplyGroup'

function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'unavailable'
}

function BuilderLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Loading scenario…
      </p>
      <div aria-hidden="true" className="space-y-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]"
          />
        ))}
      </div>
    </div>
  )
}

function BuilderError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const message =
    error instanceof ApiError
      ? error.message
      : 'The scenario could not be loaded.'

  return (
    <div
      role="alert"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h2 className="text-xl font-semibold">Scenario could not be loaded</h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)]"
      >
        Try again
      </button>
    </div>
  )
}

function BuilderHeader({ scenario }: { scenario: ScenarioResponse }) {
  return (
    <header className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{scenario.name}</h1>
        <span className="rounded-full border border-[var(--color-border-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--color-dark-slate-light)]">
          v{scenario.version}
        </span>
        {scenario.isTemplate ? (
          <span className="rounded-full bg-[var(--color-orange-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--color-orange)] uppercase">
            Template
          </span>
        ) : null}
      </div>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Last updated {formatDateTime(scenario.updatedAt)}
      </p>
    </header>
  )
}

function ScenarioEditor({
  scenario,
  readOnly,
  isDemo,
}: {
  scenario: ScenarioResponse
  readOnly: boolean
  isDemo: boolean
}) {
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const update = useUpdateScenario(userId, scenario.id)
  const [formError, setFormError] = useState<string | null>(null)
  const [savedVersion, setSavedVersion] = useState<number | null>(null)

  const form = useForm<ScenarioUpdateRequest>({
    resolver: zodResolver(ScenarioUpdateRequestSchema),
    mode: 'onBlur',
    defaultValues: toScenarioFormValues(scenario),
  })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = form

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setSavedVersion(null)
    try {
      const saved = await update.mutateAsync({
        name: values.name,
        description: values.description,
        config: mergeConfig(scenario.config, values.config),
      })
      // PUT returns the new version. Reset the form to the saved values and
      // re-enter the same route so the header and query cache show the new
      // version; runs already created keep pointing at their old version.
      reset(toScenarioFormValues(saved))
      setSavedVersion(saved.version)
      navigate(`/scenarios/${saved.id}`, {
        replace: true,
        state: { savedVersion: saved.version },
      })
    } catch (error) {
      setFormError(scenarioErrorMessage(error))
    }
  })

  return (
    <FormProvider {...form}>
      {readOnly ? (
        <p
          role="status"
          className="rounded-md border-l-4 border-[var(--color-orange)] bg-[var(--color-orange-subtle)] px-4 py-3 text-sm text-[var(--color-dark-slate)]"
        >
          {scenario.isTemplate
            ? 'This is a shared template scenario. It is read-only; clone it to make changes.'
            : 'Demo accounts have read-only access to scenarios.'}
        </p>
      ) : null}

      {savedVersion !== null ? (
        <p
          role="status"
          className="rounded-md border-l-4 border-[var(--color-status-success)] bg-[var(--color-surface-elevated)] px-4 py-3 text-sm text-[var(--color-dark-slate)]"
        >
          Saved as version {savedVersion}.
        </p>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="space-y-8">
        <fieldset className="space-y-4" disabled={readOnly}>
          <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
            Details
          </legend>

          <FormField
            id="scenario-name"
            label="Scenario name"
            hint="1 to 80 characters."
            error={errors.name?.message}
          >
            <input
              type="text"
              autoComplete="off"
              className={FIELD_INPUT_CLASS}
              {...register('name')}
            />
          </FormField>

          <FormField
            id="scenario-description"
            label="Description"
            hint="Optional, up to 500 characters."
            error={errors.description?.message}
          >
            <textarea
              rows={3}
              className={FIELD_INPUT_CLASS}
              {...register('description')}
            />
          </FormField>
        </fieldset>

        <SupplyGroup readOnly={readOnly} />
        <LinkageGroup readOnly={readOnly} />
        <EnergyStressGroup readOnly={readOnly} />
        <MarketGroup readOnly={readOnly} />
        <MitigationsGroup readOnly={readOnly} />

        {readOnly ? null : (
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--color-border-subtle)] pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Saving…' : 'Save as new version'}
            </button>
            <Link
              to="/scenarios"
              className="text-sm font-semibold text-[var(--color-dark-slate-light)] underline"
            >
              Cancel
            </Link>
            {formError ? (
              <p role="alert" className="text-sm text-[var(--color-status-danger)]">
                {formError}
              </p>
            ) : null}
          </div>
        )}
      </form>

      <section
        aria-labelledby="run-settings-title"
        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
      >
        <h2 id="run-settings-title" className="sr-only">
          Run settings
        </h2>
        <RunLauncher scenarioVersionId={scenario.id} isDemo={isDemo} />
      </section>
    </FormProvider>
  )
}

function ScenarioBuilder({ scenarioId }: { scenarioId: string }) {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const role = useAuthStore((state) => state.user?.role)
  const scenarioQuery = useScenario(userId, scenarioId)

  if (scenarioQuery.isPending) return <BuilderLoading />

  if (scenarioQuery.isError) {
    return isUnavailable(scenarioQuery.error) ? (
      <UnavailableState />
    ) : (
      <BuilderError
        error={scenarioQuery.error}
        onRetry={() => void scenarioQuery.refetch()}
      />
    )
  }

  const scenario = scenarioQuery.data
  if (!scenario) return <UnavailableState />

  const isDemo = role === 'demo'
  const readOnly = isDemo || scenario.isTemplate === true

  return (
    <div className="space-y-6">
      <BuilderHeader scenario={scenario} />
      <ScenarioEditor
        scenario={scenario}
        readOnly={readOnly}
        isDemo={isDemo}
      />
    </div>
  )
}

export function ScenarioBuilderPage() {
  const { id } = useParams()

  if (id === undefined) return <UnavailableState />

  return <ScenarioBuilder scenarioId={id} />
}
