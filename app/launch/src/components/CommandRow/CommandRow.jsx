import React from 'react'
import { Grid } from '@mui/material'

import CopyToClipboard from '../CopyToClipboard'

export default function CommandRow({ value, multiLine = false, children }) {
  return (
    <Grid
      container
      className={multiLine ? 'next-steps-row multi-line' : 'next-steps-row'}
    >
      <Grid className="text">{children ?? value}</Grid>
      <Grid className="icon">
        <CopyToClipboard value={value} />
      </Grid>
    </Grid>
  )
}
