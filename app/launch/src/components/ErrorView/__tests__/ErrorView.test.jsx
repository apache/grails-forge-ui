import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import ErrorView from '../ErrorView'

afterEach(() => {
  delete window.navigator.clipboard
})

it('copies the error details with a native button, which the keyboard reaches', async () => {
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
  const copy = screen.getByRole('button', { name: 'Copy the details' })

  expect(copy.tagName).toBe('BUTTON')
  expect(copy.type).toBe('button')
  fireEvent.click(copy)
  expect(writeText).toHaveBeenCalledWith('the details')
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Copied!')
  )
})

it('says the copy failed when the browser denies the clipboard and resets for a later error', async () => {
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: vi.fn(() => Promise.reject(new Error('denied'))) },
    configurable: true,
  })
  const { rerender } = render(
    <ErrorView
      hasError
      message="Something went wrong"
      severity="error"
      clipboard={{ message: 'Copy the details', text: 'first details' }}
      onClose={vi.fn()}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: 'Copy the details' }))

  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Copy failed')
  )

  rerender(
    <ErrorView
      hasError
      message="Another error"
      severity="error"
      clipboard={{ message: 'Copy new details', text: 'second details' }}
      onClose={vi.fn()}
    />
  )

  expect(
    screen.getByRole('button', { name: 'Copy new details' })
  ).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('')
})
