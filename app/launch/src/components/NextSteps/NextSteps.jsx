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
import { nameProblem } from '../../micronaut/creators/shellSafety'
import ToNextSteps from '../../micronaut/creators/ToNextSteps'
import CopyToClipboard from '../CopyToClipboard'
import OsSelect, { initialOs } from '../OsSelect'

// info.name is the name the archive was generated for, not the form's: the
// form stays editable while the download runs.
const NextSteps = ({ info, theme = 'light', onClose, onStartOver }) => {
  const { name } = info
  const [os, setOs] = useState(initialOs)

  const problem = nameProblem(name, os)
  const note = problem ? messages.commands[problem] : null
  const steps = useMemo(
    () => (problem ? [] : ToNextSteps.make(name, os) || []),
    [name, os, problem]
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
                <Grid className="text">{step.command}</Grid>
                <Grid className="icon">
                  <CopyToClipboard value={step.command} />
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
