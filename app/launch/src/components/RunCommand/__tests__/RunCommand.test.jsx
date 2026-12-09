import React, { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import messages from '../../../constants/messages.json'
import { CreateCommand } from '../../../micronaut/CreateCommand'
import RunCommand from '../RunCommand'

const createCommand = new CreateCommand(
  {
    type: 'WEB',
    javaVersion: 'JDK_25',
    name: 'demo',
    package: 'com.example',
    features: {},
  },
  'https://latest.grails.org'
)

let current = createCommand

vi.mock('../../../state/store', () => ({
  useCreateCommand: () => current,
}))

// The dialog with the OS kept by its owner, as GenerateButtons does
const RunCommandWithOs = (props) => {
  const [os, setOs] = useState('*nix')
  return <RunCommand os={os} onOsChange={setOs} {...props} />
}

afterEach(() => {
  current = createCommand
  delete window.navigator.clipboard
})

describe('RunCommand', () => {
  it('renders nothing while closed', () => {
    render(<RunCommandWithOs open={false} onClose={vi.fn()} />)

    expect(screen.queryByText('Run it from your terminal')).toBeNull()
  })

  it('shows the one-line command with a button that copies it', () => {
    render(<RunCommandWithOs open onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))

    expect(screen.getByText(createCommand.toRunCommand('*nix'))).toBeTruthy()
    expect(document.querySelector('.copy-to-clipboard')).toBeTruthy()
    expect(
      screen.getByText(/Use JDK 25, the Java version selected for it\./)
    ).toBeTruthy()
    expect(screen.queryByText(/or newer/)).toBeNull()
    expect(
      screen.getByText(/it stops if that folder is already there\./)
    ).toBeTruthy()
    expect(
      screen.getByText(/Run it outside any other Gradle build\./)
    ).toBeTruthy()
  })

  it('switches to the PowerShell command for Windows', () => {
    render(<RunCommandWithOs open onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

    expect(screen.getByText(createCommand.toRunCommand('win'))).toBeTruthy()
    expect(screen.getByText(/Paste it into PowerShell/)).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Windows' })
        .getAttribute('aria-pressed')
    ).toBe('true')
  })

  it('offers nothing to copy for a name a shared link could not have come from Forge with', () => {
    current = new CreateCommand(
      { ...createCommand, package: 'com.example', name: "demo';touch pwned;'" },
      'https://latest.grails.org'
    )
    render(<RunCommandWithOs open onClose={vi.fn()} />)

    expect(document.querySelector('.copy-to-clipboard')).toBeNull()
    expect(screen.queryByText(/touch pwned/)).toBeNull()
    expect(
      screen.getByText(/can't go safely into a shell command/)
    ).toBeTruthy()
  })

  it('says why there is no command when a feature is what is unsafe, not only the name', () => {
    current = new CreateCommand(
      { ...createCommand, features: { "x';touch pwned;'": {} } },
      'https://latest.grails.org'
    )
    render(<RunCommandWithOs open onClose={vi.fn()} />)

    expect(document.querySelector('.copy-to-clipboard')).toBeNull()
    expect(screen.getByText(/name, package, option or feature/)).toBeTruthy()
    expect(screen.queryByText(/Use a name/)).toBeNull()
  })

  it('switches the shell and copies with native buttons, which the keyboard reaches', () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    render(<RunCommandWithOs open onClose={vi.fn()} />)
    const controls = [
      screen.getByRole('button', { name: 'Windows' }),
      screen.getByRole('button', { name: 'Unix/Linux/macOS' }),
      screen.getByRole('button', { name: 'Copy to clipboard' }),
    ]

    controls.forEach((control) => {
      expect(control.tagName).toBe('BUTTON')
      expect(control.type).toBe('button')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))
    fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }))

    expect(writeText).toHaveBeenCalledWith(createCommand.toRunCommand('win'))
  })

  it('asks for a version, not a valid name, until one gives it a Forge to download from', () => {
    current = new CreateCommand({ ...createCommand })
    render(<RunCommandWithOs open onClose={vi.fn()} />)

    expect(document.querySelector('.copy-to-clipboard')).toBeNull()
    expect(screen.queryByText(/create\/web/)).toBeNull()
    expect(screen.getByText(messages.commands.noVersion)).toBeTruthy()
    expect(screen.queryByText(messages.commands.unsafe)).toBeNull()
  })

  it('does not say Copied! beside a command for the other OS', async () => {
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: vi.fn(() => Promise.resolve()) },
      configurable: true,
    })
    render(<RunCommandWithOs open onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
    fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }))

    await waitFor(() =>
      expect(document.querySelector('.copied.active')).toBeTruthy()
    )

    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

    expect(document.querySelector('.copied.active')).toBeNull()
  })

  it('says Windows keeps the name for a device, and still gives the Unix command', () => {
    current = new CreateCommand(
      { ...createCommand, name: 'con' },
      'https://latest.grails.org'
    )
    render(<RunCommandWithOs open onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

    expect(document.querySelector('.copy-to-clipboard')).toBeNull()
    expect(screen.getByText(messages.commands.windowsReserved)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))

    expect(screen.getByText(current.toRunCommand('*nix'))).toBeTruthy()
  })

  it('opens on a malformed Java version, even with no host', () => {
    current = new CreateCommand({ ...createCommand, javaVersion: 25 })
    render(<RunCommandWithOs open onClose={vi.fn()} />)

    expect(screen.getByText(messages.commands.noVersion)).toBeTruthy()
  })

  it('closes from its Close button', () => {
    const onClose = vi.fn()
    render(<RunCommandWithOs open onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
