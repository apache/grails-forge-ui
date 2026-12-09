import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { osOpts } from '../../../utility'
import '../../NextSteps'
import OsSelect, { initialOs } from '../OsSelect'

// A visitor on Windows, whose OS goes first
vi.mock('../../../utility', async (importOriginal) => ({
  ...(await importOriginal()),
  guessOs: () => 'win',
}))

describe('OsSelect', () => {
  it('marks the selected OS as pressed and active, and only that one', () => {
    render(<OsSelect value="*nix" onChange={vi.fn()} />)
    const unix = screen.getByRole('button', { name: 'Unix/Linux/macOS' })
    const windows = screen.getByRole('button', { name: 'Windows' })

    expect(unix.getAttribute('aria-pressed')).toBe('true')
    expect(windows.getAttribute('aria-pressed')).toBe('false')
    expect(unix.classList.contains('active')).toBe(true)
    expect(windows.classList.contains('active')).toBe(false)
    expect(windows.className).not.toMatch(/false/)
  })

  it('reports the OS picked', () => {
    const onChange = vi.fn()
    render(<OsSelect value="*nix" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))

    expect(onChange).toHaveBeenCalledWith('win')
  })

  it("puts the visitor's OS first and starts on it", () => {
    render(<OsSelect value="win" onChange={vi.fn()} />)

    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Windows',
      'Unix/Linux/macOS',
    ])
    expect(initialOs()).toBe('win')
  })

  it('leaves the shared osOpts in its order once the dialogs are loaded', () => {
    expect(osOpts.map((anOs) => anOs.value)).toEqual(['*nix', 'win'])
  })
})
