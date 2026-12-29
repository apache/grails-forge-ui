import { describe, expect, it } from 'vitest'

import { buildFileTree, directoryIds, flattenTreeFiles } from '../fileTree'

const files = (...paths) => paths.map((path) => ({ path }))

// Reduce a tree to names, directories as [name, children]
const shape = (nodes) =>
  nodes.map((node) =>
    node.children ? [node.name, shape(node.children)] : node.name
  )

describe('buildFileTree', () => {
  it('nests files in directories, directories first', () => {
    const tree = buildFileTree(
      files(
        'gradle.properties',
        'grails-app/conf/application.yml',
        'grails-app/i18n/messages.properties',
        'build.gradle',
        'grails-app/i18n/messages_de.properties'
      )
    )

    expect(shape(tree)).toEqual([
      [
        'grails-app',
        [
          ['conf', ['application.yml']],
          ['i18n', ['messages.properties', 'messages_de.properties']],
        ],
      ],
      'build.gradle',
      'gradle.properties',
    ])
  })

  it('folds directories that only hold one directory', () => {
    const tree = buildFileTree(
      files(
        'grails-app/controllers/com/example/UrlMappings.groovy',
        'grails-app/init/com/example/BootStrap.groovy',
        'src/main/groovy/com/example/Thing.groovy'
      )
    )

    expect(shape(tree)).toEqual([
      [
        'grails-app',
        [
          ['controllers/com/example', ['UrlMappings.groovy']],
          ['init/com/example', ['BootStrap.groovy']],
        ],
      ],
      ['src/main/groovy/com/example', ['Thing.groovy']],
    ])
  })

  it('identifies files by path and directories by a prefixed path', () => {
    const [directory] = buildFileTree(files('gradle/wrapper/a.properties'))

    expect(directory.id).toBe('dir:gradle/wrapper')
    expect(directory.children[0]).toEqual({
      id: 'gradle/wrapper/a.properties',
      name: 'a.properties',
      file: { path: 'gradle/wrapper/a.properties' },
    })
  })

  it('keeps a file and a directory of the same name apart', () => {
    const tree = buildFileTree(files('docs', 'docs/index.md'))

    expect(shape(tree)).toEqual([['docs', ['index.md']], 'docs'])
  })
})

describe('directoryIds', () => {
  it('lists every directory', () => {
    const tree = buildFileTree(files('a/b/one.txt', 'a/c/two.txt', 'three.txt'))

    expect(directoryIds(tree)).toEqual(['dir:a', 'dir:a/b', 'dir:a/c'])
  })
})

describe('flattenTreeFiles', () => {
  it('returns files in the top-to-bottom order shown by the tree', () => {
    const tree = buildFileTree(
      files('gradle.properties', 'grails-app/conf/app.yml', 'build.gradle')
    )

    expect(flattenTreeFiles(tree).map((file) => file.path)).toEqual([
      'grails-app/conf/app.yml',
      'build.gradle',
      'gradle.properties',
    ])
  })
})
