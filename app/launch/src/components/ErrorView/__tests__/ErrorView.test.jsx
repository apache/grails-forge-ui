import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import ErrorView from '../ErrorView'

afterEach(() => {
  delete window.navigator.clipboard
})

it('copies the error details with a native button, which the keyboard reaches', () => {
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

  expect(copy.tagName).toBe('BUTTON')
  expect(copy.type).toBe('button')
  fireEvent.click(copy)
  expect(writeText).toHaveBeenCalledWith('the details')
})
