import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CreateCommand } from '../../../micronaut/CreateCommand'
import GenerateButtons from '../GenerateButtons'

const createCommand = new CreateCommand(
  {
    type: 'WEB',
    javaVersion: 'JDK_21',
    name: 'demo',
    package: 'com.example',
    features: {},
  },
  'https://latest.grails.org'
)

const { useCreateCommand } = vi.hoisted(() => ({ useCreateCommand: vi.fn() }))

vi.mock('../../../state/store', () => ({
  useCreateCommand,
}))

beforeEach(() => {
  useCreateCommand.mockReset()
  useCreateCommand.mockImplementation(() => createCommand)
})

// The menu unmounts once closed. hidden: true, because an open dialog has
// the menu aria-hidden, which a default query would read as gone.
const menuClosed = () =>
  waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).toBeNull())

describe('GenerateButtons', () => {
  it('builds no command while neither dialog is open', () => {
    render(<GenerateButtons generateProject={vi.fn()} theme="light" />)
    fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))

    expect(useCreateCommand).not.toHaveBeenCalled()
  })

  it('opens the one-line run command from the Generate project menu and closes the menu', async () => {
    render(<GenerateButtons generateProject={vi.fn()} theme="light" />)

    fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Run from Terminal/ }))

    expect(screen.getByText('Run it from your terminal')).toBeTruthy()
    await menuClosed()
  })

  it('opens Commands from the Generate project menu and closes the menu', async () => {
    render(<GenerateButtons generateProject={vi.fn()} theme="light" />)

    fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Commands/ }))

    expect(
      screen.getByText('Other ways to build this configuration.')
    ).toBeTruthy()
    await menuClosed()
  })

  it('keeps the Commands dialog open when Tab moves between its buttons', async () => {
    render(<GenerateButtons generateProject={vi.fn()} theme="light" />)

    fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Commands/ }))
    fireEvent.keyDown(
      screen.getAllByRole('button', { name: 'Copy to clipboard' })[0],
      {
        key: 'Tab',
      }
    )

    await menuClosed()
    expect(
      screen.getByText('Other ways to build this configuration.')
    ).toBeTruthy()
  })

  it('keeps the OS picked in one dialog for the next, and after closing it', async () => {
    render(<GenerateButtons generateProject={vi.fn()} theme="light" />)
    const open = (item) => {
      fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))
      fireEvent.click(screen.getByRole('menuitem', { name: item }))
    }

    // jsdom's user agent gives no OS, so the dialogs start on Unix
    open(/Run from Terminal/)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    open(/Run from Terminal/)

    expect(screen.getByText(createCommand.toRunCommand('win'))).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    open(/Commands/)

    expect(screen.getByText(createCommand.toCurl('win'))).toBeTruthy()
  })
})
