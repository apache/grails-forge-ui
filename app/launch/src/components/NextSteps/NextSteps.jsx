import React, { useMemo, useState } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
} from '@mui/material'
import messages from '../../constants/messages.json'
import {
  isShellSafeName,
  isWindowsReservedName,
} from '../../micronaut/creators/shellSafety'
import { OS_WINDOWS, OS_NIX } from '../../utility'
import CopyToClipboard from '../CopyToClipboard'
import OsSelect, { initialOs } from '../OsSelect'

// info.name is the name the archive was generated for, not the form's: the
// form stays editable while the download runs. The commands follow the rules
// of Run from Terminal: no command for a name that can't go into a shell or,
// on Windows, a device name; cd ./name on Unix, as a bare name is looked up
// in CDPATH first; and on Windows the folder in double quotes, which cmd and
// PowerShell both take as one argument and which keep PowerShell from reading
// a name like 1kb as a number, and .\gradlew.bat, as PowerShell runs nothing
// from the current folder by a bare name.
const NextSteps = ({ info, theme = 'light', onClose, onStartOver }) => {
  const { name } = info
  const [os, setOs] = useState(initialOs)

  const note = !isShellSafeName(name)
    ? messages.commands.unsafe
    : os === OS_WINDOWS && isWindowsReservedName(name)
      ? messages.commands.windowsReserved
      : null

  const steps = useMemo(
    () =>
      [
        {
          action: 'Unzip the archive',
          cmd: { [OS_NIX]: `unzip ${name}.zip` },
        },
        {
          action: 'cd into the project',
          cmd: { [OS_NIX]: `cd ./${name}`, [OS_WINDOWS]: `cd "${name}"` },
        },
        {
          action: 'Run Application!',
          cmd: {
            [OS_NIX]: './gradlew bootRun',
            [OS_WINDOWS]: '.\\gradlew.bat bootRun',
          },
        },
      ].filter((step) => step.cmd[os]),
    [name, os]
  )

  return (
    <Dialog
      open={info.show}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className={`${theme} next-steps`}
      slotProps={{ paper: { className: `${theme}` } }}
    >
      <DialogTitle>Your Grails app is ready for takeoff.</DialogTitle>
      <DialogContent>
        <OsSelect value={os} onChange={setOs} />

        {note ? (
          <p className="next-steps-note">{note}</p>
        ) : (
          steps.map((step) => (
            <div key={step.action} className="next-steps-wrapper">
              <h5 className="heading">{step.action}</h5>
              <Grid container className="next-steps-row">
                <Grid className="text">{step.cmd[os]}</Grid>
                <Grid className="icon">
                  <CopyToClipboard value={step.cmd[os]} />
                </Grid>
              </Grid>
            </div>
          ))
        )}

        <p className="info">
          Once you{"'"}ve gotten your new project started, you can continue your
          journey by reviewing our{' '}
          <a href="https://grails.apache.org/documentation.html">documentation</a> and{' '}
          <a href="https://guides.grails.org/index.html">Grails Guides</a>
        </p>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          Close
        </Button>
        <Button onClick={onStartOver}>
          Start Over
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default NextSteps
