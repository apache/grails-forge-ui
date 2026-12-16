import React, { useEffect, useRef, useState } from 'react'
import AssignmentIcon from '@mui/icons-material/Assignment'
import AssignmentLateIcon from '@mui/icons-material/AssignmentLate'
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn'

import { copyToClipboard } from '../../utility'

const SHOWN_FOR = 3000

const CopyToClipboard = ({
  value,
  copiedMessage = 'Copied!',
  failedMessage = 'Copy failed',
  className,
  children,
}) => {
  // What the last copy did, and for which value: the message shows only once
  // the clipboard has answered, and only while that value is still the one on
  // screen, not beside another the button has been given since, such as the
  // command for the other OS
  const [result, setResult] = useState(null)
  const timer = useRef(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])

  const onClick = () => {
    copyToClipboard(value)
      .then(
        () => true,
        () => false
      )
      .then((copied) => {
        if (!mounted.current) return
        // One message at a time: an earlier copy's timer must not clear this one
        clearTimeout(timer.current)
        setResult({ value, copied })
        timer.current = setTimeout(() => setResult(null), SHOWN_FOR)
      })
  }

  const shown = result && result.value === value ? result : null
  const copyClass = ['copied']
  if (shown) {
    copyClass.push('active')
    if (!shown.copied) copyClass.push('failed')
  }
  const Icon = !shown
    ? AssignmentIcon
    : shown.copied
      ? AssignmentTurnedInIcon
      : AssignmentLateIcon

  const statusText = shown
    ? shown.copied
      ? copiedMessage
      : failedMessage
    : ''

  return (
    <span className="copy-to-clipboard-wrapper">
      <span role="status" className={copyClass.join(' ')}>
        {statusText}
      </span>
      <button
        type="button"
        className={`plain-button copy-to-clipboard${className ? ` ${className}` : ''}`}
        aria-label={children ? undefined : 'Copy to clipboard'}
        onClick={onClick}
      >
        {children}
        <Icon aria-hidden="true" />
      </button>
    </span>
  )
}

export default CopyToClipboard
