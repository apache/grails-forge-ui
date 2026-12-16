import React, { useEffect, useMemo, useState } from 'react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Icon,
  IconButton,
  LinearProgress,
} from '@mui/material'
import { SimpleTreeView } from '@mui/x-tree-view/SimpleTreeView'
import { TreeItem } from '@mui/x-tree-view/TreeItem'
import { darcula, prism } from 'react-syntax-highlighter/dist/cjs/styles/prism'

import messages from '../../constants/messages.json'
import { sortByVersion } from '../../helpers/versionCompare'
import {
  carryChoices,
  chosenFields,
  defaultComparison,
  FILE_ADDED,
  FILE_REMOVED,
  OPTION_FIELDS,
  SETTING_DEFAULT,
  SETTING_UNAVAILABLE,
  toPatch,
} from '../../helpers/versionDiff'
import { useAppStore, useAvailableVersions } from '../../state/store'
import { downloadBlob } from '../../utility'
import Select from '../Select'
import { TooltipWrapper } from '../TooltipButton'
import { compareApplications, versionError } from './compareApplications'
import { buildFileTree, DIRECTORY_PREFIX, directoryIds } from './fileTree'
import './upgrade.css'

const STATUS = {
  added: { icon: 'add_box', label: 'Added' },
  removed: { icon: 'indeterminate_check_box', label: 'Removed' },
  modified: { icon: 'edit', label: 'Modified' },
}

// Darcula only shades changed lines, and its grey for deleted ones is hard to
// tell from its green for inserted ones. Colour both so they read apart.
const DARK_DIFF_STYLE = {
  ...darcula,
  deleted: { background: '#4b1818', color: '#ffa198' },
  inserted: { background: '#1f3d2a', color: '#7ee787' },
}

const versionLabel = (option) =>
  option.supported === false
    ? `${option.version} (unsupported)`
    : option.version

/**
 * What a setting becomes in the upgraded application, and why, for showing
 * under the setting.
 *
 * @param {Object} setting  an entry from settingDifferences
 * @param {Object} to       the To version option
 * @return {Object} {change, reason}
 */
export function settingChange(setting, to) {
  return {
    change: `${setting.to} on Grails ${to.version}`,
    reason:
      setting.reason === SETTING_UNAVAILABLE
        ? `${setting.from} isn't offered`
        : `its default`,
  }
}

/**
 * What a setting becomes on the To version. When that is only because the
 * To default differs, offer to keep the current choice: picking the value
 * already shown in the select would not register as a change.
 */
function SettingChange({ setting, to, onKeep }) {
  const { change, reason } = settingChange(setting, to)
  return (
    <p className="upgrade-change">
      <Icon className="upgrade-change-icon" aria-hidden="true">
        arrow_forward
      </Icon>
      <span>
        <span className="upgrade-sr-only">Upgrades to </span>
        {change} <span className="upgrade-muted">({reason})</span>
      </span>
      {setting.reason === SETTING_DEFAULT && (
        <Button
          size="small"
          className="upgrade-keep"
          onClick={() => onKeep(setting.field)}
        >
          {`Keep ${setting.from}`}
        </Button>
      )}
    </p>
  )
}

const settingsOf = (form) =>
  Object.fromEntries(OPTION_FIELDS.map(({ field }) => [field, form[field]]))

function binaryMessage(file) {
  if (file.status === FILE_ADDED)
    return 'Binary file added. It cannot be shown.'
  if (file.status === FILE_REMOVED) {
    return 'Binary file removed. It cannot be shown.'
  }
  return 'Binary file changed. It cannot be shown.'
}

const ALL_CHANGES = '*'

function FileLabel({ file, name }) {
  const status = STATUS[file.status]
  return (
    <span className="upgrade-tree-label" title={file.path}>
      <Icon
        className={`upgrade-status upgrade-status-${file.status}`}
        aria-hidden="true"
      >
        {status.icon}
      </Icon>
      <span className="upgrade-sr-only">{`${status.label}: `}</span>
      <span className="upgrade-tree-name">{name}</span>
      <span className="upgrade-tree-counts">
        {file.binary ? 'binary' : `+${file.additions} −${file.deletions}`}
      </span>
    </span>
  )
}

function renderNode(node) {
  if (node.children) {
    return (
      <TreeItem key={node.id} itemId={node.id} label={node.name}>
        {node.children.map(renderNode)}
      </TreeItem>
    )
  }
  return (
    <TreeItem
      key={node.id}
      itemId={node.id}
      label={<FileLabel file={node.file} name={node.name} />}
    />
  )
}

const FOLDER_ICONS = {
  collapseIcon: () => <Icon>folder_open</Icon>,
  expandIcon: () => <Icon>folder</Icon>,
}

/**
 * The changed files by directory, like the Preview tree. Every directory
 * starts expanded, and the tree starts over when the set of directories
 * changes so new ones open too.
 */
function FileTree({ files, showing, onShow }) {
  const nodes = useMemo(() => buildFileTree(files), [files])
  const directories = useMemo(() => directoryIds(nodes), [nodes])

  const onSelect = (_event, itemId) => {
    if (itemId === ALL_CHANGES) onShow(null)
    else if (itemId && !itemId.startsWith(DIRECTORY_PREFIX)) onShow(itemId)
  }

  return (
    <SimpleTreeView
      key={directories.join('|')}
      aria-label="Changed files"
      defaultExpandedItems={directories}
      selectedItems={showing ?? ALL_CHANGES}
      onSelectedItemsChange={onSelect}
      itemChildrenIndentation={12}
      slots={FOLDER_ICONS}
    >
      <TreeItem
        itemId={ALL_CHANGES}
        label={
          <span className="upgrade-tree-label">
            <Icon aria-hidden="true">list</Icon>
            <span className="upgrade-tree-name">All changes</span>
          </span>
        }
      />
      {nodes.map(renderNode)}
    </SimpleTreeView>
  )
}

/**
 * Full screen view of what changes in an application when it moves from one
 * Grails version to another. It generates the application on both versions
 * and diffs them. Mount it to open it.
 *
 * The settings describe the application being upgraded, so they offer the
 * choices of the From version. They start from the main form, whose name,
 * package and features carry over unchanged.
 */
export default function UpgradeDialog({ theme = 'light', onClose }) {
  const versions = useAvailableVersions()
  const ordered = useMemo(() => sortByVersion(versions), [versions])
  const versionOptions = useMemo(
    () => ordered.map((v) => ({ value: v.value, label: versionLabel(v) })),
    [ordered]
  )

  // The main form as it was when the dialog opened
  const [seed] = useState(() => {
    const state = useAppStore.getState()
    const form = state.getStarterForm()
    return {
      form,
      options: state.options,
      // Choices that differ from the main form version's defaults were made
      // on purpose, and are kept on other versions where offered
      chosen: chosenFields(form, state.options),
      version: state.selectedVersion,
    }
  })
  const [pair, setPair] = useState(() =>
    defaultComparison(versions, seed.version)
  )
  // The settings of the application on the From version, the choices that
  // version offers for them, and which settings the visitor chose
  const [basis, setBasis] = useState({
    version: null,
    options: null,
    settings: null,
    chosen: null,
  })
  const [comparison, setComparison] = useState({
    loading: false,
    result: null,
    error: null,
  })
  const [showing, setShowing] = useState(null)
  // Bumped by Retry to send the failed requests again
  const [attempt, setAttempt] = useState(0)

  const { from, to } = pair
  const samePair = Boolean(from && to && from.value === to.value)
  const basisReady = Boolean(from && basis.version === from.value)

  // Load the From version's choices and carry the settings over to them
  useEffect(() => {
    if (!from) return
    let current = true
    const sdk = useAppStore.getState().sdkFactory({ baseUrl: from.api })
    sdk
      .selectOptions()
      .then((options) => {
        if (!current) return
        setBasis((previous) => {
          const carried = carryChoices(
            previous.settings ?? seed.form,
            previous.chosen ?? seed.chosen,
            previous.options ?? seed.options,
            options
          )
          return {
            version: from.value,
            options,
            settings: settingsOf(carried.configuration),
            chosen: carried.chosen,
          }
        })
      })
      .catch(async (failure) => {
        const error = await versionError(from, failure)
        if (current) {
          setComparison({ loading: false, result: null, error: error.message })
        }
      })
    return () => {
      current = false
    }
  }, [from, seed, attempt])

  useEffect(() => {
    if (!to || samePair || !basisReady) return
    let current = true
    setComparison((previous) => ({ ...previous, loading: true, error: null }))
    compareApplications({
      from,
      to,
      form: { ...seed.form, ...basis.settings },
      formOptions: basis.options,
      chosen: basis.chosen,
      sdkFactory: useAppStore.getState().sdkFactory,
    })
      .then((result) => {
        if (current) setComparison({ loading: false, result, error: null })
      })
      .catch((error) => {
        if (current) {
          setComparison({ loading: false, result: null, error: error.message })
        }
      })
    return () => {
      current = false
    }
  }, [from, to, samePair, basisReady, basis, seed, attempt])

  const error = samePair ? null : comparison.error
  const result = samePair ? null : comparison.result
  const loading =
    !samePair && !error && (comparison.loading || (from && !basisReady))

  const patch = useMemo(() => (result ? toPatch(result.files) : ''), [result])
  const shownFile = result?.files.find((file) => file.path === showing)
  const totals = useMemo(
    () =>
      (result?.files ?? []).reduce(
        (sum, file) => ({
          additions: sum.additions + file.additions,
          deletions: sum.deletions + file.deletions,
        }),
        { additions: 0, deletions: 0 }
      ),
    [result]
  )
  const featureNames = Object.keys(seed.form.features ?? {})
  // How the upgraded application's settings differ, keyed by field. Hidden
  // while a comparison runs, as they may belong to the previous one.
  const changes = useMemo(
    () =>
      Object.fromEntries(
        (loading ? [] : (result?.settings ?? [])).map((s) => [s.field, s])
      ),
    [loading, result]
  )

  // A failure belongs to the versions it came from
  const clearError = () =>
    setComparison((previous) => ({ ...previous, error: null }))
  const chooseVersion = (side) => (event) => {
    const option = ordered.find((v) => v.value === event.target.value)
    if (!option) return
    clearError()
    setPair((previous) => ({ ...previous, [side]: option }))
  }
  const swap = () => {
    clearError()
    setPair(({ from, to }) => ({ from: to, to: from }))
  }
  const retry = () => {
    clearError()
    setAttempt((count) => count + 1)
  }
  const changeSetting = (field) => (event) => {
    const { value } = event.target
    setBasis((previous) => ({
      ...previous,
      settings: { ...previous.settings, [field]: value },
      chosen: { ...previous.chosen, [field]: true },
    }))
  }
  // Mark the current value as chosen, so the To side keeps it
  const keepSetting = (field) =>
    setBasis((previous) => ({
      ...previous,
      chosen: { ...previous.chosen, [field]: true },
    }))

  const shownPatch = shownFile ? shownFile.patch : patch
  const highlighted = useMemo(
    () => (
      <SyntaxHighlighter
        className="codePreview"
        language="diff"
        style={theme === 'light' ? prism : DARK_DIFF_STYLE}
      >
        {shownPatch ?? ''}
      </SyntaxHighlighter>
    ),
    [shownPatch, theme]
  )
  // Binary files have no text to patch, whether they changed or not
  const binaries = result
    ? [
        ...result.files.filter((file) => file.binary).map((file) => file.path),
        ...result.uncompared,
      ]
    : []

  const download = () => {
    const name = result.to.configuration.name || 'grails'
    downloadBlob(
      new Blob([patch], { type: 'text/x-diff' }),
      `${name}-${result.from.version.version}-to-${result.to.version.version}.patch`
    )
  }

  return (
    <Dialog
      open
      fullScreen
      onClose={onClose}
      className={`upgrade ${theme}`}
      aria-labelledby="upgrade-title"
      slotProps={{ paper: { className: `upgrade ${theme}` } }}
    >
      <DialogTitle component="div" className="upgrade-title">
        <h2 id="upgrade-title">Upgrade Grails Application</h2>
        <IconButton color="inherit" aria-label="Close" onClick={onClose}>
          <Icon>close</Icon>
        </IconButton>
      </DialogTitle>
      <DialogContent className="upgrade-content">
        <div className="upgrade-toolbar">
          <Select
            name="upgradeFrom"
            label="From"
            options={versionOptions}
            value={from?.value}
            onChange={chooseVersion('from')}
          />
          <IconButton
            color="inherit"
            aria-label="Swap versions"
            onClick={swap}
            disabled={!from || !to}
          >
            <Icon>swap_horiz</Icon>
          </IconButton>
          <Select
            name="upgradeTo"
            label="To"
            options={versionOptions}
            value={to?.value}
            onChange={chooseVersion('to')}
          />
          {result && !loading && (
            <span className="upgrade-summary" aria-live="polite">
              {result.files.length === 1
                ? '1 file changed'
                : `${result.files.length} files changed`}
              <span className="upgrade-additions">+{totals.additions}</span>
              <span className="upgrade-deletions">−{totals.deletions}</span>
            </span>
          )}
        </div>

        <div className="upgrade-progress">{loading && <LinearProgress />}</div>

        {(!from || !to) && (
          <Alert severity="info">
            Comparing needs two Grails versions, and only one is available.
          </Alert>
        )}
        {samePair && (
          <Alert severity="info">Pick two different versions to compare.</Alert>
        )}
        {error && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={retry}>
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}
        {result &&
          !loading &&
          [result.from, result.to]
            .filter((side) => side.dropped.length > 0)
            .map((side) => (
              <Alert severity="warning" key={side.version.value}>
                {`Grails ${side.version.version} does not offer ${side.dropped.join(', ')}, so it was left out of that version's application.`}
              </Alert>
            ))}

        <div className={`upgrade-body${loading ? ' upgrade-stale' : ''}`}>
          <div className="upgrade-sidebar">
            <section
              className="upgrade-settings"
              aria-labelledby="upgrade-settings-heading"
            >
              <h3 id="upgrade-settings-heading" className="upgrade-heading">
                {from
                  ? `Your application on Grails ${from.version}`
                  : 'Your application'}
              </h3>
              {basis.options &&
                OPTION_FIELDS.map(({ field, select, label }) => {
                  const choices = basis.options[select]?.options
                  if (!choices) return null
                  return (
                    <div key={field}>
                      <Select
                        name={`upgrade-${field}`}
                        label={label}
                        options={choices.map(({ value, label }) => ({
                          value,
                          label,
                        }))}
                        value={basis.settings?.[field]}
                        onChange={changeSetting(field)}
                      />
                      {changes[field] && (
                        <SettingChange
                          setting={changes[field]}
                          to={result.to.version}
                          onKeep={keepSetting}
                        />
                      )}
                    </div>
                  )
                })}
              <div className="upgrade-features">
                <span className="upgrade-label">Features</span>
                {featureNames.length ? (
                  <span>{featureNames.join(', ')}</span>
                ) : (
                  <span className="upgrade-muted">
                    None added. Choose them with Features on the main form.
                  </span>
                )}
              </div>
            </section>
            {result && result.files.length > 0 && (
              <div className="upgrade-files">
                <FileTree
                  files={result.files}
                  showing={shownFile ? showing : null}
                  onShow={setShowing}
                />
                {result.uncompared.length > 0 && (
                  <p
                    className="upgrade-note"
                    title={result.uncompared.join('\n')}
                  >
                    {`${result.uncompared.length} binary or executable files, such as gradlew, cannot be compared and are not listed.`}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="upgrade-patch">
            {result && result.files.length === 0 && (
              <p className="upgrade-note">
                Both versions generate the same application.
              </p>
            )}
            {result && result.files.length > 0 && shownFile?.binary && (
              <p className="upgrade-note">{binaryMessage(shownFile)}</p>
            )}
            {result &&
              result.files.length > 0 &&
              !shownFile?.binary &&
              highlighted}
          </div>
        </div>
      </DialogContent>
      <DialogActions>
        {binaries.length > 0 && !loading && (
          <span
            className="upgrade-note upgrade-binaries"
            title={binaries.join('\n')}
          >
            {`The patch leaves out ${binaries.length} binary or executable ${binaries.length === 1 ? 'file' : 'files'}, such as ${binaries[0]}. Copy them from a project generated with Grails ${result.to.version.version}.`}
          </span>
        )}
        <TooltipWrapper tooltip={messages.tooltips.downloadPatch}>
          <span>
            <Button onClick={download} disabled={!patch || loading}>
              Download Patch
            </Button>
          </span>
        </TooltipWrapper>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
