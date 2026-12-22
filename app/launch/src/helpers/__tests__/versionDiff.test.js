import { applyPatch } from 'diff'
import { describe, expect, it } from 'vitest'

import {
  carryChoices,
  chosenFields,
  defaultComparison,
  diffApplications,
  keepAvailableFeatures,
  matchOption,
  resolveConfiguration,
  settingDifferences,
  toPatch,
} from '../versionDiff'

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

// Shaped like the hosted 7.1.x and 8.0.x /select-options responses
const OPTIONS_7 = {
  type: select(['WEB', 'REST_API'], 'WEB'),
  jdkVersion: select(['JDK_17', 'JDK_21', 'JDK_25'], 'JDK_17', {
    JDK_17: '17',
    JDK_21: '21',
    JDK_25: '25',
  }),
  gorm: select(['HIBERNATE', 'MONGODB'], 'HIBERNATE', {
    HIBERNATE: 'Hibernate',
    MONGODB: 'MongoDB',
  }),
  servlet: select(['TOMCAT', 'JETTY'], 'TOMCAT'),
  reloading: select(['DEVTOOLS', 'NONE'], 'DEVTOOLS'),
}
const OPTIONS_8 = {
  ...OPTIONS_7,
  jdkVersion: select(['JDK_21', 'JDK_25', 'JDK_26'], 'JDK_21', {
    JDK_21: '21',
    JDK_25: '25',
    JDK_26: '26',
  }),
  gorm: select(['HIBERNATE5', 'HIBERNATE7', 'MONGODB'], 'HIBERNATE5', {
    HIBERNATE5: 'Hibernate 5',
    HIBERNATE7: 'Hibernate 7',
    MONGODB: 'MongoDB',
  }),
}

const FORM = {
  type: 'WEB',
  name: 'demo',
  package: 'com.example',
  javaVersion: 'JDK_17',
  gorm: 'HIBERNATE',
  servlet: 'TOMCAT',
  reloading: 'DEVTOOLS',
  features: {},
}

describe('diffApplications', () => {
  it('reports added, removed and modified files sorted by path', () => {
    const { files } = diffApplications(
      { 'b.txt': 'one\n', 'c.txt': 'gone\n', 'same.txt': 'same\n' },
      { 'a.txt': 'new\n', 'b.txt': 'two\n', 'same.txt': 'same\n' }
    )

    expect(files.map((f) => [f.path, f.status])).toEqual([
      ['a.txt', 'added'],
      ['b.txt', 'modified'],
      ['c.txt', 'removed'],
    ])
  })

  it('counts the lines each file adds and removes', () => {
    const { files } = diffApplications(
      { 'build.gradle': 'a\nb\nc\n' },
      { 'build.gradle': 'a\nB\nc\nd\n' }
    )

    expect(files[0]).toMatchObject({ additions: 2, deletions: 1 })
  })

  it('writes git style patches for created, deleted and changed files', () => {
    const { files } = diffApplications(
      { 'old.yml': 'x: 1\n', 'gradle.properties': 'v=7\n' },
      { 'new.yml': 'y: 2\n', 'gradle.properties': 'v=8\n' }
    )
    const [changed, created, deleted] = files

    expect(changed.patch).toBe(
      [
        'diff --git a/gradle.properties b/gradle.properties',
        '--- a/gradle.properties',
        '+++ b/gradle.properties',
        '@@ -1,1 +1,1 @@',
        '-v=7',
        '+v=8',
        '',
      ].join('\n')
    )
    expect(created.patch).toContain('diff --git a/new.yml b/new.yml\n')
    expect(created.patch).toContain('new file mode 100644\n--- /dev/null\n')
    expect(deleted.patch).toContain('deleted file mode 100644\n')
    expect(deleted.patch).toContain('+++ /dev/null\n')
  })

  it('keeps binaries present in both out of the changes', () => {
    const { files, uncompared } = diffApplications(
      { gradlew: null, 'gradle-wrapper.jar': null },
      { gradlew: null, 'gradle-wrapper.jar': null }
    )

    expect(files).toEqual([])
    expect(uncompared).toEqual(['gradle-wrapper.jar', 'gradlew'])
  })

  it('lists a binary only one side has without a patch', () => {
    const { files } = diffApplications({}, { 'grails-wrapper.jar': null })

    expect(files).toEqual([
      {
        path: 'grails-wrapper.jar',
        status: 'added',
        binary: true,
        patch: null,
        additions: 0,
        deletions: 0,
      },
    ])
  })

  it('treats an empty file as text', () => {
    const { files } = diffApplications({}, { '.gitkeep': '' })

    expect(files[0]).toMatchObject({ status: 'added', binary: false })
    expect(files[0].patch).toBe(
      'diff --git a/.gitkeep b/.gitkeep\nnew file mode 100644\n'
    )
  })
})

describe('diffApplications patches', () => {
  // Apply a file's patch to its old text the way a patch tool would
  const applied = (before, file) => applyPatch(before, file.patch)

  const cases = {
    'a changed file': ['a\nb\nc\n', 'a\nB\nc\nd\n'],
    'a file losing its final newline': ['a\nb\n', 'a\nb'],
    'a file gaining its final newline': ['a\nb', 'a\nb\n'],
  }

  Object.entries(cases).forEach(([name, [before, after]]) => {
    it(`turns the old text into the new for ${name}`, () => {
      const { files } = diffApplications({ f: before }, { f: after })

      expect(applied(before, files[0])).toBe(after)
    })

    it(`still applies for ${name} when the diff gives up`, () => {
      const { files } = diffApplications(
        { f: before },
        { f: after },
        { maxEditLength: 1 }
      )

      // Every line is replaced, rather than just the changed ones
      expect(files[0].deletions).toBe(before.split('\n').filter(Boolean).length)
      expect(applied(before, files[0])).toBe(after)
    })
  })

  it('creates and deletes files without diffing them', () => {
    const { files } = diffApplications(
      { 'old.txt': 'x\ny' },
      { 'new.txt': 'p\nq\n' }
    )
    const [created, deleted] = files

    expect(created.patch).toContain('@@ -0,0 +1,2 @@\n+p\n+q\n')
    expect(deleted.patch).toContain(
      '@@ -1,2 +0,0 @@\n-x\n-y\n\\ No newline at end of file\n'
    )
    expect(applied('', created)).toBe('p\nq\n')
  })
})

describe('toPatch', () => {
  it('joins the file patches and skips binaries', () => {
    const { files } = diffApplications(
      { 'a.txt': '1\n', 'b.jar': null },
      { 'a.txt': '2\n', 'c.txt': '3\n' }
    )

    const patch = toPatch(files)

    expect(files.map((f) => f.path)).toEqual(['a.txt', 'b.jar', 'c.txt'])
    expect(patch).toBe(files[0].patch + files[2].patch)
    expect(patch).not.toContain('b.jar')
    expect(patch).not.toContain('\n\n')
  })
})

describe('resolveConfiguration', () => {
  it('moves choices left at the default to the target default', () => {
    const resolved = resolveConfiguration(FORM, OPTIONS_7, OPTIONS_8)

    expect(resolved).toMatchObject({
      javaVersion: 'JDK_21',
      gorm: 'HIBERNATE5',
    })
  })

  it('keeps a chosen setting the target offers', () => {
    const form = { ...FORM, javaVersion: 'JDK_25', servlet: 'JETTY' }
    const chosen = chosenFields(form, OPTIONS_7)

    const resolved = resolveConfiguration(form, OPTIONS_7, OPTIONS_8, chosen)

    expect(resolved).toMatchObject({ javaVersion: 'JDK_25', servlet: 'JETTY' })
  })

  it('keeps a chosen setting even when it is the source default', () => {
    // Picked Java 17 on purpose: it must not turn into the target's 21
    const target = {
      ...OPTIONS_8,
      jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_21'),
    }

    const resolved = resolveConfiguration(FORM, OPTIONS_7, target, {
      javaVersion: true,
    })

    expect(resolved.javaVersion).toBe('JDK_17')
  })

  it('moves a setting that was not chosen to the target default', () => {
    const target = {
      ...OPTIONS_8,
      jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_21'),
    }

    expect(resolveConfiguration(FORM, OPTIONS_7, target).javaVersion).toBe(
      'JDK_21'
    )
  })

  it('falls back to the target default for a choice it does not offer', () => {
    const form = { ...FORM, javaVersion: 'JDK_26', gorm: 'HIBERNATE7' }
    const chosen = chosenFields(form, OPTIONS_8)

    const resolved = resolveConfiguration(form, OPTIONS_8, OPTIONS_7, chosen)

    expect(resolved).toMatchObject({ javaVersion: 'JDK_17', gorm: 'HIBERNATE' })
  })

  it('keeps a chosen setting the target offers under another name', () => {
    // MongoDB renamed, and not the target default
    const source = {
      ...OPTIONS_7,
      gorm: select(['HIBERNATE', 'MONGO'], 'HIBERNATE', { MONGO: 'MongoDB' }),
    }
    const form = { ...FORM, gorm: 'MONGO' }

    const resolved = resolveConfiguration(form, source, OPTIONS_8, {
      gorm: true,
    })

    expect(resolved.gorm).toBe('MONGODB')
  })

  it('leaves the form unchanged on its own version', () => {
    const form = { ...FORM, gorm: 'MONGODB' }
    const chosen = chosenFields(form, OPTIONS_7)

    expect(resolveConfiguration(form, OPTIONS_7, OPTIONS_7, chosen)).toEqual(
      form
    )
  })

  it('passes through a choice the target does not list', () => {
    const withoutReloading = { ...OPTIONS_8 }
    delete withoutReloading.reloading
    const form = { ...FORM, reloading: 'JREBEL' }

    const resolved = resolveConfiguration(form, OPTIONS_7, withoutReloading)

    expect(resolved.reloading).toBe('JREBEL')
  })

  it('keeps name, package and features', () => {
    const form = {
      ...FORM,
      name: 'app',
      features: { views: { name: 'views' } },
    }

    const resolved = resolveConfiguration(form, OPTIONS_7, OPTIONS_8)

    expect(resolved).toMatchObject({
      name: 'app',
      package: 'com.example',
      features: form.features,
    })
  })
})

describe('chosenFields', () => {
  it('marks the settings that differ from the defaults', () => {
    const form = { ...FORM, gorm: 'MONGODB' }

    expect(chosenFields(form, OPTIONS_7)).toEqual({ gorm: true })
  })
})

describe('matchOption', () => {
  it('matches by value, then by label', () => {
    const source = select(['HIBERNATE'], 'HIBERNATE', {
      HIBERNATE: 'Hibernate 5',
    })

    expect(matchOption(source, OPTIONS_8.gorm, 'MONGODB')?.value).toBe(
      'MONGODB'
    )
    expect(matchOption(source, OPTIONS_8.gorm, 'HIBERNATE')?.value).toBe(
      'HIBERNATE5'
    )
    expect(matchOption(source, OPTIONS_8.gorm, 'NEO4J')).toBeUndefined()
  })
})

describe('carryChoices', () => {
  it('stops counting a choice the target does not offer as chosen', () => {
    // Filled in on 8.x, with Java 26 and Jetty picked
    const form = {
      ...FORM,
      javaVersion: 'JDK_26',
      gorm: 'HIBERNATE5',
      servlet: 'JETTY',
    }
    const chosen = chosenFields(form, OPTIONS_8)

    const carried = carryChoices(form, chosen, OPTIONS_8, OPTIONS_7)

    expect(carried.configuration).toMatchObject({
      javaVersion: 'JDK_17',
      servlet: 'JETTY',
    })
    expect(carried.chosen).toEqual({ servlet: true })
  })
})

describe('keepAvailableFeatures', () => {
  it('drops features the version does not offer', () => {
    const selected = { a: { name: 'a' }, b: { name: 'b' } }

    expect(keepAvailableFeatures(selected, [{ name: 'a' }])).toEqual({
      features: { a: { name: 'a' } },
      dropped: ['b'],
    })
  })
})

describe('settingDifferences', () => {
  it('lists the differing settings with option labels', () => {
    const from = {
      options: OPTIONS_7,
      configuration: resolveConfiguration(FORM, OPTIONS_7, OPTIONS_7),
    }
    const to = {
      options: OPTIONS_8,
      configuration: resolveConfiguration(FORM, OPTIONS_7, OPTIONS_8),
    }

    expect(settingDifferences(from, to)).toEqual([
      {
        field: 'javaVersion',
        label: 'Java Version',
        from: '17',
        to: '21',
        reason: 'unavailable',
        offered: false,
      },
      {
        field: 'gorm',
        label: 'Grails Data Implementation',
        from: 'Hibernate',
        to: 'Hibernate 5',
        reason: 'unavailable',
        offered: false,
      },
    ])
  })

  it('says when a setting moves to the newer default', () => {
    // 17 is still offered, but no longer the default
    const options = {
      ...OPTIONS_8,
      jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_21', {
        JDK_17: '17',
        JDK_21: '21',
      }),
    }
    const from = {
      options: OPTIONS_7,
      configuration: resolveConfiguration(FORM, OPTIONS_7, OPTIONS_7),
    }
    const to = {
      options,
      configuration: resolveConfiguration(FORM, OPTIONS_7, options),
    }

    expect(settingDifferences(from, to)[0]).toEqual({
      field: 'javaVersion',
      label: 'Java Version',
      from: '17',
      to: '21',
      reason: 'default',
      offered: true,
    })
  })

  it('says when the To version keeps a choice the From version lacks', () => {
    // Java 25 and Hibernate 7 picked on 8.x, and Java 25 dropped from 7.x
    const options7 = {
      ...OPTIONS_7,
      jdkVersion: select(['JDK_17', 'JDK_21'], 'JDK_17', {
        JDK_17: '17',
        JDK_21: '21',
      }),
    }
    const form = { ...FORM, javaVersion: 'JDK_25', gorm: 'HIBERNATE7' }
    const chosen = chosenFields(form, OPTIONS_8)
    const side = (options) => ({
      options,
      ...carryChoices(form, chosen, OPTIONS_8, options),
    })

    expect(settingDifferences(side(options7), side(OPTIONS_8))).toEqual([
      {
        field: 'javaVersion',
        label: 'Java Version',
        from: '17',
        to: '25',
        reason: 'chosen',
        offered: false,
      },
      {
        field: 'gorm',
        label: 'Grails Data Implementation',
        from: 'Hibernate',
        to: 'Hibernate 7',
        reason: 'chosen',
        offered: false,
      },
    ])
  })

  it('ignores a setting the To version does not list', () => {
    const withoutReloading = { ...OPTIONS_7 }
    delete withoutReloading.reloading
    const options = {
      ...OPTIONS_7,
      reloading: select(['DEVTOOLS'], 'DEVTOOLS', {
        DEVTOOLS: 'Spring Boot Devtools',
      }),
    }
    const configuration = { ...FORM, reloading: 'DEVTOOLS' }

    expect(
      settingDifferences(
        { options, configuration },
        { options: withoutReloading, configuration }
      )
    ).toEqual([])
  })

  it('ignores a choice the versions name differently but label alike', () => {
    // 7.2.x sends Hibernate 5 as HIBERNATE, 8.0.x as HIBERNATE5
    const options = {
      ...OPTIONS_7,
      gorm: select(['HIBERNATE'], 'HIBERNATE', { HIBERNATE: 'Hibernate 5' }),
    }
    const from = {
      options,
      configuration: { ...FORM, javaVersion: 'JDK_21' },
    }
    const to = {
      options: OPTIONS_8,
      configuration: { ...FORM, javaVersion: 'JDK_21', gorm: 'HIBERNATE5' },
    }

    expect(settingDifferences(from, to)).toEqual([])
  })
})

describe('defaultComparison', () => {
  const version = (v, supported = true) => ({
    version: v,
    value: `https://${v}`,
    supported,
  })
  const V7_0 = version('7.0.18', false)
  const V7_1 = version('7.1.8', false)
  const V7_2 = version('7.2.5')
  const V8_0 = version('8.0.1')
  const V8_0_SNAP = version('8.0.2-SNAPSHOT')
  // Ordered the way loadVersions returns them: supported, then unsupported
  const VERSIONS = [V7_2, V8_0, V8_0_SNAP, V7_1, V7_0]

  it('compares the nearest older release with the selected version', () => {
    expect(defaultComparison(VERSIONS, V8_0)).toEqual({ from: V7_2, to: V8_0 })
    expect(defaultComparison(VERSIONS, V7_2)).toEqual({ from: V7_1, to: V7_2 })
  })

  it('skips snapshots when an older release exists', () => {
    expect(defaultComparison(VERSIONS, V8_0_SNAP)).toEqual({
      from: V8_0,
      to: V8_0_SNAP,
    })
    const nothingBetween = [V8_0, V8_0_SNAP, version('9.0.0-SNAPSHOT')]
    expect(defaultComparison(nothingBetween, nothingBetween[2])).toEqual({
      from: V8_0,
      to: nothingBetween[2],
    })
  })

  it('compares the oldest version with the next newer release', () => {
    expect(defaultComparison(VERSIONS, V7_0)).toEqual({ from: V7_0, to: V7_1 })
  })

  it('has nothing to compare against with a single version', () => {
    expect(defaultComparison([V8_0], V8_0)).toEqual({ from: V8_0, to: null })
  })

  it('upgrades to the newest release when nothing is selected', () => {
    expect(defaultComparison(VERSIONS, null)).toEqual({ from: V7_2, to: V8_0 })
  })

  it('prefers releases when nothing is selected', () => {
    const v7 = version('7.0.6')
    const milestone = version('8.0.0-M6')
    const snapshot = version('8.0.0-SNAPSHOT')

    expect(defaultComparison([v7, milestone, snapshot], null)).toEqual({
      from: v7,
      to: milestone,
    })
  })

  it('has nothing to compare without versions', () => {
    expect(defaultComparison([], null)).toEqual({ from: null, to: null })
  })
})
