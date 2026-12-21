import React from 'react'

import { guessOs, osOpts, OS_NIX } from '../../utility'

const guessedOs = guessOs()

// The OS a command is shown for until the visitor picks one
export const initialOs = () => guessedOs || OS_NIX

// The visitor's OS first. A copy: osOpts is shared, and sorting it in place
// changed the order every other user of it saw.
const orderedOsOpts = [...osOpts].sort(
  (a, b) => (b.value === guessedOs) - (a.value === guessedOs)
)

// The Unix/Linux/macOS and Windows switch of the command dialogs
export default function OsSelect({ value, onChange }) {
  return (
    <div className="os-select-opt-row">
      {orderedOsOpts.map((anOs) => (
        <div key={anOs.value} className="os-select-opt-col">
          <button
            type="button"
            className={
              anOs.value === value
                ? 'plain-button os-select active'
                : 'plain-button os-select'
            }
            aria-pressed={anOs.value === value}
            onClick={() => onChange(anOs.value)}
          >
            {anOs.label}
          </button>
        </div>
      ))}
    </div>
  )
}
