// OtherCommands.js
import React, { useMemo, useState, cloneElement } from 'react'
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
import CopyToClipboard from '../CopyToClipboard'

export default function OtherCommands({ theme, trigger }) {
  const createCommand = useCreateCommand()
  const [open, setOpen] = useState(false)
  // Each command is null for a configuration that can't go into a shell
  const actions = useMemo(() => {
    return [
      { link: createCommand.toCli(), title: 'Using the Grails CLI' },
      { link: createCommand.toCurl(), title: 'Using cURL' },
    ].filter((action) => action.link)
  }, [createCommand])

  const handleOpen = () => setOpen(true)
  const handleClose = () => setOpen(false)

  const triggerElement = trigger
    ? cloneElement(trigger, { onClick: handleOpen })
    : null

  return (
    <>
      {triggerElement}
      <Dialog
        open={open}
        onClose={handleClose}
        maxWidth="md"
        fullWidth
        className={`${theme} next-steps other-configuration`}
        slotProps={{ paper: { className: `${theme}` } }}
      >
        <DialogTitle>Other ways to build this configuration.</DialogTitle>
        <DialogContent>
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
          <Button onClick={handleClose}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
