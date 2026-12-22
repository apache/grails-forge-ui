import React from 'react'
import { MenuItem, Select } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { KEY_CODE_SHIFT, KEY_CODE_U } from '../../constants/keyCodes'
import useKeyboardShortcuts from '../useKeyboardShortcuts'

function Shortcut({ onFire, children = null }) {
  useKeyboardShortcuts([KEY_CODE_SHIFT, KEY_CODE_U], onFire)
  return children
}

const down = (target) => {
  fireEvent.keyDown(target, { keyCode: KEY_CODE_SHIFT })
  fireEvent.keyDown(target, { keyCode: KEY_CODE_U })
}
const up = (target) => {
  fireEvent.keyUp(target, { keyCode: KEY_CODE_U })
  fireEvent.keyUp(target, { keyCode: KEY_CODE_SHIFT })
}

describe('useKeyboardShortcuts', () => {
  it('fires on the page', () => {
    let fired = 0
    render(<Shortcut onFire={() => fired++} />)

    down(document.body)
    up(document.body)

    expect(fired).toBe(1)
  })

  it('waits while a dialog has focus', () => {
    let fired = 0
    render(
      <Shortcut onFire={() => fired++}>
        <div role="dialog">
          <button>Inside</button>
        </div>
      </Shortcut>
    )
    const inside = screen.getByRole('button', { name: 'Inside' })

    down(inside)
    up(inside)

    expect(fired).toBe(0)
  })

  it('waits while a select list has focus', () => {
    let fired = 0
    // The list opens in a portal of its own, outside any dialog
    render(
      <Shortcut onFire={() => fired++}>
        <Select open value="a" onChange={() => {}}>
          <MenuItem value="a">A</MenuItem>
        </Select>
      </Shortcut>
    )
    const option = screen.getByRole('option', { name: 'A' })
    expect(option.closest('[role="dialog"]')).toBeNull()

    down(option)
    up(option)

    expect(fired).toBe(0)
  })

  it('works again after a shortcut whose keys are released in a dialog', () => {
    let fired = 0
    render(
      <Shortcut onFire={() => fired++}>
        <div role="dialog">
          <button>Inside</button>
        </div>
      </Shortcut>
    )

    // The shortcut opens a dialog, which takes focus before the keys go up
    down(document.body)
    up(screen.getByRole('button', { name: 'Inside' }))
    down(document.body)
    up(document.body)

    expect(fired).toBe(2)
  })
})
