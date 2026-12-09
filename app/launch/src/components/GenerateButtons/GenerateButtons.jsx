import React, { useState } from 'react'
import {
  Button,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Icon,
} from '@mui/material'

import messages from '../../constants/messages.json'

import { GENERATE_SHORTCUT } from '../../constants/shortcuts'
import useKeyboardShortcuts from '../../hooks/useKeyboardShortcuts'
import { initialOs } from '../OsSelect'
import OtherCommands from '../OtherCommands'
import RunCommand from '../RunCommand'
import { TooltipWrapper } from '../TooltipButton'

const GenerateButtons = ({ disabled, theme, generateProject }) => {
  const [anchorEl, setAnchorEl] = useState(null)

  useKeyboardShortcuts(GENERATE_SHORTCUT.keys, generateProject, disabled)

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget)
  }

  const handleClose = () => {
    setAnchorEl(null)
  }

  // The dialogs live outside the menu: closing the menu unmounts its items,
  // and the menu closes on a Tab pressed anywhere inside it, dialogs included.
  // The OS picked in either is kept here, as they are mounted only while open.
  const [os, setOs] = useState(initialOs)
  const [runCommandOpen, setRunCommandOpen] = useState(false)
  const handleRunCommand = () => {
    handleClose()
    setRunCommandOpen(true)
  }
  const [commandsOpen, setCommandsOpen] = useState(false)
  const handleCommands = () => {
    handleClose()
    setCommandsOpen(true)
  }

  const handleDownload = (e) => {
    handleClose()
    generateProject(e)
  }

  return (
    <>
      <Button
        variant="contained"
        disabled={disabled}
        style={{ width: '100%' }}
        className={theme}
        onClick={handleClick}
        tabIndex={1}
      >
        <Icon className="action-button-icon" style={{ marginRight: 8 }}>
          build
        </Icon>
        Generate project
      </Button>
      <Menu
        id="build_now_dropdown"
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        slotProps={{ paper: { className: theme } }}
      >
        <TooltipWrapper tooltip={messages.tooltips.generate}>
          <MenuItem onClick={handleDownload}>
            <ListItemIcon>
              <Icon>get_app</Icon>
            </ListItemIcon>
            <ListItemText primary="Download Zip" />
          </MenuItem>
        </TooltipWrapper>

        <MenuItem onClick={handleRunCommand}>
          <ListItemIcon>
            <Icon>terminal</Icon>
          </ListItemIcon>
          <ListItemText primary="Run from Terminal" />
        </MenuItem>

        <MenuItem onClick={handleCommands}>
          <ListItemIcon>
            <Icon>code</Icon>
          </ListItemIcon>
          <ListItemText primary="Commands" />
        </MenuItem>
      </Menu>
      {/* Mounted only while open, as NextSteps is: a mounted dialog would
          rebuild its commands on every change to the form */}
      {runCommandOpen && (
        <RunCommand
          open
          onClose={() => setRunCommandOpen(false)}
          theme={theme}
          os={os}
          onOsChange={setOs}
        />
      )}
      {commandsOpen && (
        <OtherCommands
          open
          onClose={() => setCommandsOpen(false)}
          theme={theme}
          os={os}
          onOsChange={setOs}
        />
      )}
    </>
  )
}

export default GenerateButtons
