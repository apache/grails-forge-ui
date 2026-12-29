import React from 'react'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useAppStore } from '../../../state/store'
import UpgradeButton from '../UpgradeButton'
import UpgradeDialog from '../UpgradeDialog'

const select = (values, defaultValue, labels = {}) => {
  const options = values.map((value) => ({
    value,
    label: labels[value] ?? value,
  }))
  return {
    options,
    defaultOption: options.find((o) => o.value === defaultValue),
  }
}

const OPTIONS_7 = {
  type: select(['WEB', 'REST_API'], 'WEB'),
  jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_17', {
    JDK_17: '17',
    JDK_21: '21',
  }),
  gorm: select(['HIBERNATE', 'MONGODB'], 'HIBERNATE', {
    HIBERNATE: 'Hibernate',
    MONGODB: 'MongoDB',
  }),
  servlet: select(['TOMCAT', 'JETTY'], 'TOMCAT'),
  reloading: select(['DEVTOOLS'], 'DEVTOOLS'),
}
const OPTIONS_8 = {
  ...OPTIONS_7,
  jdkVersion: select(['JDK_21', 'JDK_25'], 'JDK_21', {
    JDK_21: '21',
    JDK_25: '25',
  }),
  gorm: select(['HIBERNATE5', 'MONGODB'], 'HIBERNATE5', {
    HIBERNATE5: 'Hibernate 5',
    MONGODB: 'MongoDB',
  }),
}

const V7 = {
  key: 'PREV',
  version: '7.1.8',
  value: 'https://prev',
  api: 'https://prev',
  supported: false,
}
const V8 = {
  key: 'RELEASE',
  version: '8.0.1',
  value: 'https://latest',
  api: 'https://latest',
  supported: true,
}

let sites
let previews
let optionRequests
const originalClipboard = Object.getOwnPropertyDescriptor(
  window.navigator,
  'clipboard'
)

afterEach(() => {
  vi.restoreAllMocks()
  if (originalClipboard) {
    Object.defineProperty(window.navigator, 'clipboard', originalClipboard)
  } else {
    delete window.navigator.clipboard
  }
})

const sdkFactory = ({ baseUrl }) => {
  const site = sites[baseUrl]
  return {
    selectOptions: async () => {
      optionRequests.push(baseUrl)
      if (site.optionsFailures > 0) {
        site.optionsFailures--
        throw { json: async () => ({ message: 'Options down' }) }
      }
      return site.options
    },
    features: async () => ({ features: site.features }),
    preview: async (configuration) => {
      previews.push({ baseUrl, configuration })
      if (site.failure) throw site.failure
      return { contents: site.contents }
    },
  }
}

const sent = (baseUrl) =>
  previews.filter((p) => p.baseUrl === baseUrl).at(-1)?.configuration

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState())
  window.localStorage.clear()
  previews = []
  optionRequests = []
  sites = {
    'https://prev': {
      options: OPTIONS_7,
      features: [{ name: 'views' }],
      contents: {
        'gradle.properties': 'grailsVersion=7.1.8\n',
        'grails-app/conf/logback-spring.xml': '<configuration/>\n',
        gradlew: null,
      },
    },
    'https://latest': {
      options: OPTIONS_8,
      features: [{ name: 'views' }, { name: 'htmx' }],
      contents: {
        'gradle.properties': 'grailsVersion=8.0.1\n',
        'grails-app/assets/javascripts/theme.js': 'theme()\n',
        gradlew: null,
      },
    },
  }

  // The main form, filled in against 8.0.1 and left at its defaults
  useAppStore.setState({
    availableVersions: [V8, V7],
    selectedVersion: V8,
    sdkFactory,
    options: OPTIONS_8,
    optionsBaseUrl: V8.api,
    appType: 'WEB',
    name: 'demo',
    package: 'com.example',
    javaVersion: 'JDK_21',
    gorm: 'HIBERNATE5',
    servlet: 'TOMCAT',
    reloading: 'DEVTOOLS',
    features: { views: { name: 'views' }, htmx: { name: 'htmx' } },
  })
})

const combobox = (name) => screen.getByRole('combobox', { name })

const choose = (name, option) => {
  fireEvent.mouseDown(combobox(name))
  fireEvent.click(
    within(screen.getByRole('listbox')).getByRole('option', { name: option })
  )
}

// The dialog renders in a portal, outside the render container
const patchText = () => document.querySelector('.upgrade-patch').textContent
// What each setting becomes on the To version, as shown under the setting
const changeNotes = () =>
  [
    ...document.querySelectorAll(
      '.upgrade-change > span:not(.upgrade-change-icon)'
    ),
  ].map((note) => note.textContent)

describe('UpgradeDialog', () => {
  it('upgrades the nearest older version to the selected one', async () => {
    render(<UpgradeDialog />)

    await screen.findByText('3 files changed')
    expect(combobox('From')).toHaveTextContent('7.1.8 (unsupported)')
    expect(combobox('To')).toHaveTextContent('8.0.1')

    const tree = screen.getByRole('tree', { name: 'Changed files' })
    const labels = within(tree)
      .getAllByRole('treeitem')
      .map((item) => {
        const label = item.querySelector('.MuiTreeItem-label')
        // Skip the icon ligature text where the label has a name element
        return (label.querySelector('.upgrade-tree-name') ?? label).textContent
      })
    // Directories first, a lone nested directory folded into its parent
    expect(labels[0]).toBe('All changes')
    expect(labels.slice(1, 3)).toEqual(['grails-app', 'assets/javascripts'])
    expect(
      [...tree.querySelectorAll('.upgrade-tree-label[title]')].map((label) =>
        label.getAttribute('title')
      )
    ).toEqual([
      'grails-app/assets/javascripts/theme.js',
      'grails-app/conf/logback-spring.xml',
      'gradle.properties',
    ])
    expect(screen.getByTitle('gradle.properties')).toHaveTextContent(
      'Modified: gradle.properties+1 −1'
    )
    expect(
      screen.getByText(/1 binary or executable files, such as gradlew/)
    ).toBeInTheDocument()
  })

  it('starts the settings from the main form on the From version', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    expect(
      screen.getByRole('heading', { name: 'Your application on Grails 7.1.8' })
    ).toBeInTheDocument()
    // Left at 8.0.1's defaults, so they move to 7.1.8's defaults
    expect(combobox('Java Version')).toHaveTextContent('17')
    expect(combobox('Grails Data Implementation')).toHaveTextContent(
      'Hibernate'
    )
    const features = within(
      screen.getByRole('list', { name: 'Selected features' })
    )
    expect(features.getByText('views')).toBeInTheDocument()
    expect(features.getByText('htmx')).toHaveAttribute(
      'title',
      'Not offered on Grails 7.1.8'
    )

    expect(sent('https://prev')).toMatchObject({
      name: 'demo',
      javaVersion: 'JDK_17',
      gorm: 'HIBERNATE',
      features: { views: { name: 'views' } },
    })
    expect(sent('https://latest')).toMatchObject({
      javaVersion: 'JDK_21',
      gorm: 'HIBERNATE5',
      features: { views: { name: 'views' }, htmx: { name: 'htmx' } },
    })
    expect(changeNotes()).toEqual([
      "Upgrades to 21 on Grails 8.0.1 (17 isn't offered)",
      "Upgrades to Hibernate 5 on Grails 8.0.1 (Hibernate isn't offered)",
    ])
    expect(
      screen.getByText(/Grails 7.1.8 does not offer htmx/)
    ).toBeInTheDocument()
  })

  it('keeps main form choices the From version lacks on the To version', async () => {
    // Picked on 8.0.1, and 7.1.8 offers neither
    const options = {
      ...OPTIONS_8,
      gorm: select(['HIBERNATE5', 'HIBERNATE7'], 'HIBERNATE5', {
        HIBERNATE5: 'Hibernate 5',
        HIBERNATE7: 'Hibernate 7',
      }),
    }
    sites['https://latest'].options = options
    useAppStore.setState({ options, javaVersion: 'JDK_25', gorm: 'HIBERNATE7' })

    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    expect(combobox('Java Version')).toHaveTextContent('17')
    expect(sent('https://prev')).toMatchObject({
      javaVersion: 'JDK_17',
      gorm: 'HIBERNATE',
    })
    expect(sent('https://latest')).toMatchObject({
      javaVersion: 'JDK_25',
      gorm: 'HIBERNATE7',
    })
    expect(changeNotes()).toEqual([
      'Upgrades to 25 on Grails 8.0.1 (your choice)',
      'Upgrades to Hibernate 7 on Grails 8.0.1 (your choice)',
    ])
    // 8.0.1 has no Java 17 to keep
    expect(screen.queryByRole('button', { name: 'Keep 17' })).toBeNull()

    // They come back when the From version offers them
    fireEvent.click(screen.getByRole('button', { name: 'Swap versions' }))
    await waitFor(() =>
      expect(combobox('Java Version')).toHaveTextContent('25')
    )
    expect(combobox('Grails Data Implementation')).toHaveTextContent(
      'Hibernate 7'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Swap versions' }))
    await waitFor(() =>
      expect(combobox('Java Version')).toHaveTextContent('17')
    )
    await waitFor(() =>
      expect(changeNotes()).toContain(
        'Upgrades to 25 on Grails 8.0.1 (your choice)'
      )
    )

    // A choice in the sidebar replaces the main form's
    choose('Java Version', '21')
    await waitFor(() =>
      expect(sent('https://latest')).toMatchObject({ javaVersion: 'JDK_21' })
    )
    expect(sent('https://prev')).toMatchObject({ javaVersion: 'JDK_21' })
    await waitFor(() =>
      expect(changeNotes()).toEqual([
        'Upgrades to Hibernate 7 on Grails 8.0.1 (your choice)',
      ])
    )
  })

  it('offers the From version choices and compares again on a change', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    fireEvent.mouseDown(combobox('Java Version'))
    const offered = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(offered.map((o) => o.textContent)).toEqual(['17', '21'])
    fireEvent.click(offered[1])

    await waitFor(() =>
      expect(sent('https://prev')).toMatchObject({ javaVersion: 'JDK_21' })
    )
    // 8.0.1 offers Java 21 too, so both applications use it
    expect(sent('https://latest')).toMatchObject({ javaVersion: 'JDK_21' })
    await waitFor(() =>
      expect(changeNotes()).toEqual([
        "Upgrades to Hibernate 5 on Grails 8.0.1 (Hibernate isn't offered)",
      ])
    )
  })

  it('shows every change, or one file at a time', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    expect(patchText()).toContain('diff --git a/gradle.properties')
    expect(patchText()).toContain(
      'diff --git a/grails-app/conf/logback-spring.xml'
    )

    fireEvent.click(screen.getByTitle('gradle.properties'))

    expect(patchText()).toContain('+grailsVersion=8.0.1')
    expect(patchText()).not.toContain('logback-spring.xml')
  })

  it('swaps the versions and moves the settings to the new From version', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    fireEvent.click(screen.getByRole('button', { name: 'Swap versions' }))

    await waitFor(() => expect(combobox('From')).toHaveTextContent('8.0.1'))
    await waitFor(() => expect(patchText()).toContain('+grailsVersion=7.1.8'))
    expect(combobox('Java Version')).toHaveTextContent('21')
    expect(combobox('Grails Data Implementation')).toHaveTextContent(
      'Hibernate 5'
    )
  })

  it('lists unsupported versions to upgrade from or to', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    for (const name of ['From', 'To']) {
      fireEvent.mouseDown(combobox(name))
      const listbox = screen.getByRole('listbox')
      expect(
        within(listbox)
          .getAllByRole('option')
          .map((o) => o.textContent)
      ).toEqual(['7.1.8 (unsupported)', '8.0.1'])
      fireEvent.keyDown(listbox, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    }
  })

  describe('when 8.0.1 still offers Java 17', () => {
    beforeEach(() => {
      const options = {
        ...OPTIONS_8,
        jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_21', {
          JDK_17: '17',
          JDK_21: '21',
        }),
      }
      sites['https://latest'].options = options
      useAppStore.setState({ options })
    })

    it('keeps Java 17 picked on the main form, though 7.1.8 defaults to it', async () => {
      useAppStore.setState({ javaVersion: 'JDK_17' })

      render(<UpgradeDialog />)
      await screen.findByText('3 files changed')

      expect(sent('https://prev')).toMatchObject({ javaVersion: 'JDK_17' })
      expect(sent('https://latest')).toMatchObject({ javaVersion: 'JDK_17' })
      expect(changeNotes().join()).not.toContain('Upgrades to 21')
    })

    it('keeps Java 17 picked in the sidebar, though it is the From default', async () => {
      render(<UpgradeDialog />)
      await screen.findByText('3 files changed')
      // Left alone, each version uses its own default
      expect(changeNotes()).toContain(
        'Upgrades to 21 on Grails 8.0.1 (its default)'
      )

      // 17 is already selected, so say to keep it
      fireEvent.click(screen.getByRole('button', { name: 'Keep 17' }))

      await waitFor(() =>
        expect(sent('https://latest')).toMatchObject({ javaVersion: 'JDK_17' })
      )
      await waitFor(() =>
        expect(changeNotes().join()).not.toContain('Upgrades to 21')
      )
    })

    it('offers to keep the From setting in place of a main form choice', async () => {
      const options = {
        ...OPTIONS_8,
        jdkVersion: select(['JDK_17', 'JDK_21', 'JDK_25'], 'JDK_21', {
          JDK_17: '17',
          JDK_21: '21',
          JDK_25: '25',
        }),
      }
      sites['https://latest'].options = options
      useAppStore.setState({ options, javaVersion: 'JDK_25' })

      render(<UpgradeDialog />)
      await screen.findByText('3 files changed')
      expect(changeNotes()).toContain(
        'Upgrades to 25 on Grails 8.0.1 (your choice)'
      )

      fireEvent.click(screen.getByRole('button', { name: 'Keep 17' }))

      await waitFor(() =>
        expect(sent('https://latest')).toMatchObject({ javaVersion: 'JDK_17' })
      )
      await waitFor(() =>
        expect(changeNotes().join()).not.toContain('Upgrades to 25')
      )
    })

    it('only offers to keep a setting the To version has', async () => {
      render(<UpgradeDialog />)
      await screen.findByText('3 files changed')

      // Hibernate isn't offered on 8.0.1, so there is nothing to keep
      expect(changeNotes()).toContain(
        "Upgrades to Hibernate 5 on Grails 8.0.1 (Hibernate isn't offered)"
      )
      expect(
        screen.queryByRole('button', { name: 'Keep Hibernate' })
      ).toBeNull()
    })
  })

  it('says which files the patch cannot hold', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    expect(
      screen.getByText(/The patch leaves out 1 binary or executable file/)
    ).toHaveTextContent(
      'such as gradlew. Copy it from a project generated with Grails 8.0.1.'
    )
  })

  it('says to delete binary files the To version no longer has', async () => {
    sites['https://prev'].contents['gradle/wrapper/old.jar'] = null

    render(<UpgradeDialog />)
    await screen.findByText('4 files changed')

    expect(
      screen.getByText(/The patch leaves out 1 binary or executable file/)
    ).toHaveTextContent(
      'The patch leaves out 1 binary or executable file, such as gradlew. ' +
        'Copy it from a project generated with Grails 8.0.1. ' +
        'The patch cannot delete 1 binary file that Grails 8.0.1 no longer ' +
        'generates, such as gradle/wrapper/old.jar. Delete it yourself.'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show files' }))
    const list = document.getElementById('upgrade-binaries-list')
    expect(
      [...list.querySelectorAll('.upgrade-label, code')].map(
        (element) => element.textContent
      )
    ).toEqual([
      'Copy from a project generated with Grails 8.0.1',
      'gradlew',
      'Delete, as Grails 8.0.1 no longer generates them',
      'gradle/wrapper/old.jar',
    ])
  })

  it('needs two versions to compare', async () => {
    useAppStore.setState({ availableVersions: [V8] })

    render(<UpgradeDialog />)

    expect(
      screen.getByText(/Comparing needs two Grails versions/)
    ).toBeInTheDocument()
    expect(previews).toHaveLength(0)
  })

  it('asks for two different versions', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')
    const requests = previews.length

    choose('To', '7.1.8 (unsupported)')

    expect(
      await screen.findByText('Pick two different versions to compare.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('tree', { name: 'Changed files' })).toBeNull()
    expect(previews).toHaveLength(requests)
  })

  it('retries a failed comparison', async () => {
    sites['https://latest'].failure = {
      json: async () => ({ message: 'Down' }),
    }
    render(<UpgradeDialog />)
    await screen.findByText('Grails 8.0.1: Down')

    delete sites['https://latest'].failure
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await screen.findByText('3 files changed')
    expect(screen.queryByText('Grails 8.0.1: Down')).toBeNull()
  })

  it('retries only the comparison when only its preview failed', async () => {
    sites['https://latest'].failure = {
      json: async () => ({ message: 'Down' }),
    }
    render(<UpgradeDialog />)
    await screen.findByText('Grails 8.0.1: Down')
    const sentPreviews = previews.length
    const sidebarRequests = () =>
      optionRequests.filter((url) => url === 'https://prev').length
    const requests = sidebarRequests()

    delete sites['https://latest'].failure
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText('3 files changed')

    // One preview per version, and only the comparison's own option lookup
    expect(previews).toHaveLength(sentPreviews + 2)
    expect(sidebarRequests()).toBe(requests + 1)
  })

  it("keeps a failure loading the From version's choices until it loads", async () => {
    const V9 = {
      key: 'NEXT',
      version: '9.0.0',
      value: 'https://next',
      api: 'https://next',
    }
    sites['https://next'] = { ...sites['https://latest'] }
    useAppStore.setState({ availableVersions: [V8, V7, V9] })
    // The sidebar asks first, and only its request fails
    sites['https://prev'].optionsFailures = 1

    render(<UpgradeDialog />)
    await screen.findByText('Grails 7.1.8: Options down')
    await screen.findByText('3 files changed')
    expect(combobox('From')).toHaveTextContent('7.1.8')
    expect(screen.queryByRole('combobox', { name: 'Java Version' })).toBeNull()

    // Comparing with another version does not hide it, or wait on it
    choose('To', '9.0.0')
    await waitFor(() => expect(sent('https://next')).toBeDefined())
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull())
    expect(screen.getByText('Grails 7.1.8: Options down')).toBeInTheDocument()

    const sentPreviews = previews.length
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByRole('combobox', { name: 'Java Version' })
    ).toHaveTextContent('17')
    expect(screen.queryByText('Grails 7.1.8: Options down')).toBeNull()
    expect(previews).toHaveLength(sentPreviews)
  })

  it('reports a preview without files instead of a patch deleting every file', async () => {
    delete sites['https://latest'].contents

    render(<UpgradeDialog />)

    expect(
      await screen.findByText(
        'Grails 8.0.1: Forge returned a preview without files.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Download Patch' })
    ).toBeDisabled()
  })

  it('clears an error once the versions change', async () => {
    sites['https://latest'].failure = {
      json: async () => ({ message: 'Down' }),
    }
    render(<UpgradeDialog />)
    await screen.findByText('Grails 8.0.1: Down')

    fireEvent.click(screen.getByRole('button', { name: 'Swap versions' }))

    expect(screen.queryByText('Grails 8.0.1: Down')).toBeNull()
  })

  it('names the version whose request failed', async () => {
    sites['https://latest'].failure = {
      json: async () => ({ message: 'Feature htmx is broken' }),
    }

    render(<UpgradeDialog />)

    expect(
      await screen.findByText('Grails 8.0.1: Feature htmx is broken')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Download Patch' })
    ).toBeDisabled()
  })

  it('closes from the title bar', async () => {
    let closed = false
    render(<UpgradeDialog onClose={() => (closed = true)} />)
    await screen.findByText('3 files changed')

    const dialog = screen.getByRole('dialog', {
      name: 'Upgrade Grails Application',
    })
    const [titleBarClose] = within(dialog).getAllByRole('button', {
      name: 'Close',
    })
    fireEvent.click(titleBarClose)

    expect(closed).toBe(true)
  })

  it('collapses application settings to a compact summary and expands again', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    const toggle = screen.getByRole('button', { name: 'Hide' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Edit' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
    expect(screen.queryByRole('combobox', { name: 'Java Version' })).toBeNull()
    expect(
      screen.getByText('WEB · 17 · Hibernate · TOMCAT · DEVTOOLS')
    ).toBeInTheDocument()
    expect(screen.getByText('2 settings change on 8.0.1')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

    expect(combobox('Java Version')).toHaveTextContent('17')
  })

  it('filters the changed files tree and clears the filter', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    const filter = screen.getByRole('textbox', { name: 'Filter changed files' })
    fireEvent.change(filter, { target: { value: 'gradle' } })

    const tree = screen.getByRole('tree', { name: 'Changed files' })
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
    expect(within(tree).getByTitle('gradle.properties')).toBeInTheDocument()
    expect(
      within(tree).queryByTitle('grails-app/conf/logback-spring.xml')
    ).toBeNull()

    fireEvent.change(filter, { target: { value: 'nonexistent' } })
    expect(
      screen.getByText('No files match "nonexistent".')
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(filter).toHaveValue('')
    expect(
      within(screen.getByRole('tree', { name: 'Changed files' })).getByTitle(
        'grails-app/conf/logback-spring.xml'
      )
    ).toBeInTheDocument()
  })

  it('steps through changed files with previous/next controls and returns to all changes', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    const prev = () =>
      screen.getByRole('button', { name: 'Previous changed file' })
    const next = () => screen.getByRole('button', { name: 'Next changed file' })

    expect(prev()).toBeDisabled()
    expect(next()).toBeEnabled()

    // Tree order: theme.js, logback-spring.xml, gradle.properties
    fireEvent.click(next())
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
    expect(patchText()).toContain('grails-app/assets/javascripts/theme.js')
    expect(patchText()).not.toContain('gradle.properties')
    expect(prev()).toBeDisabled()

    fireEvent.click(next())
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    expect(patchText()).toContain('grails-app/conf/logback-spring.xml')
    expect(prev()).toBeEnabled()

    fireEvent.click(next())
    expect(screen.getByText('3 / 3')).toBeInTheDocument()
    expect(patchText()).toContain('gradle.properties')
    expect(next()).toBeDisabled()

    fireEvent.click(prev())
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    expect(patchText()).toContain('grails-app/conf/logback-spring.xml')

    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(patchText()).toContain('diff --git a/gradle.properties')
    expect(patchText()).toContain(
      'diff --git a/grails-app/conf/logback-spring.xml'
    )
  })

  it('copies the currently displayed patch to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    fireEvent.click(screen.getByRole('button', { name: 'Copy patch' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain(
      'diff --git a/gradle.properties'
    )
    expect(writeText.mock.calls[0][0]).toContain(
      'diff --git a/grails-app/conf/logback-spring.xml'
    )
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()

    // Selecting one file resets copy feedback and copies only that file's patch
    fireEvent.click(screen.getByTitle('gradle.properties'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy patch' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2))
    expect(writeText.mock.calls[1][0]).toContain('+grailsVersion=8.0.1')
    expect(writeText.mock.calls[1][0]).not.toContain('logback-spring.xml')
  })

  it('ignores stale copy completions and clears Copied when the patch changes', async () => {
    let resolveCopy
    const writeText = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveCopy = resolve
        })
    )
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    // Start copying the full patch, then switch to one file before it resolves
    fireEvent.click(screen.getByRole('button', { name: 'Copy patch' }))
    fireEvent.click(screen.getByTitle('gradle.properties'))
    resolveCopy()
    await Promise.resolve()

    expect(
      screen.getByRole('button', { name: 'Copy patch' })
    ).toBeInTheDocument()

    // Copy the single file's patch, then swap versions so the patch changes
    writeText.mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Copy patch' }))
    await screen.findByRole('button', { name: 'Copied' })

    fireEvent.click(screen.getByRole('button', { name: 'Swap versions' }))
    await waitFor(() => expect(patchText()).toContain('+grailsVersion=7.1.8'))
    expect(
      screen.getByRole('button', { name: 'Copy patch' })
    ).toBeInTheDocument()
  })

  it('scrolls the patch section into view on narrow viewports when switching files', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockReturnValue({ matches: true })
    const scrollIntoView = vi.fn()
    try {
      render(<UpgradeDialog />)
      await screen.findByText('3 files changed')

      const patchPane = document.querySelector('.upgrade-patch')
      patchPane.scrollIntoView = scrollIntoView

      fireEvent.click(screen.getByTitle('gradle.properties'))
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('expands the list of omitted binary or executable files', async () => {
    render(<UpgradeDialog />)
    await screen.findByText('3 files changed')

    const toggle = screen.getByRole('button', { name: 'Show files' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Hide files' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    expect(
      screen.getByText('Copy from a project generated with Grails 8.0.1')
    ).toBeInTheDocument()
    const list = document.getElementById('upgrade-binaries-list')
    expect(within(list).getByText('gradlew')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hide files' }))
    expect(document.getElementById('upgrade-binaries-list')).toBeNull()
  })
})

describe('UpgradeButton', () => {
  it('opens the upgrade view', () => {
    let opened = 0
    render(<UpgradeButton onOpen={() => opened++} />)

    fireEvent.click(screen.getByRole('button', { name: /Upgrade/ }))

    expect(opened).toBe(1)
  })

  it('waits for the versions and the main form to load', () => {
    useAppStore.setState({ availableVersions: [], options: {} })

    render(<UpgradeButton onOpen={() => {}} />)

    expect(screen.getByRole('button', { name: /Upgrade/ })).toBeDisabled()
  })

  it("waits for the selected version's choices", () => {
    // 7.1.8 was just selected, and the store still holds 8.0.1's choices
    useAppStore.setState({ selectedVersion: V7, optionsLoading: true })

    render(<UpgradeButton onOpen={() => {}} />)
    const button = screen.getByRole('button', { name: /Upgrade/ })
    expect(button).toBeDisabled()

    // Still 8.0.1's after 7.1.8's failed to load
    act(() => useAppStore.setState({ optionsLoading: false }))
    expect(button).toBeDisabled()

    act(() =>
      useAppStore.setState({ options: OPTIONS_7, optionsBaseUrl: V7.api })
    )
    expect(button).toBeEnabled()
  })
})
