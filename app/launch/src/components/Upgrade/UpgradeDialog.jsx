import React, { useEffect, useMemo, useRef, useState } from 'react'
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
  chosenFields,
  defaultComparison,
  FILE_ADDED,
  FILE_REMOVED,
  OPTION_FIELDS,
  resolveConfiguration,
  SETTING_CHOSEN,
  SETTING_UNAVAILABLE,
  toPatch,
} from '../../helpers/versionDiff'
import { useAppStore, useAvailableVersions } from '../../state/store'
import { copyToClipboard, downloadBlob } from '../../utility'
import Select from '../Select'
import { TooltipWrapper } from '../TooltipButton'
import { compareApplications, versionError } from './compareApplications'
import {
  buildFileTree,
  DIRECTORY_PREFIX,
  directoryIds,
  flattenTreeFiles,
} from './fileTree'
import './upgrade.css'

const STATUS = {
  added: { icon: 'add_box', label: 'Added' },
  removed: { icon: 'indeterminate_check_box', label: 'Removed' },
  modified: { icon: 'edit', label: 'Modified' },
}

// Prism's default light theme leaves deleted and inserted lines unshaded in
// magenta/olive, which is hard to scan. Shade both and highlight hunk headers
// with WCAG AAA (>= 7:1) contrast pairs.
const LIGHT_DIFF_STYLE = {
  ...prism,
  'pre[class*="language-"]': {
    ...prism['pre[class*="language-"]'],
    background: '#ffffff',
    color: '#1f2328',
  },
  'code[class*="language-"]': {
    ...prism['code[class*="language-"]'],
    background: 'transparent',
    color: '#1f2328',
  },
  deleted: { background: '#ffebe9', color: '#7a071b' },
  inserted: { background: '#e6ffec', color: '#0b4f21' },
  coord: { background: '#ddf4ff', color: '#043d87' },
}

// Astigmatism-safe dark diff palette: avoids pure #000000/#ffffff halation and
// neon glare by pairing soft off-white/pastel foregrounds with muted charcoal
// and tinted surfaces while maintaining WCAG AAA (>= 7:1) contrast.
const DARK_DIFF_STYLE = {
  ...darcula,
  'pre[class*="language-"]': {
    ...darcula['pre[class*="language-"]'],
    background: '#1b1e24',
    color: '#e2e6ed',
  },
  'code[class*="language-"]': {
    ...darcula['code[class*="language-"]'],
    background: 'transparent',
    color: '#e2e6ed',
  },
  deleted: { background: '#3b1c22', color: '#ffd4d8' },
  inserted: { background: '#183326', color: '#c9f5d8' },
  coord: { background: '#1a2b40', color: '#c7e0ff' },
}

const versionLabel = (option) =>
  option.supported === false
    ? `${option.version} (unsupported)`
    : option.version

const labelForSetting = (options, select, value) =>
  options?.[select]?.options?.find((option) => option.value === value)?.label ??
  value

/**
 * What a setting becomes in the upgraded application, and why, for showing
 * under the setting.
 *
 * @param {Object} setting  an entry from settingDifferences
 * @param {Object} to       the To version option
 * @return {Object} {change, reason}
 */
export function settingChange(setting, to) {
  const reasons = {
    [SETTING_UNAVAILABLE]: `${setting.from} isn't offered`,
    [SETTING_CHOSEN]: 'your choice',
  }
  return {
    change: `${setting.to} on Grails ${to.version}`,
    reason: reasons[setting.reason] ?? 'its default',
  }
}

/**
 * What a setting becomes on the To version. When the To version also offers
 * the current value, offer to keep it: picking the value already shown in
 * the select would not register as a change.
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
      {setting.offered && (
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

const plural = (count, one, many) => (count === 1 ? one : many)

/**
 * What to do by hand with the binary files the patch cannot hold: copy the
 * ones the To application has, and delete the ones it no longer has.
 */
function binariesNote(toCopy, toDelete, version) {
  const notes = []
  if (toCopy.length) {
    const count = toCopy.length
    notes.push(
      `The patch leaves out ${count} binary or executable ${plural(count, 'file', 'files')}, such as ${toCopy[0]}. Copy ${plural(count, 'it', 'them')} from a project generated with Grails ${version}.`
    )
  }
  if (toDelete.length) {
    const count = toDelete.length
    notes.push(
      `The patch cannot delete ${count} binary ${plural(count, 'file', 'files')} that Grails ${version} no longer generates, such as ${toDelete[0]}. Delete ${plural(count, 'it', 'them')} yourself.`
    )
  }
  return notes.join(' ')
}

function BinaryList({ paths }) {
  return (
    <ul className="upgrade-binaries-items">
      {paths.map((path) => (
        <li key={path}>
          <code>{path}</code>
        </li>
      ))}
    </ul>
  )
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
function FileTree({ nodes, showing, onShow }) {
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
 * Sticky header above the diff viewer showing the current file or aggregate
 * selection, previous/next file stepping, and one-click patch copy.
 */
function PatchHeader({
  shownFile,
  totalFiles,
  fileIndex,
  fileCount,
  canCopy,
  copied,
  onPrev,
  onNext,
  onShowAll,
  onCopy,
}) {
  const status = shownFile ? STATUS[shownFile.status] : null
  const hasPrev = fileIndex > 0
  const hasNext =
    fileCount > 0 && (fileIndex === -1 || fileIndex < fileCount - 1)

  return (
    <div className="upgrade-patch-header">
      <div className="upgrade-patch-title">
        {shownFile ? (
          <>
            <Icon
              className={`upgrade-status upgrade-status-${shownFile.status}`}
              aria-hidden="true"
            >
              {status.icon}
            </Icon>
            <span className="upgrade-patch-path" title={shownFile.path}>
              {shownFile.path}
            </span>
            <span className="upgrade-patch-file-stats">
              {shownFile.binary ? (
                <span className="upgrade-stat-badge">binary</span>
              ) : (
                <>
                  <span className="upgrade-stat-badge upgrade-additions">
                    +{shownFile.additions}
                  </span>
                  <span className="upgrade-stat-badge upgrade-deletions">
                    −{shownFile.deletions}
                  </span>
                </>
              )}
            </span>
          </>
        ) : (
          <>
            <Icon className="upgrade-patch-all-icon" aria-hidden="true">
              list
            </Icon>
            <span className="upgrade-patch-label">All changes</span>
            <span className="upgrade-stat-badge">
              {totalFiles === 1 ? '1 file' : `${totalFiles} files`}
            </span>
          </>
        )}
      </div>

      <div className="upgrade-patch-actions">
        {fileCount > 0 && (
          <div className="upgrade-file-nav">
            {fileIndex >= 0 && (
              <span className="upgrade-file-position">
                {`${fileIndex + 1} / ${fileCount}`}
              </span>
            )}
            <TooltipWrapper tooltip="Previous changed file">
              <span>
                <IconButton
                  size="small"
                  color="inherit"
                  aria-label="Previous changed file"
                  onClick={onPrev}
                  disabled={!hasPrev}
                >
                  <Icon>chevron_left</Icon>
                </IconButton>
              </span>
            </TooltipWrapper>
            <TooltipWrapper tooltip="Next changed file">
              <span>
                <IconButton
                  size="small"
                  color="inherit"
                  aria-label="Next changed file"
                  onClick={onNext}
                  disabled={!hasNext}
                >
                  <Icon>chevron_right</Icon>
                </IconButton>
              </span>
            </TooltipWrapper>
          </div>
        )}
        {shownFile && (
          <Button
            size="small"
            className="upgrade-patch-action"
            onClick={onShowAll}
          >
            Show all
          </Button>
        )}
        <TooltipWrapper tooltip={messages.tooltips.copyPatch}>
          <span>
            <Button
              size="small"
              className="upgrade-patch-action"
              onClick={onCopy}
              disabled={!canCopy}
              startIcon={
                <Icon aria-hidden="true">
                  {copied ? 'check' : 'content_copy'}
                </Icon>
              }
            >
              {copied ? 'Copied' : 'Copy patch'}
            </Button>
          </span>
        </TooltipWrapper>
        <span className="upgrade-sr-only" aria-live="polite">
          {copied ? 'Patch copied to clipboard' : ''}
        </span>
      </div>
    </div>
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
    return {
      form: state.getStarterForm(),
      options: state.options,
      version: state.selectedVersion,
    }
  })
  const [pair, setPair] = useState(() =>
    defaultComparison(versions, seed.version)
  )
  // The application's choices: the main form's, then any made in the
  // sidebar, with the select options each was picked from. Those that
  // differ from the main form version's defaults, and every sidebar choice,
  // were made on purpose. Each version resolves them on its own, so one the
  // From version does not offer still reaches the To version where offered.
  const [preferences, setPreferences] = useState(() => ({
    form: seed.form,
    formOptions: seed.options,
    chosen: chosenFields(seed.form, seed.options),
  }))
  // The choices the From version offers, for the sidebar, or why they
  // could not be loaded
  const [fromChoices, setFromChoices] = useState({
    version: null,
    options: null,
    error: null,
  })
  const [comparison, setComparison] = useState({
    loading: false,
    result: null,
    error: null,
  })
  const [showing, setShowing] = useState(null)
  const [fileFilter, setFileFilter] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(true)
  const [showBinaries, setShowBinaries] = useState(false)
  const [copiedPatch, setCopiedPatch] = useState(null)
  const copyTimer = useRef(null)
  const copyRequestId = useRef(0)
  const patchRef = useRef(null)
  const patchBodyRef = useRef(null)
  const mountedShowing = useRef(false)
  // Bumped by Retry to send the failed requests again, kept apart so a
  // retry sends only the requests that failed
  const [optionsAttempt, setOptionsAttempt] = useState(0)
  const [compareAttempt, setCompareAttempt] = useState(0)

  useEffect(
    () => () => {
      copyRequestId.current += 1
      if (copyTimer.current) clearTimeout(copyTimer.current)
    },
    []
  )

  const { from, to } = pair
  const samePair = Boolean(from && to && from.value === to.value)
  const fromLoaded = Boolean(from && fromChoices.version === from.value)
  const choicesReady = fromLoaded && Boolean(fromChoices.options)
  // Kept until the From version changes or a retry loads its choices
  const optionsError = fromLoaded ? fromChoices.error : null

  // Load the From version's choices for the sidebar
  useEffect(() => {
    if (!from) return
    let current = true
    const sdk = useAppStore.getState().sdkFactory({ baseUrl: from.api })
    sdk
      .selectOptions()
      .then((options) => {
        if (current) {
          setFromChoices({ version: from.value, options, error: null })
        }
      })
      .catch(async (failure) => {
        const error = await versionError(from, failure)
        if (current) {
          setFromChoices({
            version: from.value,
            options: null,
            error: error.message,
          })
        }
      })
    return () => {
      current = false
    }
  }, [from, optionsAttempt])

  // The application's settings on the From version, resolved as
  // compareApplications resolves them for that version. While another From
  // version loads, they stay on the previous one's choices.
  const settings = useMemo(
    () =>
      fromChoices.options &&
      settingsOf(
        resolveConfiguration(
          preferences.form,
          preferences.formOptions,
          fromChoices.options,
          preferences.chosen
        )
      ),
    [fromChoices.options, preferences]
  )

  useEffect(() => {
    if (!from || !to || samePair) return
    let current = true
    setComparison((previous) => ({ ...previous, loading: true, error: null }))
    compareApplications({
      from,
      to,
      ...preferences,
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
  }, [from, to, samePair, preferences, compareAttempt])

  // Reset the diff scroll position when switching between files: desktop
  // scrolls inside .upgrade-patch-body while phones scroll .upgrade-content.
  useEffect(() => {
    if (!mountedShowing.current) {
      mountedShowing.current = true
      return
    }
    patchBodyRef.current?.scrollTo?.({ top: 0, left: 0 })
    if (window.matchMedia?.('(max-width: 600px)').matches) {
      patchRef.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [showing])

  const error = optionsError ?? (samePair ? null : comparison.error)
  const result = samePair ? null : comparison.result
  const loading =
    (!samePair && comparison.loading) ||
    Boolean(from && !choicesReady && !optionsError)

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
  const normalizedFilter = fileFilter.trim().toLowerCase()
  const filteredFiles = useMemo(() => {
    const files = result?.files ?? []
    if (!normalizedFilter) return files
    return files.filter((file) =>
      file.path.toLowerCase().includes(normalizedFilter)
    )
  }, [result, normalizedFilter])
  const treeNodes = useMemo(() => buildFileTree(filteredFiles), [filteredFiles])
  const orderedFiles = useMemo(() => flattenTreeFiles(treeNodes), [treeNodes])
  const currentFileIndex = shownFile
    ? orderedFiles.findIndex((file) => file.path === shownFile.path)
    : -1

  const featureNames = Object.keys(seed.form.features ?? {})
  const droppedFeatures = useMemo(() => {
    if (!result || loading) return {}
    const byName = {}
    for (const side of [result.from, result.to]) {
      for (const name of side.dropped) {
        byName[name] = byName[name]
          ? [...byName[name], side.version.version]
          : [side.version.version]
      }
    }
    return byName
  }, [result, loading])

  // How the upgraded application's settings differ, keyed by field. Hidden
  // while a comparison runs, as they may belong to the previous one.
  const changes = useMemo(
    () =>
      Object.fromEntries(
        (loading ? [] : (result?.settings ?? [])).map((s) => [s.field, s])
      ),
    [loading, result]
  )
  const changeCount = Object.keys(changes).length

  const collapsedSummary = useMemo(() => {
    if (!fromChoices.options || !settings) return ''
    return OPTION_FIELDS.map(({ field, select }) =>
      fromChoices.options[select]
        ? labelForSetting(fromChoices.options, select, settings[field])
        : null
    )
      .filter(Boolean)
      .join(' · ')
  }, [fromChoices.options, settings])

  // A comparison failure belongs to the versions it came from. One loading
  // the From version's choices stays until that version changes.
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
    if (optionsError) {
      setFromChoices({ version: null, options: null, error: null })
      setOptionsAttempt((count) => count + 1)
    }
    if (comparison.error) {
      clearError()
      setCompareAttempt((count) => count + 1)
    }
  }
  // Make a value of the From version the visitor's choice, which every
  // version keeps where offered
  const prefer = (field, value) => {
    const { select } = OPTION_FIELDS.find((option) => option.field === field)
    setPreferences((previous) => ({
      form: { ...previous.form, [field]: value },
      formOptions: {
        ...previous.formOptions,
        [select]: fromChoices.options[select],
      },
      chosen: { ...previous.chosen, [field]: true },
    }))
  }
  const changeSetting = (field) => (event) => prefer(field, event.target.value)
  // Choose the current value, so the To side keeps it
  const keepSetting = (field) => prefer(field, settings[field])

  const showPreviousFile = () => {
    if (currentFileIndex > 0) {
      setShowing(orderedFiles[currentFileIndex - 1].path)
    }
  }
  const showNextFile = () => {
    if (orderedFiles.length === 0) return
    if (currentFileIndex === -1) {
      setShowing(orderedFiles[0].path)
    } else if (currentFileIndex < orderedFiles.length - 1) {
      setShowing(orderedFiles[currentFileIndex + 1].path)
    }
  }

  const shownPatch = shownFile ? shownFile.patch : patch
  const canCopyPatch = Boolean(shownPatch && !loading && !shownFile?.binary)
  const copied = Boolean(shownPatch && copiedPatch === shownPatch)

  // Invalidate any in-flight clipboard write whenever the displayed patch
  // changes so stale completions cannot mark a newer patch as copied
  useEffect(() => {
    copyRequestId.current += 1
    if (copyTimer.current) {
      clearTimeout(copyTimer.current)
      copyTimer.current = null
    }
  }, [shownPatch])

  const handleCopyPatch = () => {
    if (!canCopyPatch) return
    const targetPatch = shownPatch
    const requestId = ++copyRequestId.current
    Promise.resolve(copyToClipboard(targetPatch))
      .then(() => {
        if (copyRequestId.current !== requestId) return
        setCopiedPatch(targetPatch)
        if (copyTimer.current) clearTimeout(copyTimer.current)
        copyTimer.current = setTimeout(() => {
          if (copyRequestId.current === requestId) setCopiedPatch(null)
        }, 2500)
      })
      .catch(() => {})
  }

  const highlighted = useMemo(
    () => (
      <SyntaxHighlighter
        className="codePreview"
        language="diff"
        style={theme === 'light' ? LIGHT_DIFF_STYLE : DARK_DIFF_STYLE}
      >
        {shownPatch ?? ''}
      </SyntaxHighlighter>
    ),
    [shownPatch, theme]
  )
  // Binary files have no text to patch, whether they changed or not. Those
  // the To application has are copied from it, and the ones it no longer
  // has are deleted.
  const binaryFiles = result?.files.filter((file) => file.binary) ?? []
  const binariesToCopy = [
    ...binaryFiles
      .filter((file) => file.status !== FILE_REMOVED)
      .map((file) => file.path),
    ...(result?.uncompared ?? []),
  ]
  const binariesToDelete = binaryFiles
    .filter((file) => file.status === FILE_REMOVED)
    .map((file) => file.path)
  const binaryCount = binariesToCopy.length + binariesToDelete.length
  const toVersion = result?.to.version.version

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
          <TooltipWrapper tooltip={messages.tooltips.swapVersions}>
            <span className="upgrade-swap">
              <IconButton
                color="inherit"
                aria-label="Swap versions"
                onClick={swap}
                disabled={!from || !to}
              >
                <Icon>swap_horiz</Icon>
              </IconButton>
            </span>
          </TooltipWrapper>
          <Select
            name="upgradeTo"
            label="To"
            options={versionOptions}
            value={to?.value}
            onChange={chooseVersion('to')}
          />
          {result && !loading && (
            <span className="upgrade-summary" aria-live="polite">
              <span className="upgrade-summary-count">
                {result.files.length === 1
                  ? '1 file changed'
                  : `${result.files.length} files changed`}
              </span>
              <span className="upgrade-stat-badge upgrade-additions">
                +{totals.additions}
              </span>
              <span className="upgrade-stat-badge upgrade-deletions">
                −{totals.deletions}
              </span>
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
              <div className="upgrade-settings-header">
                <h3 id="upgrade-settings-heading" className="upgrade-heading">
                  {from
                    ? `Your application on Grails ${from.version}`
                    : 'Your application'}
                </h3>
                <Button
                  size="small"
                  className="upgrade-settings-toggle"
                  aria-expanded={settingsOpen}
                  aria-controls="upgrade-settings-body"
                  onClick={() => setSettingsOpen((open) => !open)}
                  endIcon={
                    <Icon aria-hidden="true">
                      {settingsOpen ? 'expand_less' : 'expand_more'}
                    </Icon>
                  }
                >
                  {settingsOpen ? 'Hide' : 'Edit'}
                </Button>
              </div>
              {!settingsOpen && collapsedSummary && (
                <div className="upgrade-settings-summary">
                  <span>{collapsedSummary}</span>
                  {changeCount > 0 && result && (
                    <span className="upgrade-settings-diff-badge">
                      {`${changeCount} ${changeCount === 1 ? 'setting changes' : 'settings change'} on ${result.to.version.version}`}
                    </span>
                  )}
                </div>
              )}
              {settingsOpen && (
                <div
                  id="upgrade-settings-body"
                  className="upgrade-settings-fields"
                >
                  {fromChoices.options &&
                    OPTION_FIELDS.map(({ field, select, label }) => {
                      const choices = fromChoices.options[select]?.options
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
                            value={settings?.[field]}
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
                      <ul
                        className="upgrade-feature-list"
                        aria-label="Selected features"
                      >
                        {featureNames.map((name) => {
                          const missing = droppedFeatures[name]
                          return (
                            <li
                              key={name}
                              className={`upgrade-feature-chip${missing ? ' upgrade-feature-dropped' : ''}`}
                              title={
                                missing
                                  ? `Not offered on Grails ${missing.join(', ')}`
                                  : undefined
                              }
                            >
                              {name}
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <span className="upgrade-muted">
                        None added. Choose them with Features on the main form.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </section>
            {result && result.files.length > 0 && (
              <div className="upgrade-files">
                <div className="upgrade-files-header">
                  <span className="upgrade-files-title">Changed files</span>
                  <span className="upgrade-files-count">
                    {normalizedFilter
                      ? `${filteredFiles.length} / ${result.files.length}`
                      : result.files.length}
                  </span>
                </div>
                <div className="upgrade-filter">
                  <Icon className="upgrade-filter-icon" aria-hidden="true">
                    search
                  </Icon>
                  <input
                    type="text"
                    className="upgrade-filter-input"
                    aria-label="Filter changed files"
                    placeholder="Filter files…"
                    value={fileFilter}
                    onChange={(event) => setFileFilter(event.target.value)}
                  />
                  {fileFilter && (
                    <IconButton
                      size="small"
                      className="upgrade-filter-clear"
                      aria-label="Clear file filter"
                      onClick={() => setFileFilter('')}
                    >
                      <Icon>close</Icon>
                    </IconButton>
                  )}
                </div>
                {filteredFiles.length > 0 ? (
                  <FileTree
                    nodes={treeNodes}
                    showing={shownFile ? showing : null}
                    onShow={setShowing}
                  />
                ) : (
                  <div className="upgrade-filter-empty">
                    <p className="upgrade-note">
                      {`No files match "${fileFilter.trim()}".`}
                    </p>
                    <Button size="small" onClick={() => setFileFilter('')}>
                      Clear filter
                    </Button>
                  </div>
                )}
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
          <div className="upgrade-patch" ref={patchRef}>
            {result && result.files.length > 0 && (
              <PatchHeader
                shownFile={shownFile}
                totalFiles={result.files.length}
                fileIndex={currentFileIndex}
                fileCount={orderedFiles.length}
                canCopy={canCopyPatch}
                copied={copied}
                onPrev={showPreviousFile}
                onNext={showNextFile}
                onShowAll={() => setShowing(null)}
                onCopy={handleCopyPatch}
              />
            )}
            <div className="upgrade-patch-body" ref={patchBodyRef}>
              {loading && !result && from && to && (
                <p className="upgrade-note upgrade-loading-note">
                  {`Comparing Grails ${from.version} and ${to.version}…`}
                </p>
              )}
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
        </div>
        {showBinaries && binaryCount > 0 && !loading && (
          <div id="upgrade-binaries-list" className="upgrade-binaries-panel">
            {binariesToCopy.length > 0 && (
              <>
                <span className="upgrade-label">
                  {`Copy from a project generated with Grails ${toVersion}`}
                </span>
                <BinaryList paths={binariesToCopy} />
              </>
            )}
            {binariesToDelete.length > 0 && (
              <>
                <span className="upgrade-label">
                  {`Delete, as Grails ${toVersion} no longer generates them`}
                </span>
                <BinaryList paths={binariesToDelete} />
              </>
            )}
          </div>
        )}
      </DialogContent>
      <DialogActions className="upgrade-actions">
        {binaryCount > 0 && !loading && (
          <div className="upgrade-binaries-wrap">
            <span
              className="upgrade-note upgrade-binaries"
              title={[...binariesToCopy, ...binariesToDelete].join('\n')}
            >
              {binariesNote(binariesToCopy, binariesToDelete, toVersion)}
            </span>
            <Button
              size="small"
              className="upgrade-binaries-toggle"
              aria-expanded={showBinaries}
              aria-controls="upgrade-binaries-list"
              onClick={() => setShowBinaries((open) => !open)}
            >
              {showBinaries ? 'Hide files' : 'Show files'}
            </Button>
          </div>
        )}
        <TooltipWrapper tooltip={messages.tooltips.downloadPatch}>
          <span>
            <Button
              variant="contained"
              onClick={download}
              disabled={!patch || loading}
              startIcon={<Icon aria-hidden="true">download</Icon>}
            >
              Download Patch
            </Button>
          </span>
        </TooltipWrapper>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
