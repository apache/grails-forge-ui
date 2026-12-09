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
import { OS_WINDOWS } from '../../utility'
import CopyToClipboard from '../CopyToClipboard'
import OsSelect, { initialOs } from '../OsSelect'

export default function RunCommand({ open, onClose, theme }) {
  const createCommand = useCreateCommand()
  const [os, setOs] = useState(initialOs)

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
        <OsSelect value={os} onChange={setOs} />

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
