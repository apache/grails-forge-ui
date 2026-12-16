import React from 'react'
import { Dialog } from '@mui/material'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import CopyToClipboard from '../CopyToClipboard'

const useClipboard = (writeText) =>
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })

const message = () => document.querySelector('.copied')
const copy = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }))

afterEach(() => {
  delete window.navigator.clipboard
  delete document.execCommand
  vi.useRealTimers()
})

describe('CopyToClipboard', () => {
  it('says Copied! once the clipboard has taken the value', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    useClipboard(writeText)
    render(<CopyToClipboard value="demo" />)
    copy()

    await waitFor(() => expect(message().classList).toContain('active'))
    expect(writeText).toHaveBeenCalledWith('demo')
    expect(message().textContent).toBe('Copied!')
    expect(message().classList).not.toContain('failed')
  })

  it('says the copy failed when the browser denies the clipboard', async () => {
    useClipboard(vi.fn(() => Promise.reject(new Error('NotAllowedError'))))
    render(<CopyToClipboard value="demo" />)
    copy()

    await waitFor(() => expect(message().classList).toContain('failed'))
    expect(message().classList).toContain('active')
    expect(message().textContent).toBe('Copy failed')
  })

  it('says the copy failed when the fallback copies nothing', async () => {
    document.execCommand = vi.fn(() => false)
    render(<CopyToClipboard value="demo" />)
    copy()

    await waitFor(() => expect(message().classList).toContain('failed'))
    expect(document.execCommand).toHaveBeenCalledWith('Copy')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('says Copied! when the fallback copies', async () => {
    document.execCommand = vi.fn(() => true)
    render(<CopyToClipboard value="demo" />)
    copy()

    await waitFor(() => expect(message().classList).toContain('active'))
    expect(message().textContent).toBe('Copied!')
  })

  it('keeps focus on the fallback textarea inside a MUI dialog and restores it to the button', async () => {
    let activeDuringCopy = null
    document.execCommand = vi.fn(() => {
      activeDuringCopy = document.activeElement
      return true
    })
    render(
      <Dialog open>
        <CopyToClipboard value="demo" />
      </Dialog>
    )
    const button = screen.getByRole('button', { name: 'Copy to clipboard' })
    button.focus()
    fireEvent.click(button)

    await waitFor(() => expect(message().classList).toContain('active'))
    expect(activeDuringCopy?.tagName).toBe('TEXTAREA')
    expect(document.activeElement).toBe(button)
  })

  it('keeps a second copy’s message its full time, whatever the first copy’s timer does', async () => {
    vi.useFakeTimers()
    useClipboard(vi.fn(() => Promise.resolve()))
    const { rerender } = render(<CopyToClipboard value="unix command" />)
    copy()
    await act(async () => {})

    await act(async () => vi.advanceTimersByTime(2000))
    rerender(<CopyToClipboard value="windows command" />)
    copy()
    await act(async () => {})
    await act(async () => vi.advanceTimersByTime(1500))

    // 3.5s after the first copy, 1.5s after the second
    expect(message().classList).toContain('active')

    await act(async () => vi.advanceTimersByTime(1600))

    expect(message().classList).not.toContain('active')
  })

  it('announces the copy result in a live region without polluting the button name', async () => {
    useClipboard(vi.fn(() => Promise.resolve()))
    render(<CopyToClipboard value="demo">Copy the details</CopyToClipboard>)

    const button = screen.getByRole('button', { name: 'Copy the details' })
    expect(screen.getByRole('status').textContent).toBe('')

    fireEvent.click(button)

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Copied!')
    )
    expect(button.textContent).toBe('Copy the details')
  })
})
