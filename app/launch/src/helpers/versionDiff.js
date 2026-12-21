import { formatPatch, structuredPatch } from 'diff'

import { sortByVersion } from './versionCompare'

export const FILE_ADDED = 'added'
export const FILE_REMOVED = 'removed'
export const FILE_MODIFIED = 'modified'

const DEV_NULL = '/dev/null'
const NO_NEWLINE = '\\ No newline at end of file'

// The longest a single file may take to diff. Past it the file's patch
// replaces every line, which still applies correctly, just less precisely.
const DIFF_TIMEOUT_MS = 1000

/**
 * The starter form fields whose choices come from a version's
 * /select-options, keyed by the select-options entry that lists them, with
 * the label the starter form shows for each.
 */
export const OPTION_FIELDS = [
  { field: 'type', select: 'type', label: 'Project Type' },
  { field: 'javaVersion', select: 'jdkVersion', label: 'Java Version' },
  { field: 'gorm', select: 'gorm', label: 'Grails Data Implementation' },
  { field: 'servlet', select: 'servlet', label: 'Embedded Servlet Container' },
  { field: 'reloading', select: 'reloading', label: 'Development Reloading' },
]

function countChanges(hunks) {
  let additions = 0
  let deletions = 0
  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.startsWith('+')) additions++
      else if (line.startsWith('-')) deletions++
    }
  }
  return { additions, deletions }
}

function splitLines(text) {
  if (!text) return { lines: [], newlineAtEnd: true }
  const lines = text.split('\n')
  const newlineAtEnd = lines[lines.length - 1] === ''
  if (newlineAtEnd) lines.pop()
  return { lines, newlineAtEnd }
}

/**
 * One hunk that removes every line of `before` and adds every line of
 * `after`: the patch for a created or deleted file, and the fallback for a
 * file whose diff takes too long.
 */
function replaceEveryLine(before, after) {
  const removed = splitLines(before)
  const added = splitLines(after)
  if (!removed.lines.length && !added.lines.length) return []
  return [
    {
      oldStart: 1,
      oldLines: removed.lines.length,
      newStart: 1,
      newLines: added.lines.length,
      lines: [
        ...removed.lines.map((line) => `-${line}`),
        ...(removed.newlineAtEnd ? [] : [NO_NEWLINE]),
        ...added.lines.map((line) => `+${line}`),
        ...(added.newlineAtEnd ? [] : [NO_NEWLINE]),
      ],
    },
  ]
}

function patchFor(path, status, before, after, limits) {
  const oldFileName = status === FILE_ADDED ? DEV_NULL : `a/${path}`
  const newFileName = status === FILE_REMOVED ? DEV_NULL : `b/${path}`
  const patch = (status === FILE_MODIFIED &&
    structuredPatch(
      oldFileName,
      newFileName,
      before,
      after,
      undefined,
      undefined,
      limits
    )) || {
    oldFileName,
    newFileName,
    oldHeader: undefined,
    newHeader: undefined,
    hunks: replaceEveryLine(before, after),
  }
  // Format it the way git does, with a `diff --git` header and file modes
  // for created and deleted files, so the patch applies with `git apply`.
  patch.isGit = true
  patch.isCreate = status === FILE_ADDED
  patch.isDelete = status === FILE_REMOVED
  return {
    patch: formatPatch(patch),
    ...countChanges(patch.hunks),
  }
}

/**
 * Compare two generated applications file by file.
 *
 * Forge previews hold each file's text keyed by its path, and `null` for a
 * file it will not show: binaries such as gradle-wrapper.jar and executables
 * such as gradlew. Those cannot be compared, so a binary present in both
 * applications is listed in `uncompared` rather than as a change. One that
 * only one application has is still reported as added or removed, without a
 * patch.
 *
 * Each file's diff is limited to `timeout` milliseconds (and, if given,
 * `maxEditLength` edits) so a huge file cannot hang the page. A file past
 * the limit gets a patch that replaces all of its lines.
 *
 * @param {Object<String,String|null>} from  preview contents of the older side
 * @param {Object<String,String|null>} to    preview contents of the newer side
 * @param {Object} limits                    {timeout, maxEditLength}
 * @return {Object} {files, uncompared}: the changed files sorted by path, each
 *   {path, status, binary, patch, additions, deletions}, and the paths of
 *   binaries that both applications contain
 */
export function diffApplications(
  from = {},
  to = {},
  { timeout = DIFF_TIMEOUT_MS, maxEditLength } = {}
) {
  const limits = maxEditLength ? { timeout, maxEditLength } : { timeout }
  const paths = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort()
  const files = []
  const uncompared = []

  for (const path of paths) {
    const inFrom = Object.hasOwn(from, path)
    const inTo = Object.hasOwn(to, path)
    const before = from[path]
    const after = to[path]
    const status = !inFrom ? FILE_ADDED : !inTo ? FILE_REMOVED : FILE_MODIFIED

    if (status === FILE_MODIFIED && before === after) {
      if (typeof before !== 'string') uncompared.push(path)
      continue
    }

    const binary =
      (inFrom && typeof before !== 'string') ||
      (inTo && typeof after !== 'string')
    const changes = binary
      ? { patch: null, additions: 0, deletions: 0 }
      : patchFor(path, status, before ?? '', after ?? '', limits)

    files.push({ path, status, binary, ...changes })
  }

  return { files, uncompared }
}

/**
 * Join the patches of the given files into one patch that `git apply`
 * accepts. Binary files have no patch and are left out.
 *
 * @param {Array<Object>} files  entries from diffApplications
 * @return {String}
 */
export function toPatch(files) {
  return files
    .map((file) => file.patch)
    .filter(Boolean)
    .join('')
}

/**
 * Find the target's option for a choice. Versions can name the same choice
 * differently (7.x sends Hibernate 5 as HIBERNATE, 8.x as HIBERNATE5), so an
 * option with the same label counts when none has the same value.
 *
 * @param {Object} source  the select options the value comes from
 * @param {Object} target  the select options to look in
 * @param {String} value
 * @return {Object|undefined} the target option
 */
export function matchOption(source, target, value) {
  const options = target?.options ?? []
  const byValue = options.find((option) => option.value === value)
  if (byValue) return byValue
  const label = source?.options?.find((option) => option.value === value)?.label
  return label === undefined
    ? undefined
    : options.find((option) => option.label === label)
}

/**
 * The choices on a form the visitor made on purpose: those that differ from
 * the default of the version the form was filled in against.
 *
 * @param {Object} form         the starter form
 * @param {Object} formOptions  select options of the form's version
 * @return {Object<String,Boolean>} chosen fields
 */
export function chosenFields(form, formOptions = {}) {
  return Object.fromEntries(
    OPTION_FIELDS.filter(({ field, select }) => {
      const defaultValue = formOptions[select]?.defaultOption?.value
      return (
        defaultValue !== undefined &&
        form[field] !== undefined &&
        form[field] !== defaultValue
      )
    }).map(({ field }) => [field, true])
  )
}

/**
 * Work out what to ask a version to generate so it matches the starter form.
 *
 * A choice the visitor made (`chosen`) is kept when the target offers it,
 * matched as matchOption does. Every other choice takes the target's
 * default, so comparing untouched forms compares each version's default
 * application. A choice the target does not list at all is passed through
 * unchanged, as the main form does.
 *
 * @param {Object} form           the starter form (see getStarterForm)
 * @param {Object} formOptions    select options the form's choices come from
 * @param {Object} targetOptions  select options of the version to generate
 * @param {Object} chosen         fields chosen on purpose (see chosenFields)
 * @return {Object}               the form with each choice resolved
 */
export function resolveConfiguration(
  form,
  formOptions = {},
  targetOptions = {},
  chosen = {}
) {
  const configuration = { ...form }
  for (const { field, select } of OPTION_FIELDS) {
    const target = targetOptions[select]
    if (!target) continue

    const match = chosen[field]
      ? matchOption(formOptions[select], target, form[field])
      : undefined
    configuration[field] =
      match?.value ?? target.defaultOption?.value ?? form[field]
  }
  return configuration
}

/**
 * Move a form's choices to another version, as resolveConfiguration does,
 * and keep track of which are still the visitor's own: a chosen value the
 * target does not offer falls back to the default and stops counting as
 * chosen.
 *
 * @return {Object} {configuration, chosen}
 */
export function carryChoices(
  form,
  chosen,
  formOptions = {},
  targetOptions = {}
) {
  const configuration = resolveConfiguration(
    form,
    formOptions,
    targetOptions,
    chosen
  )
  const stillChosen = OPTION_FIELDS.filter(
    ({ field, select }) =>
      chosen[field] &&
      (!targetOptions[select] ||
        matchOption(formOptions[select], targetOptions[select], form[field]))
  ).map(({ field }) => [field, true])
  return { configuration, chosen: Object.fromEntries(stillChosen) }
}

/**
 * Keep the selected features that a version offers.
 *
 * @param {Object<String,Object>} selected  selected features keyed by name
 * @param {Array<Object>} available         features the version lists
 * @return {Object} {features, dropped}: the features to send, keyed by name,
 *   and the names of the ones the version does not have
 */
export function keepAvailableFeatures(selected = {}, available = []) {
  const names = new Set(available.map((feature) => feature.name))
  const features = {}
  const dropped = []
  for (const [name, feature] of Object.entries(selected)) {
    if (names.has(name)) features[name] = feature
    else dropped.push(name)
  }
  return { features, dropped }
}

function optionLabel(options, select, value) {
  const option = options?.[select]?.options?.find((o) => o.value === value)
  return option?.label ?? value
}

export const SETTING_UNAVAILABLE = 'unavailable'
export const SETTING_DEFAULT = 'default'
export const SETTING_CHOSEN = 'chosen'

function differenceReason(field, from, to, offered) {
  if (to.chosen?.[field] && !from.chosen?.[field]) return SETTING_CHOSEN
  return offered ? SETTING_DEFAULT : SETTING_UNAVAILABLE
}

/**
 * The settings two generated applications were made with that differ, for
 * explaining a comparison that is not purely between versions.
 *
 * Settings are compared by the label the starter form shows rather than by
 * value, because versions can name the same choice differently. A setting
 * the To version does not list is passed through to it, not chosen from its
 * options, so it never shows as a change.
 *
 * The To side differs for one of three reasons: it keeps a choice the
 * visitor made that the From version does not offer (`chosen`), it does not
 * offer the From choice (`unavailable`), or the From choice was not one the
 * visitor made and the To default is something else (`default`). `offered`
 * says whether the To version has the From choice, so it could keep it.
 *
 * @param {Object} from  {configuration, options, chosen} of one side, where
 *   `chosen` marks the visitor's choices that side kept (see carryChoices)
 * @param {Object} to    {configuration, options, chosen} of the other side
 * @return {Array<Object>} {field, label, from, to, reason, offered} with
 *   option labels
 */
export function settingDifferences(from, to) {
  return OPTION_FIELDS.filter(({ select }) => to.options?.[select])
    .map(({ field, select, label }) => {
      const value = from.configuration[field]
      const offered = Boolean(
        matchOption(from.options?.[select], to.options[select], value)
      )
      return {
        field,
        label,
        from: optionLabel(from.options, select, value),
        to: optionLabel(to.options, select, to.configuration[field]),
        reason: differenceReason(field, from, to, offered),
        offered,
      }
    })
    .filter((setting) => setting.from !== setting.to)
}

const isRelease = (option) => !String(option?.version).includes('-')

/**
 * The pair of versions to compare when the dialog opens: the nearest older
 * release to the selected version, upgraded to the selected version. When
 * nothing is older, the selected version upgraded to the nearest newer
 * release. With nothing selected, the newest release stands in for it.
 * Snapshots and milestones are only used when no release is left.
 *
 * @param {Array<Object>} versions  the loaded version options
 * @param {Object} selected         the version the form is using
 * @return {Object} {from, to}, either of which may be null
 */
export function defaultComparison(versions = [], selected) {
  const ordered = sortByVersion(versions)
  if (!ordered.length) return { from: null, to: null }

  const index = ordered.findIndex((v) => v.value === selected?.value)
  if (index < 0) {
    const newest = [...ordered].reverse().find(isRelease) ?? ordered.at(-1)
    return defaultComparison(ordered, newest)
  }

  const current = ordered[index]
  const older = ordered.slice(0, index).reverse()
  const from = older.find(isRelease) ?? older[0]
  if (from) return { from, to: current }

  const newer = ordered.slice(index + 1)
  return { from: current, to: newer.find(isRelease) ?? newer[0] ?? null }
}
