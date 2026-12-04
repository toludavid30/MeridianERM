import { zodResolver } from '@hookform/resolvers/zod'
import { RegisterRequestSchema } from '@meridian/contracts'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { FormField } from '../../components/FormField'
import { authErrorMessage, register as registerUser } from '../../lib/auth'
import type { AuthResponse, RegisterRequest } from '../../types'

interface RegisterFormProps {
  onSuccess?: (session: AuthResponse) => void
}

export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RegisterRequest>({
    resolver: zodResolver(RegisterRequestSchema),
    mode: 'onBlur',
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const session = await registerUser(values)
      reset()
      onSuccess?.(session)
    } catch (error) {
      setFormError(authErrorMessage(error))
    }
  })

  return (
    <section className="mx-auto w-full max-w-md rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-8 shadow-[var(--shadow-card)]">
      <p className="text-xs font-semibold tracking-[0.18em] text-[var(--color-orange)] uppercase">
        Meridian
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[var(--color-dark-slate)]">
        Create account
      </h1>
      <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
        Start modelling supply-chain risk.
      </p>

      <form className="mt-6 space-y-4" onSubmit={onSubmit} aria-busy={isSubmitting}>
        <FormField
          id="register-email"
          label="Email"
          error={errors.email?.message}
        >
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
            required
            className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-flash-white)] px-3 py-2 text-[var(--color-dark-slate)] outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange-subtle)]"
            {...register('email', {
              setValueAs: (value: unknown) =>
                typeof value === 'string' ? value.trim().toLowerCase() : value,
            })}
          />
        </FormField>

        <FormField
          id="register-password"
          label="Password"
          error={errors.password?.message}
        >
          <input
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-flash-white)] px-3 py-2 text-[var(--color-dark-slate)] outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange-subtle)]"
            {...register('password')}
          />
        </FormField>

        {formError ? (
          <p role="alert" className="text-sm text-[var(--color-status-danger)]">
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-[var(--color-orange)] px-4 py-2 font-semibold text-white transition-colors hover:bg-[var(--color-orange-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>
    </section>
  )
}
