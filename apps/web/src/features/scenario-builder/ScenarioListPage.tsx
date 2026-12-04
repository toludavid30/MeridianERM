import { zodResolver } from '@hookform/resolvers/zod'
import { ScenarioCloneRequestSchema } from '@meridian/contracts'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { FormField } from '../../components/FormField'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { formatDateTime } from '../../lib/format'
import {
  scenarioErrorMessage,
  useCloneScenario,
  useLoadScenarioPreset,
  useScenarios,
} from '../../lib/scenario-queries'
import { useAuthStore } from '../../stores/auth'
import type {
  ScenarioCloneRequest,
  ScenarioPresetName,
  ScenarioResponse,
} from '../../types'
import { FIELD_INPUT_CLASS } from './form-styles'
import { cloneName } from './scenario-form-defaults'

const PRESETS: ScenarioPresetName[] = ['Baseline', 'Port strike']

function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'unavailable'
}

function ListLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Loading scenarios…
      </p>
      <div aria-hidden="true" className="space-y-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-20 animate-pulse rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]"
          />
        ))}
      </div>
    </div>
  )
}

function ListError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const message =
    error instanceof ApiError
      ? error.message
      : 'The scenarios could not be loaded.'

  return (
    <div
      role="alert"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h2 className="text-xl font-semibold">Scenarios could not be loaded</h2>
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

function PresetButtons({ canCreate }: { canCreate: boolean }) {
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const loadPreset = useLoadScenarioPreset(userId)
  const [error, setError] = useState<string | null>(null)

  if (!canCreate) return null

  const load = async (preset: ScenarioPresetName) => {
    setError(null)
    try {
      const scenario = await loadPreset.mutateAsync(preset)
      navigate(`/scenarios/${scenario.id}`)
    } catch (cause) {
      setError(scenarioErrorMessage(cause))
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-[var(--color-dark-slate)]">
        Load a preset
      </p>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => void load(preset)}
            disabled={loadPreset.isPending}
            className="rounded-md border border-[var(--color-border-bold)] px-3 py-1.5 text-sm font-semibold text-[var(--color-dark-slate)] hover:bg-[var(--color-dark-slate-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadPreset.isPending && loadPreset.variables === preset
              ? 'Loading…'
              : preset}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-status-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function CloneDialog({
  scenario,
  onClose,
}: {
  scenario: ScenarioResponse
  onClose: () => void
}) {
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const clone = useCloneScenario(userId)
  const [formError, setFormError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ScenarioCloneRequest>({
    resolver: zodResolver(ScenarioCloneRequestSchema),
    mode: 'onBlur',
    defaultValues: { name: cloneName(scenario.name) },
  })

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const saved = await clone.mutateAsync({ id: scenario.id, name: values.name })
      onClose()
      navigate(`/scenarios/${saved.id}`)
    } catch (error) {
      setFormError(scenarioErrorMessage(error))
    }
  })

  const { ref, ...nameField } = register('name')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(49,87,98,0.45)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clone-dialog-title"
        className="w-full max-w-md space-y-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
      >
        <h2 id="clone-dialog-title" className="text-xl font-semibold">
          Clone scenario
        </h2>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          The clone keeps every entity link from “{scenario.name}”.
        </p>

        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <FormField
            id="clone-name"
            label="New scenario name"
            hint="1 to 80 characters."
            error={errors.name?.message}
          >
            <input
              type="text"
              autoComplete="off"
              className={FIELD_INPUT_CLASS}
              {...nameField}
              ref={(element) => {
                ref(element)
                inputRef.current = element
              }}
            />
          </FormField>

          {formError ? (
            <p role="alert" className="text-sm text-[var(--color-status-danger)]">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Cloning…' : 'Clone'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-sm font-semibold text-[var(--color-dark-slate-light)] underline"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ScenarioRow({
  scenario,
  canClone,
  onClone,
}: {
  scenario: ScenarioResponse
  canClone: boolean
  onClone: (scenario: ScenarioResponse) => void
}) {
  return (
    <li className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-dark-slate)]">
              {scenario.name}
            </h2>
            <span className="rounded-full border border-[var(--color-border-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--color-dark-slate-light)]">
              v{scenario.version}
            </span>
            {scenario.isTemplate ? (
              <span className="rounded-full bg-[var(--color-orange-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--color-orange)] uppercase">
                Template
              </span>
            ) : null}
          </div>
          <p className="max-w-prose text-sm text-[var(--color-dark-slate-light)]">
            {scenario.description || 'No description.'}
          </p>
          <p className="text-xs text-[var(--color-dark-slate-light)]">
            Updated {formatDateTime(scenario.updatedAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to={`/scenarios/${scenario.id}`}
            className="rounded-md bg-[var(--color-orange)] px-3 py-1.5 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)]"
          >
            Open
          </Link>
          {canClone ? (
            <button
              type="button"
              onClick={() => onClone(scenario)}
              className="rounded-md border border-[var(--color-border-bold)] px-3 py-1.5 text-sm font-semibold text-[var(--color-dark-slate)] hover:bg-[var(--color-dark-slate-subtle)]"
            >
              Clone
            </button>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function ScenarioList() {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const role = useAuthStore((state) => state.user?.role)
  const scenariosQuery = useScenarios(userId)
  const [cloneTarget, setCloneTarget] = useState<ScenarioResponse | null>(null)

  if (scenariosQuery.isPending) return <ListLoading />

  if (scenariosQuery.isError) {
    return isUnavailable(scenariosQuery.error) ? (
      <UnavailableState />
    ) : (
      <ListError
        error={scenariosQuery.error}
        onRetry={() => void scenariosQuery.refetch()}
      />
    )
  }

  const scenarios = scenariosQuery.data?.items ?? []
  const canCreate = role !== 'demo'

  return (
    <div className="space-y-6">
      <PresetButtons canCreate={canCreate} />

      {scenarios.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--color-border-subtle)] p-6 text-center">
          <h2 className="text-lg font-semibold">No scenarios yet</h2>
          <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
            {canCreate
              ? 'Load a preset to create your first scenario version.'
              : 'Ask an analyst to share a scenario with this demo account.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {scenarios.map((scenario) => (
            <ScenarioRow
              key={scenario.id}
              scenario={scenario}
              canClone={canCreate}
              onClone={setCloneTarget}
            />
          ))}
        </ul>
      )}

      {cloneTarget ? (
        <CloneDialog
          scenario={cloneTarget}
          onClose={() => setCloneTarget(null)}
        />
      ) : null}
    </div>
  )
}

export function ScenarioListPage() {
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Scenarios</h1>
        <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
          Versioned configuration for supply, energy and market assumptions.
          Editing a scenario creates a new version; existing runs keep the
          version they started with.
        </p>
      </header>

      <ScenarioList />
    </section>
  )
}
