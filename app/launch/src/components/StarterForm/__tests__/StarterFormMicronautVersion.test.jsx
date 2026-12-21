import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import _ from 'lodash'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../state/factories/versionLoader', () => ({
  loadVersions: () => new Promise(() => {}),
}))

import { KEY_CODE_SHIFT, KEY_CODE_V } from '../../../constants/keyCodes'
import { useAppStore } from '../../../state/store'
import MicronautVersion, {
  UNSUPPORTED_GROUP,
  decorateVersionOptions,
  versionGroupLabel,
} from '../StarterFormMicronautVersion'

const option = (key, version, host, endOfSupport, supported) => ({
  key,
  version,
  label: version,
  value: `https://${host}`,
  api: `https://${host}`,
  endOfSupport,
  supported,
})

// Ordered the way loadVersions returns them: supported first, oldest to
// newest, then unsupported, most recently ended first
const OPTIONS = [
  option('RELEASE', '7.2.4', 'latest.grails.org', '2026-12-31', true),
  option('NEXT', '8.0.0', 'next.grails.org', null, true),
  option('PREV', '7.1.7', 'prev.grails.org', '2026-10-31', false),
  option('OLDER', '7.0.17', 'older.grails.org', '2026-09-30', false),
]

const WITH_SNAPSHOTS = [
  OPTIONS[0],
  option('APPLE', '7.2.5-SNAPSHOT', 'apple.grails.org', null, true),
  OPTIONS[1],
  option('PEAR', '9.0.0-M1', 'pear.grails.org', null, true),
  option('LIME', '9.0.0-SNAPSHOT', 'lime.grails.org', null, true),
]

const GROUP = 'Unsupported Versions (2)'
const GROUP_ONE_MORE = 'Unsupported Versions (1 more)'

const seed = (options = OPTIONS, initialValues = {}) => {
  useAppStore.getState().setAvailableVersions(options)
  useAppStore.getState().setInitialValues(initialValues)
}

const toggle = () =>
  screen.getByRole('button', { name: /Unsupported Versions/ })
const snapshotToggle = () =>
  screen.getByRole('button', { name: /Under Development/ })
// Match the version at the start of a radio's accessible name, which runs on
// into the "ended ..." hint of an unsupported version, without matching a
// longer version such as 7.1.7-SNAPSHOT or 7.1.70
const named = (version) => new RegExp(`^${_.escapeRegExp(version)}(?![\\d.-])`)
const radio = (version) => screen.getByRole('radio', { name: named(version) })
const queryRadio = (version) =>
  screen.queryByRole('radio', { name: named(version) })

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState())
  window.localStorage.clear()
  seed()
})

describe('decorateVersionOptions', () => {
  it('groups unsupported versions and says when their support ended', () => {
    const [release, next, prev, older] = decorateVersionOptions(OPTIONS)

    expect(release.group).toBeUndefined()
    expect(release.hint).toBeUndefined()
    expect(next.group).toBeUndefined()
    expect(prev).toMatchObject({
      group: UNSUPPORTED_GROUP,
      hint: 'ended 2026-10-31',
    })
    expect(older).toMatchObject({
      group: UNSUPPORTED_GROUP,
      hint: 'ended 2026-09-30',
    })
  })

  it('returns the options untouched for supported releases only', () => {
    const supported = OPTIONS.slice(0, 2)

    expect(decorateVersionOptions(supported)).toBe(supported)
  })

  it('does not mutate the options it is given', () => {
    decorateVersionOptions(OPTIONS)

    expect(OPTIONS[2].group).toBeUndefined()
  })
})

describe('versionGroupLabel', () => {
  it('counts the whole group when expanded or fully collapsed', () => {
    const state = { collapsed: false, hidden: 0, total: 2 }
    expect(versionGroupLabel(UNSUPPORTED_GROUP, state)).toBe(GROUP)
    expect(
      versionGroupLabel(UNSUPPORTED_GROUP, {
        ...state,
        collapsed: true,
        hidden: 2,
      })
    ).toBe(GROUP)
  })

  it('counts what is still hidden when the selection is pinned in view', () => {
    expect(
      versionGroupLabel(UNSUPPORTED_GROUP, {
        collapsed: true,
        hidden: 1,
        total: 2,
      })
    ).toBe(GROUP_ONE_MORE)
  })
})

describe('MicronautVersion', () => {
  it('groups snapshots together and keeps expired snapshots with unsupported versions', async () => {
    seed([
      ...WITH_SNAPSHOTS,
      option('PLUM', '7.1.8-SNAPSHOT', 'plum.grails.org', '2026-10-31', false),
      OPTIONS[2],
    ])
    render(<MicronautVersion />)

    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    expect(screen.getAllByRole('radio')).toEqual([
      radio('7.2.4'),
      radio('8.0.0'),
      radio('9.0.0-M1'),
    ])
    expect(snapshotToggle().getAttribute('aria-expanded')).toBe('false')
    expect(snapshotToggle().textContent).toContain('Under Development (2)')

    fireEvent.click(snapshotToggle())
    expect(screen.getAllByRole('radio').slice(3)).toEqual([
      radio('7.2.5-SNAPSHOT'),
      radio('9.0.0-SNAPSHOT'),
    ])
    expect(toggle().getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle())
    fireEvent.click(snapshotToggle())
    expect(queryRadio('7.2.5-SNAPSHOT')).toBeNull()
    expect(
      screen.getByRole('radio', { name: /7\.1\.8-SNAPSHOT\s*ended 2026-10-31/ })
    ).toBeTruthy()
  })

  it('opens a requested snapshot and keeps it visible when collapsed', async () => {
    seed(WITH_SNAPSHOTS, { version: '9.0.0-SNAPSHOT' })
    render(<MicronautVersion />)

    await waitFor(() => expect(radio('9.0.0-SNAPSHOT').checked).toBe(true))
    expect(snapshotToggle().getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(snapshotToggle())

    expect(snapshotToggle().textContent).toContain('Under Development (1 more)')
    expect(radio('9.0.0-SNAPSHOT').checked).toBe(true)
    expect(queryRadio('7.2.5-SNAPSHOT')).toBeNull()
  })

  it('cycles through releases before opening snapshots with Shift+V', async () => {
    seed(WITH_SNAPSHOTS)
    render(<MicronautVersion />)
    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))

    fireEvent.keyDown(window, { keyCode: KEY_CODE_SHIFT })
    for (const version of ['8.0.0', '9.0.0-M1', '7.2.5-SNAPSHOT']) {
      fireEvent.keyDown(window, { keyCode: KEY_CODE_V })
      fireEvent.keyUp(window, { keyCode: KEY_CODE_V })
      expect(radio(version).checked).toBe(true)
    }
    fireEvent.keyUp(window, { keyCode: KEY_CODE_SHIFT })
    expect(snapshotToggle().getAttribute('aria-expanded')).toBe('true')
    expect(useAppStore.getState().selectedVersion).toBe(WITH_SNAPSHOTS[1])
  })

  it('hides unsupported versions behind a collapsed disclosure by default', async () => {
    const { container } = render(<MicronautVersion />)

    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(toggle().textContent).toContain(GROUP)
    expect(queryRadio('7.0.17')).toBeNull()
    expect(queryRadio('7.1.7')).toBeNull()
    const rows = [
      ...container.querySelectorAll('.radio-divider, .radio-row'),
    ].map((el) => el.className)
    expect(rows).toEqual([
      'radio-row',
      'radio-row',
      'radio-divider radio-divider-toggle',
    ])
  })

  it('expands the disclosure to list unsupported versions with their end dates', async () => {
    render(<MicronautVersion />)
    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))

    fireEvent.click(toggle())

    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    expect(radio('7.0.17')).toBeTruthy()
    expect(screen.getByText('ended 2026-10-31')).toBeTruthy()
    expect(screen.getByText('ended 2026-09-30')).toBeTruthy()

    fireEvent.click(toggle())
    expect(queryRadio('7.0.17')).toBeNull()
  })

  it('still lets an unsupported version be selected', async () => {
    render(<MicronautVersion />)
    await waitFor(() =>
      expect(useAppStore.getState().selectedVersion?.key).toBe('RELEASE')
    )

    fireEvent.click(toggle())
    fireEvent.click(radio('7.0.17'))

    const selected = useAppStore.getState().selectedVersion
    expect(selected).toMatchObject({ key: 'OLDER', supported: false })
    // The store keeps the undecorated option
    expect(selected.group).toBeUndefined()
    expect(selected.hint).toBeUndefined()
  })

  it('keeps a selected unsupported version visible after collapsing', async () => {
    render(<MicronautVersion />)
    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    fireEvent.click(toggle())
    fireEvent.click(radio('7.0.17'))

    fireEvent.click(toggle())

    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(toggle().textContent).toContain(GROUP_ONE_MORE)
    expect(radio('7.0.17').checked).toBe(true)
    expect(queryRadio('7.1.7')).toBeNull()
  })

  it('leaves a collapsed disclosure alone when the same version is set again', async () => {
    render(<MicronautVersion />)
    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    fireEvent.click(toggle())
    fireEvent.click(radio('7.0.17'))
    fireEvent.click(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')

    // A store update may carry a fresh object for the version already chosen
    act(() => useAppStore.getState().setSelectedVersion({ ...OPTIONS[3] }))

    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(radio('7.0.17').checked).toBe(true)
    expect(queryRadio('7.1.7')).toBeNull()
  })

  it('stays expanded when the only unsupported version is the selected one', async () => {
    seed([...OPTIONS.slice(0, 3)], { version: '7.1.7' })

    render(<MicronautVersion />)

    await waitFor(() => expect(radio('7.1.7').checked).toBe(true))
    fireEvent.click(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    expect(toggle().textContent).toContain('Unsupported Versions (1)')
  })

  it('opens the disclosure when the selection moves to an unsupported version', async () => {
    render(<MicronautVersion />)
    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    expect(toggle().getAttribute('aria-expanded')).toBe('false')

    // The keyboard shortcut selects through the store rather than a click
    act(() => useAppStore.getState().setSelectedVersion(OPTIONS[3]))

    await waitFor(() =>
      expect(toggle().getAttribute('aria-expanded')).toBe('true')
    )
    expect(radio('7.1.7')).toBeTruthy()
    expect(radio('7.0.17').checked).toBe(true)
  })

  it('opens expanded when the requested version is unsupported', async () => {
    seed(OPTIONS, { version: '7.1.7' })

    render(<MicronautVersion />)

    await waitFor(() => expect(radio('7.1.7').checked).toBe(true))
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
  })

  it('shows no disclosure for supported releases only', async () => {
    seed(OPTIONS.slice(0, 2))

    render(<MicronautVersion />)

    await waitFor(() => expect(radio('7.2.4').checked).toBe(true))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('separator')).toBeNull()
  })
})
