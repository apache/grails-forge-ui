import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import ErrorView from '../ErrorView'

afterEach(() => {
  delete window.navigator.clipboard
})

it('copies the error details from the keyboard', () => {
  const writeText = vi.fn(() => Promise.resolve())
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })
  render(
    <ErrorView
      hasError
      message="Something went wrong"
      severity="error"
      clipboard={{ message: 'Copy the details', text: 'the details' }}
      onClose={vi.fn()}
    />
  )
  const copy = screen.getByRole('button', { name: /Copy the details/ })

  expect(copy.tabIndex).toBe(0)
  fireEvent.keyDown(copy, { key: 'Enter' })
  expect(writeText).toHaveBeenCalledWith('the details')
})
