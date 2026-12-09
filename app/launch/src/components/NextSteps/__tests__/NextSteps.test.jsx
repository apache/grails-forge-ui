import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import NextSteps from '../NextSteps'

vi.mock('../../../state/store', () => ({
  useStarterForm: () => ({ name: 'sample-app' }),
}))

afterEach(() => {
  delete window.navigator.clipboard
})

it('shows ZIP unpack instructions without GitHub repository details', () => {
  render(
    <NextSteps
      info={{ show: true, type: 'zip' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )

  expect(screen.getByText('Unzip the archive')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
  expect(screen.getByText('unzip sample-app.zip')).toBeTruthy()
})

it('switches the shell from the keyboard', () => {
  render(
    <NextSteps
      info={{ show: true, type: 'zip' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )
  const windows = screen.getByRole('button', { name: 'Windows' })

  expect(windows.tabIndex).toBe(0)
  fireEvent.keyDown(screen.getByRole('button', { name: 'Unix/Linux/macOS' }), {
    key: 'Enter',
  })
  expect(screen.getByText('./gradlew bootRun')).toBeTruthy()

  fireEvent.keyDown(windows, { key: ' ' })
  expect(screen.getByText('gradlew bootRun')).toBeTruthy()
  expect(screen.queryByText('./gradlew bootRun')).toBeNull()
})

it('does not say Copied! beside the run command for the other OS', () => {
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: vi.fn(() => Promise.resolve()) },
    configurable: true,
  })
  render(
    <NextSteps
      info={{ show: true, type: 'zip' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
  const run = screen.getByText('./gradlew bootRun').closest('.next-steps-row')
  fireEvent.click(run.querySelector('.copy-to-clipboard'))

  expect(run.querySelector('.copied.active')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

  expect(
    screen
      .getByText('gradlew bootRun')
      .closest('.next-steps-row')
      .querySelector('.copied.active')
  ).toBeNull()
})
