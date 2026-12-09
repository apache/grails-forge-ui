import React, { useState } from 'react'
import AssignmentIcon from '@mui/icons-material/Assignment'
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn'

import { copyToClipboard } from '../../utility'

const CopyToClipboard = ({ value, copiedMessage = 'Copied!', children }) => {
  // The value copied last: "Copied!" shows only while it is the one on
  // screen, not beside another value the button has been given since, such
  // as the command for the other OS
  const [copiedValue, setCopiedValue] = useState(null)
  const copied = copiedValue !== null && copiedValue === value
  const onClick = () => {
    setCopiedValue(value)
    copyToClipboard(value)
    setTimeout(() => {
      setCopiedValue(null)
    }, 3000)
  }
  const copyClass = ['copied']
  if (copied) {
    copyClass.push('active')
  }

  const Icon = copied ? AssignmentTurnedInIcon : AssignmentIcon
  return (
    <button
      type="button"
      className="plain-button copy-to-clipboard"
      aria-label={children ? undefined : 'Copy to clipboard'}
      onClick={onClick}
    >
      <span className={copyClass.join(' ')}>{copiedMessage}</span>
      {children}
      <Icon />
    </button>
  )
}

export default CopyToClipboard
