import { useEffect, useMemo, useState } from 'react'
import Lang from '../../helpers/Lang'
import { useSelectedVersions } from '../../state/store'
import RadioGroup from '../RadioGroup'
import { useStarterVersionKeyboardEvents } from './useStarterFormKeyboardEvents'

const SNAPSHOT_GROUP = 'snapshot'
export const UNSUPPORTED_GROUP = 'unsupported'

/**
 * RadioGroup draws one disclosure per consecutive run. Keep the SDK's order
 * within each group, but collect snapshots from different release lines
 * together. An expired line belongs under Unsupported even for snapshots.
 *
 * @param {Array<Object>} options
 * @return {Array<Object>}
 */
export function decorateVersionOptions(options) {
  const releases = []
  const snapshots = []
  const unsupported = []
  for (const option of options) {
    if (option.supported === false) {
      unsupported.push({
        ...option,
        group: UNSUPPORTED_GROUP,
        hint: Lang.trans('versions.supportEnded', {
          date: option.endOfSupport,
        }),
      })
    } else if (/-SNAPSHOT$/i.test(option.version)) {
      snapshots.push({ ...option, group: SNAPSHOT_GROUP })
    } else {
      releases.push(option)
    }
  }
  return releases.length === options.length
    ? options
    : [...releases, ...snapshots, ...unsupported]
}

/**
 * With the selection pinned in a collapsed group, count only hidden rows.
 *
 * @param {String} group
 * @param {Object} state  {collapsed, hidden, total} from RadioGroup
 * @return {String}
 */
export function versionGroupLabel(group, { collapsed, hidden, total }) {
  const key = `versions.${group}Group`
  return collapsed && hidden < total
    ? Lang.trans(`${key}More`, { count: hidden })
    : Lang.trans(key, { count: total })
}

export default function MicronautVersion() {
  const [version, setter, options] = useSelectedVersions()
  const [collapsedGroups, setCollapsedGroups] = useState([
    SNAPSHOT_GROUP,
    UNSUPPORTED_GROUP,
  ])
  const decorated = useMemo(() => decorateVersionOptions(options), [options])

  // Reveal a new selection from a share link or keyboard shortcut. Key this
  // on the value so reselecting the same version respects a manual collapse.
  const selectedValue = version?.value
  const selectedGroup = decorated.find((v) => v.value === selectedValue)?.group
  useEffect(() => {
    if (!selectedGroup) return
    setCollapsedGroups((groups) => groups.filter((g) => g !== selectedGroup))
  }, [selectedValue, selectedGroup])

  const toggleGroup = (group) => {
    setCollapsedGroups((groups) =>
      groups.includes(group)
        ? groups.filter((g) => g !== group)
        : [...groups, group]
    )
  }

  const handleVersionChange = (event) => {
    const { value } = event.target
    if (!value) return
    setter(options.find((v) => v.value === value))
  }
  useStarterVersionKeyboardEvents(handleVersionChange, version, decorated)

  return (
    <RadioGroup
      tabIndex={1}
      label="Grails Version"
      id="micronautApi"
      name="micronautApi"
      value={version?.value}
      onChange={handleVersionChange}
      options={decorated}
      collapsedGroups={collapsedGroups}
      onToggleGroup={toggleGroup}
      groupLabel={versionGroupLabel}
      expected={2}
    />
  )
}
