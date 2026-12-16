// OtherCommands.js
import React, { useMemo } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from '@mui/material'
import messages from '../../constants/messages.json'
import { commandProblem } from '../../micronaut/creators/shellSafety'
import { useCreateCommand } from '../../state/store'
import { OS_WINDOWS } from '../../utility'
import CommandRow from '../CommandRow'
import OsSelect from '../OsSelect'

export default function OtherCommands({
  onClose,
  theme,
  os,
  onOsChange,
}) {
  const createCommand = useCreateCommand()
  const problem = commandProblem(createCommand, os, { requireHost: false })
  // A command is null when it can't be given: for a configuration that
  // can't go into a shell, a Windows device name, or cURL until a version
  // gives it a host
  const actions = useMemo(() => {
    if (problem) return []
    return [
      { link: createCommand.toCli(os), title: 'Using the Grails CLI' },
      {
        link: createCommand.toCurl(os),
        title: os === OS_WINDOWS ? 'Using cURL in PowerShell' : 'Using cURL',
      },
    ].filter((action) => action.link)
  }, [createCommand, os, problem])
  const note = problem
    ? messages.commands[problem]
    : !createCommand.baseUrl && messages.commands.noVersionCurl

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={`${theme} next-steps other-configuration`}
      slotProps={{ paper: { className: `${theme}` } }}
    >
      <DialogTitle>Other ways to build this configuration.</DialogTitle>
      <DialogContent>
        <OsSelect value={os} onChange={onOsChange} />
        {note && <p className="command-note">{note}</p>}
        {actions.map((action) => {
          return (
            <div key={action.link} className="next-steps-wrapper">
              <h6 className="heading">{action.title}</h6>
              <CommandRow value={action.link} multiLine />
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
