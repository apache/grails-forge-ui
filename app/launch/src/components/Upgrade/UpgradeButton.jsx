import React from 'react'

import { Icon } from '@mui/material'

import messages from '../../constants/messages.json'
import { UPGRADE_SHORTCUT } from '../../constants/shortcuts'
import useKeyboardShortcuts from '../../hooks/useKeyboardShortcuts'
import { useAppStore } from '../../state/store'
import TooltipButton from '../TooltipButton'

/**
 * Whether there is something to compare yet: at least two versions loaded,
 * and the main form's choices, which the upgrade view starts from. Those
 * must be the selected version's: while another version's options load, or
 * after they fail to, the store still holds the previous version's.
 */
const useUpgradeReady = () =>
  useAppStore(
    (s) =>
      s.availableVersions.length > 1 &&
      !s.optionsLoading &&
      Boolean(s.options?.type) &&
      s.optionsBaseUrl === s.selectedVersion?.api
  )

export default function UpgradeButton({ theme = 'light', disabled, onOpen }) {
  const ready = useUpgradeReady()
  useKeyboardShortcuts(UPGRADE_SHORTCUT.keys, onOpen, disabled || !ready)

  return (
    <TooltipButton
      tooltip={messages.tooltips.upgrade}
      disabled={disabled || !ready}
      className={theme}
      style={{ marginRight: '5px', width: '100%' }}
      onClick={onOpen}
      tabIndex={1}
    >
      <Icon className="action-button-icon" style={{ marginRight: 8 }}>
        upgrade
      </Icon>
      Upgrade
    </TooltipButton>
  )
}
