import React from 'react'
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

export default function RunCommand({ onClose, theme, os, onOsChange }) {
  const createCommand = useCreateCommand()

  const problem = commandProblem(createCommand, os)
  const command = problem ? null : createCommand.toRunCommand(os)
  const { name, javaVersion } = createCommand
  const jdk =
    typeof javaVersion === 'string' ? javaVersion.replace('JDK_', '') : null

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={`${theme} next-steps run-command`}
      slotProps={{ paper: { className: `${theme}` } }}
    >
      <DialogTitle>Run it from your terminal</DialogTitle>
      <DialogContent>
        <OsSelect value={os} onChange={onOsChange} />

        <div className="next-steps-wrapper">
          {command ? (
            <>
              <CommandRow value={command} multiLine>
                <code>{command}</code>
              </CommandRow>
              <p className="command-note">
                {os === OS_WINDOWS && 'Paste it into PowerShell. '}
                It downloads the project into a new folder, <code>{name}</code>,
                and starts it; it stops if that folder is already there.
                {/* A generated project has no settings.gradle, so inside
                    another build Gradle would take that build's */}
                {' Run it outside any other Gradle build.'}
                {/* Not "or newer": the project's Gradle has a highest JDK */}
                {jdk && ` Use JDK ${jdk}, the Java version selected for it.`}
              </p>
            </>
          ) : (
            <p className="command-note">{messages.commands[problem]}</p>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
