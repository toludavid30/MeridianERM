import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FormField } from './FormField'

afterEach(() => cleanup())

describe('FormField', () => {
  it('links the error to the input and announces it', () => {
    render(
      <FormField
        id="email"
        label="Email"
        hint="We never share it."
        error="Enter a valid email address."
      >
        <input type="email" />
      </FormField>,
    )

    const input = screen.getByLabelText('Email')
    const error = screen.getByRole('alert')

    expect(error).toHaveTextContent('Enter a valid email address.')
    expect(input).toHaveAttribute('aria-invalid', 'true')

    const describedBy = input.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ')).toEqual(['email-hint', 'email-error'])
    expect(describedBy.split(' ')).toContain(error.id)
    expect(screen.getByText('We never share it.')).toHaveAttribute(
      'id',
      'email-hint',
    )
  })

  it('marks the input valid and omits the alert when there is no error', () => {
    render(
      <FormField id="password" label="Password">
        <input type="password" />
      </FormField>,
    )

    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'aria-invalid',
      'false',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
