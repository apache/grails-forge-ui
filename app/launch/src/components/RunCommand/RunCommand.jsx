import React, { useState } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
} from '@mui/material'

import messages from '../../constants/messages.json'
import { useCreateCommand } from '../../state/store'
import { buttonProps, guessOs, osOpts, OS_NIX, OS_WINDOWS } from '../../utility'
import CopyToClipboard from '../CopyToClipboard'

export default function RunCommand({ open, onClose, theme }) {
  const createCommand = useCreateCommand()
  const [os, setOs] = useState(() => guessOs() || OS_NIX)

  const command = createCommand.toRunCommand(os)
  const { name, baseUrl } = createCommand
  const jdk = createCommand.javaVersion?.replace('JDK_', '')

  return (
    <Dialog
      open={Boolean(open)}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={`${theme} next-steps run-command`}
      slotProps={{ paper: { className: `${theme}` } }}
    >
      <DialogTitle>Run it from your terminal</DialogTitle>
      <DialogContent>
        <div className="os-select-opt-row">
          {osOpts.map((anOs) => (
            <div key={anOs.value} className="os-select-opt-col">
              <span
                className={['os-select', anOs.value === os && 'active']
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={anOs.value === os}
                {...buttonProps(() => setOs(anOs.value))}
              >
                {anOs.label}
              </span>
            </div>
          ))}
        </div>

        <div className="next-steps-wrapper">
          {command ? (
            <>
              <Grid container className="next-steps-row multi-line">
                <Grid className="text">
                  <code>{command}</code>
                </Grid>
                <Grid className="icon">
                  <CopyToClipboard value={command} />
                </Grid>
              </Grid>
              <p className="run-command-note">
                {os === OS_WINDOWS && 'Paste it into PowerShell. '}
                It downloads the project into <code>{name}</code> and starts it.
                {/* Not "or newer": the project's Gradle has a highest JDK */}
                {jdk && ` Use JDK ${jdk}, the Java version selected for it.`}
              </p>
            </>
          ) : (
            <p className="run-command-note">
              {baseUrl ? messages.commands.unsafe : messages.commands.noVersion}
            </p>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
