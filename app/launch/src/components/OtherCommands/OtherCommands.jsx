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
import { isWindowsReservedName } from '../../micronaut/creators/shellSafety'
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
  const safe = createCommand.isShellSafe()
  // Windows has no folder by a device name such as con, which the CLI would
  // create too, so neither line is given for it there
  const windowsReserved =
    os === OS_WINDOWS && isWindowsReservedName(createCommand.name)
  // A command is null when it can't be given: for a configuration that
  // can't go into a shell, and for cURL until a version gives it a host
  const actions = useMemo(() => {
    if (windowsReserved) return []
    return [
      { link: createCommand.toCli(), title: 'Using the Grails CLI' },
      {
        link: createCommand.toCurl(os),
        title: os === OS_WINDOWS ? 'Using cURL in PowerShell' : 'Using cURL',
      },
    ].filter((action) => action.link)
  }, [createCommand, os, windowsReserved])
  const note = !safe
    ? messages.commands.unsafe
    : windowsReserved
      ? messages.commands.windowsReserved
      : !createCommand.baseUrl && messages.commands.noVersionCurl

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
        {note && <p className="other-commands-note">{note}</p>}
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
