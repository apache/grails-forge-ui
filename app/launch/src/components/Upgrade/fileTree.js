export const DIRECTORY_PREFIX = 'dir:'

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)

/**
 * Arrange changed files into directories for a tree view.
 *
 * Directories sort ahead of files, as in the Preview tree. A directory whose
 * only child is another directory is folded into one node named by the joined
 * path (`controllers/com/example`), so deep package paths stay readable.
 *
 * Directory ids carry DIRECTORY_PREFIX so they never clash with a file path;
 * file ids are the file paths.
 *
 * @param {Array<Object>} files  entries from diffApplications
 * @return {Array<Object>} nodes: {id, name, children} for a directory,
 *   {id, name, file} for a file
 */
export function buildFileTree(files) {
  const root = { children: new Map() }
  for (const file of files) {
    const parts = file.path.split('/')
    let node = root
    parts.slice(0, -1).forEach((part, index) => {
      const key = `${part}/`
      if (!node.children.has(key)) {
        node.children.set(key, {
          id: DIRECTORY_PREFIX + parts.slice(0, index + 1).join('/'),
          name: part,
          children: new Map(),
        })
      }
      node = node.children.get(key)
    })
    const name = parts[parts.length - 1]
    node.children.set(name, { id: file.path, name, file })
  }

  const finish = (node) =>
    [...node.children.values()]
      .map((child) => {
        if (!child.children) return child
        let directory = child
        while (directory.children.size === 1) {
          const [only] = directory.children.values()
          if (!only.children) break
          directory = { ...only, name: `${directory.name}/${only.name}` }
        }
        return {
          id: directory.id,
          name: directory.name,
          children: finish(directory),
        }
      })
      .sort((a, b) => Number(!a.children) - Number(!b.children) || byName(a, b))

  return finish(root)
}

/**
 * The ids of every directory in a tree, for expanding them all.
 *
 * @param {Array<Object>} nodes  from buildFileTree
 * @return {Array<String>}
 */
export function directoryIds(nodes) {
  return nodes.flatMap((node) =>
    node.children ? [node.id, ...directoryIds(node.children)] : []
  )
}

/**
 * The changed files in the exact top-to-bottom order the tree displays them,
 * for stepping through files sequentially.
 *
 * @param {Array<Object>} nodes  from buildFileTree
 * @return {Array<Object>} file entries
 */
export function flattenTreeFiles(nodes) {
  return nodes.flatMap((node) =>
    node.children ? flattenTreeFiles(node.children) : [node.file]
  )
}
