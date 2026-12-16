import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import messages from '../../../constants/messages.json'
import NextSteps from '../NextSteps'

afterEach(() => {
  delete window.navigator.clipboard
})

it('shows ZIP unpack instructions without GitHub repository details', () => {
  render(
    <NextSteps
      info={{ show: true, type: 'zip', name: 'sample-app' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )

  expect(screen.getByText('Unzip the archive')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
  expect(screen.getByText('unzip sample-app.zip')).toBeTruthy()
})

it('switches the shell with native buttons, which the keyboard reaches', () => {
  render(
    <NextSteps
      info={{ show: true, type: 'zip', name: 'sample-app' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )
  const windows = screen.getByRole('button', { name: 'Windows' })

  expect(windows.tagName).toBe('BUTTON')
  expect(windows.type).toBe('button')
  fireEvent.click(windows)
  expect(screen.getByText('.\\gradlew.bat bootRun')).toBeTruthy()
  expect(screen.queryByText('./gradlew bootRun')).toBeNull()
})

it('does not say Copied! beside the run command for the other OS', async () => {
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: vi.fn(() => Promise.resolve()) },
    configurable: true,
  })
  render(
    <NextSteps
      info={{ show: true, type: 'zip', name: 'sample-app' }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
  const run = screen.getByText('./gradlew bootRun').closest('.next-steps-row')
  fireEvent.click(run.querySelector('.copy-to-clipboard'))

  await waitFor(() => expect(run.querySelector('.copied.active')).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

  expect(
    screen
      .getByText('.\\gradlew.bat bootRun')
      .closest('.next-steps-row')
      .querySelector('.copied.active')
  ).toBeNull()
})

const showNextSteps = (name) =>
  render(
    <NextSteps
      info={{ show: true, type: 'zip', name }}
      onClose={vi.fn()}
      onStartOver={vi.fn()}
    />
  )

it('gives the commands for the name the archive was generated for', () => {
  showNextSteps('downloaded-app')
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))

  expect(screen.getByText('unzip downloaded-app.zip')).toBeTruthy()
  expect(screen.getByText('cd ./downloaded-app')).toBeTruthy()
})

it('enters the project by its path on Unix, so CDPATH cannot send cd elsewhere', () => {
  showNextSteps('demo')
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))

  expect(screen.getByText('cd ./demo')).toBeTruthy()
  expect(screen.getByText('./gradlew bootRun')).toBeTruthy()
})

it('shows PowerShell unzip, quoted cd and gradlew.bat steps on Windows', () => {
  showNextSteps('1kb')
  fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

  expect(screen.getByText('Unzip the archive')).toBeTruthy()
  expect(screen.getByText("Expand-Archive '1kb.zip' .")).toBeTruthy()
  expect(screen.getByText("cd '1kb'")).toBeTruthy()
  expect(screen.getByText('.\\gradlew.bat bootRun')).toBeTruthy()
})

it('gives no commands for a name that cannot go into a shell', () => {
  showNextSteps("demo';touch pwned;'")

  expect(document.querySelector('.copy-to-clipboard')).toBeNull()
  expect(screen.queryByText(/touch pwned/)).toBeNull()
  expect(screen.getByText(messages.commands.unsafe)).toBeTruthy()
})

it('gives no Windows commands for a name Windows keeps for a device', () => {
  showNextSteps('con')
  fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

  expect(document.querySelector('.copy-to-clipboard')).toBeNull()
  expect(screen.getByText(messages.commands.windowsReserved)).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))

  expect(screen.getByText('cd ./con')).toBeTruthy()
})
