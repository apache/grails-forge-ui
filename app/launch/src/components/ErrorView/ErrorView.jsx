// ErrorView.js
import React, { useState } from 'react'
import AssignmentIcon from '@mui/icons-material/Assignment'
import AssignmentLateIcon from '@mui/icons-material/AssignmentLate'
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn'
import { Alert, Avatar, Snackbar } from '@mui/material'

import logo from '../../images/grails-white-icon.png'
import { copyToClipboard } from '../../utility'
import './error-view.css'

const ErrorView = ({
  hasError,
  message,
  severity,
  link,
  clipboard,
  onClose,
}) => {
  const [closing, setClosing] = useState(false)
  const open = Boolean(message && hasError && !closing)
  // null until a copy has answered, then whether it put the text there
  const [copied, setCopied] = useState(null)
  const copy = () => {
    copyToClipboard(clipboard.text).then(
      () => setCopied(true),
      () => setCopied(false)
    )
  }
  const ClipBoardIcon =
    copied === true
      ? AssignmentTurnedInIcon
      : copied === false
        ? AssignmentLateIcon
        : AssignmentIcon

  const handleClose = () => {
    setClosing(true)
    setTimeout(() => {
      onClose()
      setClosing(false)
    }, 200)
  }

  return (
    <Snackbar
      className="error-view"
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      open={open}
      autoHideDuration={6000}
      onClose={handleClose}
    >
      <Alert
        icon={<Avatar src={logo}>N</Avatar>}
        onClose={handleClose}
        severity={severity}
        variant="filled"
      >
        {message}{' '}
        {link && (
          <a
            className="error-link"
            href={link}
            rel="noopener noreferrer"
            target="_blank"
          >
            {link}
          </a>
        )}
        {clipboard && (
          <button
            type="button"
            className="plain-button pt-2 clipboard"
            onClick={() => copy()}
          >
            {copied === false ? 'Copy failed' : clipboard.message}
            <ClipBoardIcon />
          </button>
        )}
      </Alert>
    </Snackbar>
  )
}

export default ErrorView
