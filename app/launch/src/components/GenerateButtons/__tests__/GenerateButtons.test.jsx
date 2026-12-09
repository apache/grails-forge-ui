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
    await waitFor(() =>
      expect(
        screen.queryByRole('menuitem', { name: /Download Zip/ })
      ).toBeNull()
    )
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

    await waitFor(() =>
      expect(
        screen.queryByRole('menuitem', { name: /Download Zip/ })
      ).toBeNull()
    )
    expect(
      screen.getByText('Other ways to build this configuration.')
    ).toBeTruthy()
  })
})
