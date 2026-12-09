// OtherCommands.js
import React, { useMemo } from 'react'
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
import OsSelect from '../OsSelect'

export default function OtherCommands({
  open,
  onClose,
  theme,
  os,
  onOsChange,
}) {
  const createCommand = useCreateCommand()
  // A command is null when it can't be given: for a configuration that
  // can't go into a shell, and for cURL until a version gives it a host
  const actions = useMemo(() => {
    return [
      { link: createCommand.toCli(), title: 'Using the Grails CLI' },
      {
        link: createCommand.toCurl(os),
        title: os === OS_WINDOWS ? 'Using cURL in PowerShell' : 'Using cURL',
      },
    ].filter((action) => action.link)
  }, [createCommand, os])

  return (
    <Dialog
      open={Boolean(open)}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={`${theme} next-steps other-configuration`}
      slotProps={{ paper: { className: `${theme}` } }}
    >
      <DialogTitle>Other ways to build this configuration.</DialogTitle>
      <DialogContent>
        <OsSelect value={os} onChange={onOsChange} />
        {!createCommand.isShellSafe() ? (
          <p className="other-commands-note">{messages.commands.unsafe}</p>
        ) : (
          !createCommand.baseUrl && (
            <p className="other-commands-note">
              {messages.commands.noVersionCurl}
            </p>
          )
        )}
        {actions.map((action) => {
          return (
            <div key={action.link} className="next-steps-wrapper">
              <h6 className="heading">{action.title}</h6>
              <Grid container className="next-steps-row multi-line">
                <Grid className="text">{action.link}</Grid>
                <Grid className="icon">
                  <CopyToClipboard value={action.link} />
                </Grid>
              </Grid>
            </div>
          )
        })}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
