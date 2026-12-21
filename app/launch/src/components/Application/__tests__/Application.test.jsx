import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import messages from '../../../constants/messages.json'
import ApplicationState from '../../../state/ApplicationState'
import { useAppStore } from '../../../state/store'

import { App } from '../App'

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState())
})

it(`Application Launches`, () => {
  const { container } = render(
    <ApplicationState initialData={{}}>
      <App />
    </ApplicationState>
  )

  expect(container.querySelector('.mn-starter-form-main')).not.toBeNull()
  expect(container.querySelector('.button-row')).not.toBeNull()
})

it('gives the next steps for the name the download was made with', async () => {
  let finish
  const create = vi.fn(
    () => new Promise((resolve) => (finish = () => resolve(new Blob(['zip']))))
  )
  window.URL.createObjectURL = vi.fn(() => 'blob:demo')
  window.URL.revokeObjectURL = vi.fn()
  render(
    <ApplicationState initialData={{}}>
      <App />
    </ApplicationState>
  )
  act(() => {
    useAppStore.setState({
      selectedVersion: { api: 'https://forge.example', version: '7.0.0' },
      sdkFactory: () => ({ create }),
    })
    useAppStore.getState().setName('first')
  })

  fireEvent.click(screen.getByRole('button', { name: /Generate project/ }))
  fireEvent.click(
    screen.getByRole('menuitem', { name: messages.tooltips.generate })
  )
  await waitFor(() => expect(create).toHaveBeenCalled())

  // The name field stays editable while the download runs
  act(() => useAppStore.getState().setName('renamed'))
  await act(async () => finish())

  expect(
    await screen.findByText('Your Grails app is ready for takeoff.')
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Unix/Linux/macOS' }))
  expect(screen.getByText('unzip first.zip')).toBeTruthy()
  expect(screen.queryByText(/renamed/)).toBeNull()
})
