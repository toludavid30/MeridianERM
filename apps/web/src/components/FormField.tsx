import { cloneElement, type ReactElement, type ReactNode } from 'react'

export interface FormFieldProps {
  id: string
  label: string
  error?: string
  hint?: string
  /** Optional badge or unit shown beside the label, outside its accessible name. */
  labelAdornment?: ReactNode
  children: ReactElement
}

/**
 * The single field wrapper used by every form. It owns the label/error wiring
 * so each form only supplies the input element.
 */
export function FormField({
  id,
  label,
  error,
  hint,
  labelAdornment,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId]
    .filter((value): value is string => value !== undefined)
    .join(' ')

  const control = cloneElement(children, {
    id,
    'aria-invalid': error ? true : false,
    'aria-describedby': describedBy || undefined,
  })

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-[var(--color-dark-slate)]"
        >
          {label}
        </label>
        {labelAdornment}
      </div>
      {hint ? (
        <p
          id={hintId}
          className="mt-1 text-xs text-[var(--color-dark-slate-light)]"
        >
          {hint}
        </p>
      ) : null}
      {control}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-sm text-[var(--color-status-danger)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  )
}
