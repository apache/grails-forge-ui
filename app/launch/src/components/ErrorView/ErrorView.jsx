// ErrorView.js
import React, { useState } from 'react'
import { Alert, Avatar, Snackbar } from '@mui/material'

import logo from '../../images/grails-white-icon.png'
import CopyToClipboard from '../CopyToClipboard'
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
          <CopyToClipboard value={clipboard.text} className="pt-2 clipboard">
            {clipboard.message}
          </CopyToClipboard>
        )}
      </Alert>
    </Snackbar>
  )
}

export default ErrorView
