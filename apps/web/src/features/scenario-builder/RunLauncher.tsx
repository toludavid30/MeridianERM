import { zodResolver } from '@hookform/resolvers/zod'
import {
  RestEndpointSchemas,
  RunSettingsSchema,
  StartRunRequestSchema,
} from '@meridian/contracts'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { FormField } from '../../components/FormField'
import { ApiError, apiPost } from '../../lib/api-client'
import { useCanRun } from '../../lib/ready'
import { liveClient } from '../../lib/live-client'
import type { RunSettings } from '../../types'
import { FIELD_INPUT_CLASS } from './form-styles'

interface RunLauncherProps {
  scenarioVersionId: string
  isDemo: boolean
}

function submissionErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'The simulation could not be started. Please try again.'
  }

  if (error.status === 429) {
    return error.retryAfterSeconds === undefined
      ? 'Too many requests. Please try again later.'
      : `Too many requests. Try again in ${error.retryAfterSeconds} seconds.`
  }
  if (error.status === 503 && error.code === 'QUEUE_FULL') {
    return 'The simulation queue is full. Please try again later.'
  }
  if (error.status === 503 && error.code === 'PUBLISH_FAILED') {
    return 'The simulation could not be added to the queue. Please try again.'
  }
  if (error.code === 'SNAPSHOT_NOT_READY') {
    return 'The data snapshot is not calibrated yet. Please try again when it is ready.'
  }
  if (error.code === 'INVALID_CONFIG') {
    return 'The scenario configuration is invalid. Review it and try again.'
  }

  return error.message
}

/**
 * Submits only the current scenario version and run settings. POST retries stay
 * disabled in api-client because a lost response must not create another run.
 */
export function RunLauncher({ scenarioVersionId, isDemo }: RunLauncherProps) {
  const navigate = useNavigate()
  const canRun = useCanRun()
  const [formError, setFormError] = useState<string | null>(null)
  const schema = useMemo(
    () =>
      isDemo
        ? RunSettingsSchema.extend({
            iterations: RunSettingsSchema.shape.iterations.max(
              20_000,
              'Demo runs are limited to 20,000 iterations',
            ),
          })
        : RunSettingsSchema,
    [isDemo],
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RunSettings>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { iterations: 10_000 },
  })

  const onSubmit = handleSubmit(async (settings) => {
    setFormError(null)
    try {
      const { runId } = await apiPost(
        '/runs',
        StartRunRequestSchema,
        { scenarioVersionId, ...settings },
        RestEndpointSchemas['POST /runs'].response,
      )
      liveClient.registerRun(runId, 'queued')
      navigate(`/runs/${runId}/monitor`)
    } catch (error) {
      setFormError(submissionErrorMessage(error))
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <fieldset disabled={isSubmitting} className="space-y-4">
        <legend className="text-lg font-semibold text-[var(--color-dark-slate)]">
          Run settings
        </legend>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Iterations and seed apply to this run only; they are not saved to the
          scenario.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="run-iterations"
            label="Iterations"
            hint={
              isDemo
                ? 'Whole number from 1,000 to 20,000 for the demo role.'
                : 'Whole number from 1,000 to 100,000.'
            }
            error={errors.iterations?.message}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1000}
              max={isDemo ? 20_000 : 100_000}
              step={1}
              className={FIELD_INPUT_CLASS}
              {...register('iterations', { valueAsNumber: true })}
            />
          </FormField>

          <FormField
            id="run-seed"
            label="Seed (optional)"
            hint="Unsigned 64-bit integer as a decimal string. Leave blank for a server-generated seed."
            error={errors.seed?.message}
          >
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. 9223372036854775807"
              className={FIELD_INPUT_CLASS}
              {...register('seed', {
                setValueAs: (value: unknown) => {
                  if (typeof value !== 'string') return value
                  const trimmed = value.trim()
                  return trimmed === '' ? undefined : trimmed
                },
              })}
            />
          </FormField>
        </div>
      </fieldset>

      <div>
        <button
          type="submit"
          disabled={isSubmitting || !canRun}
          className="rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? 'Starting…' : 'Run simulation'}
        </button>
        {formError ? (
          <p role="alert" className="mt-2 text-sm text-[var(--color-status-danger)]">
            {formError}
          </p>
        ) : null}
      </div>
    </form>
  )
}
